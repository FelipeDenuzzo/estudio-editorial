import pytest
from pathlib import Path
from backend.app.notion_publisher import (
    resolve_gdrive_cloud_info,
    prepare_instagram_feed_image,
    clean_editorial_title,
    PARENT_CONTEUDO_FINAL_CLOUD_ID,
)

def test_clean_editorial_title():
    t = clean_editorial_title("arte_passando_-_quadrado(1)-Cover")
    assert "Arte passando" in t

def test_resolve_gdrive_cloud_info_parent_fallback():
    # Folder that does not exist in DriveFS should safely return parent Conteudo final URL
    res = resolve_gdrive_cloud_info("Pasta Totalmente Inexistente 999999")
    assert res is not None
    assert PARENT_CONTEUDO_FINAL_CLOUD_ID in res["folder_url"]
    assert res["folder_url"].startswith("https://drive.google.com/drive/folders/")

def test_resolve_gdrive_cloud_info_existing_folder():
    # Test with folder known to exist in DriveFS
    res = resolve_gdrive_cloud_info("O Voo e a Calma - Aurora da Essência")
    assert res is not None
    assert "https://drive.google.com/drive/folders/" in res["folder_url"]
    assert "files" in res
    # Should have resolved direct links to individual files
    assert len(res["files"]) > 0

