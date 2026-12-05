import logging
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Callable, Dict, Optional, Set

from backend.app.database import DatabaseManager, db_manager as default_db_manager
from backend.app.icloud import is_icloud_path, evict_icloud_file
from backend.app.media import (
    MediaProcessor,
    SUPPORTED_IMAGE_EXTENSIONS,
    SUPPORTED_VIDEO_EXTENSIONS,
    UNSUPPORTED_RAW_EXTENSIONS,
    media_processor as default_media_processor,
)

logger = logging.getLogger(__name__)

ALL_CATALOG_EXTENSIONS = (
    SUPPORTED_IMAGE_EXTENSIONS
    | SUPPORTED_VIDEO_EXTENSIONS
    | UNSUPPORTED_RAW_EXTENSIONS
)

class FolderScanner:
    def __init__(
        self,
        db_manager: Optional[DatabaseManager] = None,
        media_processor: Optional[MediaProcessor] = None,
    ):
        self.db = db_manager or default_db_manager
        self.media = media_processor or default_media_processor
        self.cancel_requested = False
        self.current_status: Dict[str, Any] = {
            "is_running": False,
            "folder_id": None,
            "total_found": 0,
            "processed": 0,
            "current_file": None,
            "status": "idle",
            "error": None,
        }

    def cancel(self):
        self.cancel_requested = True

    def is_safe_path(self, folder_real_path: str, candidate_path: str) -> bool:
        """Verify that candidate_path resolves strictly within folder_real_path."""
        try:
            cand_real = os.path.realpath(candidate_path)
            # Use os.path.commonpath to detect traversal or symlinks escaping the folder
            common = os.path.commonpath([folder_real_path, cand_real])
            return common == folder_real_path
        except Exception:
            return False

    def scan_folder(
        self,
        folder_id: int,
        force_full: bool = False,
        progress_cb: Optional[Callable[[Dict[str, Any]], None]] = None,
    ) -> Dict[str, Any]:
        self.cancel_requested = False
        self.current_status = {
            "is_running": True,
            "folder_id": folder_id,
            "total_found": 0,
            "processed": 0,
            "current_file": None,
            "status": "running",
            "error": None,
        }

        # 1. Fetch folder info from DB
        with self.db.get_connection() as conn:
            row = conn.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()
            if not row:
                raise ValueError(f"Pasta com ID {folder_id} não encontrada.")
            if not row["is_active"]:
                raise ValueError(f"Pasta {row['folder_path']} está desativada.")

            folder_path = row["folder_path"]
            include_subfolders = bool(row["include_subfolders"])

        folder_real_path = os.path.realpath(folder_path)

        # 2. Safety check: folder must exist and be accessible
        if not os.path.isdir(folder_real_path) or not os.access(folder_real_path, os.R_OK):
            err_msg = f"Pasta inacessível ou sem permissão de leitura: {folder_path}"
            self.current_status["is_running"] = False
            self.current_status["status"] = "error"
            self.current_status["error"] = err_msg
            # HARD REQUIREMENT: Do NOT mark files as missing if folder is inaccessible!
            raise RuntimeError(err_msg)

        stats = {
            "total_scanned": 0,
            "indexed": 0,
            "skipped_unchanged": 0,
            "marked_missing": 0,
            "rejected_symlinks": 0,
            "errors": 0,
        }

        # 3. Discover candidates safely
        candidates = []
        if include_subfolders:
            for root, dirs, files in os.walk(folder_real_path, followlinks=False):
                # Filter out hidden directories like .git
                dirs[:] = [d for d in dirs if not d.startswith(".")]
                for f in files:
                    if f.startswith("."):
                        continue
                    full_p = os.path.join(root, f)
                    ext = Path(f).suffix.lower()
                    if ext in ALL_CATALOG_EXTENSIONS:
                        candidates.append(full_p)
        else:
            try:
                for entry in os.scandir(folder_real_path):
                    if entry.is_file() and not entry.name.startswith("."):
                        ext = Path(entry.name).suffix.lower()
                        if ext in ALL_CATALOG_EXTENSIONS:
                            candidates.append(entry.path)
            except Exception as e:
                self.current_status["is_running"] = False
                self.current_status["status"] = "error"
                raise RuntimeError(f"Erro ao listar pasta: {e}")

        stats["total_scanned"] = len(candidates)
        self.current_status["total_found"] = len(candidates)

        # 4. Fetch existing records for this folder
        existing_files = {}
        with self.db.get_connection() as conn:
            rows = conn.execute(
                "SELECT id, file_path, file_size, modified_at_disk, file_hash, status FROM files WHERE folder_id = ?",
                (folder_id,)
            ).fetchall()
            for r in rows:
                existing_files[r["file_path"]] = r

        seen_paths: Set[str] = set()

        # 5. Process candidates
        for idx, cand_path in enumerate(candidates):
            if self.cancel_requested:
                self.current_status["status"] = "cancelled"
                self.current_status["is_running"] = False
                return stats

            # Validate safe path (block symlinks pointing outside)
            if not self.is_safe_path(folder_real_path, cand_path):
                stats["rejected_symlinks"] += 1
                continue

            seen_paths.add(cand_path)
            self.current_status["processed"] = idx + 1
            self.current_status["current_file"] = os.path.basename(cand_path)
            if progress_cb:
                progress_cb(self.current_status)

            try:
                st = os.stat(cand_path)
                mtime_iso = datetime.fromtimestamp(st.st_mtime).isoformat()
                ctime_iso = datetime.fromtimestamp(st.st_ctime).isoformat()
                file_size = st.st_size

                existing = existing_files.get(cand_path)
                if (
                    not force_full
                    and existing
                    and existing["status"] == "available"
                    and existing["file_size"] == file_size
                    and existing["modified_at_disk"] == mtime_iso
                ):
                    stats["skipped_unchanged"] += 1
                    continue

                # Compute hash and process metadata & thumbnail
                file_hash = self.media.compute_sha256(cand_path)
                media_info = self.media.process_media(cand_path, file_hash)

                filename = os.path.basename(cand_path)
                extension = Path(cand_path).suffix.lower()

                with self.db.get_connection() as conn:
                    if existing:
                        conn.execute(
                            """
                            UPDATE files SET
                                filename = ?,
                                extension = ?,
                                mime_type = ?,
                                file_size = ?,
                                file_hash = ?,
                                created_at_disk = ?,
                                modified_at_disk = ?,
                                width = ?,
                                height = ?,
                                duration_seconds = ?,
                                thumbnail_path = ?,
                                status = ?,
                                error_message = ?,
                                scanned_at = CURRENT_TIMESTAMP
                            WHERE id = ?
                            """,
                            (
                                filename,
                                extension,
                                media_info["mime_type"],
                                file_size,
                                file_hash,
                                ctime_iso,
                                mtime_iso,
                                media_info["width"],
                                media_info["height"],
                                media_info["duration_seconds"],
                                media_info["thumbnail_path"],
                                media_info["status"],
                                media_info["error_message"],
                                existing["id"],
                            )
                        )
                    else:
                        conn.execute(
                            """
                            INSERT INTO files (
                                folder_id, file_path, filename, extension, mime_type,
                                file_size, file_hash, created_at_disk, modified_at_disk,
                                width, height, duration_seconds, thumbnail_path, status,
                                error_message, scanned_at
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                            """,
                            (
                                folder_id,
                                cand_path,
                                filename,
                                extension,
                                media_info["mime_type"],
                                file_size,
                                file_hash,
                                ctime_iso,
                                mtime_iso,
                                media_info["width"],
                                media_info["height"],
                                media_info["duration_seconds"],
                                media_info["thumbnail_path"],
                                media_info["status"],
                                media_info["error_message"],
                            )
                        )
                stats["indexed"] += 1

                # Se for arquivo do iCloud, libera o espaço do HD imediatamente
                if is_icloud_path(cand_path):
                    evict_icloud_file(cand_path)

            except Exception as e:
                stats["errors"] += 1
                logger.error(f"Erro ao processar arquivo {cand_path}: {e}")

        # 6. Detect missing files (ONLY because scan finished normally!)
        for path_in_db, rec in existing_files.items():
            if path_in_db not in seen_paths:
                if rec["status"] != "missing":
                    with self.db.get_connection() as conn:
                        conn.execute("UPDATE files SET status = 'missing' WHERE id = ?", (rec["id"],))
                    stats["marked_missing"] += 1

        # 7. Update folder last_scanned_at
        with self.db.get_connection() as conn:
            conn.execute("UPDATE folders SET last_scanned_at = CURRENT_TIMESTAMP WHERE id = ?", (folder_id,))

        self.current_status["is_running"] = False
        self.current_status["status"] = "finished"
        return stats

default_scanner = FolderScanner()
