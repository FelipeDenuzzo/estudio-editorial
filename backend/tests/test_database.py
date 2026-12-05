import os
import sqlite3
import tempfile
import pytest

from backend.app.database import DatabaseManager

def test_database_init_and_tables():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        db = DatabaseManager(db_path=db_path)
        db.init_db()

        assert os.path.exists(db_path)
        with db.get_connection() as conn:
            cursor = conn.cursor()
            # Verify tables exist
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table'")
            tables = {row[0] for row in cursor.fetchall()}
            assert "folders" in tables
            assert "files" in tables
            assert "contents" in tables
            assert "content_files" in tables
            assert "publications" in tables

            # Verify foreign keys are enabled
            cursor.execute("PRAGMA foreign_keys")
            assert cursor.fetchone()[0] == 1

def test_database_backup_api():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        backup_dir = os.path.join(tmpdir, "backups")
        os.makedirs(backup_dir, exist_ok=True)

        db = DatabaseManager(db_path=db_path)
        db.init_db()

        # Insert a sample folder
        with db.get_connection() as conn:
            conn.execute(
                "INSERT INTO folders (folder_path, include_subfolders, is_active) VALUES (?, ?, ?)",
                ("/tmp/sample", 1, 1)
            )

        backup_file = db.create_backup(backup_dir=backup_dir)
        assert os.path.exists(backup_file)

        # Verify integrity of backup
        b_conn = sqlite3.connect(backup_file)
        b_cursor = b_conn.cursor()
        b_cursor.execute("PRAGMA integrity_check")
        assert b_cursor.fetchone()[0] == "ok"

        # Check content in backup
        b_cursor.execute("SELECT folder_path FROM folders")
        assert b_cursor.fetchone()[0] == "/tmp/sample"
        b_conn.close()

def test_folders_soft_delete_preserves_files():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test.db")
        db = DatabaseManager(db_path=db_path)
        db.init_db()

        with db.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("INSERT INTO folders (folder_path) VALUES ('/tmp/f1')")
            folder_id = cur.lastrowid
            cur.execute("""
                INSERT INTO files (folder_id, file_path, filename, extension, mime_type, file_size, file_hash)
                VALUES (?, '/tmp/f1/a.jpg', 'a.jpg', '.jpg', 'image/jpeg', 1000, 'hash123')
            """, (folder_id,))

            # Soft delete folder
            cur.execute("UPDATE folders SET is_active = 0 WHERE id = ?", (folder_id,))
            
            # File still exists in database
            cur.execute("SELECT filename FROM files WHERE id = 1")
            assert cur.fetchone()[0] == "a.jpg"
