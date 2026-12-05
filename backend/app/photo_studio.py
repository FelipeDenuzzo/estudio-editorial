import os
import re
import logging
import subprocess
from pathlib import Path
from typing import Dict, Any, Optional

from backend.app.config import BASE_DATA_DIR
from backend.app.database import db_manager, DatabaseManager
from backend.app.icloud import is_icloud_path, ensure_icloud_downloaded
from backend.app.cutter import FFMPEG_PATH, sanitize_filename, ensure_cuts_dir
from backend.app.ai_curator import ai_curator

logger = logging.getLogger("acervo.photo_studio")

class PhotoStudio:
    def __init__(self, db: Optional[DatabaseManager] = None):
        self.db = db or db_manager

    def create_photo_reels_clip(
        self,
        file_id: int,
        duration_sec: int = 6,
        zoom_ratio: float = 1.08,
        clip_title: Optional[str] = "reels_foto"
    ) -> Dict[str, Any]:
        """
        Generates a 9:16 vertical video clip (1080x1920) from a still photo with 3 distinct
        cinematic framing cuts (wide establishing, high-res close-up detail, and medium composition),
        and generates social media post caption options following the DNZZ Manifesto.
        """
        with self.db.get_connection() as conn:
            file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not file_rec:
                raise ValueError(f"Arquivo de foto {file_id} não encontrado.")

        ext = file_rec["extension"].lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp", ".heic"):
            raise ValueError(f"Formato {ext} não é suportado pelo Estúdio de Fotos.")

        file_path = file_rec["file_path"]
        if is_icloud_path(file_path):
            ensure_icloud_downloaded(file_path)

        cuts_dir = ensure_cuts_dir()
        stem = Path(file_path).stem
        origin_cuts_dir = cuts_dir / f"{file_id}_{sanitize_filename(stem)}"
        origin_cuts_dir.mkdir(parents=True, exist_ok=True)

        safe_title = sanitize_filename(clip_title or "reels_foto")
        output_mp4 = origin_cuts_dir / f"{stem}_{file_id}_{safe_title}_9x16_{duration_sec}s.mp4"

        # 3 distinct framing takes:
        # Take 1: Plano Geral (9:16 vertical full framing)
        # Take 2: Close-up / Detalhe (1.6x zoom crop)
        # Take 3: Plano Médio / Enquadramento alternativo (1.25x crop)
        take_dur = round(duration_sec / 3.0, 2)
        if take_dur < 1.5:
            take_dur = 2.0
        total_duration = round(take_dur * 3.0, 1)

        filter_complex = (
            "[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1[v0];"
            "[1:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,crop=w=iw/1.6:h=ih/1.6:x=(iw-iw/1.6)/2:y=(ih-ih/1.6)/2,scale=1080:1920,setsar=1[v1];"
            "[2:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,crop=w=iw/1.25:h=ih/1.25:x=(iw-iw/1.25)/2:y=(ih-ih/1.25)*0.25,scale=1080:1920,setsar=1[v2];"
            "[v0][v1][v2]concat=n=3:v=1:a=0[vout]"
        )

        cmd = [
            FFMPEG_PATH, "-y",
            "-loop", "1", "-t", str(take_dur), "-i", file_path,
            "-loop", "1", "-t", str(take_dur), "-i", file_path,
            "-loop", "1", "-t", str(take_dur), "-i", file_path,
            "-filter_complex", filter_complex,
            "-map", "[vout]",
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "18",
            "-pix_fmt", "yuv420p",
            str(output_mp4)
        ]

        logger.info(f"Criando clipe de foto com 3 cortes 9:16: {' '.join(cmd)}")
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Erro ao gerar clipe de foto com FFmpeg: {res.stderr[-400:]}")

        # Geração ou recuperação de legendas pelo Manifesto DNZZ via Gemini
        titulo_editorial = ""
        resumo_conteudo = ""
        analise_estetica = ""
        opcoes_legendas = []

        try:
            ai_res = ai_curator.analyze_file(file_id)
            if ai_res:
                titulo_editorial = ai_res.get("titulo_editorial", "")
                resumo_conteudo = ai_res.get("resumo_conteudo", "")
                analise_estetica = ai_res.get("analise_estetica", "")
                opcoes_legendas = ai_res.get("opcoes_legendas", [])
        except Exception as e:
            logger.warning(f"Não foi possível gerar análise de IA para o clipe de foto {file_id}: {e}")

        derived_mat_id = None
        try:
            from backend.app.lineage import record_derived_material
            derived_mat_id = record_derived_material(
                file_id=file_id,
                material_type="clipe_foto",
                title=titulo_editorial or f"Clipe Dinâmico 9:16 ({stem})",
                video_path=str(output_mp4),
                video_filename=output_mp4.name,
                duration_seconds=total_duration,
                caption_copy="\n\n".join([f"{o.get('gancho', '')}\n{o.get('texto', '')}" for o in opcoes_legendas]) if opcoes_legendas else "",
                theme_title=titulo_editorial,
                metadata={"format": "photo_reels_3cuts"}
            )
        except Exception as e:
            logger.warning(f"Erro ao registrar linhagem de clipe de foto para file {file_id}: {e}")

        return {
            "status": "success",
            "mode": "video_clip",
            "video_path": str(output_mp4),
            "video_filename": output_mp4.name,
            "duration_sec": total_duration,
            "width": 1080,
            "height": 1920,
            "format": "9:16 vertical (Reels com 3 cortes cinematográficos)",
            "cuts_description": "Sequência de 3 enquadramentos: Plano Geral, Close-up de Detalhe e Plano Médio.",
            "image_preview_url": f"/api/files/{file_id}/preview",
            "titulo_editorial": titulo_editorial,
            "resumo_conteudo": resumo_conteudo,
            "analise_estetica": analise_estetica,
            "opcoes_legendas": opcoes_legendas,
            "material_id": derived_mat_id,
            "message": "Clipe vertical 9:16 com cortes cinematográficos e opções de legendas DNZZ gerados com sucesso."
        }

    def create_photo_only_editorial(
        self,
        file_id: int,
        force_reanalyze: bool = False,
    ) -> Dict[str, Any]:
        """
        Prepara a foto original sem gerar vídeo (pula o FFmpeg) e gera/recupera
        a análise estética e 3 opções de legendas DNZZ para publicação direta da foto.
        """
        from backend.app.models import AIAnalysisRequest

        with self.db.get_connection() as conn:
            file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not file_rec:
                raise ValueError(f"Arquivo de foto {file_id} não encontrado.")

        ext = file_rec["extension"].lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp", ".heic"):
            raise ValueError(f"Formato {ext} não é suportado pelo Estúdio de Fotos.")

        file_path = file_rec["file_path"]
        if is_icloud_path(file_path):
            ensure_icloud_downloaded(file_path)

        stem = Path(file_path).stem
        titulo_editorial = ""
        resumo_conteudo = ""
        analise_estetica = ""
        opcoes_legendas = []

        req = AIAnalysisRequest(force_reanalyze=True) if force_reanalyze else None
        ai_res = ai_curator.analyze_file(file_id, req=req)
        if ai_res:
            titulo_editorial = ai_res.get("titulo_editorial", "")
            resumo_conteudo = ai_res.get("resumo_conteudo", "")
            analise_estetica = ai_res.get("analise_estetica", "")
            opcoes_legendas = ai_res.get("opcoes_legendas", [])

        derived_mat_id = None
        try:
            from backend.app.lineage import record_derived_material
            derived_mat_id = record_derived_material(
                file_id=file_id,
                material_type="foto_editorial",
                title=titulo_editorial or f"Foto Editorial ({stem})",
                video_path=None,
                video_filename=None,
                duration_seconds=None,
                caption_copy="\n\n".join(
                    [f"{o.get('gancho', '')}\n{o.get('texto', '')}" for o in opcoes_legendas]
                ) if opcoes_legendas else "",
                theme_title=titulo_editorial,
                metadata={"format": "photo_only_editorial"}
            )
        except Exception as e:
            logger.warning(f"Erro ao registrar linhagem somente foto para file {file_id}: {e}")

        return {
            "status": "success",
            "mode": "photo_only",
            "video_path": None,
            "video_filename": None,
            "duration_sec": None,
            "width": None,
            "height": None,
            "format": "Somente Foto Original (Sem Vídeo)",
            "cuts_description": "Foto original preservada do jeito que está, sem geração de vídeo.",
            "image_preview_url": f"/api/files/{file_id}/preview",
            "titulo_editorial": titulo_editorial,
            "resumo_conteudo": resumo_conteudo,
            "analise_estetica": analise_estetica,
            "opcoes_legendas": opcoes_legendas,
            "material_id": derived_mat_id,
            "message": "Foto editorial preparada e legendas DNZZ geradas com sucesso (somente foto, sem vídeo)."
        }

    def generate_photo_caption_with_bias(
        self,
        file_id: int,
        bias: str = "inspirar",
        custom_instructions: Optional[str] = None,
        provider: str = "gemini",
    ) -> Dict[str, Any]:
        """
        Gera descrição reflexiva para uma foto autoral do acervo com viés explícito:
        - 'inspirar': contemplação pura, instigando reflexão sem CTA comercial
        - 'agendar_tarot': reflexão simbólica conectando ao Tarô Terapêutico e convite sereno para sessão
        """
        import io
        from PIL import Image
        from google.genai import types
        from backend.app.style_memory import style_memory

        clean_bias = (bias or "inspirar").strip().lower()
        if clean_bias not in ("inspirar", "agendar_tarot"):
            raise ValueError("Viés inválido. Use 'inspirar' ou 'agendar_tarot'.")

        with self.db.get_connection() as conn:
            file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not file_rec:
                raise ValueError(f"Arquivo de foto {file_id} não encontrado.")

        ext = file_rec["extension"].lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp", ".heic"):
            raise ValueError(f"Formato {ext} não é suportado para descrição de foto.")

        file_path = file_rec["file_path"]
        if is_icloud_path(file_path):
            ensure_icloud_downloaded(file_path)

        thumb_name = f"{file_rec['file_hash']}.jpg" if file_rec["file_hash"] else None
        from backend.app.config import THUMBNAILS_DIR
        thumb_path = THUMBNAILS_DIR / thumb_name if thumb_name else None
        src = str(thumb_path) if (thumb_path and thumb_path.exists()) else file_path

        with Image.open(src) as img:
            img = img.convert("RGB")
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=85)
            img_bytes = buf.getvalue()

        from backend.app.dnzz_manifesto import DNZZ_BIOGRAFIA_VOZ, DNZZ_DIRETRIZES_TEXTOS

        style_block = style_memory.build_style_injection("descricao")
        bias_instruction = (
            "VIÉS ESCOLHIDO: INSPIRAR (Contemplação Real). "
            "PROIBIDO qualquer convite comercial ou venda."
            if clean_bias == "inspirar"
            else "VIÉS ESCOLHIDO: AGENDAR SESSÃO DE TARÔ TERAPÊUTICO. "
            "No Step 4 (fechamento), conecte a reflexão de forma orgânica a um convite sereno e desarmado "
            "para uma leitura individual de Tarô Terapêutico (link na bio / direct @dnzz.essence). Sem agressividade de vendas."
        )

        prompt = f"""Você é o Redator Editorial da marca autoral DNZZ (Felipe Denuzzo).
Use a fotografia anexada APENAS como gatilho visual/metáfora para escrever uma legenda humana e real seguindo a mecânica dos 4 Steps.

VOZ E DIRETRIZES DNZZ:
{DNZZ_BIOGRAFIA_VOZ}
{DNZZ_DIRETRIZES_TEXTOS}

{bias_instruction}

INSTRUÇÕES EXTRAS DO AUTOR:
{custom_instructions or 'Nenhuma instrução extra.'}

{f'REGRAS DE ESTILO APRENDIDAS:{chr(10)}{style_block}' if style_block else ''}

ESTRUTURA OBRIGATÓRIA NOS 4 STEPS (versão curta de legenda, 4 parágrafos enxutos, 80 a 120 palavras no total):
- Step 1 (Storytelling / Cena Real): Abra nas 1-2 primeiras linhas com uma cena cotidiana, sensação física ou conflito humano real que prenda a atenção — usando a atmosfera da imagem apenas como metáfora implícita.
- Step 2 (Erro ou Dor a Evitar): Nomeie o padrão silencioso ou tentativa de controle que a pessoa repete sem perceber.
- Step 3 (Método / Virada Simples): Traga um deslocamento prático de olhar ou uma pergunta direta (sem teoria nem sermão).
- Step 4 (Resultado Obtido / Fechamento): Mostre a clareza ou alívio que nasce desse novo olhar e finalize com '@dnzz.essence'.

PROIBIÇÕES ESTRITAS (ANTI-ARTIFICIALIDADE):
- PROIBIDO descrever a fotografia ou fazer metalinguagem fotográfica (nunca escreva "na fotografia", "nesta foto", "a luz difusa", "o enquadramento", "a fumaça simboliza", "o invisível ganha forma").
- PROIBIDO clichês genéricos de IA ("no silêncio que ecoa", "dança de cores", "sopro da vida", "jornada interior").
- Escreva como gente de verdade falando com outra pessoa, com simplicidade, profundidade e ritmo natural.
- Inclua 3 a 5 hashtags temáticas + '#dnzz'.

Retorne ESTRITAMENTE JSON:
{{
  "titulo": "Título curto para organizar este post",
  "analise_estetica": "Breve leitura da metáfora visual extraída da foto",
  "texto_legenda": "Descrição completa nos 4 Steps pronta para publicar (terminando com @dnzz.essence)",
  "hashtags": ["#dnzz", "#Autoconhecimento", "#Reflexao"]
}}"""

        client = ai_curator._get_client()
        img_part = types.Part.from_bytes(data=img_bytes, mime_type="image/jpeg")
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[img_part, prompt],
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.35,
            ),
        )
        import json
        raw_txt = (response.text or "").strip()
        if raw_txt.startswith("```"):
            raw_txt = raw_txt.strip("`").replace("json\n", "", 1).strip()
        data = json.loads(raw_txt)
        data["status"] = "success"
        data["file_id"] = file_id
        data["bias"] = clean_bias
        data["image_preview_url"] = f"/api/files/{file_id}/preview"
        return data

photo_studio = PhotoStudio()

