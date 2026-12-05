import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Optional

from backend.app.config import DEFAULT_DB_PATH, BACKUPS_DIR, ensure_data_directories

SCHEMA_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS folders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folder_path TEXT UNIQUE NOT NULL,
    include_subfolders INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    last_scanned_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE RESTRICT,
    file_path TEXT UNIQUE NOT NULL,
    filename TEXT NOT NULL,
    extension TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_hash TEXT NOT NULL,
    created_at_disk DATETIME,
    modified_at_disk DATETIME,
    width INTEGER,
    height INTEGER,
    duration_seconds REAL,
    thumbnail_path TEXT,
    preview_path TEXT,
    status TEXT NOT NULL DEFAULT 'available',
    error_message TEXT,
    scanned_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_files_hash ON files(file_hash);
CREATE INDEX IF NOT EXISTS idx_files_status ON files(status);
CREATE INDEX IF NOT EXISTS idx_files_folder ON files(folder_id);

CREATE TABLE IF NOT EXISTS contents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT,
    themes TEXT NOT NULL DEFAULT '[]',
    confirmed_format TEXT NOT NULL DEFAULT 'Ainda não definido',
    suggested_formats TEXT DEFAULT '[]',
    caption_text TEXT,
    production_status TEXT NOT NULL DEFAULT 'a_revisar',
    publication_review_status TEXT NOT NULL DEFAULT 'desconhecido',
    origin TEXT NOT NULL DEFAULT 'manual',
    human_reviewed INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS content_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_id INTEGER NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
    file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    UNIQUE(content_id, file_id)
);

CREATE TABLE IF NOT EXISTS publications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_id INTEGER NOT NULL REFERENCES contents(id) ON DELETE CASCADE,
    social_network TEXT NOT NULL,
    profile TEXT NOT NULL,
    format_used TEXT NOT NULL,
    published_at DATETIME,
    post_link TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS video_speech_index (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    segment_index INTEGER NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    text TEXT NOT NULL,
    pause_after_sec REAL DEFAULT 0.0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_speech_file_id ON video_speech_index(file_id);

CREATE TABLE IF NOT EXISTS derived_materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    material_type TEXT NOT NULL DEFAULT 'corte_video',
    title TEXT,
    video_path TEXT,
    video_filename TEXT,
    srt_path TEXT,
    thumbnail_path TEXT,
    duration_seconds REAL,
    caption_copy TEXT,
    theme_title TEXT,
    metadata_json TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_analyses (
    file_id INTEGER PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
    result_json TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_derived_materials_file_id ON derived_materials(file_id);
CREATE INDEX IF NOT EXISTS idx_derived_materials_type ON derived_materials(material_type);

CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quote_text TEXT NOT NULL,
    quote_hash TEXT UNIQUE NOT NULL,
    author TEXT,
    book_title TEXT,
    category TEXT,
    source_location TEXT,
    user_notes TEXT,
    theme TEXT NOT NULL DEFAULT 'Geral',
    tags TEXT DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'disponivel',
    posted_at DATETIME,
    generated_caption TEXT,
    notion_page_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_quotes_hash ON quotes(quote_hash);
CREATE INDEX IF NOT EXISTS idx_quotes_theme ON quotes(theme);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status);
CREATE INDEX IF NOT EXISTS idx_quotes_author ON quotes(author);
CREATE INDEX IF NOT EXISTS idx_quotes_book ON quotes(book_title);

-- Tabela de Aprendizado por Memória de Estilo (Diff Antes x Depois separado por categoria)
CREATE TABLE IF NOT EXISTS style_learnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL CHECK(category IN ('roteiro', 'descricao')),
    original_text TEXT NOT NULL,
    corrected_text TEXT NOT NULL,
    learned_rule TEXT NOT NULL,
    rationale TEXT,
    is_active BOOLEAN DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_style_learnings_category ON style_learnings(category);
CREATE INDEX IF NOT EXISTS idx_style_learnings_active ON style_learnings(is_active);

CREATE TABLE IF NOT EXISTS usage_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_type TEXT NOT NULL CHECK(item_type IN ('foto', 'frase', 'tema', 'conteudo')),
    identifier TEXT NOT NULL,
    title TEXT,
    format_type TEXT,
    notion_url TEXT,
    gdrive_url TEXT,
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_usage_logs_type_ident ON usage_logs(item_type, identifier);
"""

class DatabaseManager:
    def __init__(self, db_path: Optional[str] = None):
        if db_path is None:
            ensure_data_directories()
            self.db_path = str(DEFAULT_DB_PATH)
        else:
            self.db_path = str(db_path)
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self.init_db()

    @contextmanager
    def get_connection(self):
        conn = sqlite3.connect(self.db_path, timeout=30.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_db(self):
        with self.get_connection() as conn:
            conn.executescript(SCHEMA_SQL)
            try:
                conn.execute("ALTER TABLE derived_materials ADD COLUMN notion_page_id TEXT;")
            except sqlite3.OperationalError:
                pass
            try:
                conn.execute("ALTER TABLE derived_materials ADD COLUMN notion_url TEXT;")
            except sqlite3.OperationalError:
                pass

    def create_backup(self, backup_dir: Optional[str] = None) -> str:
        dest_dir = Path(backup_dir) if backup_dir else BACKUPS_DIR
        dest_dir.mkdir(parents=True, exist_ok=True)

        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_file = dest_dir / f"acervo_backup_{timestamp}.db"

        # Safe and transactional SQLite backup API
        source_conn = sqlite3.connect(self.db_path)
        dest_conn = sqlite3.connect(str(backup_file))
        try:
            source_conn.backup(dest_conn)
        finally:
            source_conn.close()
            dest_conn.close()

        # Check integrity of the generated backup
        verify_conn = sqlite3.connect(str(backup_file))
        try:
            cursor = verify_conn.cursor()
            cursor.execute("PRAGMA integrity_check;")
            res = cursor.fetchone()
            if not res or res[0] != "ok":
                raise RuntimeError(f"Integrity check failed for backup: {res}")
        finally:
            verify_conn.close()

        return str(backup_file)

# Global default instance
db_manager = DatabaseManager()
