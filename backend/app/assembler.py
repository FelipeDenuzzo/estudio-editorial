import os
import re
import math
import shutil
import logging
import subprocess
from pathlib import Path
from typing import List, Dict, Any, Optional

from backend.app.config import BASE_DATA_DIR
from backend.app.database import db_manager, DatabaseManager
from backend.app.icloud import is_icloud_path, ensure_icloud_downloaded
from backend.app.cutter import FFMPEG_PATH, sanitize_filename, ensure_cuts_dir

logger = logging.getLogger("acervo.assembler")

def format_srt_timestamp(seconds: float) -> str:
    """Formats float seconds into SRT timestamp HH:MM:SS,mmm"""
    if seconds < 0:
        seconds = 0.0
    total_ms = int(round(seconds * 1000))
    hours = total_ms // 3600000
    remainder = total_ms % 3600000
    minutes = remainder // 60000
    remainder = remainder % 60000
    secs = remainder // 1000
    millis = remainder % 1000
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{millis:03d}"

class VideoAssembler:
    def __init__(self, db: Optional[DatabaseManager] = None):
        self.db = db or db_manager

    def assemble_segments(
        self,
        file_id: int,
        segment_indices: List[int],
        clip_title: Optional[str] = "corte_montado",
        caption_copy: Optional[str] = "",
        include_subtitles: bool = True,
        cut_padding_sec: float = 0.28
    ) -> Dict[str, Any]:
        """
        Assembles selected speech segments into a seamless MP4 cut and synchronized SRT.
        Applies configurable trailing breath padding (cut_padding_sec) to preserve natural comma cadence.
        Merges adjacent segments within breath window to avoid cutting human exhalations.
        Applies 5ms audio fades at boundaries to eliminate clicks and pops.
        """
        if not segment_indices:
            raise ValueError("Nenhum segmento selecionado para montagem.")

        pad_end = float(cut_padding_sec) if cut_padding_sec is not None else 0.28
        pad_end = max(0.05, min(1.0, pad_end))
        lead_in = 0.08  # 80ms de ataque inicial suave para preservar consoantes plosivas (P, T, V, etc.)

        # Remove duplicates while preserving order
        ordered_indices = []
        for idx in segment_indices:
            if idx not in ordered_indices:
                ordered_indices.append(idx)

        with self.db.get_connection() as conn:
            file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not file_rec:
                raise ValueError(f"Arquivo {file_id} não encontrado.")

            # Fetch all segments for file to understand natural speech boundaries in original audio
            all_file_segments = conn.execute(
                "SELECT segment_index, start_sec, end_sec, start_time, end_time, text FROM video_speech_index WHERE file_id = ? ORDER BY start_sec ASC",
                (file_id,)
            ).fetchall()
            all_seg_map = {r["segment_index"]: dict(r) for r in all_file_segments}
            
            # Build boundary lookup: when does the next speech block in the original video begin?
            all_sorted_indices = [r["segment_index"] for r in all_file_segments]
            next_voice_start_map = {}
            for i, idx in enumerate(all_sorted_indices):
                if i + 1 < len(all_sorted_indices):
                    next_idx = all_sorted_indices[i + 1]
                    next_voice_start_map[idx] = all_seg_map[next_idx]["start_sec"]

            # Fetch target segments
            placeholders = ",".join("?" for _ in ordered_indices)
            query = f"""
                SELECT segment_index, start_sec, end_sec, start_time, end_time, text
                FROM video_speech_index
                WHERE file_id = ? AND segment_index IN ({placeholders})
            """
            rows = conn.execute(query, [file_id] + ordered_indices).fetchall()

        if not rows:
            raise ValueError(f"Segmentos não encontrados no índice de fala para o arquivo {file_id}.")

        seg_map = {r["segment_index"]: dict(r) for r in rows}
        selected_segments = [seg_map[idx] for idx in ordered_indices if idx in seg_map]

        if not selected_segments:
            raise ValueError("Nenhum segmento válido encontrado para os índices informados.")

        # Sort chronologically for video narrative
        selected_segments.sort(key=lambda s: s["segment_index"])

        video_path = file_rec["file_path"]
        if is_icloud_path(video_path):
            ensure_icloud_downloaded(video_path)

        # Merge adjacent segments within natural comma breath window
        merged_chunks: List[Dict[str, Any]] = []
        for seg in selected_segments:
            s_idx = seg["segment_index"]
            seg_start = max(0.0, round(seg["start_sec"] - lead_in, 3))
            
            desired_end = round(seg["end_sec"] + pad_end, 3)
            if s_idx in next_voice_start_map:
                next_start = next_voice_start_map[s_idx]
                # If there is another voice right after, leave at least 40ms before it so we don't bleed into next word
                safe_limit = max(round(seg["end_sec"] + 0.05, 3), round(next_start - 0.04, 3))
                seg_end = min(desired_end, safe_limit)
            else:
                seg_end = desired_end

            if not merged_chunks:
                merged_chunks.append({
                    "start_sec": seg_start,
                    "end_sec": seg_end,
                    "segments": [seg]
                })
            else:
                last_chunk = merged_chunks[-1]
                prev_raw_end = last_chunk["segments"][-1]["end_sec"]
                cur_raw_start = seg["start_sec"]
                raw_gap = cur_raw_start - prev_raw_end

                # If gap is within a natural comma breath, keeping it continuous preserves the breath/comma
                merge_window = max(0.40, pad_end + 0.15)
                if raw_gap <= merge_window and cur_raw_start >= last_chunk["segments"][-1]["start_sec"]:
                    # Merge into last chunk: extends chunk end to include this segment and its trailing breath
                    last_chunk["end_sec"] = max(last_chunk["end_sec"], seg_end)
                    last_chunk["segments"].append(seg)
                else:
                    merged_chunks.append({
                        "start_sec": seg_start,
                        "end_sec": seg_end,
                        "segments": [seg]
                    })

        cuts_dir = ensure_cuts_dir()
        stem = Path(video_path).stem
        
        # O arquivo criado deve ir para uma pasta com o nome do tema
        raw_clip_title = clip_title or "corte_montado"
        if raw_clip_title and raw_clip_title not in ("corte_montado", "corte"):
            clean_theme_folder = re.sub(r'[\/\\:\*\?\"<>\|]', ' - ', raw_clip_title)
            clean_theme_folder = re.sub(r'\s+', ' ', clean_theme_folder).strip(' -_') or sanitize_filename(stem)
        else:
            clean_theme_folder = sanitize_filename(stem)

        origin_cuts_dir = cuts_dir / clean_theme_folder
        origin_cuts_dir.mkdir(parents=True, exist_ok=True)

        first_seg_idx = selected_segments[0]["segment_index"]
        last_seg_idx = selected_segments[-1]["segment_index"]

        # Se o tema tiver nome próprio, usa o nome do tema para os arquivos principais
        if clean_theme_folder != sanitize_filename(stem):
            base_name = clean_theme_folder
        else:
            safe_title = sanitize_filename(clip_title or "corte_montado")
            base_name = f"{stem}_{safe_title}_seg{first_seg_idx}_a_seg{last_seg_idx}"

        output_mp4 = origin_cuts_dir / f"{base_name}.mp4"
        output_srt = origin_cuts_dir / f"{base_name}.srt"
        output_txt = origin_cuts_dir / f"{base_name} - Legenda e Copy.txt"

        # Build FFmpeg command with input seeks and concat filter
        # e.g.: ffmpeg -y -ss S1 -to E1 -i input -ss S2 -to E2 -i input ...
        cmd = [FFMPEG_PATH, "-y"]
        filter_parts = []
        concat_inputs = []

        for i, chunk in enumerate(merged_chunks):
            start = round(chunk["start_sec"], 3)
            end = round(chunk["end_sec"], 3)
            dur = round(end - start, 3)
            if dur <= 0.05:
                dur = 0.1
                end = start + dur

            chunk["actual_duration"] = dur

            cmd.extend([
                "-ss", str(start),
                "-t", str(dur),
                "-i", video_path
            ])

            fade_out_start = max(0.001, dur - 0.008)
            # Audio fade in 5ms, fade out 8ms
            filter_parts.append(
                f"[{i}:a]afade=t=in:ss=0:d=0.005,afade=t=out:st={fade_out_start:.3f}:d=0.008[a{i}]"
            )
            concat_inputs.append(f"[{i}:v][a{i}]")

        n_chunks = len(merged_chunks)
        filter_complex_str = "; ".join(filter_parts) + f"; {''.join(concat_inputs)}concat=n={n_chunks}:v=1:a=1[v][a]"

        cmd.extend([
            "-filter_complex", filter_complex_str,
            "-map", "[v]",
            "-map", "[a]",
            "-c:v", "h264_videotoolbox",
            "-b:v", "14M",
            "-c:a", "aac",
            "-b:a", "192k",
            str(output_mp4)
        ])

        logger.info(f"Executando montagem FFmpeg: {' '.join(cmd)}")
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            logger.error(f"Erro FFmpeg concat: {res.stderr}")
            raise RuntimeError(f"Erro ao montar vídeo com FFmpeg: {res.stderr[-400:]}")

        # Compute total duration and relative timestamps for SRT
        total_duration = 0.0
        srt_entries = []
        entry_idx = 1

        for chunk in merged_chunks:
            chunk_timeline_start = total_duration
            for seg in chunk["segments"]:
                # Relative offset of this segment inside the chunk
                rel_start = max(0.0, seg["start_sec"] - chunk["start_sec"])
                rel_end = min(chunk["actual_duration"], seg["end_sec"] - chunk["start_sec"])
                
                srt_start_sec = chunk_timeline_start + rel_start
                srt_end_sec = chunk_timeline_start + rel_end

                # Ensure minimum readability duration (at least 0.8s)
                if srt_end_sec - srt_start_sec < 0.8:
                    srt_end_sec = srt_start_sec + 0.8

                st_fmt = format_srt_timestamp(srt_start_sec)
                et_fmt = format_srt_timestamp(srt_end_sec)
                text = seg["text"].strip()

                srt_entries.append(f"{entry_idx}\n{st_fmt} --> {et_fmt}\n{text}\n")
                entry_idx += 1

            total_duration += chunk["actual_duration"]

        srt_path_str = None
        if include_subtitles and srt_entries:
            with open(output_srt, "w", encoding="utf-8") as srt_file:
                srt_file.write("\n".join(srt_entries) + "\n")
            srt_path_str = str(output_srt)

        # Salva o arquivo de Legenda e Copy (.txt) na mesma pasta do vídeo e srt
        if caption_copy:
            try:
                output_txt.write_text(caption_copy.strip() + "\n", encoding="utf-8")
            except Exception as e_txt:
                logger.warning(f"Erro ao salvar arquivo de copy txt: {e_txt}")

        # Registra linhagem no banco de dados
        mat_id = None
        editorial_name = clean_theme_folder if clean_theme_folder != sanitize_filename(stem) else base_name
        try:
            from backend.app.lineage import record_derived_material
            from backend.app.notion_publisher import clean_editorial_title
            editorial_name = clean_editorial_title(clip_title or base_name)
            mat_id = record_derived_material(
                file_id=file_id,
                material_type="corte_video",
                title=editorial_name,
                video_path=str(output_mp4),
                video_filename=output_mp4.name,
                srt_path=srt_path_str,
                duration_seconds=round(total_duration, 1),
                caption_copy=caption_copy or "",
                theme_title=editorial_name,
                metadata={"segment_count": len(selected_segments)},
            )
        except Exception as e:
            logger.warning(f"Erro ao registrar linhagem do corte para file {file_id}: {e}")

        # Auto-sync para o Google Drive na pasta de Conteúdo final
        gdrive_synced = False
        gdrive_folder = None
        try:
            from backend.app.notion_publisher import copy_files_to_gdrive, get_notion_config
            cfg = get_notion_config()
            if cfg.get("auto_sync_gdrive", True):
                gdrive_res = copy_files_to_gdrive(
                    video_path=str(output_mp4),
                    srt_path=srt_path_str,
                    cover_path=None,
                    cut_title=editorial_name,
                    caption_text=caption_copy or ""
                )
                if gdrive_res.get("synced"):
                    gdrive_synced = True
                    gdrive_folder = gdrive_res.get("folder_path")
                    logger.info(f"Auto-sincronizado corte para Google Drive: {gdrive_folder}")
        except Exception as e_gd:
            logger.warning(f"Aviso: auto-sync no Google Drive durante a montagem falhou: {e_gd}")

        return {
            "status": "success",
            "material_id": mat_id,
            "video_path": str(output_mp4),
            "video_filename": output_mp4.name,
            "srt_path": srt_path_str,
            "srt_filename": output_srt.name if srt_path_str else None,
            "duration_sec": round(total_duration, 1),
            "caption_copy": caption_copy or "",
            "segment_count": len(selected_segments),
            "folder_path": str(origin_cuts_dir),
            "gdrive_synced": gdrive_synced,
            "gdrive_folder": gdrive_folder,
        }

video_assembler = VideoAssembler()
