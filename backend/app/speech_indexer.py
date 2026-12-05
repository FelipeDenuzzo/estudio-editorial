import json
import logging
import os
import re
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional

from google import genai
from google.genai import types

from backend.app.config import BASE_DATA_DIR
from backend.app.database import DatabaseManager, db_manager
from backend.app.icloud import is_icloud_path, ensure_icloud_downloaded, evict_icloud_file
from backend.app.preprocessor import extract_audio_for_ai
from backend.app.cutter import FFMPEG_PATH

logger = logging.getLogger(__name__)

def detect_acoustic_takes(audio_path: str) -> List[Dict[str, Any]]:
    """
    Acoustic Voice Activity Detection (VAD) using FFmpeg signal processing.
    Measures physical audio volume and detects exact silence boundaries.
    Guarantees every speech take starts and ends in pure silence, eliminating chopped words.
    """
    # 1. Measure mean volume to calibrate noise threshold
    vol_cmd = [FFMPEG_PATH, "-i", str(audio_path), "-af", "volumedetect", "-f", "null", "-"]
    vol_res = subprocess.run(vol_cmd, capture_output=True, text=True)
    mean_v = -38.0
    m_vol = re.search(r"mean_volume: ([\-\d\.]+) dB", vol_res.stderr)
    if m_vol:
        mean_v = float(m_vol.group(1))

    # Calibrate noise threshold: typically 12dB above mean noise, clamped between -38dB and -26dB
    calibrated_noise = max(-38, min(-26, int(round(mean_v + 12))))
    logger.info(f"VAD Acústico: volume médio {mean_v:.1f} dB -> threshold calibrado {calibrated_noise} dB")

    # 2. Run silencedetect
    sil_cmd = [
        FFMPEG_PATH, "-i", str(audio_path),
        "-af", f"silencedetect=noise={calibrated_noise}dB:d=0.45",
        "-f", "null", "-"
    ]
    sil_res = subprocess.run(sil_cmd, capture_output=True, text=True)

    silence_events = []
    cur_start = None
    for line in sil_res.stderr.splitlines():
        m_st = re.search(r"silence_start: ([\d\.]+)", line)
        if m_st:
            cur_start = float(m_st.group(1))
        m_end = re.search(r"silence_end: ([\d\.]+) \| silence_duration: ([\d\.]+)", line)
        if m_end:
            end = float(m_end.group(1))
            dur = float(m_end.group(2))
            start = cur_start if cur_start is not None else end - dur
            silence_events.append((start, end, dur))
            cur_start = None

    # Get total audio duration
    m_dur = re.search(r"Duration: (\d+):(\d+):([\d\.]+)", sil_res.stderr)
    total_dur = 0.0
    if m_dur:
        total_dur = int(m_dur.group(1)) * 3600 + int(m_dur.group(2)) * 60 + float(m_dur.group(3))

    # Build raw non-silent blocks
    raw_blocks = []
    last_end = 0.0
    for s_start, s_end, s_dur in silence_events:
        if s_start > last_end + 0.2:
            raw_blocks.append({
                "start": last_end,
                "end": s_start,
                "pause_after": s_dur
            })
        last_end = s_end

    if last_end < total_dur - 0.2:
        raw_blocks.append({
            "start": last_end,
            "end": total_dur,
            "pause_after": 0.0
        })

    if not raw_blocks:
        logger.warning(f"Nenhum bloco de fala detectado pelo VAD para {audio_path}")
        return []

    # 3. Group raw blocks into natural takes:
    # Merge if intra-take breath < 2.0s AND cumulative duration < 30.0s
    takes: List[Dict[str, Any]] = []
    cur_take: Optional[Dict[str, Any]] = None

    for b in raw_blocks:
        if cur_take is None:
            cur_take = {"start": b["start"], "end": b["end"], "pause_after": b["pause_after"]}
        else:
            gap = b["start"] - cur_take["end"]
            cur_dur = cur_take["end"] - cur_take["start"]
            if gap < 2.0 and (cur_dur + (b["end"] - b["start"])) < 30.0:
                cur_take["end"] = b["end"]
                cur_take["pause_after"] = b["pause_after"]
            else:
                if cur_take["end"] - cur_take["start"] >= 0.7:
                    takes.append(cur_take)
                cur_take = {"start": b["start"], "end": b["end"], "pause_after": b["pause_after"]}

    if cur_take and cur_take["end"] - cur_take["start"] >= 0.7:
        takes.append(cur_take)

    # 4. Apply clean acoustic pad:
    # 80ms before voice start (preserves plosives/attacks like P, T, V)
    # 100ms after voice end (preserves room reverb/sibilants like S, M, R)
    clean_takes = []
    for idx, t in enumerate(takes, 1):
        clean_st = max(0.0, round(t["start"] - 0.08, 2))
        clean_et = round(t["end"] + 0.10, 2)
        if total_dur > 0 and clean_et > total_dur:
            clean_et = round(total_dur, 2)

        st_fmt = f"{int(clean_st // 60):02d}:{int(clean_st % 60):02d}"
        et_fmt = f"{int(clean_et // 60):02d}:{int(clean_et % 60):02d}"

        clean_takes.append({
            "take_index": idx,
            "start_sec": clean_st,
            "end_sec": clean_et,
            "start_time": st_fmt,
            "end_time": et_fmt,
            "duration": round(clean_et - clean_st, 2),
            "pause_after_sec": round(t["pause_after"], 2)
        })

    logger.info(f"VAD Acústico concluiu: {len(clean_takes)} tomadas isoladas com silêncio nos limites")
    return clean_takes


class SpeechIndexer:
    def __init__(self, db: Optional[DatabaseManager] = None, project: str = "media-eng", location: str = "us-central1"):
        self.db = db or db_manager
        self.project = project
        self.location = location

    def _get_client(self) -> genai.Client:
        return genai.Client(vertexai=True, project=self.project, location=self.location)

    def get_speech_index(self, file_id: int) -> List[Dict[str, Any]]:
        with self.db.get_connection() as conn:
            rows = conn.execute(
                "SELECT segment_index, start_sec, end_sec, start_time, end_time, text, pause_after_sec "
                "FROM video_speech_index WHERE file_id = ? ORDER BY segment_index ASC",
                (file_id,)
            ).fetchall()
            return [dict(r) for r in rows]

    def index_file_speech(self, file_id: int, force_reindex: bool = False) -> List[Dict[str, Any]]:
        # 1. Check existing index
        if not force_reindex:
            existing = self.get_speech_index(file_id)
            if existing:
                logger.info(f"Retornando índice de fala em cache para arquivo {file_id} ({len(existing)} segmentos)")
                return existing

        # 2. Get file record
        with self.db.get_connection() as conn:
            file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not file_rec:
                raise ValueError(f"Arquivo {file_id} não encontrado.")

        file_path = file_rec["file_path"]
        ext = file_rec["extension"].lower()
        if ext not in (".mp4", ".mov"):
            raise ValueError(f"Indexação de fala só é suportada para vídeos (.mp4, .mov), recebido: {ext}")

        is_cloud = is_icloud_path(file_path)
        import hashlib
        path_hash = hashlib.md5(file_path.encode()).hexdigest()[:8]
        stem = Path(file_path).stem
        audio_cached = (BASE_DATA_DIR / "ai_cache" / f"{stem}_{path_hash}_speech.mp3").exists()

        needs_download = is_cloud and not audio_cached
        if needs_download:
            ensure_icloud_downloaded(file_path)

        try:
            audio_path = extract_audio_for_ai(file_path)
            with open(audio_path, "rb") as af:
                audio_bytes = af.read()
        finally:
            if needs_download:
                evict_icloud_file(file_path)

        # 3. Step A: Physical Acoustic VAD Detection
        acoustic_takes = detect_acoustic_takes(str(audio_path))
        if not acoustic_takes:
            logger.warning(f"Nenhuma tomada de fala detectada no áudio para o arquivo {file_id}")
            with self.db.get_connection() as conn:
                conn.execute("DELETE FROM video_speech_index WHERE file_id = ?", (file_id,))
            return []

        # 4. Step B: Phonetic Transcription guided by Acoustic Windows
        # Batch in chunks of up to 30 takes if video is long
        take_batches = [acoustic_takes[i:i + 30] for i in range(0, len(acoustic_takes), 30)]
        transcription_map: Dict[int, str] = {}

        client = self._get_client()
        audio_part = types.Part.from_bytes(data=audio_bytes, mime_type="audio/mp3")

        for batch in take_batches:
            prompt_lines = []
            for t in batch:
                idx = t["take_index"]
                st_f = t["start_time"]
                et_f = t["end_time"]
                s_s = t["start_sec"]
                e_s = t["end_sec"]
                prompt_lines.append(f"- Take {idx}: {st_f} a {et_f} ({s_s}s até {e_s}s)")

            take_list_str = "\n".join(prompt_lines)
            prompt = f"""Você é um Especialista em Transcrição Forense e Verificação Fonética de Áudio.
Ouça o áudio fornecido com atenção concentrada.
Nós realizamos a detecção acústica física exata das tomadas de fala através de processamento de sinal espectral.
Abaixo estão as janelas temporais físicas de cada tomada:
{take_list_str}

Sua tarefa obrigatória:
Para CADA take listado:
1. Transcreva com fidelidade literal absoluta as palavras faladas em português pelo criador dentro desta janela temporal.
2. Se a tomada contiver apenas ruído, pigarro, tosse, estalo de boca ou respiração isolada sem fala, indique estritamente "[ruído]".

Retorne SEMPRE um JSON válido no seguinte formato:
{{
  "takes": [
    {{"take_index": 1, "text": "transcrição exata da fala"}},
    {{"take_index": 2, "text": "transcrição exata da fala"}}
  ]
}}
"""
            try:
                response = client.models.generate_content(
                    model="gemini-2.5-flash",
                    contents=[audio_part, prompt],
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        temperature=0.0,
                    )
                )
                data = json.loads(response.text)
                for item in data.get("takes", []):
                    t_idx = item.get("take_index")
                    t_txt = str(item.get("text", "")).strip()
                    if t_idx is not None:
                        transcription_map[int(t_idx)] = t_txt
            except Exception as e:
                logger.error(f"Erro ao transcrever lote de tomadas acústicas com Gemini: {e}")

        # 5. Filter out noise and discarded takes, build valid speech segments
        valid_segments = []
        for t in acoustic_takes:
            idx = t["take_index"]
            text = transcription_map.get(idx, "").strip()
            # Discard [ruído], empty or trivial non-words
            if not text or text.lower() == "[ruído]" or text.lower() == "[ruido]":
                continue
            if len(re.sub(r"[^\w\s]", "", text).strip()) < 3:
                continue

            valid_segments.append({
                "start_sec": t["start_sec"],
                "end_sec": t["end_sec"],
                "start_time": t["start_time"],
                "end_time": t["end_time"],
                "text": text,
                "pause_after_sec": t["pause_after_sec"]
            })

        # Recalculate pause_after_sec between surviving segments
        for i in range(len(valid_segments)):
            if i < len(valid_segments) - 1:
                gap = round(valid_segments[i + 1]["start_sec"] - valid_segments[i]["end_sec"], 2)
                valid_segments[i]["pause_after_sec"] = max(0.0, gap)
            else:
                valid_segments[i]["pause_after_sec"] = 0.0

        # 6. Save to database transactionally
        with self.db.get_connection() as conn:
            conn.execute("DELETE FROM video_speech_index WHERE file_id = ?", (file_id,))
            for new_idx, seg in enumerate(valid_segments, start=1):
                conn.execute(
                    """
                    INSERT INTO video_speech_index
                    (file_id, segment_index, start_sec, end_sec, start_time, end_time, text, pause_after_sec)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        file_id,
                        new_idx,
                        seg["start_sec"],
                        seg["end_sec"],
                        seg["start_time"],
                        seg["end_time"],
                        seg["text"],
                        seg["pause_after_sec"]
                    )
                )

        logger.info(f"Salvos {len(valid_segments)} segmentos acústicos reais para arquivo {file_id}")
        return self.get_speech_index(file_id)


speech_indexer = SpeechIndexer()
