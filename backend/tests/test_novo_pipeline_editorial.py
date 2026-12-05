import unittest
from unittest.mock import patch
import os
import json
from pathlib import Path
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.database import db_manager
from backend.app.cutter import DEFAULT_CUTS_DIR
from backend.app.ai_curator import ai_curator
from backend.app.speech_indexer import speech_indexer
from backend.app.assembler import video_assembler, format_srt_timestamp
from backend.app.photo_studio import photo_studio

class TestNovoPipelineEditorial(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        with db_manager.get_connection() as conn:
            row = conn.execute("SELECT file_id FROM video_speech_index GROUP BY file_id HAVING count(*) >= 10 LIMIT 1").fetchone()
            cls.test_file_id = row["file_id"] if row else 1227
        cls.photo_file_id = 340  # DC_2017jun11_188-2.png

    def test_01_speech_index_database(self):
        """Valida se o índice de fala no SQLite possui os trechos acústicos reais com timestamps."""
        segments = speech_indexer.get_speech_index(self.test_file_id)
        self.assertGreater(len(segments), 0, "Deveria haver segmentos indexados para o arquivo 1027")
        self.assertGreaterEqual(len(segments), 20, "O arquivo 1027 possui pelo menos 20 tomadas acústicas de fala")
        
        # Validar primeiro segmento
        seg1 = segments[0]
        self.assertEqual(seg1["segment_index"], 1)
        self.assertIn("start_sec", seg1)
        self.assertIn("end_sec", seg1)
        self.assertIn("text", seg1)
        self.assertGreater(seg1["end_sec"], seg1["start_sec"])

    def test_02_format_srt_timestamp(self):
        """Valida a precisão da formatação de timestamps SRT."""
        self.assertEqual(format_srt_timestamp(0.0), "00:00:00,000")
        self.assertEqual(format_srt_timestamp(1.234), "00:00:01,234")
        self.assertEqual(format_srt_timestamp(65.5), "00:01:05,500")
        self.assertEqual(format_srt_timestamp(3661.05), "01:01:01,050")

    def test_03_thematic_proposals_api(self):
        """Valida o endpoint POST /api/files/{id}/thematic-proposals."""
        res = self.client.post(f"/api/files/{self.test_file_id}/thematic-proposals", json={
            "custom_instructions": "Foque no tarot como espelho e clareza no presente"
        })
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("summary", data)
        self.assertIn("themes", data)
        self.assertGreater(len(data["themes"]), 0)
        
        # Validar se os temas agrupam blocos de índices
        theme = data["themes"][0]
        self.assertIn("theme_id", theme)
        self.assertIn("title", theme)
        self.assertIn("segment_indices", theme)
        self.assertIsInstance(theme["segment_indices"], list)
        self.assertGreater(len(theme["segment_indices"]), 0)

    def test_04_assemble_cuts_and_srt(self):
        """Valida a montagem sample-accurate, micro-fades e geração do arquivo .srt."""
        # Montar os segmentos [2, 4, 24] (gancho + definição + CTA completo)
        res = self.client.post(f"/api/files/{self.test_file_id}/assemble", json={
            "segment_indices": [2, 4, 24],
            "clip_title": "teste_automatizado",
            "include_subtitles": True
        })
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "success")
        self.assertEqual(data["segment_count"], 3)
        self.assertGreater(data["duration_sec"], 5.0)

        # Validar se o arquivo .mp4 existe no disco dentro da subpasta de origem
        mp4_path = Path(data["video_path"])
        self.assertTrue(mp4_path.exists(), f"Arquivo MP4 deve existir no disco: {mp4_path}")
        self.assertTrue(str(DEFAULT_CUTS_DIR) in str(mp4_path), "O corte deve ser salvo dentro de cortes")
        self.assertGreater(mp4_path.stat().st_size, 500_000, "MP4 montado deve ter tamanho > 500KB")

        # Validar se o arquivo .srt existe no disco e tem timecodes relativos
        srt_path = Path(data["srt_path"])
        self.assertTrue(srt_path.exists(), f"Arquivo SRT deve existir no disco: {srt_path}")
        self.assertTrue(str(DEFAULT_CUTS_DIR) in str(srt_path), "O arquivo SRT deve ser salvo dentro de cortes")
        srt_content = srt_path.read_text(encoding="utf-8")
        self.assertIn("00:00:00,", srt_content, "Legenda SRT deve começar no tempo relativo 00:00:00")
        self.assertGreater(len(srt_content), 10)

    def test_05_photo_reels_clip_generator(self):
        """Valida a geração de clipe vertical 9:16 (1080x1920) a partir de foto autoral."""
        res = self.client.post(f"/api/files/{self.photo_file_id}/photo-clip", json={
            "duration_sec": 6,
            "zoom_ratio": 1.08,
            "clip_title": "reels_teste_auto"
        })
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "success")
        self.assertEqual(data["width"], 1080)
        self.assertEqual(data["height"], 1920)
        self.assertEqual(data["duration_sec"], 6)

        video_path = Path(data["video_path"])
        self.assertTrue(video_path.exists(), f"Vídeo 9:16 deve existir no disco: {video_path}")
        self.assertEqual(video_path.parent.parent, DEFAULT_CUTS_DIR, "O clipe de foto deve ser salvo dentro de subpasta por origem")
        self.assertGreater(video_path.stat().st_size, 500_000)

    def test_06_cuts_download_api(self):
        """Valida o endpoint GET /api/cuts/download."""
        # Encontrar um arquivo existente na pasta de cortes (recursivamente em subpastas)
        cuts = list(DEFAULT_CUTS_DIR.rglob("*.mp4"))
        self.assertGreater(len(cuts), 0, "Deve haver arquivos na pasta de cortes")
        test_filename = cuts[0].name

        res = self.client.get(f"/api/cuts/download?filename={test_filename}")
        self.assertEqual(res.status_code, 200)
        self.assertGreater(len(res.content), 1000)

    def test_07_cut_padding_adjustment(self):
        """Valida se o parâmetro cut_padding_sec expande o respiro da vírgula e evita cortes secos."""
        # Montar segmento com respiro rápido (0.10s) vs respiro amplo (0.50s)
        res_rapido = self.client.post(f"/api/files/{self.test_file_id}/assemble", json={
            "segment_indices": [2],
            "clip_title": "teste_respiro_100ms",
            "include_subtitles": False,
            "cut_padding_sec": 0.10
        })
        self.assertEqual(res_rapido.status_code, 200)
        dur_rapido = res_rapido.json()["duration_sec"]

        res_amplo = self.client.post(f"/api/files/{self.test_file_id}/assemble", json={
            "segment_indices": [2],
            "clip_title": "teste_respiro_500ms",
            "include_subtitles": False,
            "cut_padding_sec": 0.50
        })
        self.assertEqual(res_amplo.status_code, 200)
        dur_amplo = res_amplo.json()["duration_sec"]

        # O corte amplo deve ter maior duração preservando o respiro pós-fala
        self.assertGreater(dur_amplo, dur_rapido, "O corte com respiro de 500ms deve ser mais longo que o de 100ms")

    def test_08_assemble_batch_api(self):
        """Valida o endpoint POST /api/files/{id}/assemble-batch para gerar vídeos separados em lote."""
        mock_themes = [
            {
                "theme_id": "tema_mock_1",
                "title": "A Jornada do Louco",
                "description": "Explicação simbólica",
                "segment_indices": [1],
                "caption_text": "Legenda do tema 1"
            },
            {
                "theme_id": "tema_mock_2",
                "title": "O Espelho do Presente",
                "description": "Tarô e sincronicidade",
                "segment_indices": [2],
                "caption_text": "Legenda do tema 2"
            }
        ]

        with patch.object(ai_curator, "generate_thematic_proposals", return_value={"summary": "Mock summary", "themes": mock_themes}):
            res = self.client.post(f"/api/files/{self.test_file_id}/assemble-batch", json={
                "theme_ids": ["tema_mock_1", "tema_mock_2"],
                "include_subtitles": True,
                "cut_padding_sec": 0.28
            })
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data["status"], "success")
            self.assertEqual(data["total_assembled"], 2)
            self.assertEqual(len(data["results"]), 2)

            # Validar primeiro item gerado
            item1 = data["results"][0]
            self.assertEqual(item1["theme_id"], "tema_mock_1")
            self.assertEqual(item1["theme_title"], "A Jornada do Louco")
            self.assertTrue(Path(item1["video_path"]).exists())
            self.assertIn("a_jornada_do_louco", item1["video_filename"])

            # Validar segundo item gerado
            item2 = data["results"][1]
            self.assertEqual(item2["theme_id"], "tema_mock_2")
            self.assertEqual(item2["theme_title"], "O Espelho do Presente")
            self.assertTrue(Path(item2["video_path"]).exists())
            self.assertIn("o_espelho_do_presente", item2["video_filename"])

if __name__ == "__main__":

    unittest.main()
