import os
import tempfile
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.config import BASE_DATA_DIR
from backend.app.database import DatabaseManager
from backend.app.media import MediaProcessor
from backend.app.scanner import FolderScanner
from backend.app.main import create_app

def create_sample_img(path: str):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img = Image.new("RGB", (300, 200), color="blue")
    img.save(path)

@pytest.fixture
def test_setup():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        previews_dir = os.path.join(tmpdir, "previews")
        backups_dir = os.path.join(tmpdir, "backups")
        media_folder = os.path.join(tmpdir, "media")
        os.makedirs(media_folder, exist_ok=True)

        img1 = os.path.join(media_folder, "test1.jpg")
        create_sample_img(img1)

        db = DatabaseManager(db_path=db_path)
        db.init_db()
        media = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=previews_dir)
        scanner = FolderScanner(db_manager=db, media_processor=media)

        app = create_app(db_manager=db, media_processor=media, scanner=scanner, backups_dir=backups_dir)
        client = TestClient(app)

        yield {
            "client": client,
            "db": db,
            "media_folder": media_folder,
            "img1": img1
        }

def test_api_folder_crud_and_scan(test_setup):
    client = test_setup["client"]
    media_folder = test_setup["media_folder"]

    # 1. Register folder
    res = client.post("/api/folders", json={"folder_path": media_folder, "include_subfolders": True})
    assert res.status_code == 200
    folder_data = res.json()
    folder_id = folder_data["id"]
    assert folder_data["folder_path"] == os.path.realpath(media_folder)

    # 2. List folders
    res = client.get("/api/folders")
    assert res.status_code == 200
    assert len(res.json()) == 1

    # 3. Trigger scan synchronously for testing
    res = client.post(f"/api/folders/{folder_id}/scan?sync=true")
    assert res.status_code == 200
    scan_res = res.json()
    assert scan_res["indexed"] == 1

    # 4. List files in gallery
    res = client.get("/api/files")
    assert res.status_code == 200
    files = res.json()["items"]
    assert len(files) == 1
    file_id = files[0]["id"]
    assert files[0]["filename"] == "test1.jpg"

    # 5. File details
    res = client.get(f"/api/files/{file_id}")
    assert res.status_code == 200
    details = res.json()
    assert details["status"] == "available"
    assert details["thumbnail_url"] is not None

    # 6. Preview endpoint
    res = client.get(f"/api/files/{file_id}/preview")
    assert res.status_code == 200
    assert res.headers["content-type"] == "image/webp"

    # 7. System info
    res = client.get("/api/system/info")
    assert res.status_code == 200
    info = res.json()
    assert info["total_files"] == 1
    assert info["available_files"] == 1

def test_api_backup_endpoint(test_setup):
    client = test_setup["client"]
    res = client.post("/api/backup")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert os.path.exists(data["backup_path"])

def test_api_reveal_security_check(test_setup):
    client = test_setup["client"]
    media_folder = test_setup["media_folder"]

    res = client.post("/api/folders", json={"folder_path": media_folder})
    folder_id = res.json()["id"]
    client.post(f"/api/folders/{folder_id}/scan?sync=true")

    files = client.get("/api/files").json()["items"]
    file_id = files[0]["id"]

    # Reveal endpoint should succeed for a file inside registered folder
    # Note: On CI/headless mac it runs `open -R`, but let's test that endpoint handles it
    res = client.post(f"/api/files/{file_id}/reveal")
    assert res.status_code == 200
    assert res.json()["status"] == "success"

def test_api_folder_delete_unlink(test_setup):
    client = test_setup["client"]
    media_folder = test_setup["media_folder"]
    img1 = test_setup["img1"]

    # 1. Register folder
    res = client.post("/api/folders", json={"folder_path": media_folder})
    assert res.status_code == 200
    folder_id = res.json()["id"]

    # 2. Scan to index files
    client.post(f"/api/folders/{folder_id}/scan?sync=true")
    files_before = client.get("/api/files").json()["items"]
    assert len(files_before) == 1

    # 3. Delete / unlink folder via API
    res = client.delete(f"/api/folders/{folder_id}")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "success"
    assert "desvinculada" in data["message"]

    # 4. Folder should no longer be listed
    folders = client.get("/api/folders").json()
    assert not any(f["id"] == folder_id for f in folders)

    # 5. Cataloged files for that folder should be removed from database
    files_after = client.get("/api/files").json()["items"]
    assert len(files_after) == 0

    # 6. CRUCIAL SAFETY: Physical file on disk must NOT be touched
    assert os.path.exists(img1), "Physical file on disk must NEVER be deleted when unlinking folder"

    # 7. 404 on deleting non-existent folder
    res_404 = client.delete(f"/api/folders/{folder_id}")
    assert res_404.status_code == 404

def test_api_reset_editorial(test_setup):
    client = test_setup["client"]
    db = test_setup["db"]
    media_folder = test_setup["media_folder"]

    # 1. Register folder and scan
    res = client.post("/api/folders", json={"folder_path": media_folder})
    assert res.status_code == 200
    folder_id = res.json()["id"]
    client.post(f"/api/folders/{folder_id}/scan?sync=true")

    files = client.get("/api/files").json()["items"]
    assert len(files) == 1
    file_id = files[0]["id"]

    # 2. Insert mock ai_analyses and derived_materials
    with db.get_connection() as conn:
        conn.execute("INSERT OR REPLACE INTO ai_analyses (file_id, result_json) VALUES (?, ?)", (file_id, '{"mock": "data"}'))
        conn.execute(
            """
            INSERT INTO derived_materials (file_id, material_type, title, video_filename)
            VALUES (?, 'corte_video', 'Corte Teste', 'corte_teste.mp4')
            """,
            (file_id,)
        )

    # Verify rows exist
    with db.get_connection() as conn:
        assert conn.execute("SELECT count(*) FROM ai_analyses WHERE file_id = ?", (file_id,)).fetchone()[0] == 1
        assert conn.execute("SELECT count(*) FROM derived_materials WHERE file_id = ?", (file_id,)).fetchone()[0] == 1

    # 3. Call reset-editorial with clear_derived=True
    res_reset = client.post(f"/api/files/{file_id}/reset-editorial", json={"clear_derived": True, "reindex_speech": False})
    assert res_reset.status_code == 200
    data = res_reset.json()
    assert data["status"] == "success"
    assert data["cleared_derived"] is True

    # 4. Verify rows were cleared
    with db.get_connection() as conn:
        assert conn.execute("SELECT count(*) FROM ai_analyses WHERE file_id = ?", (file_id,)).fetchone()[0] == 0
        assert conn.execute("SELECT count(*) FROM derived_materials WHERE file_id = ?", (file_id,)).fetchone()[0] == 0


