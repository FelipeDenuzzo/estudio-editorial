import json
import logging
import os
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from backend.app.cutter import DEFAULT_CUTS_DIR
from backend.app.database import db_manager

logger = logging.getLogger("acervo.lineage")


def record_derived_material(
    file_id: int,
    material_type: str = "corte_video",
    title: Optional[str] = None,
    video_path: Optional[str] = None,
    video_filename: Optional[str] = None,
    srt_path: Optional[str] = None,
    thumbnail_path: Optional[str] = None,
    duration_seconds: Optional[float] = None,
    caption_copy: Optional[str] = None,
    theme_title: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> int:
    """Registra um material derivado associado a um arquivo bruto."""
    meta_json = json.dumps(metadata or {}, ensure_ascii=False)
    with db_manager.get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO derived_materials (
                file_id, material_type, title, video_path, video_filename,
                srt_path, thumbnail_path, duration_seconds, caption_copy,
                theme_title, metadata_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            """,
            (
                file_id,
                material_type,
                title,
                video_path,
                video_filename,
                srt_path,
                thumbnail_path,
                duration_seconds,
                caption_copy,
                theme_title,
                meta_json,
            ),
        )
        return cursor.lastrowid


def get_derived_materials_for_file(file_id: int) -> List[Dict[str, Any]]:
    """Retorna todos os materiais derivados gerados a partir deste arquivo bruto."""
    with db_manager.get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, file_id, material_type, title, video_path, video_filename,
                   srt_path, thumbnail_path, duration_seconds, caption_copy,
                   theme_title, metadata_json, created_at, notion_page_id, notion_url
            FROM derived_materials
            WHERE file_id = ?
            ORDER BY created_at DESC, id DESC
            """,
            (file_id,),
        ).fetchall()

    results = []
    for r in rows:
        meta = {}
        if r["metadata_json"]:
            try:
                meta = json.loads(r["metadata_json"])
            except Exception:
                pass

        results.append(
            {
                "id": r["id"],
                "file_id": r["file_id"],
                "material_type": r["material_type"],
                "title": r["title"] or r["video_filename"] or f"Material #{r['id']}",
                "video_path": r["video_path"],
                "video_filename": r["video_filename"],
                "srt_path": r["srt_path"],
                "has_srt": bool(r["srt_path"] and os.path.exists(r["srt_path"])),
                "thumbnail_path": r["thumbnail_path"],
                "duration_seconds": r["duration_seconds"],
                "caption_copy": r["caption_copy"],
                "theme_title": r["theme_title"],
                "notion_page_id": r["notion_page_id"] if "notion_page_id" in r.keys() else None,
                "notion_url": r["notion_url"] if "notion_url" in r.keys() else None,
                "metadata": meta,
                "created_at": r["created_at"],
            }
        )
    return results


def get_derived_counts_map() -> Dict[int, int]:
    """Retorna um dicionário {file_id: count_de_materiais} para todos os arquivos."""
    with db_manager.get_connection() as conn:
        rows = conn.execute(
            """
            SELECT file_id, COUNT(*) as cnt
            FROM derived_materials
            GROUP BY file_id
            """
        ).fetchall()
    return {r["file_id"]: r["cnt"] for r in rows}


def format_title_from_filename(filename: str) -> str:
    """Transforma um nome de arquivo de corte em um título legível."""
    stem = Path(filename).stem
    # Remove prefixos como IMG_0606_ ou arte_
    clean = re.sub(r"^(?:IMG|img|arte|video|clip)[_-]?[a-zA-Z0-9]+[_-]", "", stem, count=1)
    # Remove sufixos como _segX_a_segY, _01m00s_a_02m00s ou _9x16
    clean = re.sub(r"[_-]seg\d+.*$", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"[_-]\d+m\d+s.*$", "", clean, flags=re.IGNORECASE)
    clean = re.sub(r"[_-]9x16.*$", "", clean, flags=re.IGNORECASE)
    clean = clean.replace("_", " ").strip()
    if clean:
        return clean.capitalize()
    return stem


def sync_existing_cuts_to_db() -> int:
    """
    Escaneia a pasta de cortes (~/.acervo-editorial/cortes) e cadastra
    retroativamente na tabela derived_materials os vídeos já gerados.
    """
    cuts_dir = Path(DEFAULT_CUTS_DIR)
    if not cuts_dir.exists():
        return 0

    # Carrega todos os arquivos do banco de dados para mapeamento
    with db_manager.get_connection() as conn:
        db_files = conn.execute("SELECT id, filename, file_path FROM files").fetchall()

    # Mapeamentos para busca rápida: por stem e por nome completo em minúsculas
    stem_to_id: Dict[str, int] = {}
    normalized_to_id: Dict[str, int] = {}
    for f in db_files:
        p = Path(f["filename"])
        stem_lower = p.stem.lower()
        full_lower = f["filename"].lower()
        stem_to_id[stem_lower] = f["id"]
        # Remove caracteres especiais para match tolerante
        clean_stem = re.sub(r"[^a-z0-9]", "", stem_lower)
        normalized_to_id[clean_stem] = f["id"]

    # Carrega cortes já registrados para não duplicar
    with db_manager.get_connection() as conn:
        existing_rows = conn.execute("SELECT video_filename, video_path FROM derived_materials").fetchall()
    registered_filenames = {r["video_filename"] for r in existing_rows if r["video_filename"]}
    registered_paths = {r["video_path"] for r in existing_rows if r["video_path"]}

    synced_count = 0

    # Varre as pastas de cortes
    for root, _, files in os.walk(cuts_dir):
        root_path = Path(root)
        if root_path == cuts_dir:
            continue

        folder_name = root_path.name
        folder_clean = re.sub(r"[^a-z0-9]", "", folder_name.lower())

        target_file_id = stem_to_id.get(folder_name.lower()) or normalized_to_id.get(folder_clean)
        if not target_file_id:
            # Tenta buscar no banco se algum arquivo contém o nome da pasta
            for stem_l, fid in stem_to_id.items():
                if folder_clean in stem_l or stem_l in folder_clean:
                    target_file_id = fid
                    break

        if not target_file_id:
            continue

        # Processa os vídeos na pasta
        for filename in files:
            if not filename.lower().endswith(".mp4"):
                continue

            full_video_path = str(root_path / filename)
            if filename in registered_filenames or full_video_path in registered_paths:
                continue

            # Verifica se tem .srt correspondente
            srt_candidate = root_path / f"{Path(filename).stem}.srt"
            srt_path = str(srt_candidate) if srt_candidate.exists() else None

            # Extrai título humanizado
            title = format_title_from_filename(filename)

            # Extrai timestamp da modificação do arquivo no disco
            try:
                mtime = os.path.getmtime(full_video_path)
                created_at = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")
            except Exception:
                created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

            with db_manager.get_connection() as conn:
                conn.execute(
                    """
                    INSERT INTO derived_materials (
                        file_id, material_type, title, video_path, video_filename,
                        srt_path, thumbnail_path, duration_seconds, caption_copy,
                        theme_title, metadata_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        target_file_id,
                        "corte_video",
                        title,
                        full_video_path,
                        filename,
                        srt_path,
                        None,
                        None,
                        "",
                        title,
                        json.dumps({"synced_from_disk": True}, ensure_ascii=False),
                        created_at,
                    ),
                )
            registered_filenames.add(filename)
            registered_paths.add(full_video_path)
            synced_count += 1

    if synced_count > 0:
        logger.info(f"Sincronizados {synced_count} cortes existentes para a tabela derived_materials.")
    return synced_count
