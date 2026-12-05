import os
from pathlib import Path

# Base persistent directory outside the repository and original media folders
BASE_DATA_DIR = Path(os.environ.get("ACERVO_DATA_DIR", Path.home() / ".acervo-editorial")).resolve()

DEFAULT_DB_PATH = BASE_DATA_DIR / "acervo.db"
THUMBNAILS_DIR = BASE_DATA_DIR / "thumbnails"
PREVIEWS_DIR = BASE_DATA_DIR / "previews"
BACKUPS_DIR = BASE_DATA_DIR / "backups"

def ensure_data_directories():
    BASE_DATA_DIR.mkdir(parents=True, exist_ok=True)
    THUMBNAILS_DIR.mkdir(parents=True, exist_ok=True)
    PREVIEWS_DIR.mkdir(parents=True, exist_ok=True)
    BACKUPS_DIR.mkdir(parents=True, exist_ok=True)
