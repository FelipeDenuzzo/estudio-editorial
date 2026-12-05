import pytest
from fastapi.testclient import TestClient
from pathlib import Path
import tempfile
import json

from backend.app.database import DatabaseManager
from backend.app.readwise_indexer import (
    ReadwiseIndexer,
    classify_theme,
    THEME_PSICOLOGIA,
    THEME_CONSCIENCIA,
    THEME_ARQUETIPOS,
    THEME_SOMBRA,
    THEME_PROPOSITO,
    THEME_ARTE,
    THEME_COMUNICACAO,
)
from backend.app.main import app


def test_theme_classification():
    # 1. Freud -> Psicologia
    theme, tags = classify_theme("Freud (1914) - Obras Completas", "Sigmund Freud", "O inconsciente e o recalque determinam a neurose.")
    assert theme == THEME_PSICOLOGIA
    assert any("Inconsciente" in t or "Recalque" in t for t in tags)

    # 2. Deepak Chopra -> Consciência
    theme, tags = classify_theme("A Cura Quântica", "Deepak Chopra", "O salto quântico e a unidade além do espaço e do tempo.")
    assert theme == THEME_CONSCIENCIA

    # 3. Tarot -> Arquétipos
    theme, tags = classify_theme("Tarot Decifrando Sonhos", "Raika Charlote", "Os símbolos e os arcanos como espelho da psique.")
    assert theme == THEME_ARQUETIPOS

    # 4. Brené Brown -> Sombra
    theme, tags = classify_theme("A Coragem De Ser Imperfeito", "Brené Brown", "A vulnerabilidade e a vergonha como caminhos para a cura.")
    assert theme == THEME_SOMBRA

    # 5. Rick Rubin -> Arte
    theme, tags = classify_theme("O Ato Criativo", "Rick Rubin", "O artista cria um espaço para o silêncio e para o mistério da criação.")
    assert theme == THEME_ARTE

    # 6. Marshall Rosenberg -> Comunicação
    theme, tags = classify_theme("Comunicação Não Violenta", "Marshall Rosenberg", "A escuta empática e a conexão no diálogo.")
    assert theme == THEME_COMUNICACAO


def test_markdown_parser():
    indexer = ReadwiseIndexer()
    sample_md = """# Livro de Teste

Author: Autor Teste
Category: Books
Highlights: 2

Primeira frase de destaque profundo com mais de quinze caracteres. ([Location 100](https://readwise.io/to_kindle?location=100))

**Note:** Minha reflexão pessoal sobre este ponto.

Segunda frase que expressa a verdade da consciência e da presença. ([Location 200](https://readwise.io/to_kindle?location=200))
"""
    with tempfile.NamedTemporaryFile("w+", suffix=".md", delete=False) as tf:
        tf.write(sample_md)
        tf.flush()
        temp_path = Path(tf.name)

    try:
        quotes = indexer.parse_markdown_file(temp_path)
        assert len(quotes) == 2
        assert quotes[0]["book_title"] == "Livro de Teste"
        assert quotes[0]["author"] == "Autor Teste"
        assert quotes[0]["source_location"] == "Location 100"
        assert quotes[0]["user_notes"] == "Minha reflexão pessoal sobre este ponto."
        assert "Primeira frase" in quotes[0]["quote_text"]
        assert "Segunda frase" in quotes[1]["quote_text"]
    finally:
        if temp_path.exists():
            temp_path.unlink()


def test_api_quotes_flow():
    client = TestClient(app)

    # 1. Stats
    resp = client.get("/api/quotes/stats")
    assert resp.status_code == 200
    stats = resp.json()
    assert "total_quotes" in stats
    assert "theme_counts" in stats

    # 2. List quotes
    resp = client.get("/api/quotes?page=1&page_size=10")
    assert resp.status_code == 200
    data = resp.json()
    assert "quotes" in data
    assert "total" in data
    assert len(data["quotes"]) > 0

    quote = data["quotes"][0]
    quote_id = quote["id"]

    # 3. Filter by theme
    theme_name = quote["theme"]
    resp = client.get(f"/api/quotes?theme={theme_name}&page_size=5")
    assert resp.status_code == 200
    for q in resp.json()["quotes"]:
        assert q["theme"] == theme_name

    # 4. Search
    first_word = quote["quote_text"].split()[0]
    resp = client.get(f"/api/quotes?search={first_word}")
    assert resp.status_code == 200
    assert len(resp.json()["quotes"]) >= 1

    # 5. Update Status
    resp = client.patch(f"/api/quotes/{quote_id}/status", json={"status": "postado"})
    assert resp.status_code == 200
    assert resp.json()["quote"]["status"] == "postado"
    assert resp.json()["quote"]["posted_at"] is not None

    # 6. Revert Status
    resp = client.patch(f"/api/quotes/{quote_id}/status", json={"status": "disponivel"})
    assert resp.status_code == 200
    assert resp.json()["quote"]["status"] == "disponivel"
    assert resp.json()["quote"]["posted_at"] is None

