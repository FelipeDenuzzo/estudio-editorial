# Plano de Implementação: Novo Pipeline Editorial Multi-Etapas

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o novo pipeline editorial multi-etapas para acervo de vídeos e fotos, incluindo pré-indexação cronológica de falas (Ground Truth), curadoria semântica por temas agrupáveis, montagem FFmpeg frame/sample-accurate de trechos contínuos ou distantes, geração de legendas sincronizadas `.srt` e criação de clipes verticais 9:16 a partir de fotos.

**Architecture:** O sistema adota uma arquitetura em 4 camadas desacopladas: (1) Pré-Indexação temporal em SQLite WAL; (2) Curador Semântico com Gemini 2.5 Flash operando sobre o índice de sentenças; (3) Montador e Cortador Acurado em FFmpeg com micro-fade e concatenação; (4) Interface React com seleção/agrupamento de temas e Aba Dev para auditoria de eficácia.

**Tech Stack:** Python 3.14, FastAPI, SQLite WAL, Google GenAI SDK (Gemini 2.5 Flash no Vertex AI media-eng), FFmpeg 7.1, React 19, Vite.

**Spec:** [`docs/superpowers/specs/2026-10-17-novo-pipeline-editorial-design.md`](file:///Users/felipedenuzzo/Developer/acervo-editorial/docs/superpowers/specs/2026-10-17-novo-pipeline-editorial-design.md)

## Global Constraints
- Nenhuma alteração pode modificar os arquivos brutos originais do usuário no iCloud Drive (`~/Library/Mobile Documents/com~apple~CloudDocs/DNZZ`).
- Arquivos de corte e legendas `.srt` devem ser salvos exclusivamente em `~/.acervo-editorial/cortes/`.
- Todos os downloads de mídia do iCloud feitos para indexação/corte devem ser liberados via `bin/icloud_tool evict` para não ocupar espaço no HD.
- Toda a interface e comunicação com o usuário deve ser em Português do Brasil.

---

### Task 1: Estrutura de Dados e Modelos da Pré-Indexação e Montagem

**Files:**
- Modify: `backend/app/models.py`
- Modify: `backend/app/database.py`

**Interfaces:**
- Produces: `SpeechSegment`, `SpeechIndexResponse`, `ThematicSegmentGroup`, `ThematicProposalResponse`, `AssembleCutRequest`, `AssembleCutResponse`, `PhotoClipRequest`

- [ ] **Step 1: Criar tabela `video_speech_index` no `backend/app/database.py`**
  Adicionar a criação da tabela no método `_init_schema` do `DatabaseManager`:
  `CREATE TABLE IF NOT EXISTS video_speech_index (id INTEGER PRIMARY KEY AUTOINCREMENT, file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE, segment_index INTEGER NOT NULL, start_sec REAL NOT NULL, end_sec REAL NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, text TEXT NOT NULL, pause_after_sec REAL DEFAULT 0.0, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);`
- [ ] **Step 2: Definir modelos Pydantic no `backend/app/models.py`**
  Adicionar as classes para comunicação API:
  - `SpeechSegment(segment_index, start_sec, end_sec, start_time, end_time, text, pause_after_sec)`
  - `ThematicProposal(theme_id, title, description, hook, rationale, segment_indices, duration_estimated_sec, caption_text, hashtags)`
  - `AssembleCutRequest(theme_id: Optional[str], segment_indices: Optional[List[int]], custom_ranges: Optional[List[dict]], title: str)`
  - `AssembleCutResponse(video_path: str, srt_path: str, duration_sec: float, caption_copy: str)`
  - `PhotoClipRequest(duration_sec: int = 6, zoom_ratio: float = 1.08)`
- [ ] **Step 3: Testar execução do schema e modelos**
  Rodar script de validação de criação das tabelas e importação dos modelos.

---

### Task 2: Módulo de Pré-Indexação de Fala (`backend/app/speech_indexer.py`)

**Files:**
- Create: `backend/app/speech_indexer.py`
- Modify: `backend/app/main.py`

**Interfaces:**
- Consumes: `extract_audio_for_ai`, `db_manager`, `Gemini Client`
- Produces: `speech_indexer.index_file_speech(file_id) -> List[SpeechSegment]`, `speech_indexer.get_speech_index(file_id) -> List[SpeechSegment]`
- Endpoint: `GET /api/files/{file_id}/speech-index`

- [ ] **Step 1: Criar `backend/app/speech_indexer.py` com prompt especializado em Ground-Truth temporal**
  O prompt instrui o Gemini a ouvir o áudio do início ao fim e retornar rigorosamente a lista sequencial de sentenças completas com início (`start_sec` e `MM:SS`) e fim (`end_sec` e `MM:SS`) de cada uma, além da pausa após a sentença.
- [ ] **Step 2: Implementar persistência e recuperação do índice no SQLite**
  Garantir que se o arquivo já foi indexado, os dados sejam lidos diretamente do banco sem chamada externa repetida.
- [ ] **Step 3: Criar rota `GET /api/files/{file_id}/speech-index` no `backend/app/main.py`**
  Permite à interface buscar os dados para visualização na Aba Dev / Auditoria.
- [ ] **Step 4: Testar indexação real no `IMG_2234.mov`**
  Executar a indexação e validar se as sentenças e timestamps reais foram persistidos corretamente.

---

### Task 3: Curadoria Semântica por Temas Agrupáveis (`backend/app/ai_curator.py`)

**Files:**
- Modify: `backend/app/ai_curator.py`
- Modify: `backend/app/main.py`

**Interfaces:**
- Consumes: `speech_indexer.get_speech_index(file_id)`
- Produces: `ai_curator.generate_thematic_proposals(file_id, custom_instructions=None) -> Dict[str, Any]`
- Endpoint: `POST /api/files/{file_id}/thematic-proposals`

- [ ] **Step 1: Atualizar `backend/app/ai_curator.py` para receber o Ground Truth do índice**
  Em vez de adivinhar segundos do áudio, o prompt passa para o Gemini a transcrição com os IDs de sentença (`segment_id`) e solicita que ele agrupe as ideias em 2 a 4 **Temas Independentes**, indicando os blocos que compõem cada tema (mesmo distantes no vídeo).
- [ ] **Step 2: Adicionar rota `POST /api/files/{file_id}/thematic-proposals` no `main.py`**
- [ ] **Step 3: Testar geração de propostas temáticas no `IMG_2234.mov`**
  Verificar se os temas propostos agrupam as falas com lógica de começo, meio e fim.

---

### Task 4: Montador e Cortador Acurado com Geração de `.srt` (`backend/app/assembler.py`)

**Files:**
- Create: `backend/app/assembler.py`
- Modify: `backend/app/main.py`

**Interfaces:**
- Consumes: `db_manager`, `speech_indexer`, FFmpeg
- Produces: `assemble_video_clip(file_id, segment_indices, clip_title, caption_data) -> AssembleCutResponse`
- Endpoint: `POST /api/files/{file_id}/assemble`

- [ ] **Step 1: Implementar algoritmo de montagem frame/sample-accurate no `backend/app/assembler.py`**
  - Para cada segmento a cortar: expande 50ms antes da primeira sílaba e após o ponto final.
  - Aplica filtro `afade=t=in:ss=0:d=0.005` e `afade=t=out` para transições suaves.
  - Concatena múltiplos trechos usando filtro `concat` do FFmpeg.
- [ ] **Step 2: Implementar gerador de arquivo `.srt` sincronizado**
  - Converte as falas dos segmentos para timecodes relativos iniciando em `00:00:00,000`.
  - Salva o arquivo `.srt` com o mesmo nome base do clipe `.mp4` na pasta de cortes.
- [ ] **Step 3: Adicionar rota `POST /api/files/{file_id}/assemble` no `main.py`**
- [ ] **Step 4: Testar corte com 1 bloco e com agrupamento de 2 blocos distantes**
  Validar a integridade audiovisual do `.mp4` e do `.srt` gerado.

---

### Task 5: Módulo de Clipes Verticais 9:16 para Fotos (`backend/app/photo_studio.py`)

**Files:**
- Create: `backend/app/photo_studio.py`
- Modify: `backend/app/main.py`

**Interfaces:**
- Consumes: Imagem autoral do acervo
- Produces: `create_photo_reels_clip(file_path, duration_sec=6) -> str`
- Endpoint: `POST /api/files/{file_id}/photo-clip`

- [ ] **Step 1: Criar `backend/app/photo_studio.py` com pipeline FFmpeg para 9:16 vertical**
  - Redimensiona e enquadra em 1080x1920 (9:16).
  - Aplica zoom suave Ken Burns (1.00 para 1.08 em 6 segundos a 30fps).
  - Exporta clipe de vídeo H.264 sem áudio em `~/.acervo-editorial/cortes/`.
- [ ] **Step 2: Adicionar rota `POST /api/files/{file_id}/photo-clip` no `main.py`**
- [ ] **Step 3: Testar em uma foto do acervo e validar resolução e reprodução**

---

### Task 6: Redesign da Interface no Estúdio (`frontend/src/App.jsx` & CSS)

**Files:**
- Modify: `frontend/src/App.jsx`
- Modify: `frontend/src/index.css`

**Interfaces:**
- Visualização dos Temas Sugeridos com seleção múltipla (checkboxes).
- Botão adaptativo: "🎬 Montar Tema Selecionado" vs "🔗 Agrupar e Montar X Temas em 1 Vídeo Único".
- Aba "Modo Dev / Auditoria" com tabela de sentenças indexadas (Ground Truth).
- Painel pós-montagem com preview, download do `.srt`, cópia da legenda de post e botão de abrir no Finder.
- Botão "🎬 Gerar Clipe Reels 9:16 (Sem Áudio)" nos cards de fotos.

- [ ] **Step 1: Adicionar estados e chamadas de API para Temas, Montagem e Índice de Fala**
- [ ] **Step 2: Construir UI de Cards de Temas com seleção e botão de Agrupamento**
- [ ] **Step 3: Construir UI da Aba Modo Dev / Auditoria**
- [ ] **Step 4: Construir painel de entrega com download de `.srt` e cópia de copy**
- [ ] **Step 5: Integrar botão de clipe 9:16 para fotos**
- [ ] **Step 6: Executar `npm run build` e validar compilação sem erros**

---

### Task 7: Validação e Auditoria Ponta a Ponta

- [ ] **Step 1: Reiniciar serviços locais (`./encerrar.sh && ./iniciar.sh`)**
- [ ] **Step 2: Executar fluxo completo no vídeo `IMG_2234.mov`**
  - Indexar fala;
  - Gerar temas;
  - Testar corte agrupando 2 temas;
  - Validar `.mp4` e `.srt`.
- [ ] **Step 3: Executar teste no módulo de fotos**
- [ ] **Step 4: Auditar via subagente de navegador a experiência visual no Chrome**
- [ ] **Step 5: Concluir com a tag <!-- GOAL_COMPLETE -->**
