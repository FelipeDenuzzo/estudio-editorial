import hashlib
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional
from PIL import Image

from google import genai
from google.genai import types

from backend.app.config import BASE_DATA_DIR
from backend.app.database import DatabaseManager, db_manager
from backend.app.icloud import is_icloud_path, ensure_icloud_downloaded, evict_icloud_file
from backend.app.models import AIAnalysisRequest
from backend.app.preprocessor import extract_audio_for_ai, extract_keyframes_for_ai
from backend.app.dnzz_manifesto import (
    DNZZ_CONCEITO_VISUAL,
    DNZZ_VISAO,
    DNZZ_MISSAO,
    DNZZ_VALORES,
    DNZZ_BIOGRAFIA_VOZ,
    DNZZ_DIRETRIZES_TEXTOS,
    DNZZ_DIRETRIZES_CORTES_VIDEO,
)

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = f"""Você é o Diretor Editorial de Cinema, Roteirista e Curador Chefe da marca autoral DNZZ (Felipe Denuzzo).
O trabalho de Felipe une Arte, Fotografia, Tarô Terapêutico/Simbólico e Psicologia Arquetípica/Junguiana.

### MANIFESTO DNZZ (DIRETRIZES MESTRAS):
[VISÃO]
{DNZZ_VISAO.strip()}

[MISSÃO]
{DNZZ_MISSAO.strip()}

[VALORES CENTRAIS]
{DNZZ_VALORES.strip()}

[VOZ DO AUTOR & BIOGRAFIA]
{DNZZ_BIOGRAFIA_VOZ.strip()}

[CONCEITO VISUAL]
{DNZZ_CONCEITO_VISUAL.strip()}

[DIRETRIZES DE TEXTO]
{DNZZ_DIRETRIZES_TEXTOS.strip()}

IMPORTANTE SOBRE GRAVAÇÕES BRUTAS (RAW FOOTAGE):
- É natural que o criador ensaie frases, cometa lapsos, respire fundo ou recomece ideias.
- Seu papel é encontrar as TOMADAS PERFEITAS (takes contínuos) ou a união harmônica de blocos com sentido completo.
- Respeite o ritmo da respiração e a cadência reflexiva autoral (o silêncio intencional que amadurece o sentido).
- Elimine apenas pausas mortas longas, hesitações e tentativas anteriores descartadas.
"""

def build_video_prompt(req: Optional[AIAnalysisRequest] = None) -> str:
    duration_target = req.duration_target if req else "medium_30_60"
    editorial_focus = req.editorial_focus if req else "reflexivo"
    custom_instructions = req.custom_instructions if req else None

    duration_guidelines = {
        "short_15_30": "DURAÇÃO ALVO: CURTO (15 a 30 segundos). Priorize pílulas rápidas, ganchos diretos e mensagens de impacto concisas, sem perder a conclusão.",
        "medium_30_60": "DURAÇÃO ALVO: MÉDIO (30 a 60 segundos - Recomendado). Formato padrão ideal de Reels. Permite um gancho forte, desenvolvimento da ideia e fechamento de raciocínio completo.",
        "long_60_90": "DURAÇÃO ALVO: LONGO (60 a 90 segundos). Conteúdo denso e aprofundado, com explicação reflexiva completa de um conceito, método ou perspectiva profunda.",
        "auto": "DURAÇÃO ALVO: LIVRE / AUTOMÁTICA. Escolha a duração natural ideal (entre 20s e 90s) onde o melhor raciocínio completo e sem falhas foi encontrado."
    }.get(duration_target, "DURAÇÃO ALVO: MÉDIO (30 a 60 segundos - Recomendado).")

    focus_guidelines = {
        "reflexivo": "FOCO EDITORIAL: REFLEXÃO & PSICOLOGIA ARQUETÍPICA. Busque trechos que abordem o autoconhecimento, a mente humana, projeções, símbolos e transições de vida.",
        "quebra_mito": "FOCO EDITORIAL: QUEBRA DE MITOS & DESMISTIFICAÇÃO. Busque trechos que confrontem ideias erradas (ex: tarô como adivinhação do futuro vs. ferramenta de clareza do presente).",
        "didatico": "FOCO EDITORIAL: DIDÁTICO & COMO FUNCIONA. Busque trechos que expliquem de forma clara e acessível a dinâmica de uma sessão, o papel das cartas ou a prática.",
        "historia": "FOCO EDITORIAL: STORYTELLING & PESSOAL. Busque histórias, percepções e vivências autênticas contadas pelo criador.",
        "auto": "FOCO EDITORIAL: GERAL / MAIOR POTENCIAL. Identifique o momento mais cativante e de maior autoridade do vídeo."
    }.get(editorial_focus, "FOCO EDITORIAL: REFLEXÃO & AUTOCONHECIMENTO.")

    custom_section = ""
    if custom_instructions and custom_instructions.strip():
        custom_section = f"""
COMANDO ESPECÍFICO DO CRIADOR (PRIORIDADE MÁXIMA):
"{custom_instructions.strip()}"
Oriente rigorosamente a sua seleção de trechos com base nessa instrução personalizada.
"""

    return f"""Analise a faixa de áudio e os quadros visuais deste material bruto gravado.
Compreenda o contexto, descarte pausas mortas, hesitações e tentativas anteriores, e selecione de 2 a 4 CORTES RECOMENDADOS impecáveis para Reels/Shorts (garimpe diferentes tomadas e ângulos ao longo de toda a gravação bruta, dando opções variadas ao criador).

PARÂMETROS DESTA ANÁLISE:
- {duration_guidelines}
- {focus_guidelines}
{custom_section}

LEMBRE-SE:
- O corte DEVE ser contínuo (uma tomada limpa sem pausas mortas nem recomeços de fala).
- O timestamp_inicio deve começar exatamente na primeira palavra do raciocínio.
- O timestamp_fim deve terminar exatamente na conclusão da frase. A diferença matemática (timestamp_fim - timestamp_inicio) deve ser a duração real do corte.
- Se houver mais de uma tomada boa na gravação, traga opções com abordagens ou momentos diferentes (ex: uma pílula mais direta e uma explicação mais aprofundada).
- Forneça a transcrição exata das palavras faladas no trecho.

Retorne em formato JSON estritamente com o seguinte esquema:
{{
  "tema_principal": "Tarot" | "Psicologia" | "Fotografia" | "Arte" | "Conteúdos pessoais",
  "temas_secundarios": ["lista", "de", "temas"],
  "titulo_editorial": "Título impactante para o vídeo",
  "resumo_conteudo": "Resumo sintético do que foi tratado no vídeo como um todo",
  "transcricao_resumida": "Visão geral dos tópicos falados",
  "formato_sugerido": "Reel" | "Carrossel" | "Post único" | "Stories",
  "cortes_recomendados": [
    {{
      "titulo_corte": "Nome descritivo e instigante do corte",
      "timestamp_inicio": "MM:SS",
      "timestamp_fim": "MM:SS",
      "duracao_estimada": "ex: 38s",
      "duracao_segundos": 38,
      "transcricao_fala": "Transcrição exata e completa das palavras faladas neste trecho do início ao fim",
      "primeira_frase": "Primeira frase exata do corte (para conferência)",
      "ultima_frase": "Última frase exata com o ponto final (para conferência)",
      "gancho": "Frase de abertura forte deste trecho",
      "raciocinio_desenvolvido": "O argumento ou ideia central explicada no trecho",
      "conclusao_trecho": "Como o trecho arremata e fecha o pensamento",
      "por_que_funciona": "Explicação editorial de por que este trecho tem alta retenção e sentido completo",
      "legenda_curta": "Legenda com gancho, corpo e hashtags pensada especificamente para este corte"
    }}
  ],
  "opcoes_legendas": [
    {{
      "estilo": "Impacto / Direto",
      "texto": "Legenda completa com quebras de linha e emojis moderados",
      "hashtags": ["#tag1", "#tag2"]
    }},
    {{
      "estilo": "Reflexivo / Narrativo",
      "texto": "Legenda profunda e conversacional",
      "hashtags": ["#tag1", "#tag2"]
    }}
  ]
}}
"""

IMAGE_PROMPT_TEMPLATE = f"""Você é o Redator Editorial da marca autoral DNZZ (Felipe Denuzzo — Arte, Terapias & Psicologia).
Use esta fotografia do acervo APENAS como gatilho visual/metáfora para criar legendas humanas e reais seguindo a mecânica dos 4 Steps.

### VOZ E DIRETRIZES DNZZ:
{DNZZ_VALORES.strip()}

Sua missão:
1. Extraia internamente a metáfora visual e o clima emocional da foto (sem descrever a fotografia no texto final).
2. Formule um título editorial marcante e natural.
3. Crie obrigatoriamente 3 OPÇÕES DE LEGENDAS completas prontas para publicação no Instagram (80 a 120 palavras cada), TODAS estruturadas nos **4 Steps** (4 parágrafos curtos, 1 por Step):
   - **Step 1 (Storytelling / Cena Real):** Abra nas 1-2 primeiras linhas com uma cena cotidiana, sensação física ou conflito humano real que prenda a atenção.
   - **Step 2 (Erro ou Dor a Evitar):** Nomeie o padrão silencioso ou tentativa de controle que a pessoa repete sem perceber.
   - **Step 3 (Método / Virada Simples):** Traga um deslocamento prático de olhar ou pergunta cirúrgica (sem teoria nem sermão).
   - **Step 4 (Resultado Obtido / Fechamento):** Mostre a clareza ou alívio que nasce desse novo olhar e finalize com '@dnzz.essence'.

As 3 opções devem variar apenas no ângulo/tom humano:
   - Opção 1 (4 Steps — Direto & Humano): Conversa pé no chão, cotidiana e lúcida.
   - Opção 2 (4 Steps — Contrassenso / Provocativo): Abertura quebrando uma crença óbvia + pergunta incisiva.
   - Opção 3 (4 Steps — Íntimo & Sereno): Conflito interno silencioso, ritmo calmo e acolhedor.

PROIBIÇÕES ESTRITAS (ANTI-ARTIFICIALIDADE):
- PROIBIDO descrever a fotografia ou fazer metalinguagem fotográfica (nunca escreva "na fotografia", "nesta foto", "a luz difusa", "o enquadramento", "o silêncio do clique", "transformar movimento em memória", "o invisível ganha forma").
- PROIBIDO clichês genéricos de IA ("no silêncio que ecoa", "dança de cores", "sopro da vida", "jornada interior").
- Escreva como gente de verdade falando com outra pessoa, com simplicidade, profundidade e ritmo natural.

Retorne em formato JSON estritamente com o seguinte esquema:
{{
  "tema_principal": "Fotografia" | "Tarot" | "Psicologia" | "Arte" | "Conteúdos pessoais",
  "temas_secundarios": ["lista", "de", "temas"],
  "titulo_editorial": "Título curto e natural para o post",
  "resumo_conteudo": "Resumo da metáfora humana extraída da imagem",
  "formato_sugerido": "Post único" | "Reel" | "Carrossel" | "Stories",
  "analise_estetica": "Breve leitura da atmosfera visual da foto",
  "cortes_recomendados": [],
  "opcoes_legendas": [
    {{
      "estilo": "4 Steps — Direto & Humano",
      "tom": "Lúcido, cotidiano e humano",
      "gancho": "Frase curta de abertura (Step 1)",
      "texto": "Legenda completa nos 4 Steps (4 parágrafos curtos terminando com @dnzz.essence)",
      "hashtags": ["#dnzz", "#tag2", "#tag3"]
    }},
    {{
      "estilo": "4 Steps — Contrassenso",
      "tom": "Provocativo, direto e real",
      "gancho": "Frase de contrassenso (Step 1)",
      "texto": "Legenda completa nos 4 Steps (4 parágrafos curtos terminando com @dnzz.essence)",
      "hashtags": ["#dnzz", "#tag2", "#tag3"]
    }},
    {{
      "estilo": "4 Steps — Íntimo & Sereno",
      "tom": "Calmo, íntimo e verdadeiro",
      "gancho": "Frase intimista de abertura (Step 1)",
      "texto": "Legenda completa nos 4 Steps (4 parágrafos curtos terminando com @dnzz.essence)",
      "hashtags": ["#dnzz", "#tag2", "#tag3"]
    }}
  ]
}}
"""

class AICurator:
    def __init__(self, db: Optional[DatabaseManager] = None, project: str = "media-eng", location: str = "us-central1"):
        self.db = db or db_manager
        self.project = project
        self.location = location
        self._init_ai_table()

    def _init_ai_table(self):
        with self.db.get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS ai_analyses (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    file_id INTEGER UNIQUE NOT NULL REFERENCES files(id) ON DELETE CASCADE,
                    result_json TEXT NOT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
                );
            """)

    def _get_client(self) -> genai.Client:
        return genai.Client(vertexai=True, project=self.project, location=self.location)

    def analyze_file(self, file_id: int, req: Optional[AIAnalysisRequest] = None) -> Dict[str, Any]:
        with self.db.get_connection() as conn:
            file_rec = conn.execute("SELECT * FROM files WHERE id = ?", (file_id,)).fetchone()
            if not file_rec:
                raise ValueError(f"Arquivo {file_id} não encontrado.")

            # Check if cached analysis exists (only if not forcing reanalyze and no custom prompt requested)
            force = req.force_reanalyze if req else False
            if not force:
                cached = conn.execute("SELECT result_json FROM ai_analyses WHERE file_id = ?", (file_id,)).fetchone()
                if cached:
                    try:
                        return json.loads(cached["result_json"])
                    except Exception:
                        pass

        file_path = file_rec["file_path"]
        ext = file_rec["extension"].lower()

        client = self._get_client()

        if ext in (".mp4", ".mov"):
            result = self._analyze_video(client, file_path, req)
        elif ext in (".jpg", ".jpeg", ".png", ".webp", ".heic"):
            result = self._analyze_image(client, file_path, file_rec["thumbnail_path"])
        else:
            raise ValueError(f"Tipo de mídia não suportado para análise por IA: {ext}")

        # Save / Update in DB
        with self.db.get_connection() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO ai_analyses (file_id, result_json, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)",
                (file_id, json.dumps(result, ensure_ascii=False))
            )

        return result

    def _analyze_video(self, client: genai.Client, video_path: str, req: Optional[AIAnalysisRequest] = None) -> Dict[str, Any]:
        is_cloud = is_icloud_path(video_path)
        path_hash = hashlib.md5(video_path.encode()).hexdigest()[:8]
        stem = Path(video_path).stem
        audio_cached = (BASE_DATA_DIR / "ai_cache" / f"{stem}_{path_hash}_speech.mp3").exists()
        kf_cached = (BASE_DATA_DIR / "ai_cache" / f"{stem}_{path_hash}_kf_0.jpg").exists()

        needs_download = is_cloud and not (audio_cached and kf_cached)
        if needs_download:
            ensure_icloud_downloaded(video_path)

        try:
            # Step 1: Extract lightweight speech audio
            audio_path = extract_audio_for_ai(video_path)
            with open(audio_path, "rb") as af:
                audio_bytes = af.read()
            audio_part = types.Part.from_bytes(data=audio_bytes, mime_type="audio/mp3")

            # Step 2: Extract keyframes
            keyframes = extract_keyframes_for_ai(video_path, num_frames=5)
            contents: List[Any] = [audio_part]

            for kf in keyframes:
                try:
                    with open(kf, "rb") as kff:
                        kf_bytes = kff.read()
                    contents.append(types.Part.from_bytes(data=kf_bytes, mime_type="image/jpeg"))
                except Exception as e:
                    logger.warning(f"Não foi possível ler keyframe {kf}: {e}")

            # Step 3: Build tailored prompt + Memória de Estilo (Descrições)
            from backend.app.style_memory import style_memory
            style_block = style_memory.build_style_injection("descricao")
            video_prompt = build_video_prompt(req)
            if style_block:
                video_prompt = f"{video_prompt}\n{style_block}"
            contents.append(video_prompt)
        finally:
            if needs_download:
                evict_icloud_file(video_path)

        # Call Gemini 2.5 Flash on Vertex AI
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                temperature=0.2,
            )
        )

        return json.loads(response.text)

    def _analyze_image(self, client: genai.Client, file_path: str, thumbnail_path: Optional[str]) -> Dict[str, Any]:
        # For HEIC or big image, read as JPEG bytes
        src = thumbnail_path if (thumbnail_path and os.path.exists(thumbnail_path)) else file_path
        with Image.open(src) as img:
            img = img.convert("RGB")
            import io
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=85)
            img_bytes = buf.getvalue()

        img_part = types.Part.from_bytes(data=img_bytes, mime_type="image/jpeg")
        from backend.app.style_memory import style_memory
        style_block = style_memory.build_style_injection("descricao")
        img_prompt = f"{IMAGE_PROMPT_TEMPLATE}\n{style_block}" if style_block else IMAGE_PROMPT_TEMPLATE
        contents = [img_part, img_prompt]

        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                temperature=0.3,
            )
        )

        return json.loads(response.text)

    def get_analysis(self, file_id: int) -> Optional[Dict[str, Any]]:
        with self.db.get_connection() as conn:
            row = conn.execute("SELECT result_json FROM ai_analyses WHERE file_id = ?", (file_id,)).fetchone()
            if row:
                return json.loads(row["result_json"])
        return None

    def generate_thematic_proposals(
        self,
        file_id: int,
        custom_instructions: Optional[str] = None,
        provider: Optional[str] = None,
        editorial_focus: Optional[str] = "reflexivo",
        creativity_level: Optional[float] = 0.7,
        duration_target: Optional[str] = "medium_30_60",
    ) -> Dict[str, Any]:
        from backend.app.speech_indexer import speech_indexer
        segments = speech_indexer.get_speech_index(file_id)
        if not segments:
            segments = speech_indexer.index_file_speech(file_id)

        if not segments:
            raise ValueError(f"Não foram encontradas falas indexadas para o arquivo {file_id}.")

        # Format transcript lines with exact ground truth
        lines = []
        for s in segments:
            idx = s["segment_index"]
            st = s["start_time"]
            et = s["end_time"]
            txt = s["text"]
            dur = round(s["end_sec"] - s["start_sec"], 1)
            pause = round(s.get("pause_after_sec", 0.0), 1)
            lines.append(f"[{idx}] {st} - {et} ({dur}s, pausa: {pause}s): \"{txt}\"")

        segments_text = "\n".join(lines)

        focus_guidelines = {
            "reflexivo": "ENFOQUE EDITORIAL [REFLEXIVO & CONTEMPLATIVO]: Voz autoral DNZZ, profundidade filosófica, ressonância arquetípica, poesia e contemplação do silêncio e dos ciclos.",
            "provocativo": "ENFOQUE EDITORIAL [PROVOCATIVO & RUPTURA]: Quebre a zona de conforto do espectador. Foco no gancho inicial cortante, confronto com medos e ilusões, sem rodeios ou excesso de sutileza.",
            "storytelling": "ENFOQUE EDITORIAL [STORYTELLING & NARRATIVA]: Estrutura narrativa forte de jornada e processo criativo pessoal. Encadeamento envolvente que prende do início ao fim com clímax.",
            "didatico": "ENFOQUE EDITORIAL [DIDÁTICO & ENSINAMENTO]: Clareza explicativa cristalina. Foco no aprendizado prático e na desmistificação imediata do tema para quem assiste.",
            "disruptivo": "ENFOQUE EDITORIAL [DISRUPTIVO & ÂNGULO INÉDITO]: Fuja completamente do óbvio. Evite temas clichês ou previsíveis. Explore trechos inusitados, frases de alto impacto e conexões não convencionais.",
        }
        focus_part = focus_guidelines.get(editorial_focus or "reflexivo", focus_guidelines["reflexivo"])

        duration_guidelines = {
            "short_15_30": "DURAÇÃO ALVO: Priorize cortes dinâmicos de 15 a 30 segundos.",
            "medium_30_60": "DURAÇÃO ALVO: Priorize cortes equilibrados de 30 a 60 segundos.",
            "long_60_90": "DURAÇÃO ALVO: Priorize cortes mais completos e profundos de 60 a 90 segundos.",
            "auto": "DURAÇÃO ALVO: Duração orgânica e livre de acordo com a completude da ideia.",
        }
        duration_part = duration_guidelines.get(duration_target or "medium_30_60", duration_guidelines["medium_30_60"])

        custom_prompt_part = ""
        if custom_instructions and custom_instructions.strip():
            custom_prompt_part = f"\nDIRETRIZ ESPECÍFICA DO CRIADOR:\n\"{custom_instructions.strip()}\"\n"

        from backend.app.style_memory import style_memory
        style_block = style_memory.build_style_injection("descricao")
        if style_block:
            custom_prompt_part += f"\n{style_block}\n"

        target_temp = round(max(0.2, min(1.0, float(creativity_level if creativity_level is not None else 0.7))), 2)

        thematic_prompt = f"""Você é o Diretor Editorial de Cinema, Roteirista e Montador Chefe da marca autoral DNZZ (Felipe Denuzzo).
O trabalho de Felipe une Arte, Fotografia, Tarô Terapêutico/Simbólico e Psicologia Arquetípica.

### DIRETRIZES DO MANIFESTO DNZZ PARA CORTE E TEMAS:
{DNZZ_DIRETRIZES_CORTES_VIDEO.strip()}

### DIRETRIZES DE TEXTO PARA LEGENDAS:
{DNZZ_DIRETRIZES_TEXTOS.strip()}

### DIRETRIZ ANTI-VÍCIO E INOVAÇÃO NARRATIVA:
- IMPORTANTE: Evite vícios de repetição ou fórmulas prontas. Não escolha sempre as mesmas metáforas batidas ou os mesmos trechos óbvios.
- Explore ângulos alternativos da fala. Busque ganchos novos e pontos de vista frescos para criar versões verdadeiramente distintas.
- A diretriz específica do criador e o enfoque editorial têm PRIORIDADE TOTAL sobre as convenções habituais.

### DIRETRIZES ATIVAS DA SESSÃO:
{focus_part}
{duration_part}

Abaixo está a TRANSCRIÇÃO CRONOLÓGICA ESTRUTURADA COM TIMECODES REAIS E EXATOS (GROUND TRUTH ACOUSTIC):
{segments_text}
{custom_prompt_part}
SUA MISSÃO EDITORIAL:
1. Resuma sinteticamente o assunto geral gravado (`summary`).
2. Identifique e proponha de 2 a 4 TEMAS EDITORIAIS INDEPENDENTES para montagem de vídeos (Reels/Shorts) alinhados ao enfoque editorial e aos valores DNZZ.
3. Para cada tema:
   - `theme_id`: identificador ("tema_1", "tema_2", etc).
   - `title`: Título provocativo e reflexivo para o Reels.
   - `description`: O que este corte aborda na jornada de autoconhecimento/arte.
   - `hook`: O gancho de abertura (frase inicial que prende atenção e toca na ferida ou essência).
   - `rationale`: Por que esta montagem funciona editorialmente e como expressa o Manifesto DNZZ.
   - `segment_indices`: Lista com os números dos segmentos que devem ser montados para formar este tema (ex: [2, 4, 10, 15]).
     * REGRAS RIGOROSAS DE SELEÇÃO:
       a) NUNCA selecione segmentos que sejam frases truncadas ou inacabadas. Use APENAS takes completos.
       b) Compare as tentativas repetidas do criador e escolha SEMPRE o take definitivo (onde ele falou com maior segurança, clareza e ritmo). Descarte ensaios prévios.
       c) Junte segmentos distantes do vídeo se eles formam uma narrativa impecável com Começo (Gancho), Meio (Desenvolvimento) e Fim (Conclusão / Ponto final forte).
       d) A transição entre os segmentos escolhidos deve soar fluida e coesa, como se tivesse sido gravada de uma só vez.
   - `duration_estimated_sec`: Soma estimada da duração dos segmentos escolhidos (em segundos, float).
   - `start_time_display`: Texto descritivo dos trechos (ex: "00:24 + 01:01 + 03:04 + 08:33").
   - `end_time_display`: Minutagem final.
   - `caption_text`: Legenda completa para publicação com a voz autoral do Manifesto DNZZ (lírica, reflexiva, com quebras de linha e sem chavões).
   - `hashtags`: Lista de hashtags recomendadas (ex: #fotografiaautoral, #taroterapeutico, #psicologiaarquetipica, #processocriativo, #arteeconsciencia).

Retorne SEMPRE um JSON válido estritamente no esquema:
{{
  "file_id": {file_id},
  "summary": "Resumo geral do vídeo sob a ótica DNZZ",
  "themes": [
    {{
      "theme_id": "tema_1",
      "title": "Título do Tema",
      "description": "Descrição",
      "hook": "Frase de gancho",
      "rationale": "Justificativa editorial DNZZ",
      "segment_indices": [2, 4, 10, 15],
      "start_time_display": "00:24",
      "end_time_display": "08:49",
      "duration_estimated_sec": 40.2,
      "caption_text": "Texto completo da legenda pronta para postar",
      "hashtags": ["#tag1", "#tag2"]
    }}
  ]
}}
"""

        from backend.app.llm_router import llm_router
        res = llm_router.generate_json(
            prompt=thematic_prompt,
            system_instruction=SYSTEM_PROMPT,
            provider=provider,
            temperature=target_temp
        )
        if res.get("success") and res.get("data"):
            return res.get("data")

        # Fallback para cliente nativo Gemini Vertex AI
        client = self._get_client()
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=thematic_prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=target_temp,
            )
        )

        return json.loads(response.text)

ai_curator = AICurator()

