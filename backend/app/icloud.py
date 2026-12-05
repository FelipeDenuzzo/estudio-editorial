import logging
import os
import subprocess
import time
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
ICLOUD_TOOL_PATH = PROJECT_ROOT / "bin" / "icloud_tool"

def is_icloud_path(file_path: str) -> bool:
    """Returns True if the path is located within macOS iCloud Drive."""
    return "Mobile Documents/com~apple~CloudDocs" in file_path

def get_icloud_status(file_path: str) -> Optional[str]:
    """
    Returns 'downloaded', 'dataless', or None (if not an iCloud file or tool unavailable).
    """
    if not is_icloud_path(file_path) or not ICLOUD_TOOL_PATH.exists():
        return None

    try:
        res = subprocess.run(
            [str(ICLOUD_TOOL_PATH), "status", file_path],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0:
            out = res.stdout.strip().lower()
            if out in ("downloaded", "dataless"):
                return out
        return None
    except Exception as e:
        logger.warning(f"Erro ao verificar status do iCloud para {file_path}: {e}")
        return None

def evict_icloud_file(file_path: str) -> bool:
    """
    Removes the local download of an iCloud Drive file, freeing local HD space
    while keeping the file safely in iCloud (exact behavior of Finder's 'Remover Download').
    """
    if not is_icloud_path(file_path) or not ICLOUD_TOOL_PATH.exists():
        return False

    try:
        res = subprocess.run(
            [str(ICLOUD_TOOL_PATH), "evict", file_path],
            capture_output=True,
            text=True,
            timeout=10,
        )
        if res.returncode == 0:
            logger.info(f"Local download removido com sucesso (HD liberado): {file_path}")
            return True
        else:
            logger.warning(f"Falha ao remover download de {file_path}: {res.stderr}")
            return False
    except Exception as e:
        logger.error(f"Erro ao chamar icloud_tool evict para {file_path}: {e}")
        return False

def ensure_icloud_downloaded(file_path: str, max_wait_seconds: int = 120) -> bool:
    """
    If the file is dataless in iCloud, triggers download and waits until it is fully downloaded.
    """
    if not is_icloud_path(file_path) or not ICLOUD_TOOL_PATH.exists():
        return True

    status = get_icloud_status(file_path)
    if status == "downloaded":
        return True

    if status == "dataless":
        logger.info(f"Arquivo está apenas na nuvem. Baixando temporariamente do iCloud: {file_path}")
        try:
            subprocess.run(
                [str(ICLOUD_TOOL_PATH), "download", file_path],
                capture_output=True,
                text=True,
                timeout=10,
            )
        except Exception as e:
            logger.error(f"Erro ao iniciar download de {file_path}: {e}")
            return False

        # Wait until downloaded
        start_time = time.time()
        while time.time() - start_time < max_wait_seconds:
            time.sleep(1)
            curr = get_icloud_status(file_path)
            if curr == "downloaded":
                logger.info(f"Download do iCloud concluído com sucesso: {file_path}")
                return True
            # Also check if file exists and has actual data on disk (not dataless)
            if curr != "dataless" and os.path.exists(file_path) and os.path.getsize(file_path) > 1024:
                logger.info(f"Arquivo do iCloud já está presente e acessível no disco: {file_path}")
                return True

        logger.warning(f"Timeout aguardando download do iCloud para: {file_path}")
        return False

    return True

