import pytest
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from backend.app.models import SuggestCoverPromptRequest, SuggestCoverPromptResponse
from backend.app.cover_studio import suggest_cover_prompt_from_script

def test_suggest_cover_prompt_mocked_llm():
    sample_script = """
    Muitas vezes você acredita que ter controle é a única forma de sobreviver.
    Mas o controle excessivo é apenas o medo disfarçado de ordem.
    Quando você aprende a soltar e confiar no fluxo do invisível,
    o que parecia caos se transforma em clareza profunda.
    """
    sample_theme = "O Medo do Caos e a Ilusão do Controle"

    mock_llm_response = {
        "success": True,
        "data": {
            "prompt": "Fine art studio photography, low-key lighting, dark silhouette of a serene figure standing with open hands in a void of pure pitch-black background, back-lit by an intense blinding core light, dramatic volumetric god rays and chromatic prism refraction bursting from behind, sharp lens flares and iridescent rainbow spectral streaks of amber and cyan, rim lighting tracing the contours of the body, mystical and atmospheric mood, high contrast, clean composition --ar 9:16 --v 6.1",
            "negative_prompt": "text, words, typography, tarot card border, banner, numbers, logos, symbols, flat lighting, daylight, cartoon, 3d render",
            "archetype_rationale": "A postura de soltura com as mãos abertas sob o contra-luz prismático traduz visualmente a renúncia do controle e a aceitação do fluxo arquetípico da psique.",
            "suggested_title": "A ILUSÃO DO CONTROLE",
            "suggested_subtitle": "DNZZ • ENSAIO ARQUETÍPICO",
            "recommended_asset_key": "tarot_master"
        }
    }

    with patch("backend.app.cover_studio.llm_router.generate_json", return_value=mock_llm_response):
        res = suggest_cover_prompt_from_script(
            theme=sample_theme,
            script_text=sample_script,
            preferred_style="tarot_silhouettes"
        )

        assert res["status"] == "success"
        assert "prompt" in res
        assert "pitch-black" in res["prompt"] or "pure black" in res["prompt"]
        assert "prism" in res["prompt"] or "flare" in res["prompt"]
        assert "rim lighting" in res["prompt"] or "back-lit" in res["prompt"]
        assert "negative_prompt" in res
        assert "archetype_rationale" in res
        assert res["suggested_title"] == "A ILUSÃO DO CONTROLE"
        assert res["recommended_asset_key"] == "tarot_master"

def test_api_suggest_cover_prompt_endpoint():
    from backend.app.main import app
    client = TestClient(app)

    mock_llm_response = {
        "success": True,
        "data": {
            "prompt": "Abstract fine art photography of prism light refraction, optical glass prism casting soft caustic light beams on deep dark slate background, overlapping gradients of amber, cyan, emerald green, and deep indigo blue, no text, clean background --ar 9:16 --v 6.1",
            "negative_prompt": "text, words, typography, tarot card border, banner, numbers, logos",
            "archetype_rationale": "Feixes de refração pura expressam a transmutação da mente.",
            "suggested_title": "REFRAÇÃO INTERIOR",
            "suggested_subtitle": "DNZZ • ENSAIO ARQUETÍPICO",
            "recommended_asset_key": "flare_equilibrado"
        }
    }

    with patch("backend.app.cover_studio.llm_router.generate_json", return_value=mock_llm_response):
        payload = {
            "theme": "Reflexão sobre a Mente",
            "script_text": "Texto completo do roteiro sobre introspecção e sombras.",
            "preferred_style": "abstract_flares"
        }
        res = client.post("/api/cover-studio/suggest-prompt", json=payload)
        assert res.status_code == 200
        data = res.json()
        assert data["status"] == "success"
        assert "prompt" in data
        assert data["suggested_title"] == "REFRAÇÃO INTERIOR"
        assert data["recommended_asset_key"] == "flare_equilibrado"
