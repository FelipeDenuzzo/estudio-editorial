import pytest
from unittest.mock import patch, MagicMock
from backend.app.script_writer import ScriptWriter

def test_generate_script_copy_publicacao_format():
    writer = ScriptWriter()
    
    mock_llm_data = {
        "titulo_roteiro": "A Ilusão do Controle",
        "arquetipo_ou_simbolo": "O Louco e o Silêncio",
        "conceito_narrativo": "O controle excessivo é o medo mascarado de virtude.",
        "direcao_de_arte_e_camera": {
            "enquadramento": "50mm f/1.8, plano médio fechado",
            "ambiente_e_luz": "Luz difusa lateral, sombras profundas chiaroscuro",
            "tom_de_voz_e_atitude": "Sereno, pausado e contemplativo"
        },
        "roteiro_cenas": [
            {
                "tempo": "0:00 - 0:10",
                "etapa": "Gancho / Primeiro Impacto",
                "fala": "A sua maior fraqueza não é quando você perde o controle.",
                "indicacao_cenica": "Pausa silenciosa de 2 segundos antes de continuar.",
                "enquadramento": "Plano fechado no olhar"
            }
        ],
        "copy_publicacao": {
            "titulo": "A Ilusão do Controle",
            "gancho": "Achar que controla tudo é apenas a forma mais sofisticada de se esconder do medo.",
            "texto_legenda": "Você não busca controle porque é organizado. Você busca controle porque tem pavor de encarar o que acontece no silêncio da sua própria mente.\n\nQuando tentamos dominar cada detalhe do dia, não estamos construindo estabilidade — estamos apenas erguendo uma muralha contra a incerteza que nos amadurece.\n\nRespire. Deixe o que não cabe em você cair.\n\n@dnzz.essence",
            "hashtags": ["#dnzz", "#MasculinidadeConsciente", "#ControleEmocional", "#PsicologiaArquetipica"]
        }
    }

    with patch("backend.app.script_writer.llm_router.generate_json", return_value={"success": True, "data": mock_llm_data, "provider": "gemini", "model": "gemini-2.5-flash"}):
        result = writer.generate_script(
            pauta_title="A Ilusão do Controle",
            pauta_context="Reflexão sobre rigidez e controle emocional",
            duration_target="60s"
        )

        assert "copy_publicacao" in result
        copy = result["copy_publicacao"]
        assert "texto_legenda" in copy
        assert "@dnzz.essence" in copy["texto_legenda"]
        assert "hashtags" in copy
        assert "#dnzz" in copy["hashtags"]
        assert len(copy["hashtags"]) >= 2
        # Verifica se o texto é curto (menos de 150 palavras)
        palavras = copy["texto_legenda"].split()
        assert len(palavras) <= 150
