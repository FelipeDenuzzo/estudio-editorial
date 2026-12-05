import asyncio
import logging
import os
import subprocess
from pathlib import Path
from typing import Optional
from fastapi import BackgroundTasks, FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles

logger = logging.getLogger("acervo.main")

from backend.app.config import (
    BASE_DATA_DIR,
    DEFAULT_DB_PATH,
    THUMBNAILS_DIR,
    PREVIEWS_DIR,
    BACKUPS_DIR,
    ensure_data_directories,
)
from backend.app.database import DatabaseManager, db_manager as default_db
from backend.app.media import (
    MediaProcessor,
    SUPPORTED_IMAGE_EXTENSIONS,
    SUPPORTED_VIDEO_EXTENSIONS,
    media_processor as default_media,
)
from backend.app.models import (
    BackupResponse,
    CutRequest,
    FileDetail,
    FileItem,
    FolderCreate,
    FolderResponse,
    FolderUpdate,
    OpenFolderRequest,
    ScanRequest,
    AIAnalysisRequest,
    SpeechIndexResponse,
    ThematicAnalysisResponse,
    AssembleCutRequest,
    AssembleCutResponse,
    AssembleBatchRequest,
    AssembleBatchResponse,
    PhotoClipRequest,
    PhotoClipResponse,
    SaveCoverRequest,
    SpellcheckRequest,
    ExportCarouselFolderRequest,
    SaveCoverResponse,
    GenerateCoverArtRequest,
    GenerateCoverArtResponse,
    SuggestCoverPromptRequest,
    SuggestCoverPromptResponse,
    NotionConfigRequest,
    NotionTestRequest,
    NotionConfigResponse,
    PublishNotionRequest,
    PublishPhotoStudioRequest,
    PublishNotionResponse,
    AIConfigRequest,
    FetchPautasRequest,
    GenerateScriptRequest,
    SaveScriptNotionRequest,
    ResetEditorialRequest,
    QuoteStatusUpdate,
    IndexRunRequest,
    StudioGenerateRequest,
    StudioAnalyzeObjectivesRequest,
    StudioAuditStepsRequest,
    BDLivrosPromptRequest,
    BDLivrosUsoRequest,
    BDLivrosRankearRequest,
    StudioPhotoCaptionRequest,
    StudioSaveNotionRequest,
    ComposeCoverPromptRequest,
    UsageLogCreateRequest,
    ExportStaticVideoRequest,
    ExportAnimatedVideoRequest,
    QuoteGenerateCaptionRequest,
    QuotePublishNotionRequest,
    StyleLearnRequest,
    StyleLearningUpdateRequest,
)
from backend.app.style_memory import style_memory
from backend.app.readwise_indexer import readwise_indexer
from backend.app.llm_router import llm_router, get_ai_config, save_ai_config
from backend.app.script_writer import script_writer
from backend.app.scanner import FolderScanner, default_scanner
from backend.app.cutter import cut_video, sanitize_filename, DEFAULT_CUTS_DIR
from backend.app.ai_curator import ai_curator
from backend.app.speech_indexer import speech_indexer
from backend.app.assembler import video_assembler
from backend.app.photo_studio import photo_studio
from backend.app.cover_studio import (
    get_cover_catalog,
    get_asset_file_path,
    generate_cover_art_with_gemini,
    get_generated_art_dir,
    list_generated_arts,
    suggest_cover_prompt_from_script,
)
from backend.app.notion_publisher import (
    get_notion_config,
    save_notion_config,
    test_notion_connection,
    publish_to_notion_and_drive,
    publish_photo_to_notion_and_drive,
    publish_quote_to_notion,
    DEFAULT_GDRIVE_DIR,
)
from backend.app.lineage import (
    record_derived_material,
    get_derived_materials_for_file,
    get_derived_counts_map,
    sync_existing_cuts_to_db,
)
from backend.app.icloud import (
    is_icloud_path,
    get_icloud_status,
    evict_icloud_file,
    ensure_icloud_downloaded,
)

def create_app(
    db_manager: Optional[DatabaseManager] = None,
    media_processor: Optional[MediaProcessor] = None,
    scanner: Optional[FolderScanner] = None,
    backups_dir: Optional[str] = None,
) -> FastAPI:
    app = FastAPI(title="Acervo Editorial - Catálogo Local", version="1.0.0")

    db = db_manager or default_db
    media = media_processor or default_media
    scan_svc = scanner or default_scanner
    b_dir = backups_dir or str(BACKUPS_DIR)

    # Initialize tables if not exist
    db.init_db()

    # Sincroniza retroativamente cortes da pasta ~/.acervo-editorial/cortes
    try:
        sync_existing_cuts_to_db()
    except Exception as e:
        pass

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:8000", "http://127.0.0.1:8000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/system/info")
    def get_system_info():
        with db.get_connection() as conn:
            total_files = conn.execute("SELECT COUNT(*) FROM files").fetchone()[0]
            avail_files = conn.execute("SELECT COUNT(*) FROM files WHERE status = 'available'").fetchone()[0]
            missing_files = conn.execute("SELECT COUNT(*) FROM files WHERE status = 'missing'").fetchone()[0]
            unsupported = conn.execute("SELECT COUNT(*) FROM files WHERE status = 'unsupported'").fetchone()[0]
            total_folders = conn.execute("SELECT COUNT(*) FROM folders WHERE is_active = 1").fetchone()[0]

        return {
            "data_directory": str(BASE_DATA_DIR),
            "db_path": db.db_path,
            "total_folders": total_folders,
            "total_files": total_files,
            "available_files": avail_files,
            "missing_files": missing_files,
            "unsupported_files": unsupported,
        }

    @app.post("/api/system/shutdown")
    def shutdown_server_endpoint():
        """Encerra o servidor local do Acervo Editorial de forma limpa a partir do navegador."""
        import os
        import signal
        import threading
        from pathlib import Path

        pid_file = Path(__file__).resolve().parent.parent.parent / ".acervo.pid"
        try:
            if pid_file.exists():
                pid_file.unlink()
        except Exception:
            pass

        def _stop():
            import time
            time.sleep(0.4)
            os.kill(os.getpid(), signal.SIGTERM)

        threading.Thread(target=_stop, daemon=True).start()
        return {"status": "shutting_down"}

    @app.get("/api/folders")
    def list_folders():
        with db.get_connection() as conn:
            rows = conn.execute("""
                SELECT f.*, COUNT(fi.id) as file_count
                FROM folders f
                LEFT JOIN files fi ON f.id = fi.folder_id
                GROUP BY f.id
                ORDER BY f.id ASC
            """).fetchall()

            result = []
            for r in rows:
                result.append(
                    FolderResponse(
                        id=r["id"],
                        folder_path=r["folder_path"],
                        include_subfolders=bool(r["include_subfolders"]),
                        is_active=bool(r["is_active"]),
                        last_scanned_at=r["last_scanned_at"],
                        created_at=r["created_at"],
                        file_count=r["file_count"],
                    )
                )
            return result

    @app.post("/api/folders", response_model=FolderResponse)
    def register_folder(req: FolderCreate):
        path_str = os.path.expanduser(req.folder_path.strip())
        real_path = os.path.realpath(path_str)

        if not os.path.isdir(real_path):
            raise HTTPException(status_code=400, detail=f"O caminho informado não é um diretório válido: {path_str}")

        with db.get_connection() as conn:
            existing = conn.execute("SELECT * FROM folders WHERE folder_path = ?", (real_path,)).fetchone()
            if existing:
                if not existing["is_active"]:
                    conn.execute("UPDATE folders SET is_active = 1 WHERE id = ?", (existing["id"],))
                    return FolderResponse(
                        id=existing["id"],
                        folder_path=existing["folder_path"],
                        include_subfolders=bool(existing["include_subfolders"]),
                        is_active=True,
                        last_scanned_at=existing["last_scanned_at"],
                        created_at=existing["created_at"],
                    )
                raise HTTPException(status_code=409, detail="Esta pasta já está cadastrada no catálogo.")

            cur = conn.cursor()
            cur.execute(
                "INSERT INTO folders (folder_path, include_subfolders, is_active) VALUES (?, ?, 1)",
                (real_path, int(req.include_subfolders)),
            )
            folder_id = cur.lastrowid
            row = conn.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()

            return FolderResponse(
                id=row["id"],
                folder_path=row["folder_path"],
                include_subfolders=bool(row["include_subfolders"]),
                is_active=bool(row["is_active"]),
                last_scanned_at=row["last_scanned_at"],
                created_at=row["created_at"],
            )

    @app.patch("/api/folders/{folder_id}", response_model=FolderResponse)
    def update_folder(folder_id: int, req: FolderUpdate):
        with db.get_connection() as conn:
            row = conn.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Pasta não encontrada.")

            updates = []
            params = []
            if req.include_subfolders is not None:
                updates.append("include_subfolders = ?")
                params.append(int(req.include_subfolders))
            if req.is_active is not None:
                updates.append("is_active = ?")
                params.append(int(req.is_active))

            if updates:
                params.append(folder_id)
                conn.execute(f"UPDATE folders SET {', '.join(updates)} WHERE id = ?", params)

            updated = conn.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()
            return FolderResponse(
                id=updated["id"],
                folder_path=updated["folder_path"],
                include_subfolders=bool(updated["include_subfolders"]),
                is_active=bool(updated["is_active"]),
                last_scanned_at=updated["last_scanned_at"],
                created_at=updated["created_at"],
            )

    @app.delete("/api/folders/{folder_id}")
    def delete_folder(folder_id: int):
        """Desvincula uma pasta monitorada do catálogo sem apagar os arquivos físicos do Mac."""
        with db.get_connection() as conn:
            folder = conn.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()
            if not folder:
                raise HTTPException(status_code=404, detail="Pasta não encontrada.")

            # Remove referências de arquivos catalogados dessa pasta para preservar integridade
            file_ids = [r["id"] for r in conn.execute("SELECT id FROM files WHERE folder_id = ?", (folder_id,)).fetchall()]
            if file_ids:
                placeholders = ",".join("?" for _ in file_ids)
                conn.execute(f"DELETE FROM content_files WHERE file_id IN ({placeholders})", file_ids)
                conn.execute(f"DELETE FROM video_speech_index WHERE file_id IN ({placeholders})", file_ids)
                conn.execute(f"DELETE FROM derived_materials WHERE file_id IN ({placeholders})", file_ids)
                conn.execute("DELETE FROM files WHERE folder_id = ?", (folder_id,))

            conn.execute("DELETE FROM folders WHERE id = ?", (folder_id,))

            return {"status": "success", "message": f"Pasta '{folder['folder_path']}' desvinculada do catálogo."}

    @app.post("/api/folders/pick")
    def pick_folder():
        """Abre o seletor nativo de pastas do macOS (Finder) e retorna o caminho selecionado."""
        try:
            script = 'POSIX path of (choose folder with prompt "Selecione a pasta para monitorar no Acervo Editorial:")'
            res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True)
            if res.returncode == 0:
                selected_path = res.stdout.strip().rstrip("/")
                return {"status": "success", "folder_path": selected_path}
            else:
                return {"status": "cancelled", "folder_path": None}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Erro ao abrir seletor do macOS: {str(e)}")

    @app.post("/api/folders/open")
    def open_folder_in_finder(req: OpenFolderRequest):
        """Abre a pasta diretamente no Finder do macOS."""
        path_to_open = None
        if req.folder_id:
            with db.get_connection() as conn:
                row = conn.execute("SELECT folder_path FROM folders WHERE id = ?", (req.folder_id,)).fetchone()
                if row:
                    path_to_open = row["folder_path"]
        elif req.folder_path:
            path_to_open = os.path.expanduser(req.folder_path)

        if not path_to_open:
            raise HTTPException(status_code=400, detail="Caminho da pasta não informado.")

        expanded = os.path.expanduser(path_to_open)
        if not os.path.exists(expanded):
            raise HTTPException(status_code=404, detail=f"Pasta não existe no disco: {expanded}")

        try:
            subprocess.run(["open", expanded], check=True)
            return {"status": "success", "folder_path": expanded}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Erro ao abrir pasta no Finder: {str(e)}")

    @app.post("/api/folders/{folder_id}/evict_all")
    def evict_folder_downloads(folder_id: int):
        """Remove downloads locais de todas as mídias da pasta no iCloud, liberando espaço no HD."""
        with db.get_connection() as conn:
            folder = conn.execute("SELECT folder_path FROM folders WHERE id = ?", (folder_id,)).fetchone()
            if not folder:
                raise HTTPException(status_code=404, detail="Pasta não encontrada.")
            rows = conn.execute("SELECT file_path FROM files WHERE folder_id = ?", (folder_id,)).fetchall()

        evicted_count = 0
        for r in rows:
            p = r["file_path"]
            if is_icloud_path(p) and evict_icloud_file(p):
                evicted_count += 1

        return {"status": "success", "evicted_count": evicted_count}

    @app.post("/api/files/{file_id}/evict")
    def evict_file(file_id: int):
        """Remove o download local do arquivo no iCloud (Remover Download), liberando HD."""
        with db.get_connection() as conn:
            row = conn.execute("SELECT file_path FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Arquivo não encontrado.")

        p = row["file_path"]
        if not is_icloud_path(p):
            raise HTTPException(status_code=400, detail="Este arquivo não está no iCloud Drive.")

        ok = evict_icloud_file(p)
        return {"status": "success" if ok else "error", "icloud_status": get_icloud_status(p)}

    @app.post("/api/files/{file_id}/download")
    def download_file_endpoint(file_id: int):
        """Baixa o arquivo do iCloud temporariamente."""
        with db.get_connection() as conn:
            row = conn.execute("SELECT file_path FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Arquivo não encontrado.")

        p = row["file_path"]
        if not is_icloud_path(p):
            raise HTTPException(status_code=400, detail="Este arquivo não está no iCloud Drive.")

        ok = ensure_icloud_downloaded(p)
        return {"status": "success" if ok else "error", "icloud_status": get_icloud_status(p)}

    @app.post("/api/folders/{folder_id}/scan")
    def start_scan(
        folder_id: int,
        background_tasks: BackgroundTasks,
        req: Optional[ScanRequest] = None,
        sync: bool = False,
    ):
        with db.get_connection() as conn:
            folder = conn.execute("SELECT * FROM folders WHERE id = ?", (folder_id,)).fetchone()
            if not folder:
                raise HTTPException(status_code=404, detail="Pasta não encontrada.")
            if not folder["is_active"]:
                raise HTTPException(status_code=400, detail="Esta pasta está desativada.")

        force_full = req.force_full if req else False

        if sync:
            stats = scan_svc.scan_folder(folder_id, force_full=force_full)
            return stats
        else:
            if scan_svc.current_status["is_running"]:
                raise HTTPException(status_code=409, detail="Já existe uma varredura em andamento.")

            def run_async_scan():
                try:
                    scan_svc.scan_folder(folder_id, force_full=force_full)
                except Exception as e:
                    scan_svc.current_status["status"] = "error"
                    scan_svc.current_status["error"] = str(e)
                    scan_svc.current_status["is_running"] = False

            if background_tasks:
                background_tasks.add_task(run_async_scan)
            else:
                import threading
                t = threading.Thread(target=run_async_scan, daemon=True)
                t.start()

            return {"status": "started", "folder_id": folder_id}

    @app.get("/api/scan/status")
    def get_scan_status():
        return scan_svc.current_status

    @app.post("/api/scan/cancel")
    def cancel_scan():
        scan_svc.cancel()
        return {"status": "cancelling"}

    @app.get("/api/files")
    def list_files(
        search: Optional[str] = None,
        folder_id: Optional[int] = None,
        media_type: Optional[str] = "all",
        status: Optional[str] = "all",
        usage_status: Optional[str] = "all",  # "all", "unused", "used"
        limit: int = 100,
        offset: int = 0,
    ):
        query = "SELECT f.* FROM files f WHERE 1=1"
        params = []

        if folder_id:
            query += " AND f.folder_id = ?"
            params.append(folder_id)

        if status and status != "all":
            query += " AND f.status = ?"
            params.append(status)

        if media_type == "image":
            query += " AND f.extension IN ('.jpg', '.jpeg', '.png', '.heic', '.webp')"
        elif media_type == "video":
            query += " AND f.extension IN ('.mp4', '.mov')"
        elif media_type == "unsupported":
            query += " AND f.status = 'unsupported'"

        if usage_status == "unused":
            query += " AND f.id NOT IN (SELECT DISTINCT file_id FROM derived_materials) AND LOWER(f.filename) NOT IN (SELECT identifier FROM usage_logs WHERE item_type = 'foto')"
        elif usage_status == "used":
            query += " AND (f.id IN (SELECT DISTINCT file_id FROM derived_materials) OR LOWER(f.filename) IN (SELECT identifier FROM usage_logs WHERE item_type = 'foto'))"

        if search:
            query += " AND (f.filename LIKE ? OR f.file_path LIKE ?)"
            term = f"%{search.strip()}%"
            params.extend([term, term])

        # Get total count
        count_query = query.replace("SELECT f.*", "SELECT COUNT(*)")
        with db.get_connection() as conn:
            total_count = conn.execute(count_query, params).fetchone()[0]

            query += " ORDER BY f.status ASC, f.modified_at_disk DESC, f.id DESC LIMIT ? OFFSET ?"
            params.extend([limit, offset])

            rows = conn.execute(query, params).fetchall()

            # For duplicate indicator, count hashes
            hashes = [r["file_hash"] for r in rows if r["file_hash"]]
            dup_counts = {}
            if hashes:
                placeholders = ",".join(["?"] * len(hashes))
                dup_rows = conn.execute(
                    f"SELECT file_hash, COUNT(*) as c FROM files WHERE file_hash IN ({placeholders}) GROUP BY file_hash",
                    hashes
                ).fetchall()
                dup_counts = {dr["file_hash"]: dr["c"] for dr in dup_rows}

            # Map derived materials count per file + usage_logs (by filename for photos)
            derived_counts = get_derived_counts_map()
            from backend.app.usage_log import usage_log
            used_photo_names = usage_log.get_used_identifiers("foto")

            items = []
            for r in rows:
                th_url = f"/api/thumbnails/{Path(r['thumbnail_path']).name}" if r["thumbnail_path"] else None
                d_count = derived_counts.get(r["id"], 0)
                if r["filename"] and r["filename"].lower() in used_photo_names:
                    d_count = max(d_count, 1)
                items.append(
                    FileItem(
                        id=r["id"],
                        folder_id=r["folder_id"],
                        filename=r["filename"],
                        extension=r["extension"],
                        mime_type=r["mime_type"],
                        file_size=r["file_size"],
                        file_hash=r["file_hash"],
                        width=r["width"],
                        height=r["height"],
                        duration_seconds=r["duration_seconds"],
                        thumbnail_url=th_url,
                        status=r["status"],
                        created_at_disk=r["created_at_disk"],
                        modified_at_disk=r["modified_at_disk"],
                        duplicate_count=dup_counts.get(r["file_hash"], 1),
                        derived_count=d_count,
                    )
                )

            return {"total": total_count, "items": items, "limit": limit, "offset": offset}

    @app.get("/api/files/{file_id}", response_model=FileDetail)
    def get_file_detail(file_id: int):
        with db.get_connection() as conn:
            row = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Arquivo não encontrado.")

            # Find duplicates (same hash, different id)
            dup_rows = conn.execute(
                "SELECT id, file_path, filename FROM files WHERE file_hash = ? AND id != ?",
                (row["file_hash"], file_id)
            ).fetchall()
            duplicates = [{"id": d["id"], "file_path": d["file_path"], "filename": d["filename"]} for d in dup_rows]

            th_url = f"/api/thumbnails/{Path(row['thumbnail_path']).name}" if row["thumbnail_path"] else None
            preview_url = f"/api/files/{file_id}/preview" if row["status"] == "available" else None

            # Retrieve derived materials
            derived_materials = get_derived_materials_for_file(file_id)

            return FileDetail(
                id=row["id"],
                folder_id=row["folder_id"],
                file_path=row["file_path"],
                filename=row["filename"],
                extension=row["extension"],
                mime_type=row["mime_type"],
                file_size=row["file_size"],
                file_hash=row["file_hash"],
                width=row["width"],
                height=row["height"],
                duration_seconds=row["duration_seconds"],
                thumbnail_url=th_url,
                preview_url=preview_url,
                status=row["status"],
                error_message=row["error_message"],
                created_at_disk=row["created_at_disk"],
                modified_at_disk=row["modified_at_disk"],
                duplicate_count=len(duplicates) + 1,
                duplicates=duplicates,
                icloud_status=get_icloud_status(row["file_path"]),
                derived_count=len(derived_materials),
                derived_materials=derived_materials,
            )

    @app.get("/api/files/{file_id}/derived-materials")
    def list_file_derived_materials_endpoint(file_id: int):
        return get_derived_materials_for_file(file_id)

    @app.post("/api/derived-materials/sync")
    def sync_derived_materials_endpoint():
        count = sync_existing_cuts_to_db()
        return {"status": "success", "synced_count": count}

    @app.post("/api/files/{file_id}/reveal")
    def reveal_in_finder(file_id: int):
        with db.get_connection() as conn:
            row = conn.execute("SELECT file_path, folder_id FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Arquivo não encontrado.")

            # Validate security: file must belong to an active folder
            folder = conn.execute("SELECT folder_path FROM folders WHERE id = ? AND is_active = 1", (row["folder_id"],)).fetchone()
            if not folder:
                raise HTTPException(status_code=403, detail="A pasta deste arquivo não está ativa.")

            real_folder = os.path.realpath(folder["folder_path"])
            real_file = os.path.realpath(row["file_path"])
            if os.path.commonpath([real_folder, real_file]) != real_folder:
                raise HTTPException(status_code=403, detail="Caminho do arquivo fora da pasta autorizada.")

            if not os.path.exists(real_file):
                raise HTTPException(status_code=404, detail="Arquivo original não encontrado no disco (ausente).")

            # Execute native macOS reveal command: open -R
            try:
                subprocess.run(["open", "-R", real_file], check=True)
                return {"status": "success", "file_path": real_file}
            except Exception as e:
                raise HTTPException(status_code=500, detail=f"Erro ao abrir Finder: {str(e)}")

    @app.get("/api/open-local")
    def open_local_path_endpoint(path: str = Query(...)):
        """
        Abre o caminho local (pasta ou arquivo) diretamente no Finder do macOS.
        Suporta links diretos clicáveis a partir do Notion.
        """
        clean_path = os.path.realpath(path)
        if not os.path.exists(clean_path):
            return HTMLResponse(
                content=f"""
                <html>
                <body style="font-family:-apple-system,sans-serif;padding:40px;background:#0f172a;color:#f8fafc;text-align:center;">
                    <h2>⚠️ Arquivo ou pasta não encontrado no Mac</h2>
                    <p style="color:#94a3b8;word-break:break-all;">{clean_path}</p>
                </body>
                </html>
                """,
                status_code=404
            )

        try:
            if os.path.isfile(clean_path):
                subprocess.run(["open", "-R", clean_path], check=True)
            else:
                subprocess.run(["open", clean_path], check=True)
        except Exception as e:
            return HTMLResponse(
                content=f"<html><body style='font-family:-apple-system,sans-serif;padding:30px;background:#0f172a;color:#f8fafc;'><h2>Erro ao abrir Finder</h2><p>{e}</p></body></html>",
                status_code=500
            )

        return HTMLResponse(
            content=f"""
            <html>
            <head><title>Acervo Editorial - Localizado no Mac</title></head>
            <body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#0f172a;color:#f8fafc;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
                <div style="background:#1e293b;border:1px solid #334155;border-radius:12px;padding:32px;max-width:520px;text-align:center;box-shadow:0 10px 25px rgba(0,0,0,0.5);">
                    <div style="font-size:48px;margin-bottom:12px;">📂</div>
                    <h2 style="margin:0 0 8px;font-size:1.25rem;color:#38bdf8;">Pasta / Arquivo Aberto no Mac!</h2>
                    <p style="font-size:0.875rem;color:#94a3b8;margin:0 0 16px;word-break:break-all;">{clean_path}</p>
                    <div style="font-size:0.75rem;color:#64748b;">O Finder do macOS foi acionado com sucesso. Esta janela fechará automaticamente.</div>
                </div>
                <script>setTimeout(() => window.close(), 2500);</script>
            </body>
            </html>
            """
        )

    @app.get("/api/view-file")
    def view_file_endpoint(path: str = Query(...)):
        """Serve um arquivo local diretamente para visualização ou download pelo navegador."""
        clean_path = os.path.realpath(path)
        if not os.path.exists(clean_path):
            raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
        return FileResponse(clean_path)

    @app.get("/api/thumbnails/{filename}")
    def get_thumbnail(filename: str):
        # Prevent traversal
        safe_name = os.path.basename(filename)
        path = media.thumbnails_dir / safe_name
        if not path.exists():
            raise HTTPException(status_code=404, detail="Miniatura não encontrada.")
        return FileResponse(str(path), media_type="image/webp")

    @app.get("/api/files/{file_id}/preview")
    def get_preview(file_id: int):
        with db.get_connection() as conn:
            row = conn.execute("SELECT file_path, file_hash, status, thumbnail_path FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Arquivo não encontrado.")

        if not os.path.exists(row["file_path"]):
            if row["thumbnail_path"] and os.path.exists(row["thumbnail_path"]):
                return FileResponse(row["thumbnail_path"], media_type="image/webp")
            raise HTTPException(status_code=404, detail="Arquivo original ausente no disco.")

        preview_path = media.get_or_create_preview(row["file_path"], row["file_hash"])
        if not preview_path or not os.path.exists(preview_path):
            raise HTTPException(status_code=500, detail="Não foi possível gerar prévia.")

        return FileResponse(preview_path, media_type="image/webp")

    @app.post("/api/backup", response_model=BackupResponse)
    def trigger_backup():
        try:
            backup_file = db.create_backup(backup_dir=b_dir)
            return BackupResponse(status="success", backup_path=backup_file, integrity="ok")
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Erro ao criar backup: {str(e)}")

    @app.post("/api/files/{file_id}/analyze")
    def analyze_file_ai(file_id: int, req: Optional[AIAnalysisRequest] = None):
        try:
            result = ai_curator.analyze_file(file_id, req=req)
            return {"status": "success", "analysis": result}
        except Exception as e:
            logger.error(f"Erro na análise de IA para o arquivo {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro na análise com Gemini: {str(e)}")

    @app.get("/api/files/{file_id}/analysis")
    def get_file_analysis(file_id: int):
        analysis = ai_curator.get_analysis(file_id)
        if not analysis:
            raise HTTPException(status_code=404, detail="Este arquivo ainda não foi analisado pela IA.")
        return {"status": "success", "analysis": analysis}

    @app.get("/api/files/{file_id}/speech-index", response_model=SpeechIndexResponse)
    def get_file_speech_index(file_id: int):
        try:
            segments = speech_indexer.get_speech_index(file_id)
            if not segments:
                segments = speech_indexer.index_file_speech(file_id)
            return SpeechIndexResponse(file_id=file_id, total_segments=len(segments), segments=segments)
        except Exception as e:
            logger.error(f"Erro ao obter índice de fala para {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao obter índice de fala: {str(e)}")

    @app.post("/api/files/{file_id}/speech-index", response_model=SpeechIndexResponse)
    def force_reindex_speech(file_id: int):
        try:
            segments = speech_indexer.index_file_speech(file_id, force_reindex=True)
            return SpeechIndexResponse(file_id=file_id, total_segments=len(segments), segments=segments)
        except Exception as e:
            logger.error(f"Erro ao reindexar fala para {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao reindexar fala: {str(e)}")


    @app.post("/api/files/{file_id}/thematic-proposals", response_model=ThematicAnalysisResponse)
    def get_thematic_proposals(file_id: int, req: Optional[AIAnalysisRequest] = None):
        try:
            custom_instructions = req.custom_instructions if req else None
            provider = req.provider if req else None
            editorial_focus = req.editorial_focus if req else "reflexivo"
            creativity_level = req.creativity_level if req else 0.7
            duration_target = req.duration_target if req else "medium_30_60"
            result = ai_curator.generate_thematic_proposals(
                file_id,
                custom_instructions=custom_instructions,
                provider=provider,
                editorial_focus=editorial_focus,
                creativity_level=creativity_level,
                duration_target=duration_target,
            )
            return ThematicAnalysisResponse(**result)
        except Exception as e:
            logger.error(f"Erro ao gerar propostas temáticas para {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao gerar propostas temáticas: {str(e)}")

    @app.post("/api/files/{file_id}/reset-editorial")
    def reset_file_editorial_endpoint(file_id: int, req: Optional[ResetEditorialRequest] = None):
        try:
            clear_derived = req.clear_derived if req else False
            reindex_speech = req.reindex_speech if req else False
            with db.get_connection() as conn:
                conn.execute("DELETE FROM ai_analyses WHERE file_id = ?", (file_id,))
                if clear_derived:
                    conn.execute("DELETE FROM derived_materials WHERE file_id = ?", (file_id,))

            if reindex_speech:
                speech_indexer.index_file_speech(file_id, force_reindex=True)

            return {
                "status": "success",
                "file_id": file_id,
                "message": "Dados editoriais e cache de análises resetados com sucesso no banco local.",
                "cleared_derived": clear_derived,
                "reindexed_speech": reindex_speech,
            }
        except Exception as e:
            logger.error(f"Erro ao resetar dados editoriais para {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao resetar dados editoriais: {str(e)}")

    @app.post("/api/files/{file_id}/assemble", response_model=AssembleCutResponse)
    def assemble_file_cut(file_id: int, req: AssembleCutRequest):
        try:
            segment_indices = req.segment_indices or []
            caption_copy = ""
            resolved_clip_title = req.clip_title

            if req.theme_ids:
                proposals = ai_curator.generate_thematic_proposals(file_id)
                themes = proposals.get("themes", [])
                matched_titles = []
                for t in themes:
                    if t.get("theme_id") in req.theme_ids:
                        matched_titles.append(t.get("title", ""))
                        if not req.segment_indices:
                            for s_idx in t.get("segment_indices", []):
                                if s_idx not in segment_indices:
                                    segment_indices.append(s_idx)
                        if not caption_copy:
                            caption_copy = t.get("caption_text", "")
                
                # Se o clip_title for genérico ou ausente, usa o título do tema
                clean_matched = [m for m in matched_titles if m]
                if clean_matched and (not resolved_clip_title or resolved_clip_title.startswith("tema_") or resolved_clip_title == "corte_montado"):
                    resolved_clip_title = " + ".join(clean_matched)

            if not segment_indices:
                raise HTTPException(status_code=400, detail="Nenhum segmento selecionado para montagem.")

            res = video_assembler.assemble_segments(
                file_id=file_id,
                segment_indices=segment_indices,
                clip_title=resolved_clip_title or "corte_montado",
                caption_copy=caption_copy,
                include_subtitles=req.include_subtitles,
                cut_padding_sec=req.cut_padding_sec if req.cut_padding_sec is not None else 0.28
            )
            return AssembleCutResponse(**res)
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Erro ao montar corte para {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao executar montagem: {str(e)}")

    @app.post("/api/files/{file_id}/assemble-batch", response_model=AssembleBatchResponse)
    def assemble_file_cut_batch(file_id: int, req: AssembleBatchRequest):
        try:
            if not req.theme_ids:
                raise HTTPException(status_code=400, detail="Nenhum tema selecionado para montagem em lote.")

            proposals = ai_curator.generate_thematic_proposals(file_id)
            themes = proposals.get("themes", [])
            theme_map = {t.get("theme_id"): t for t in themes}

            results = []
            for t_id in req.theme_ids:
                if t_id not in theme_map:
                    continue
                t = theme_map[t_id]
                segment_indices = t.get("segment_indices", [])
                if not segment_indices:
                    continue

                raw_title = t.get("title", f"tema_{t_id}")
                clean_title = sanitize_filename(raw_title)[:45] or f"tema_{t_id}"

                res = video_assembler.assemble_segments(
                    file_id=file_id,
                    segment_indices=segment_indices,
                    clip_title=clean_title,
                    caption_copy=t.get("caption_text", ""),
                    include_subtitles=req.include_subtitles,
                    cut_padding_sec=req.cut_padding_sec if req.cut_padding_sec is not None else 0.28
                )
                res["theme_id"] = t_id
                res["theme_title"] = raw_title
                results.append(AssembleCutResponse(**res))

            if not results:
                raise HTTPException(status_code=400, detail="Nenhum tema válido encontrado para montagem em lote.")

            return AssembleBatchResponse(
                status="success",
                total_assembled=len(results),
                results=results
            )
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Erro ao montar cortes em lote para {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao executar montagem em lote: {str(e)}")


    @app.post("/api/files/{file_id}/photo-clip", response_model=PhotoClipResponse)
    def create_photo_clip(file_id: int, req: Optional[PhotoClipRequest] = None):
        try:
            duration_sec = req.duration_sec if req else 6
            zoom_ratio = req.zoom_ratio if req else 1.08
            clip_title = req.clip_title if req else "reels_foto"
            res = photo_studio.create_photo_reels_clip(
                file_id=file_id,
                duration_sec=duration_sec,
                zoom_ratio=zoom_ratio,
                clip_title=clip_title
            )
            return res
        except Exception as e:
            logger.error(f"Erro ao criar clipe de foto {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao criar clipe de foto: {str(e)}")

    @app.post("/api/files/{file_id}/photo-only", response_model=PhotoClipResponse)
    def create_photo_only(file_id: int, force_reanalyze: bool = Query(False)):
        """Prepara foto original sem gerar vídeo e gera opções de legendas DNZZ."""
        try:
            res = photo_studio.create_photo_only_editorial(
                file_id=file_id,
                force_reanalyze=force_reanalyze
            )
            return res
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao preparar somente foto {file_id}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao preparar foto editorial: {str(e)}")

    @app.get("/api/manifesto-dnzz")
    def get_manifesto_dnzz():
        from backend.app.dnzz_manifesto import (
            DNZZ_CONCEITO_VISUAL,
            DNZZ_VISAO,
            DNZZ_MISSAO,
            DNZZ_VALORES,
            DNZZ_BIOGRAFIA_VOZ,
        )
        return {
            "conceito_visual": DNZZ_CONCEITO_VISUAL.strip(),
            "visao": DNZZ_VISAO.strip(),
            "missao": DNZZ_MISSAO.strip(),
            "valores": DNZZ_VALORES.strip(),
            "biografia_voz": DNZZ_BIOGRAFIA_VOZ.strip(),
        }

    @app.get("/api/cover-studio/catalog")
    def get_cover_studio_catalog_endpoint():
        return get_cover_catalog()

    @app.get("/api/cover-studio/asset/{asset_key}")
    def get_cover_studio_asset_endpoint(asset_key: str):
        path = get_asset_file_path(asset_key)
        if not path or not path.exists():
            raise HTTPException(status_code=404, detail=f"Asset {asset_key} não encontrado.")
        ext = path.suffix.lower()
        media_type = "image/png" if ext == ".png" else "image/jpeg"
        return FileResponse(str(path), media_type=media_type)

    @app.post("/api/cover-studio/generate-ai-art", response_model=GenerateCoverArtResponse)
    def generate_ai_art_endpoint(req: GenerateCoverArtRequest):
        """Gera uma nova arte visual 9:16 pelo modelo Gemini Image (Vertex AI)."""
        try:
            res = generate_cover_art_with_gemini(
                prompt=req.prompt,
                asset_key=req.asset_key,
                group_id=req.group_id,
                custom_instructions=req.custom_instructions,
                aspect_ratio=req.aspect_ratio or "9:16",
                file_id=req.file_id,
            )
            return GenerateCoverArtResponse(
                status=res["status"],
                image_url=res["image_url"],
                filename=res["filename"],
                data_url=res["data_url"],
                prompt_used=res["prompt_used"],
                estimated_cost=res.get("estimated_cost", "~$0.02 (Gemini Flash)"),
                provider_mode=res.get("provider_mode", "Vertex AI (Custo Mínimo)"),
            )
        except Exception as e:
            logger.error(f"Erro ao gerar arte com Gemini: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao gerar arte com Gemini: {str(e)}")

    @app.post("/api/cover-studio/suggest-prompt", response_model=SuggestCoverPromptResponse)
    def suggest_cover_prompt_endpoint(req: SuggestCoverPromptRequest):
        """Gera um prompt de imagem DNZZ otimizado analisando o tema e o roteiro/transcrição na íntegra."""
        try:
            res = suggest_cover_prompt_from_script(
                theme=req.theme,
                script_text=req.script_text,
                preferred_style=req.preferred_style or "auto",
                file_id=req.file_id,
            )
            return SuggestCoverPromptResponse(
                status=res["status"],
                prompt=res["prompt"],
                negative_prompt=res.get("negative_prompt", ""),
                archetype_rationale=res.get("archetype_rationale", ""),
                suggested_title=res.get("suggested_title"),
                suggested_subtitle=res.get("suggested_subtitle", "DNZZ • ENSAIO ARQUETÍPICO"),
                recommended_asset_key=res.get("recommended_asset_key", "tarot_master"),
                provider_used=res.get("provider_used", "gemini"),
            )
        except Exception as e:
            logger.error(f"Erro ao sugerir prompt de capa por roteiro: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao sugerir prompt de capa: {str(e)}")

    @app.get("/api/cover-studio/generated-arts")
    def get_generated_arts_list_endpoint():
        """Lista todas as artes já geradas localmente (custo zero para reutilizar no montador)."""
        return {"items": list_generated_arts()}

    @app.post("/api/cover-studio/upload-generated-art")
    async def upload_generated_art_endpoint(file: UploadFile = File(...)):
        """Recebe uma arte gerada externamente (ex: Gemini) e salva no acervo local."""
        from backend.app.cover_studio import save_uploaded_generated_art
        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="Arquivo vazio.")
        return save_uploaded_generated_art(file.filename or "arte_gemini.png", content)

    @app.get("/api/cover-studio/generated-art/{filename}")
    @app.get("/api/api/cover-studio/generated-art/{filename}")
    def get_generated_art_file(filename: str):
        from backend.app.cover_studio import resolve_generated_art_path
        target = resolve_generated_art_path(filename)
        if not target:
            raise HTTPException(status_code=404, detail="Arte gerada não encontrada.")
        ext = target.suffix.lower()
        media_type = "image/jpeg" if ext in (".jpg", ".jpeg") else ("image/webp" if ext == ".webp" else "image/png")
        return FileResponse(str(target), media_type=media_type)

    @app.post("/api/cover-studio/export-static-video")
    def export_static_video_endpoint(req: ExportStaticVideoRequest):
        """Exporta a capa/arte 9:16 como vídeo MP4 estático pronto para música no Meta Planner."""
        from backend.app.cover_studio import export_static_cover_video
        try:
            return export_static_cover_video(
                data_url=req.data_url,
                title=req.title or "capa_estatica",
                duration_sec=req.duration_sec,
            )
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao exportar vídeo estático da capa: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/cover-studio/export-animated-quote-video")
    def export_animated_quote_video_endpoint(req: ExportAnimatedVideoRequest):
        """Exporta frase 9:16 animada por blocos ou palavras em MP4."""
        from backend.app.cover_studio import export_animated_quote_video
        try:
            return export_animated_quote_video(
                frames=[f.model_dump() for f in req.frames],
                title=req.title or "frase_animada",
            )
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao exportar vídeo animado da frase: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.get("/api/cover-studio/static-video/{filename}")
    def get_static_video_file(filename: str):
        from backend.app.cutter import DEFAULT_CUTS_DIR
        safe_name = Path(filename).name
        if not safe_name or safe_name != filename:
            raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
        target = DEFAULT_CUTS_DIR / "capas" / safe_name
        if not target.exists():
            raise HTTPException(status_code=404, detail="Vídeo não encontrado.")
        return FileResponse(str(target), media_type="video/mp4", filename=safe_name)

    # --- INTEGRAÇÃO NOTION & GOOGLE DRIVE ---

    @app.get("/api/notion/config", response_model=NotionConfigResponse)
    def get_notion_config_endpoint():
        """Retorna o status da configuração do Notion e detecção do Google Drive."""
        cfg = get_notion_config()
        return NotionConfigResponse(
            is_configured=cfg.get("is_configured", False),
            database_id=cfg.get("database_id", ""),
            has_token=bool(cfg.get("token")),
            gdrive_path=cfg.get("gdrive_path", ""),
            gdrive_detected=DEFAULT_GDRIVE_DIR.exists()
        )

    @app.post("/api/notion/config", response_model=NotionConfigResponse)
    def save_notion_config_endpoint(req: NotionConfigRequest):
        """Salva o Token de Integração e o Database ID do Notion."""
        cfg = save_notion_config(
            token=req.token,
            database_id=req.database_id,
            gdrive_path=req.gdrive_path,
            auto_sync_gdrive=req.auto_sync_gdrive if req.auto_sync_gdrive is not None else True
        )
        return NotionConfigResponse(
            is_configured=cfg.get("is_configured", False),
            database_id=cfg.get("database_id", ""),
            has_token=bool(cfg.get("token")),
            gdrive_path=cfg.get("gdrive_path", ""),
            gdrive_detected=DEFAULT_GDRIVE_DIR.exists()
        )

    @app.post("/api/notion/test")
    def test_notion_endpoint(req: Optional[NotionTestRequest] = None):
        """Testa a conexão com o Notion e verifica se o banco de dados é acessível."""
        tok = req.token if req else None
        db_id = req.database_id if req else None
        res = test_notion_connection(token=tok, database_id=db_id)
        return res

    @app.post("/api/cuts/{material_id}/publish-notion", response_model=PublishNotionResponse)
    def publish_cut_to_notion_endpoint(material_id: int, req: Optional[PublishNotionRequest] = None):
        """Publica o corte, legenda, capa e copy completa no Notion e sincroniza no Google Drive."""
        cover_path = req.cover_image_path if req else None
        caption_copy = req.caption_copy if req else None
        custom_title = req.title if req else None
        image_path = req.image_path if req else None
        res = publish_to_notion_and_drive(
            material_id=material_id,
            cover_image_path=cover_path,
            caption_copy=caption_copy,
            custom_title=custom_title,
            image_path=image_path
        )
        return PublishNotionResponse(
            success=res.get("success", False),
            notion_url=res.get("notion_url"),
            notion_page_id=res.get("notion_page_id"),
            gdrive_synced=res.get("gdrive_synced", False),
            gdrive_folder=res.get("gdrive_folder"),
            gdrive_web_url=res.get("gdrive_web_url"),
            files_copied=res.get("files_copied", []),
            title=res.get("title"),
            detail=res.get("detail")
        )

    @app.post("/api/photo-studio/publish-notion", response_model=PublishNotionResponse)
    def publish_photo_studio_endpoint(req: PublishPhotoStudioRequest):
        """Publica foto formatada para feed do Instagram + vídeo Reels 9:16 + legenda selecionada no Notion e Drive."""
        try:
            res = publish_photo_to_notion_and_drive(
                file_id=req.file_id,
                material_id=req.material_id,
                caption_copy=req.caption_copy,
                title=req.title,
                video_path=req.video_path,
                video_filename=req.video_filename
            )
            return PublishNotionResponse(
                success=res.get("success", False),
                notion_url=res.get("notion_url"),
                notion_page_id=res.get("notion_page_id"),
                gdrive_synced=res.get("gdrive_synced", False),
                gdrive_folder=res.get("gdrive_folder"),
                gdrive_web_url=res.get("gdrive_web_url"),
                files_copied=res.get("files_copied", []),
                title=res.get("title"),
                detail=res.get("detail")
            )
        except ValueError as ve:
            raise HTTPException(status_code=404, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao publicar clipe de foto no Notion: {e}", exc_info=True)
            raise HTTPException(status_code=500, detail=f"Erro ao publicar no Notion: {str(e)}")

    @app.get("/api/cuts/download")
    def download_cut_file(filename: str):
        real_cuts_dir = os.path.realpath(str(DEFAULT_CUTS_DIR))
        target_path = os.path.realpath(os.path.join(real_cuts_dir, filename))

        if not os.path.exists(target_path):
            pure_name = Path(filename).name
            matches = list(DEFAULT_CUTS_DIR.rglob(pure_name))
            if matches:
                target_path = os.path.realpath(str(matches[0]))

        if os.path.commonpath([real_cuts_dir, target_path]) != real_cuts_dir or not os.path.exists(target_path):
            raise HTTPException(status_code=404, detail="Arquivo de corte não encontrado.")
        return FileResponse(target_path, filename=Path(target_path).name)

    @app.post("/api/files/{file_id}/cut")
    def cut_file_video(file_id: int, req: CutRequest):
        with db.get_connection() as conn:
            row = conn.execute("SELECT file_path, extension, status FROM files WHERE id = ?", (file_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
            if row["status"] == "missing":
                raise HTTPException(status_code=400, detail="Arquivo original ausente no disco.")

        if row["extension"].lower() not in (".mp4", ".mov"):
            raise HTTPException(status_code=400, detail="Cortes só são permitidos em arquivos de vídeo (.mp4, .mov).")

        try:
            cut_path = cut_video(
                video_path=row["file_path"],
                start_time=req.start_time,
                end_time=req.end_time,
                clip_title=req.clip_title
            )
            # Registra na linhagem editorial
            try:
                record_derived_material(
                    file_id=file_id,
                    material_type="corte_video",
                    title=req.clip_title or Path(cut_path).stem,
                    video_path=cut_path,
                    video_filename=Path(cut_path).name,
                    theme_title=req.clip_title
                )
            except Exception as e:
                logger.warning(f"Erro ao registrar linhagem de corte manual para file {file_id}: {e}")

            return {
                "status": "success",
                "cut_path": cut_path,
                "filename": Path(cut_path).name
            }
        except Exception as e:
            logger.error(f"Erro ao cortar vídeo {row['file_path']}: {e}")
            raise HTTPException(status_code=500, detail=f"Erro ao executar corte no FFmpeg: {str(e)}")

    @app.post("/api/cover-studio/save", response_model=SaveCoverResponse)
    def save_cover_to_acervo(req: SaveCoverRequest):
        """Salva a arte gerada pelo Estúdio de Capa em disco e registra nos materiais derivados."""
        import base64
        import re
        from datetime import datetime

        data_url = req.data_url
        if not data_url or not data_url.startswith("data:image"):
            raise HTTPException(status_code=400, detail="Data URL de imagem inválida.")

        match = re.search(r"base64,(.+)$", data_url)
        if not match:
            raise HTTPException(status_code=400, detail="Formato de dados base64 inválido.")

        try:
            img_bytes = base64.b64decode(match.group(1))
        except Exception as e_b64:
            raise HTTPException(status_code=400, detail=f"Falha ao decodificar imagem base64: {e_b64}")

        capas_dir = DEFAULT_CUTS_DIR / "capas"
        capas_dir.mkdir(parents=True, exist_ok=True)

        target_dir = None

        # 1. Se folder_path foi explicitamente passado e existe
        if req.folder_path and Path(req.folder_path).exists():
            target_dir = Path(req.folder_path)

        # 2. Se video_path foi explicitamente passado
        elif req.video_path and Path(req.video_path).exists():
            target_dir = Path(req.video_path).parent

        # 3. Tenta encontrar a pasta de corte pelo título do tema
        if not target_dir and req.title:
            clean_theme = re.sub(r'[\/\\:\*\?\"<>\|]', ' - ', req.title).strip(' -_')
            candidate = DEFAULT_CUTS_DIR / clean_theme
            if candidate.exists() and candidate.is_dir():
                target_dir = candidate
            else:
                for p in DEFAULT_CUTS_DIR.iterdir():
                    if p.is_dir() and (p.name.lower() == clean_theme.lower() or clean_theme.lower() in p.name.lower()):
                        target_dir = p
                        break

        # 4. Fallback pelo file_id: busca pasta do corte nos derived_materials
        if not target_dir and req.file_id:
            try:
                with db_manager.get_connection() as conn:
                    m_row = conn.execute(
                        "SELECT video_path FROM derived_materials WHERE file_id = ? AND material_type = 'corte_video' ORDER BY id DESC LIMIT 1",
                        (req.file_id,)
                    ).fetchone()
                    if m_row and m_row["video_path"]:
                        v_parent = Path(m_row["video_path"]).parent
                        if v_parent.exists():
                            target_dir = v_parent
            except Exception as e_mat:
                logger.warning(f"Erro ao buscar pasta do corte nos derived_materials: {e_mat}")

        if not target_dir:
            target_dir = capas_dir

        target_dir.mkdir(parents=True, exist_ok=True)

        ext = "png" if (req.format or "").lower() == "png" or "image/png" in data_url else "jpg"
        clean_title = re.sub(r"[^\w\s-]", "", req.title or "capa").strip().lower()
        clean_title = re.sub(r"[-\s]+", "_", clean_title)[:40] or "capa"
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

        # Se for na pasta do vídeo do tema, usa o nome padrão do tema para a capa
        if target_dir != capas_dir:
            filename = f"{target_dir.name} - Capa.{ext}"
        else:
            filename = f"CAPA_{clean_title}_{timestamp}.{ext}"

        out_path = target_dir / filename

        try:
            with open(out_path, "wb") as f:
                f.write(img_bytes)
            # Se foi salvo na pasta do conteúdo, grava também cópia na pasta geral de capas para catálogo central
            if target_dir != capas_dir:
                try:
                    with open(capas_dir / f"CAPA_{clean_title}_{timestamp}.{ext}", "wb") as f_copy:
                        f_copy.write(img_bytes)
                except Exception:
                    pass
        except Exception as e_write:
            logger.error(f"Erro ao gravar arquivo de capa em disco: {e_write}")
            raise HTTPException(status_code=500, detail=f"Erro ao salvar capa no disco: {e_write}")

        # Sincroniza também diretamente na pasta do Google Drive se ela existir
        gdrive_synced = False
        gdrive_file_path = None
        try:
            from backend.app.notion_publisher import get_notion_config, DEFAULT_GDRIVE_DIR
            cfg = get_notion_config()
            gdrive_base = Path(cfg.get("gdrive_path", str(DEFAULT_GDRIVE_DIR)))
            if target_dir != capas_dir and gdrive_base.exists():
                gdrive_theme_dir = gdrive_base / target_dir.name
                if gdrive_theme_dir.exists():
                    gdrive_cover_dest = gdrive_theme_dir / filename
                    with open(gdrive_cover_dest, "wb") as f_gd:
                        f_gd.write(img_bytes)
                    gdrive_synced = True
                    gdrive_file_path = str(gdrive_cover_dest)
                    logger.info(f"Capa sincronizada com sucesso no Google Drive: {gdrive_cover_dest}")
        except Exception as e_gd:
            logger.warning(f"Não foi possível sincronizar capa com o Google Drive: {e_gd}")

        derived_id = None
        if req.file_id:
            try:
                from backend.app.lineage import record_derived_material
                derived_id = record_derived_material(
                    file_id=req.file_id,
                    material_type="capa_9x16",
                    title=req.title or f"Capa {clean_title}",
                    video_path=str(out_path),
                    video_filename=filename,
                    thumbnail_path=str(out_path),
                    theme_title=req.title,
                    metadata={
                        "format": ext,
                        "dimensions": "1080x1920",
                        "source": "cover_studio",
                        "timestamp": timestamp,
                        "gdrive_synced": gdrive_synced,
                        "gdrive_path": gdrive_file_path
                    },
                )
            except Exception as e_lineage:
                logger.warning(f"Erro ao registrar capa no histórico de materiais: {e_lineage}")

        if req.source_art_filename:
            try:
                from backend.app.cover_studio import mark_generated_art_used
                mark_generated_art_used(req.source_art_filename)
            except Exception as e_art_log:
                logger.warning(f"Erro ao marcar arte de capa como usada: {e_art_log}")

        return SaveCoverResponse(
            status="success",
            file_path=str(out_path),
            filename=filename,
            folder_path=str(target_dir),
            derived_id=derived_id,
            gdrive_synced=gdrive_synced,
            gdrive_path=gdrive_file_path,
        )

    @app.post("/api/cover-studio/export-carousel-folder")
    def export_carousel_folder_endpoint(req: ExportCarouselFolderRequest):
        """Salva todos os slides do carrossel (capa, conteúdo e finalização) em ~/Downloads/<Título>/."""
        import base64
        import re

        if not req.slides:
            raise HTTPException(status_code=400, detail="Nenhum slide informado para exportação.")

        safe_title = re.sub(r'[\\/:*?"<>|]+', " - ", (req.title or "Carrossel DNZZ")).strip(" .")
        safe_title = re.sub(r"\s+", " ", safe_title)[:80] or "Carrossel DNZZ"

        downloads_dir = Path.home() / "Downloads"
        target_dir = downloads_dir / safe_title
        target_dir.mkdir(parents=True, exist_ok=True)

        saved_files = []
        for idx, slide in enumerate(req.slides, start=1):
            match = re.search(r"base64,(.+)$", slide.data_url or "")
            if not match:
                continue
            try:
                img_bytes = base64.b64decode(match.group(1))
            except Exception as e_b64:
                raise HTTPException(status_code=400, detail=f"Slide {idx} com base64 inválido: {e_b64}")

            safe_name = Path(slide.filename or f"slide_{idx:02d}.png").name
            safe_name = re.sub(r'[\\/:*?"<>|]+', "_", safe_name)
            out_path = target_dir / safe_name
            out_path.write_bytes(img_bytes)
            saved_files.append(str(out_path))

        if req.open_finder:
            try:
                subprocess.run(["open", str(target_dir)], check=False)
            except Exception:
                pass

        return {
            "status": "success",
            "folder_name": safe_title,
            "folder_path": str(target_dir),
            "count": len(saved_files),
            "files": saved_files,
        }

    @app.post("/api/cuts/reveal")
    def reveal_cut_in_finder(data: dict):
        cut_path = data.get("cut_path")
        if not cut_path:
            # Padrão: abre a pasta principal de cortes se nenhum caminho for especificado
            target = DEFAULT_CUTS_DIR
            target.mkdir(parents=True, exist_ok=True)
            subprocess.run(["open", str(target)], check=True)
            return {"status": "success", "folder_path": str(target)}

        # Se for especificado um diretório especial como 'capas'
        if cut_path == "capas" or cut_path.endswith("/capas"):
            target = DEFAULT_CUTS_DIR / "capas"
            target.mkdir(parents=True, exist_ok=True)
            subprocess.run(["open", str(target)], check=True)
            return {"status": "success", "folder_path": str(target)}

        expanded = os.path.expanduser(cut_path)
        if not os.path.exists(expanded):
            # Se for um nome de arquivo puro, tenta localizar dentro de DEFAULT_CUTS_DIR
            pure_name = Path(expanded).name
            matches = list(DEFAULT_CUTS_DIR.rglob(pure_name))
            if matches:
                expanded = str(matches[0])
            else:
                # Se não encontrar o arquivo específico, tenta abrir a pasta pai ou a pasta de cortes
                parent_dir = Path(expanded).parent
                if parent_dir.exists():
                    expanded = str(parent_dir)
                else:
                    target = DEFAULT_CUTS_DIR
                    target.mkdir(parents=True, exist_ok=True)
                    subprocess.run(["open", str(target)], check=True)
                    return {"status": "success", "folder_path": str(target)}

        # Ensure target is inside DEFAULT_CUTS_DIR
        real_cuts_dir = os.path.realpath(str(DEFAULT_CUTS_DIR))
        real_target = os.path.realpath(expanded)
        if os.path.commonpath([real_cuts_dir, real_target]) != real_cuts_dir:
            raise HTTPException(status_code=403, detail="Acesso não autorizado fora da pasta de cortes.")

        try:
            if os.path.isdir(real_target):
                subprocess.run(["open", real_target], check=True)
            else:
                subprocess.run(["open", "-R", real_target], check=True)
            return {"status": "success", "path": real_target}
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Erro ao abrir Finder: {str(e)}")

    # --- ROTEADOR MULTI-MODELOS IA & ROTEIRIZADOR DNZZ ---

    @app.get("/api/ai/providers")
    def get_ai_providers_endpoint():
        """Retorna o status dos provedores de IA (Gemini, Claude, Perplexity)."""
        return llm_router.get_providers_status()

    @app.post("/api/ai/config")
    def save_ai_config_endpoint(req: AIConfigRequest):
        """Salva a preferência de provedor de texto e chaves de API."""
        cfg = save_ai_config(
            default_text_provider=req.default_text_provider,
            anthropic_api_key=req.anthropic_api_key,
            perplexity_api_key=req.perplexity_api_key
        )
        return {"status": "success", "config": cfg, "providers": llm_router.get_providers_status()}

    @app.post("/api/ai/spellcheck")
    def spellcheck_fields_endpoint(req: SpellcheckRequest):
        """Verifica ortografia, acentuação e gramática sob demanda apenas nos campos editáveis informados."""
        import json
        non_empty = [f for f in req.fields if (f.text or "").strip()]
        if not non_empty:
            return {"status": "success", "results": [], "total_issues": 0}

        fields_payload = [{"id": f.id, "label": f.label, "text": f.text} for f in non_empty]
        system_instruction = (
            "Você é um revisor ortográfico e gramatical rigoroso de Português Brasileiro (PT-BR). "
            "Sua única função é verificar ortografia, acentuação, pontuação e concordância básica nos textos fornecidos. "
            "NÃO reescreva o estilo do autor, NÃO altere o tom, NÃO remova quebras de linha, NÃO altere hashtags ou formatação intencional (como CAIXA ALTA). "
            "Responda ESTRITAMENTE em JSON válido."
        )
        prompt = (
            "Analise apenas os campos editáveis abaixo e retorne um JSON com o formato exato:\n"
            "{\n"
            '  "results": [\n'
            "    {\n"
            '      "id": "id_do_campo",\n'
            '      "label": "Nome do Campo",\n'
            '      "has_issues": true,\n'
            '      "issues": [\n'
            '        {"original": "trecho errado", "suggestion": "trecho corrigido", "reason": "motivo curto"}\n'
            "      ],\n"
            '      "corrected_text": "texto completo do campo já corrigido preservando quebras de linha e caixa"\n'
            "    }\n"
            "  ]\n"
            "}\n\n"
            "Se um campo não tiver erros, retorne has_issues: false, issues: [] e corrected_text igual ao texto original.\n\n"
            f"Campos:\n{json.dumps(fields_payload, ensure_ascii=False, indent=2)}"
        )

        res = llm_router.generate_json(
            prompt=prompt,
            system_instruction=system_instruction,
            provider=req.provider or "gemini",
            temperature=0.1,
        )
        if not res.get("success") or not isinstance(res.get("data"), dict):
            raise HTTPException(status_code=500, detail=res.get("error") or "Falha ao executar corretor ortográfico.")

        raw_results = res["data"].get("results") or []
        results = []
        total_issues = 0
        for item in raw_results:
            issues = item.get("issues") or []
            has_issues = bool(item.get("has_issues")) and len(issues) > 0
            total_issues += len(issues)
            results.append({
                "id": item.get("id", ""),
                "label": item.get("label", ""),
                "has_issues": has_issues,
                "issues": issues,
                "corrected_text": item.get("corrected_text", ""),
            })
        return {"status": "success", "results": results, "total_issues": total_issues}

    @app.post("/api/scripts/pautas")
    def fetch_pautas_endpoint(req: FetchPautasRequest):
        """Lê os temas e pautas de uma página ou banco de dados do Notion."""
        try:
            pautas = script_writer.fetch_pautas_from_notion(req.page_or_db_id)
            return {"status": "success", "count": len(pautas), "pautas": pautas}
        except Exception as e:
            logger.error(f"Erro ao buscar pautas no Notion: {e}")
            raise HTTPException(status_code=400, detail=str(e))

    @app.post("/api/scripts/generate")
    def generate_script_endpoint(req: GenerateScriptRequest):
        """Gera um roteiro audiovisual completo no padrão cinematográfico DNZZ."""
        try:
            res = script_writer.generate_script(
                pauta_title=req.pauta_title,
                pauta_context=req.pauta_context,
                custom_instructions=req.custom_instructions,
                duration_target=req.duration_target or "60s",
                provider=req.provider or "gemini"
            )
            return {"status": "success", "script": res}
        except Exception as e:
            logger.error(f"Erro ao gerar roteiro DNZZ: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/scripts/save-notion")
    def save_script_notion_endpoint(req: SaveScriptNotionRequest):
        """Salva o roteiro estruturado diretamente no Notion."""
        try:
            res = script_writer.save_script_to_notion(
                script=req.script_data,
                target_page_id=req.target_page_id
            )
            return res
        except Exception as e:
            logger.error(f"Erro ao salvar roteiro no Notion: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    # =========================================================================
    # ROTAS DE CITAÇÕES E READWISE (DNZZ QUOTES ENGINE)
    # =========================================================================

    @app.get("/api/quotes")
    def get_quotes_endpoint(
        theme: Optional[str] = Query(None),
        status: Optional[str] = Query(None),
        search: Optional[str] = Query(None),
        author: Optional[str] = Query(None),
        book_title: Optional[str] = Query(None),
        page: int = Query(1, ge=1),
        page_size: int = Query(24, ge=1, le=100),
        random: bool = Query(False)
    ):
        """Lista citações do acervo Readwise com filtros temáticos, busca e status."""
        try:
            return readwise_indexer.get_quotes(
                theme=theme,
                status=status,
                search=search,
                author=author,
                book_title=book_title,
                page=page,
                page_size=page_size,
                random_order=random
            )
        except Exception as e:
            logger.error(f"Erro ao consultar citações: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.get("/api/quotes/stats")
    def get_quotes_stats_endpoint():
        """Estatísticas do acervo de citações (total por tema, autores, obras)."""
        try:
            return readwise_indexer.get_stats()
        except Exception as e:
            logger.error(f"Erro ao consultar estatísticas de citações: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/quotes/sync")
    def sync_quotes_endpoint():
        """Varre e indexa os arquivos markdown do Readwise para o banco local."""
        try:
            res = readwise_indexer.sync_library()
            return {"status": "success", "result": res}
        except Exception as e:
            logger.error(f"Erro ao sincronizar acervo Readwise: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.patch("/api/quotes/{quote_id}/status")
    def update_quote_status_endpoint(quote_id: int, req: QuoteStatusUpdate):
        """Atualiza o status de uma citação (disponivel, selecionada, postado, descartada)."""
        try:
            updated = readwise_indexer.update_quote_status(
                quote_id=quote_id,
                status=req.status,
                posted_at=req.posted_at
            )
            return {"status": "success", "quote": updated}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao atualizar status da citação {quote_id}: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/quotes/{quote_id}/generate-caption")
    def generate_quote_caption_endpoint(quote_id: int, req: QuoteGenerateCaptionRequest):
        """Gera a legenda oficial DNZZ (70-110 palavras, paradoxo/contrassenso) para a citação."""
        try:
            updated = readwise_indexer.generate_caption_for_quote(
                quote_id=quote_id,
                custom_instructions=req.custom_instructions,
                provider=req.provider or "gemini"
            )
            return {"status": "success", "quote": updated}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao gerar legenda para citação {quote_id}: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/quotes/{quote_id}/publish-notion")
    def publish_quote_notion_endpoint(quote_id: int, req: QuotePublishNotionRequest):
        """Publica a citação e sua legenda gerada como página estruturada no Notion."""
        try:
            res = publish_quote_to_notion(
                quote_id=quote_id,
                target_page_id=req.target_page_id
            )
            return res
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao publicar citação no Notion: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    # --- MEMÓRIA DE ESTILO (APRENDIZADO POR DIFF ANTES x DEPOIS) ---

    @app.get("/api/style-memory")
    def list_style_memory_endpoint(
        category: Optional[str] = Query(None),
        active_only: bool = Query(False)
    ):
        """Lista aprendizados de estilo separados por categoria ('roteiro' ou 'descricao')."""
        try:
            items = style_memory.list_learnings(category=category, active_only=active_only)
            all_items = style_memory.list_learnings()
            counts = {
                "roteiro": sum(1 for i in all_items if i["category"] == "roteiro"),
                "roteiro_active": sum(1 for i in all_items if i["category"] == "roteiro" and i["is_active"]),
                "descricao": sum(1 for i in all_items if i["category"] == "descricao"),
                "descricao_active": sum(1 for i in all_items if i["category"] == "descricao" and i["is_active"]),
            }
            return {"status": "success", "items": items, "counts": counts}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao listar memória de estilo: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/style-memory/learn")
    def learn_style_endpoint(req: StyleLearnRequest):
        """Analisa Diff (Antes x Depois) e extrai regra de estilo na categoria informada."""
        try:
            item = style_memory.analyze_and_learn(
                category=req.category,
                original_text=req.original_text,
                corrected_text=req.corrected_text,
                custom_note=req.custom_note,
                manual_rule=req.manual_rule,
                provider=req.provider or "gemini"
            )
            return {"status": "success", "item": item}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao registrar aprendizado de estilo: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.patch("/api/style-memory/{learning_id}")
    def update_style_memory_endpoint(learning_id: int, req: StyleLearningUpdateRequest):
        """Atualiza regra aprendida ou alterna status ativo/inativo."""
        try:
            if req.learned_rule is not None:
                item = style_memory.update_learning(
                    learning_id=learning_id,
                    learned_rule=req.learned_rule,
                    rationale=req.rationale,
                    is_active=req.is_active
                )
            elif req.is_active is not None:
                item = style_memory.toggle_learning(learning_id=learning_id, is_active=req.is_active)
            else:
                raise ValueError("Informe 'is_active' ou 'learned_rule' para atualizar.")
            return {"status": "success", "item": item}
        except ValueError as ve:
            status_code = 404 if "não encontrado" in str(ve).lower() else 400
            raise HTTPException(status_code=status_code, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao atualizar aprendizado {learning_id}: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.delete("/api/style-memory/{learning_id}")
    def delete_style_memory_endpoint(learning_id: int):
        """Remove permanentemente um aprendizado de estilo."""
        deleted = style_memory.delete_learning(learning_id)
        if not deleted:
            raise HTTPException(status_code=404, detail=f"Aprendizado {learning_id} não encontrado.")
        return {"status": "success", "deleted_id": learning_id}

    # =========================================================================
    # ROTAS UNIFICADAS DO ESTÚDIO & INDEXADOR EM BACKGROUND
    # =========================================================================

    @app.get("/api/bd-livros")
    def list_bd_livros_endpoint(theme: Optional[str] = None, q: Optional[str] = None):
        """Retorna o catálogo do BD Livros DNZZ (34 livros, links do Drive e URL do NotebookLM)."""
        try:
            from backend.app.bd_livros import bd_livros_indexer
            return {"status": "success", **bd_livros_indexer.list_books(theme=theme, query=q)}
        except Exception as e:
            logger.error(f"Erro ao listar BD Livros: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.get("/api/bd-livros/sugestoes")
    def bd_livros_sugestoes_endpoint(tema: str, subtema: Optional[str] = Query(None)):
        """Retorna livros sugeridos com ranking pré-calculado por subtema (quando disponível), nota (1 a 3), gancho e contador de uso."""
        try:
            from backend.app.bd_livros import bd_livros_indexer
            return bd_livros_indexer.get_sugestoes(tema=tema, subtema=subtema or "")
        except Exception as e:
            logger.error(f"Erro ao buscar sugestões do BD Livros: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/bd-livros/rankear")
    def bd_livros_rankear_endpoint(req: BDLivrosRankearRequest):
        """Rankeia sob demanda os Top 6 livros via IA considerando instrução extra, tema livre e objetivo."""
        try:
            from backend.app.bd_livros import bd_livros_indexer
            return bd_livros_indexer.rank_books_with_ai(
                tema=req.tema,
                subtema=req.subtema,
                objetivo=req.objetivo,
                instrucao_extra=req.instrucao_extra,
                provider=req.provider or "gemini",
            )
        except Exception as e:
            logger.error(f"Erro ao rankear livros com IA: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/bd-livros/prompt")
    def bd_livros_prompt_endpoint(req: BDLivrosPromptRequest):
        """Monta o prompt estruturado para colar no NotebookLM (sem LLM)."""
        try:
            from backend.app.bd_livros import bd_livros_indexer
            prompt = bd_livros_indexer.build_notebooklm_prompt(
                tema=req.tema,
                conceito_chave=req.conceito_chave or "",
                perguntas_publico=req.perguntas_publico,
                a_resumo=req.a_resumo,
                r_citacoes=req.r_citacoes,
                objetivo=req.objetivo,
                livros=req.livros,
                tipos=req.tipos,
                resposta_anterior=req.resposta_anterior or "",
            )
            return {"prompt": prompt}
        except Exception as e:
            logger.error(f"Erro ao montar prompt BD Livros: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/bd-livros/uso")
    def bd_livros_record_uso_endpoint(req: BDLivrosUsoRequest):
        """Registra 1 uso por livro marcado ao colar o retorno [L]."""
        try:
            from backend.app.bd_livros import bd_livros_indexer
            registros = bd_livros_indexer.record_uso(
                livros=req.livros,
                tema=req.tema,
                objetivo=req.objetivo,
                tipo_pergunta=req.tipo_pergunta,
            )
            return {"status": "success", "registros": registros}
        except Exception as e:
            logger.error(f"Erro ao registrar uso BD Livros: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.delete("/api/bd-livros/uso/{uso_id}")
    def bd_livros_delete_uso_endpoint(uso_id: str):
        """Remove um registro de uso (desfazer colagem errada)."""
        try:
            from backend.app.bd_livros import bd_livros_indexer
            ok = bd_livros_indexer.delete_uso(uso_id)
            if not ok:
                raise HTTPException(status_code=404, detail="Registro de uso não encontrado")
            return {"status": "success", "deleted_id": uso_id}
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Erro ao remover uso BD Livros: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.get("/api/index/themes")
    def list_index_themes_endpoint():
        """Lista todos os temas de perguntas do público indexados no acervo (sem filtro de [A]/[R])."""
        try:
            from backend.app.topic_indexer import topic_indexer
            themes = topic_indexer.list_indexed_themes()
            return {"status": "success", "themes": themes}
        except Exception as e:
            logger.error(f"Erro ao listar temas indexados: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.get("/api/acervo/conteudos")
    def search_acervo_conteudos_endpoint(
        q: Optional[str] = Query(None),
        limit: int = Query(40, ge=1, le=200),
    ):
        """Busca dinâmica em Conteúdos Já Feitos ([A]) sem depender do filtro do Index."""
        try:
            from backend.app.topic_indexer import topic_indexer
            items = topic_indexer.search_acervo_titles(query=q or "", limit=limit)
            return {"status": "success", "items": items, "total": len(items)}
        except Exception as e:
            logger.error(f"Erro ao buscar conteúdos anteriores: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.get("/api/index/status")
    def get_index_status_endpoint():
        """Retorna o status da indexação em background."""
        from backend.app.topic_indexer import topic_indexer
        return topic_indexer.get_status()

    @app.post("/api/index/run")
    def run_index_endpoint(req: IndexRunRequest):
        """Dispara a indexação de novas perguntas do público (em background ou síncrona)."""
        from backend.app.topic_indexer import topic_indexer
        try:
            if req.background:
                return topic_indexer.start_background_index(
                    theme_name=req.theme_name,
                    raw_questions_text=req.raw_questions_text,
                    provider=req.provider or "gemini",
                )
            return topic_indexer.run_index_sync(
                theme_name=req.theme_name,
                raw_questions_text=req.raw_questions_text,
                provider=req.provider or "gemini",
            )
        except RuntimeError as re_err:
            raise HTTPException(status_code=409, detail=str(re_err))
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao executar indexação: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/studio/analyze-objectives")
    def studio_analyze_objectives_endpoint(req: StudioAnalyzeObjectivesRequest):
        """Avalia na escala 1 a 4 a aderência do conjunto marcado aos 6 Objetivos Estratégicos."""
        try:
            analysis = script_writer.analyze_objectives(
                theme_title=req.theme_title,
                conceito_chave=req.conceito_chave,
                perguntas_publico=req.perguntas_publico,
                conteudos_anteriores=req.conteudos_anteriores,
                citacoes_readwise=req.citacoes_readwise,
                provider=req.provider or "gemini",
            )
            return {"status": "success", "analysis": analysis}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao analisar aderência dos objetivos: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/studio/audit-steps")
    def studio_audit_steps_endpoint(req: StudioAuditStepsRequest):
        """Passa o roteiro gerado pela Esteira dos 4 Steps (escala 1 a 4) e sugere versão lapidada."""
        try:
            audit = script_writer.audit_script_steps(
                format_type=req.format_type,
                script_text=req.script_text,
                objective=req.objective,
                theme_title=req.theme_title,
                conceito_chave=req.conceito_chave,
                conteudos_anteriores=req.conteudos_anteriores,
                citacoes_readwise=req.citacoes_readwise,
                livros_l=req.livros_l,
                omit_book_author=req.omit_book_author,
                provider=req.provider or "gemini",
            )
            return {"status": "success", "audit": audit}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao auditar roteiro nos 4 steps: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/studio/generate")
    def studio_generate_endpoint(req: StudioGenerateRequest):
        """Gera conteúdo unificado para Vídeo Longo (2min), Vídeo Curto (20s) ou Carrossel (texto)."""
        try:
            data = script_writer.generate_unified_content(
                format_type=req.format_type,
                theme_title=req.theme_title,
                conceito_chave=req.conceito_chave,
                perguntas_publico=req.perguntas_publico,
                conteudos_anteriores=req.conteudos_anteriores,
                citacoes_readwise=req.citacoes_readwise,
                livros_l=req.livros_l,
                custom_instructions=req.custom_instructions,
                objective=req.objective,
                omit_book_author=req.omit_book_author,
                seed_prompt=req.seed_prompt,
                counterintuitive_hook=req.counterintuitive_hook,
                full_metaphor_mode=req.full_metaphor_mode,
                metaphor_subject=req.metaphor_subject,
                provider=req.provider or "gemini",
            )
            return {"status": "success", "content": data}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao gerar conteúdo no Estúdio: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/studio/photo-caption")
    def studio_photo_caption_endpoint(req: StudioPhotoCaptionRequest):
        """Gera descrição reflexiva para foto autoral com viés ('inspirar' ou 'agendar_tarot')."""
        try:
            return photo_studio.generate_photo_caption_with_bias(
                file_id=req.file_id,
                bias=req.bias,
                custom_instructions=req.custom_instructions,
                provider=req.provider or "gemini",
            )
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao gerar descrição de foto: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/cover-studio/compose-prompt")
    def compose_cover_prompt_endpoint(req: ComposeCoverPromptRequest):
        """Constrói prompt de capa DNZZ flexível com opções modulares escolhidas pelo usuário."""
        from backend.app.cover_studio import compose_custom_cover_prompt
        try:
            return compose_custom_cover_prompt(
                style_group=req.style_group,
                pose_or_element=req.pose_or_element,
                lighting_mood=req.lighting_mood,
                framing=req.framing,
                theme=req.theme,
                script_text=req.script_text,
            )
        except Exception as e:
            logger.error(f"Erro ao compor prompt de capa: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    @app.post("/api/studio/save-notion")
    def studio_save_notion_endpoint(req: StudioSaveNotionRequest):
        """Salva qualquer formato gerado no Estúdio Unificado diretamente no Notion."""
        try:
            res = script_writer.save_unified_content_to_notion(
                format_type=req.format_type,
                title=req.title,
                main_text=req.main_text,
                slides=req.slides,
                caption_text=req.caption_text,
                hashtags=req.hashtags,
                cover_prompt=req.cover_prompt,
                cover_file_path=req.cover_file_path,
                cover_image_ref=req.cover_image_ref,
                bias=req.bias,
                produto=req.produto,
                objetivo=req.objetivo,
                tipo_conteudo=req.tipo_conteudo,
                status_notion=req.status_notion,
                data_gravar=req.data_gravar,
                data_publicacao=req.data_publicacao,
                file_id=req.file_id,
                video_path=req.video_path,
                target_page_id=req.target_page_id,
                sync_drive=req.sync_drive,
            )
            if req.quote_id:
                try:
                    readwise_indexer.update_quote_status(req.quote_id, status="postado")
                except Exception:
                    pass
            try:
                from backend.app.usage_log import usage_log
                if req.format_type == "foto_autoral" and req.file_id:
                    with db.get_connection() as conn:
                        f_row = conn.execute("SELECT filename FROM files WHERE id = ?", (req.file_id,)).fetchone()
                        if f_row and f_row["filename"]:
                            usage_log.record_usage(
                                item_type="foto",
                                identifier=f_row["filename"],
                                title=req.title,
                                format_type=req.format_type,
                                notion_url=res.get("notion_url"),
                                gdrive_url=res.get("gdrive_web_url"),
                            )
                elif req.format_type == "frase_readwise" and req.quote_id:
                    usage_log.record_usage(
                        item_type="frase",
                        identifier=f"quote:{req.quote_id}",
                        title=req.title,
                        format_type=req.format_type,
                        notion_url=res.get("notion_url"),
                        gdrive_url=res.get("gdrive_web_url"),
                    )
                else:
                    usage_log.record_usage(
                        item_type="tema",
                        identifier=req.title,
                        title=req.title,
                        format_type=req.format_type,
                        notion_url=res.get("notion_url"),
                        gdrive_url=res.get("gdrive_web_url"),
                    )
            except Exception as e_log:
                logger.warning(f"Erro ao registrar usage_log automático: {e_log}")
            return res
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        except Exception as e:
            logger.error(f"Erro ao salvar no Notion pelo Estúdio: {e}")
            raise HTTPException(status_code=500, detail=str(e))

    # =========================================================================
    # LOG DE CONTEÚDOS JÁ FEITOS (FOTOS POR NOME, FRASES E TEMAS/CAMINHOS)
    # =========================================================================

    @app.get("/api/usage-log")
    def list_usage_log_endpoint(
        item_type: Optional[str] = Query(None),
        limit: int = Query(200, ge=1, le=1000),
    ):
        from backend.app.usage_log import usage_log
        try:
            items = usage_log.list_logs(item_type=item_type, limit=limit)
            return {
                "status": "success",
                "items": items,
                "used_fotos": sorted(usage_log.get_used_identifiers("foto")),
                "used_frases": sorted(usage_log.get_used_identifiers("frase")),
                "used_temas": sorted(usage_log.get_used_identifiers("tema")),
            }
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))

    @app.post("/api/usage-log")
    def create_usage_log_endpoint(req: UsageLogCreateRequest):
        from backend.app.usage_log import usage_log
        try:
            item = usage_log.record_usage(
                item_type=req.item_type,
                identifier=req.identifier,
                title=req.title,
                format_type=req.format_type,
                notion_url=req.notion_url,
                gdrive_url=req.gdrive_url,
                notes=req.notes,
            )
            if req.item_type == "frase" and req.quote_id:
                try:
                    readwise_indexer.update_quote_status(req.quote_id, status="postado")
                except Exception:
                    pass
            return {"status": "success", "item": item}
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))

    @app.delete("/api/usage-log/{log_id}")
    def delete_usage_log_endpoint(log_id: int):
        from backend.app.usage_log import usage_log
        if not usage_log.delete_log(log_id):
            raise HTTPException(status_code=404, detail="Registro não encontrado no log.")
        return {"status": "success", "deleted_id": log_id}


    # Mount frontend static files if dist exists
    frontend_dist = Path(__file__).parent.parent.parent / "frontend" / "dist"
    if frontend_dist.exists():
        app.mount("/", StaticFiles(directory=str(frontend_dist), html=True), name="frontend")

    return app

app = create_app()
