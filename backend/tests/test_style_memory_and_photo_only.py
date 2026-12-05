import tempfile
from pathlib import Path
from unittest.mock import MagicMock
import pytest
from fastapi.testclient import TestClient

from backend.app.database import DatabaseManager
from backend.app.style_memory import StyleMemoryManager
from backend.app.main import app


@pytest.fixture
def isolated_style_env(monkeypatch):
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "test_acervo.db"
        test_db = DatabaseManager(db_path=str(db_path))

        import backend.app.style_memory as sm_mod
        import backend.app.readwise_indexer as rw_mod
        import backend.app.photo_studio as ps_mod
        import backend.app.lineage as lin_mod
        import backend.app.ai_curator as ai_mod

        monkeypatch.setattr(sm_mod, "db", test_db)
        monkeypatch.setattr(rw_mod, "db_manager", test_db)
        monkeypatch.setattr(ps_mod.photo_studio, "db", test_db)
        monkeypatch.setattr(ai_mod.ai_curator, "db", test_db)
        monkeypatch.setattr(lin_mod, "db_manager", test_db)

        yield test_db, Path(tmpdir)


def test_style_memory_crud_and_category_isolation(isolated_style_env, monkeypatch):
    mgr = StyleMemoryManager()
    import backend.app.style_memory as sm_mod

    mock_llm = MagicMock(
        side_effect=[
            {
                "success": True,
                "data": {
                    "learned_rule": "Abrir roteiros com pausa e pergunta direta, sem saudações.",
                    "rationale": "Autor removeu 'Olá pessoal' da abertura.",
                },
            },
            {
                "success": True,
                "data": {
                    "learned_rule": "Usar parágrafos curtos e zero jargões de marketing.",
                    "rationale": "Autor substituiu termos corporativos por linguagem poética.",
                },
            },
        ]
    )
    monkeypatch.setattr(sm_mod.llm_router, "generate_json", mock_llm)

    r_item = mgr.analyze_and_learn(
        category="roteiro",
        original_text="Olá pessoal! Hoje vamos falar sobre o silêncio.",
        corrected_text="Quantas vezes você confundiu silêncio com vazio?",
    )
    d_item = mgr.analyze_and_learn(
        category="descricao",
        original_text="Confira nossas dicas de alta performance emocional!",
        corrected_text="Há dores que só escutamos quando paramos de fugir.\n\n@dnzz.essence",
    )

    assert r_item["category"] == "roteiro"
    assert d_item["category"] == "descricao"

    roteiros = mgr.list_learnings(category="roteiro")
    descricoes = mgr.list_learnings(category="descricao")
    assert len(roteiros) == 1
    assert len(descricoes) == 1

    # Injections must remain strictly separated
    inj_roteiro = mgr.build_style_injection("roteiro")
    inj_desc = mgr.build_style_injection("descricao")
    assert "Abrir roteiros com pausa" in inj_roteiro
    assert "jargões de marketing" not in inj_roteiro
    assert "jargões de marketing" in inj_desc
    assert "Abrir roteiros com pausa" not in inj_desc

    # Toggle off removes rule from active injection
    toggled = mgr.toggle_learning(r_item["id"], False)
    assert toggled["is_active"] is False
    assert mgr.build_style_injection("roteiro") == ""

    # Toggle back on + update rule
    mgr.toggle_learning(r_item["id"], True)
    updated = mgr.update_learning(r_item["id"], "Sempre começar com pergunta filosófica.")
    assert updated["learned_rule"] == "Sempre começar com pergunta filosófica."
    assert "pergunta filosófica" in mgr.build_style_injection("roteiro")

    # Delete
    assert mgr.delete_learning(r_item["id"]) is True
    assert mgr.get_learning(r_item["id"]) is None


def test_style_memory_prompt_injection_in_script_and_quote_generators(isolated_style_env, monkeypatch):
    test_db, _ = isolated_style_env
    import backend.app.style_memory as sm_mod

    sm_mod.style_memory.analyze_and_learn(
        category="roteiro",
        original_text="Texto antes roteiro",
        corrected_text="Texto depois roteiro",
        manual_rule="REGRA_UNICA_ROTEIRO_DNZZ",
    )
    sm_mod.style_memory.analyze_and_learn(
        category="descricao",
        original_text="Texto antes descricao",
        corrected_text="Texto depois descricao",
        manual_rule="REGRA_UNICA_DESCRICAO_DNZZ",
    )

    # 1. ScriptWriter should receive BOTH roteiro & descricao injections
    from backend.app.script_writer import ScriptWriter
    import backend.app.script_writer as sw_mod

    captured_script_prompts = []

    def fake_script_llm(**kwargs):
        captured_script_prompts.append(kwargs.get("prompt", ""))
        return {
            "success": True,
            "data": {"titulo_roteiro": "Teste", "roteiro_cenas": [], "copy_publicacao": {}},
            "provider": "gemini",
            "model": "gemini-2.5-flash",
        }

    monkeypatch.setattr(sw_mod.llm_router, "generate_json", fake_script_llm)
    ScriptWriter().generate_script(pauta_title="O Medo da Escuta")
    assert len(captured_script_prompts) == 1
    assert "REGRA_UNICA_ROTEIRO_DNZZ" in captured_script_prompts[0]
    assert "REGRA_UNICA_DESCRICAO_DNZZ" in captured_script_prompts[0]

    # 2. ReadwiseIndexer caption generator should receive ONLY descricao injection
    from backend.app.readwise_indexer import ReadwiseIndexer
    import backend.app.readwise_indexer as rw_mod

    with test_db.get_connection() as conn:
        conn.execute(
            """
            INSERT INTO quotes (quote_hash, quote_text, author, book_title, theme, status)
            VALUES ('hash1', 'A sombra é tudo aquilo que você recusa ver.', 'Carl Jung', 'Aion', 'Psicologia', 'disponivel')
            """
        )
        q_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

    captured_caption_prompts = []

    def fake_caption_llm(**kwargs):
        captured_caption_prompts.append(kwargs.get("prompt", ""))
        return {"text": "Paradoxo real.\n\n@dnzz.essence", "provider": "gemini", "model": "gemini-2.5-flash"}

    monkeypatch.setattr(rw_mod.llm_router, "generate_text", fake_caption_llm)
    ReadwiseIndexer().generate_caption_for_quote(quote_id=q_id)
    assert len(captured_caption_prompts) == 1
    assert "REGRA_UNICA_DESCRICAO_DNZZ" in captured_caption_prompts[0]
    assert "REGRA_UNICA_ROTEIRO_DNZZ" not in captured_caption_prompts[0]


def test_style_memory_api_routes(isolated_style_env):
    client = TestClient(app)

    # Invalid category should 400
    bad = client.post(
        "/api/style-memory/learn",
        json={"category": "invalida", "original_text": "a", "corrected_text": "b", "manual_rule": "r"},
    )
    assert bad.status_code == 400

    # Create manual rule
    res = client.post(
        "/api/style-memory/learn",
        json={
            "category": "descricao",
            "original_text": "Original IA",
            "corrected_text": "Corrigido Felipe",
            "manual_rule": "Nunca usar exclamações em excesso.",
        },
    )
    assert res.status_code == 200
    created = res.json()["item"]
    assert created["category"] == "descricao"
    assert created["is_active"] is True

    # List filtered
    lst = client.get("/api/style-memory?category=descricao").json()
    assert len(lst["items"]) == 1
    assert lst["counts"]["descricao_active"] == 1
    assert lst["counts"]["roteiro"] == 0

    # Patch toggle + rule
    patched = client.patch(
        f"/api/style-memory/{created['id']}",
        json={"is_active": False, "learned_rule": "Regra editada"},
    )
    assert patched.status_code == 200
    assert patched.json()["item"]["is_active"] is False
    assert patched.json()["item"]["learned_rule"] == "Regra editada"

    # Delete
    deleted = client.delete(f"/api/style-memory/{created['id']}")
    assert deleted.status_code == 200


def test_photo_only_editorial_and_api_skips_ffmpeg(isolated_style_env, monkeypatch):
    test_db, tmp_path = isolated_style_env
    img_path = tmp_path / "ensaio_sombra.jpg"
    img_path.write_bytes(b"\xff\xd8\xff\xe0dummy-jpeg")

    with test_db.get_connection() as conn:
        conn.execute("INSERT INTO folders (folder_path, include_subfolders) VALUES (?, 1)", (str(tmp_path),))
        folder_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        conn.execute(
            """
            INSERT INTO files (
                folder_id, file_path, filename, extension, mime_type, file_size, file_hash, status
            ) VALUES (?, ?, ?, '.jpg', 'image/jpeg', 128, 'abc123hash', 'available')
            """,
            (folder_id, str(img_path), img_path.name),
        )
        file_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

    import backend.app.photo_studio as ps_mod
    import backend.app.ai_curator as ai_mod

    # Fail test if FFmpeg subprocess is invoked
    def forbid_subprocess(*args, **kwargs):
        raise AssertionError("FFmpeg subprocess should NOT be called in photo-only mode!")

    monkeypatch.setattr(ps_mod.subprocess, "run", forbid_subprocess)
    monkeypatch.setattr(
        ai_mod.ai_curator,
        "analyze_file",
        lambda fid, req=None: {
            "titulo_editorial": "O Olhar no Escuro",
            "resumo_conteudo": "Retrato minimalista com luz lateral.",
            "analise_estetica": "Chiaroscuro suave em fundo preto.",
            "opcoes_legendas": [
                {
                    "estilo": "Sensível / Poético",
                    "tom": "Contemplativo",
                    "gancho": "A luz só existe onde há contraste.",
                    "texto": "Corpo em silêncio diante do espelho.\n\n@dnzz.essence",
                    "hashtags": ["#dnzz", "#fotografiaautoral"],
                }
            ],
        },
    )

    client = TestClient(app)
    resp = client.post(f"/api/files/{file_id}/photo-only")
    assert resp.status_code == 200, resp.text
    data = resp.json()

    assert data["mode"] == "photo_only"
    assert data["video_path"] is None
    assert data["video_filename"] is None
    assert data["titulo_editorial"] == "O Olhar no Escuro"
    assert len(data["opcoes_legendas"]) == 1
    assert data["material_id"] is not None
    assert f"/api/files/{file_id}/preview" == data["image_preview_url"]
