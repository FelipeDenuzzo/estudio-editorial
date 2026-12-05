"""Testes para o Estúdio Unificado DNZZ, Indexador em Background e Capas Flexíveis."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.cover_studio import compose_custom_cover_prompt
from backend.app.main import app
from backend.app.topic_indexer import TopicIndexer


class TestTopicIndexer(unittest.TestCase):
    def test_list_indexed_themes_parses_matrizes(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            mat_dir = root / "TEMAS" / "TAROT_TESTE" / "Matrizes"
            mat_dir.mkdir(parents=True)

            m3 = mat_dir / "3-indexacao_cruzada_temas_TAROT_TESTE.csv"
            m3.write_text(
                "ID_Tema;Tema;Grupo_Origem;Qtd_Perguntas;IDs_Perguntas;Perguntas_do_Publico;"
                "Pontos_Contato_Conteudos_Ja_Feitos;Qtd_Contatos_Ja_Feitos;Pontos_Contato_Readwise;"
                "Qtd_Contatos_Readwise;Total_Pontos_Contato;Atende_Minimo_2_Contatos\n"
                "1;O Espelho Arquetípico;G1;2;1, 2;O que é tarot? | Tarot prevê o futuro?;"
                "Por que o Tarô é terapêutico;1;Jung - O Homem e seus Símbolos;1;2;SIM\n",
                encoding="utf-8-sig",
            )
            m4 = mat_dir / "4-hierarquia_temas_dnzz_TAROT_TESTE.csv"
            m4.write_text(
                "Ordem_DNZZ;Fase_Jornada_DNZZ;Pilar_DNZZ_Conectado;ID_Tema_Origem;Tema;Grupo_Origem;"
                "Qtd_Perguntas;IDs_Perguntas;Total_Pontos_Contato;Pontos_Contato_Conteudos_Ja_Feitos;"
                "Pontos_Contato_Readwise;Conceito_Chave_DNZZ\n"
                "1;Fase 2: Identidade;Arte e Simbolismo;1;O Espelho Arquetípico;G1;2;1, 2;2;"
                "Por que o Tarô é terapêutico;Jung - O Homem e seus Símbolos;Tarô é espelho.\n",
                encoding="utf-8-sig",
            )

            indexer = TopicIndexer(index_root=root)
            themes = indexer.list_indexed_themes()
            self.assertEqual(len(themes), 1)
            self.assertEqual(themes[0]["theme_key"], "TAROT_TESTE")
            topic = themes[0]["topics"][0]
            self.assertEqual(topic["tema"], "O Espelho Arquetípico")
            self.assertEqual(len(topic["perguntas"]), 2)
            self.assertEqual(topic["conteudos_anteriores"], ["Por que o Tarô é terapêutico"])
            self.assertEqual(topic["citacoes_readwise"], ["Jung - O Homem e seus Símbolos"])

    def test_run_index_sync_creates_matrizes(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            root = Path(tmpdir)
            (root / "TEMAS").mkdir()
            indexer = TopicIndexer(index_root=root)

            fake_ai = {
                "success": True,
                "data": {
                    "temas": [
                        {
                            "tema": "Sombra e Clareza",
                            "grupo_origem": "G1 Entender",
                            "fase_jornada": "Fase 4: A Sombra & O Espelho",
                            "pilar_dnzz": "O Espelho da Consciência",
                            "question_indices": [1, 2],
                            "conteudos_anteriores": ["O silêncio como caminho"],
                            "citacoes_readwise": ['Carl Jung: "O encontro consigo mesmo"'],
                            "conceito_chave": "A sombra só assusta enquanto não é olhada.",
                        }
                    ]
                },
            }
            with patch("backend.app.topic_indexer.llm_router.generate_json", return_value=fake_ai):
                res = indexer.run_index_sync("NOVO_TEMA", "Pergunta 1?\nPergunta 2?")

            self.assertEqual(res["theme_key"], "NOVO_TEMA")
            self.assertEqual(res["questions_count"], 2)
            self.assertEqual(res["topics_count"], 1)
            themes = indexer.list_indexed_themes()
            self.assertEqual(len(themes), 1)
            self.assertEqual(themes[0]["topics"][0]["tema"], "Sombra e Clareza")


class TestUnifiedStudioEndpoints(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_compose_custom_cover_prompt(self):
        res = compose_custom_cover_prompt(
            style_group="tarot_silhouettes",
            pose_or_element="mirror_orb",
            lighting_mood="rim_amber_cobalt",
            framing="wide_void",
            theme="Presença Real",
        )
        self.assertEqual(res["status"], "success")
        self.assertIn("--ar 9:16", res["prompt"])
        self.assertIn("prism orb", res["prompt"])
        self.assertIn("Presença Real", res["prompt"])

        api_res = self.client.post(
            "/api/cover-studio/compose-prompt",
            json={
                "style_group": "abstract_flares",
                "pose_or_element": "abstract_fan",
                "lighting_mood": "minimal_low_key",
                "framing": "wide_void",
                "theme": "Silêncio",
            },
        )
        self.assertEqual(api_res.status_code, 200)
        self.assertIn("fan-shaped prismatic", api_res.json()["prompt"])

    def test_studio_generate_carrossel_and_videos(self):
        fake_llm = {
            "success": True,
            "provider": "gemini",
            "model": "gemini-2.5-flash",
            "data": {
                "titulo": "A Ilusão do Controle",
                "main_text": "Slide 1...",
                "slides": [
                    {"numero": 1, "papel": "Capa", "titulo": "Controle", "corpo": "Você não controla o mar."},
                    {"numero": 2, "papel": "Síntese", "titulo": "Presença", "corpo": "Navegue o agora."},
                ],
                "caption_text": "Quanto mais você aperta...\n\n@dnzz.essence",
                "hashtags": ["#dnzz", "#Consciencia"],
            },
        }
        with patch("backend.app.script_writer.llm_router.generate_json", return_value=fake_llm):
            res = self.client.post(
                "/api/studio/generate",
                json={
                    "format_type": "carrossel",
                    "theme_title": "Ilusão do Controle",
                    "perguntas_publico": ["Por que sinto ansiedade?"],
                    "conteudos_anteriores": ["A coragem de se escutar"],
                    "citacoes_readwise": ['Jung: "O que você resiste, persiste"'],
                },
            )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "success")
        self.assertEqual(body["content"]["format_type"], "carrossel")
        self.assertEqual(len(body["content"]["slides"]), 2)

    def test_usage_log_tracks_photo_by_filename_across_folders(self):
        res = self.client.post(
            "/api/usage-log",
            json={
                "item_type": "foto",
                "identifier": "/PastaAntiga/Sub/_MG_9999_TESTE.JPG",
                "title": "Foto Teste",
                "format_type": "foto_autoral",
            },
        )
        self.assertEqual(res.status_code, 200)
        item = res.json()["item"]
        # Normalizado para apenas o nome do arquivo em minúsculas (sem caminho!)
        self.assertEqual(item["identifier"], "_mg_9999_teste.jpg")

        list_res = self.client.get("/api/usage-log?item_type=foto")
        self.assertEqual(list_res.status_code, 200)
        self.assertIn("_mg_9999_teste.jpg", list_res.json()["used_fotos"])

        del_res = self.client.delete(f"/api/usage-log/{item['id']}")
        self.assertEqual(del_res.status_code, 200)
