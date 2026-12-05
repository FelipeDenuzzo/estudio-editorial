import os
import shutil
import tempfile
import pytest
from PIL import Image

from backend.app.database import DatabaseManager
from backend.app.media import MediaProcessor
from backend.app.scanner import FolderScanner

def create_sample_image(path: str, color="red"):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img = Image.new("RGB", (400, 300), color=color)
    img.save(path)

def test_scanner_default_instantiation():
    scanner = FolderScanner()
    assert scanner.db is not None
    assert scanner.media is not None

def test_scanner_basic_scan_and_indexing():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        previews_dir = os.path.join(tmpdir, "previews")
        scan_folder = os.path.join(tmpdir, "media_folder")
        os.makedirs(scan_folder, exist_ok=True)

        img1 = os.path.join(scan_folder, "photo1.jpg")
        img2 = os.path.join(scan_folder, "sub", "photo2.png")
        create_sample_image(img1, "blue")
        create_sample_image(img2, "green")

        db = DatabaseManager(db_path=db_path)
        db.init_db()
        media = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=previews_dir)
        scanner = FolderScanner(db_manager=db, media_processor=media)

        # Register folder
        with db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("INSERT INTO folders (folder_path, include_subfolders) VALUES (?, 1)", (scan_folder,))
            folder_id = cur.lastrowid

        stats = scanner.scan_folder(folder_id)
        assert stats["total_scanned"] == 2
        assert stats["indexed"] == 2
        assert stats["errors"] == 0

        # Verify database contents
        with db.get_connection() as conn:
            rows = conn.execute("SELECT filename, file_path, status, file_hash FROM files ORDER BY filename").fetchall()
            assert len(rows) == 2
            assert rows[0]["filename"] == "photo1.jpg"
            assert rows[0]["status"] == "available"
            assert rows[1]["filename"] == "photo2.png"
            assert rows[1]["status"] == "available"

def test_scanner_preserves_duplicates_in_different_paths():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        scan_folder = os.path.join(tmpdir, "media_folder")
        os.makedirs(scan_folder, exist_ok=True)

        img1 = os.path.join(scan_folder, "original.jpg")
        img2 = os.path.join(scan_folder, "copy_subfolder", "copy.jpg")
        create_sample_image(img1, "purple")
        os.makedirs(os.path.dirname(img2), exist_ok=True)
        shutil.copy2(img1, img2)

        db = DatabaseManager(db_path=db_path)
        db.init_db()
        media = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)
        scanner = FolderScanner(db_manager=db, media_processor=media)

        with db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("INSERT INTO folders (folder_path, include_subfolders) VALUES (?, 1)", (scan_folder,))
            folder_id = cur.lastrowid

        stats = scanner.scan_folder(folder_id)
        assert stats["total_scanned"] == 2

        with db.get_connection() as conn:
            rows = conn.execute("SELECT filename, file_path, file_hash FROM files ORDER BY filename").fetchall()
            assert len(rows) == 2
            # Same hash, different paths preserved!
            assert rows[0]["file_hash"] == rows[1]["file_hash"]
            assert rows[0]["file_path"] != rows[1]["file_path"]

def test_scanner_incremental_skips_unchanged():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        scan_folder = os.path.join(tmpdir, "media_folder")
        os.makedirs(scan_folder, exist_ok=True)

        img1 = os.path.join(scan_folder, "photo1.jpg")
        create_sample_image(img1, "yellow")

        db = DatabaseManager(db_path=db_path)
        db.init_db()
        media = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)
        scanner = FolderScanner(db_manager=db, media_processor=media)

        with db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("INSERT INTO folders (folder_path) VALUES (?)", (scan_folder,))
            folder_id = cur.lastrowid

        stats1 = scanner.scan_folder(folder_id)
        assert stats1["indexed"] == 1
        assert stats1["skipped_unchanged"] == 0

        # Second scan without modification should skip unchanged
        stats2 = scanner.scan_folder(folder_id)
        assert stats2["indexed"] == 0
        assert stats2["skipped_unchanged"] == 1

def test_scanner_detects_missing_file_without_deleting_record():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        scan_folder = os.path.join(tmpdir, "media_folder")
        os.makedirs(scan_folder, exist_ok=True)

        img1 = os.path.join(scan_folder, "photo1.jpg")
        img2 = os.path.join(scan_folder, "photo2.jpg")
        create_sample_image(img1, "orange")
        create_sample_image(img2, "red")

        db = DatabaseManager(db_path=db_path)
        db.init_db()
        media = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)
        scanner = FolderScanner(db_manager=db, media_processor=media)

        with db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("INSERT INTO folders (folder_path) VALUES (?)", (scan_folder,))
            folder_id = cur.lastrowid

        scanner.scan_folder(folder_id)

        # Now remove photo2 from disk
        os.remove(img2)

        # Re-scan
        stats = scanner.scan_folder(folder_id)
        assert stats["marked_missing"] == 1

        with db.get_connection() as conn:
            rows = conn.execute("SELECT filename, status FROM files ORDER BY filename").fetchall()
            assert len(rows) == 2
            assert rows[0]["filename"] == "photo1.jpg"
            assert rows[0]["status"] == "available"
            assert rows[1]["filename"] == "photo2.jpg"
            assert rows[1]["status"] == "missing"

def test_scanner_rejects_symlinks_outside_folder():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        thumbs_dir = os.path.join(tmpdir, "thumbs")
        scan_folder = os.path.join(tmpdir, "media_folder")
        secret_folder = os.path.join(tmpdir, "secret_folder")
        os.makedirs(scan_folder, exist_ok=True)
        os.makedirs(secret_folder, exist_ok=True)

        secret_file = os.path.join(secret_folder, "secret.jpg")
        create_sample_image(secret_file, "black")

        # Symlink pointing outside scan_folder
        symlink_file = os.path.join(scan_folder, "link_to_secret.jpg")
        os.symlink(secret_file, symlink_file)

        db = DatabaseManager(db_path=db_path)
        db.init_db()
        media = MediaProcessor(thumbnails_dir=thumbs_dir, previews_dir=thumbs_dir)
        scanner = FolderScanner(db_manager=db, media_processor=media)

        with db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("INSERT INTO folders (folder_path) VALUES (?)", (scan_folder,))
            folder_id = cur.lastrowid

        stats = scanner.scan_folder(folder_id)
        assert stats["rejected_symlinks"] == 1

        with db.get_connection() as conn:
            rows = conn.execute("SELECT filename FROM files").fetchall()
            assert len(rows) == 0
