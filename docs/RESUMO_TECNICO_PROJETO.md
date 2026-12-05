# Acervo Editorial — Documentação Técnica & Handover de Engenharia

Este documento consolida a arquitetura, objetivos de negócio, decisões técnicas de engenharia, estrutura de código e fluxos de dados do **Acervo Editorial**, preparado para integração e continuidade por qualquer desenvolvedor.

---

## 1. Visão Geral & Objetivos do Projeto

### O Problema do Criador
O criador (Felipe) produz conteúdo autoral nas áreas de **Fotografia, Tarô Terapêutico/Simbólico, Psicologia Arquetípica/Junguiana e Processo Criativo**. As gravações brutas (*raw footage*) são realizadas em iPhone (vídeos 4K ProRes/H.264 de 5 a 15 minutos) e armazenadas em pastas locais sincronizadas via iCloud Drive (`DNZZ`).

Nas gravações brutas, o autor frequentemente:
- Ensaia frases, comete lapsos, respira fundo e recomeça ideias ("vamos de novo", pausas longas de 10 a 30 segundos).
- Repete a mesma frase 2 a 4 vezes até encontrar o tom e ritmo ideais.
- Desenvolve reflexões onde o gancho inicial está no minuto 0, a explicação no minuto 3 e o CTA no minuto 8.

### O Objetivo do Sistema
Transformar essa gravação bruta em **Reels/Shorts prontos para publicação** de forma semiautomatizada:
1. **Indexar com precisão cirúrgica de áudio** tudo o que foi falado no vídeo, sem alucinações de minutagem.
2. **Curadoria Editorial por IA:** Propor de 2 a 4 temas independentes com Começo (Gancho), Meio (Explicação) e Fim (Conclusão/CTA), agrupando tomadas distantes e descartando ensaios e gaguejos.
3. **Decisão Humana + Modo Dev:** Permitir ao criador selecionar 1 tema ou mandar agrupar múltiplos temas em 1 vídeo único, com uma aba de auditoria forense das falas.
4. **Montagem Sample-Accurate com FFmpeg:** Renderizar o vídeo final `.mp4` sem cliques, cortes de sílabas ou pausas mortas, gerando arquivo de legendas sincronizadas `.srt` e legenda formatada para redes sociais.
5. **Estúdio de Fotos:** Transformar fotos estáticas em clipes verticais 9:16 de 6 segundos com movimento suave Ken Burns.

---

## 2. Stack Tecnológica

| Camada | Tecnologia | Detalhes |
|---|---|---|
| **Backend** | Python 3.14 + FastAPI + Uvicorn | API REST assíncrona, robusta e modular |
| **Banco de Dados** | SQLite com WAL mode | Armazenado em `~/.acervo-editorial/acervo.db` |
| **IA / Curadoria** | Google GenAI SDK (`gemini-2.5-flash`) | Vertex AI (Projeto GCP `media-eng`, região `us-central1`) |
| **Processamento de Áudio/Vídeo** | FFmpeg 7+ com VideoToolbox | Aceleração por hardware Apple Silicon (`h264_videotoolbox`) |
| **Frontend** | React 18 + Vite + Vanilla CSS | Dark Cinema UI com Tailwind design tokens e Lucide Icons |
| **Integração com iCloud** | Ferramenta Swift Nativa (`bin/icloud_tool`) | Download on-demand e evicção de cache local para não lotar HD |

---

## 3. Arquitetura do Pipeline Editorial (Deep Dive Técnico)

### Por que pipelines tradicionais de LLM falham?
Modelos de linguagem multimodais processando arquivos de áudio longos (9 minutos) **não possuem um clock acústico de amostras**. Quando solicitados a retornar início e fim de falas em JSON, eles alucinam minutagens arredondadas (ex: `15.00s`, `50.00s`, `120.00s`), que divergiam em mais de 60 segundos do áudio real no disco, resultando em cortes no meio de palavras ou segundos de silêncio morto.

### A Solução em 4 Estágios Implementada:

```
[ Vídeo Bruto 4K (iCloud) ]
            │
            ▼
┌─────────────────────────────────────────────────────────────┐
│ 1. Extração de Áudio MP3 + VAD Acústico Físico (FFmpeg)     │
│    - Medição de volume médio com volumedetect               │
│    - silencedetect calibrado a -30dB                        │
│    - Agrupamento de tomadas (pausas respiratórias < 2.0s)   │
│    - Pads de segurança acústica (-80ms início, +100ms fim)  │
└─────────────────────────────────────────────────────────────┘
            │
            ▼ Tomadas Físicas Exatas (start_sec, end_sec)
┌─────────────────────────────────────────────────────────────┐
│ 2. Transcrição Fonética Guiada por Janelas Físicas (Gemini) │
│    - Gemini transcreve estritamente o conteúdo da janela    │
│    - Ruídos/tosse/pigarros marcados e descartados ([ruído]) │
│    - Persistência na tabela `video_speech_index`            │
└─────────────────────────────────────────────────────────────┘
            │
            ▼ Ground Truth de Falas Reais (Auditável no Modo Dev)
┌─────────────────────────────────────────────────────────────┐
│ 3. Curadoria Temática & Agrupamento Não-Contíguo            │
│    - Identifica retakes e escolhe o take definitivo         │
│    - Monta 2 a 4 temas com Começo, Meio e Fim               │
│    - Ex: Tema 1 = Takes [2, 4, 10, 24]                      │
└─────────────────────────────────────────────────────────────┘
            │
            ▼ Decisão do Usuário (Escolher Tema ou Agrupar)
┌─────────────────────────────────────────────────────────────┐
│ 4. Montador Sample-Accurate com Micro-Fades (assembler.py)  │
│    - Busca rápida (-ss e -t antes de -i)                    │
│    - Concat filter com micro-fades de áudio de 5ms (afade)   │
│    - Renderização h264_videotoolbox a ~10-15x de velocidade │
│    - Geração de legendas .srt com timecode relativo         │
└─────────────────────────────────────────────────────────────┘
            │
            ▼
[ Entregáveis: MP4 Montado + Legenda .SRT + Copy para Redes Sociais ]
```

---

## 4. Estrutura do Banco de Dados (`acervo.db`)

O banco SQLite opera em modo **WAL (Write-Ahead Logging)** com conexão thread-safe controlada por context manager em `backend/app/database.py`.

### Tabelas Principais:

1. **`folders`**:
   - Pastas monitoradas do acervo (locais e iCloud).
2. **`files`**:
   - Metadados dos arquivos indexados (`file_path`, `file_hash`, `width`, `height`, `duration_seconds`, `thumbnail_path`, `status`).
3. **`ai_analyses`**:
   - Cache de análises editoriais completas em JSON (`result_json`).
4. **`video_speech_index`** *(Ground Truth Forense de Áudio)*:
   - `id`: Chave primária.
   - `file_id`: FK para `files.id`.
   - `segment_index`: Ordem cronológica da tomada (1, 2, 3...).
   - `start_sec`: Float com o início físico exato da fala (ex: `24.11`).
   - `end_sec`: Float com o término físico exato da fala (ex: `30.88`).
   - `start_time`: String formatada `MM:SS` (ex: `"00:24"`).
   - `end_time`: String formatada `MM:SS` (ex: `"00:30"`).
   - `text`: Transcrição literal do que foi dito.
   - `pause_after_sec`: Tempo em segundos de silêncio morto até a próxima fala começar.

---

## 5. Módulos do Backend (`backend/app/`)

- [main.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/main.py):
  - Servidor FastAPI com rotas REST para listagem de arquivos, filtros, execução do pipeline de fala, propostas temáticas, montagem, estúdio de fotos e download de entregáveis.
- [speech_indexer.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/speech_indexer.py):
  - Motor de VAD com FFmpeg (`detect_acoustic_takes`) + transcrição fonética guiada via Vertex AI Gemini 2.5 Flash.
- [ai_curator.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/ai_curator.py):
  - Diretor editorial de vídeo. Contém o prompt de roteirização e a função `generate_thematic_proposals(file_id, custom_instructions)` que seleciona os melhores takes e formula ganchos, justificativas e legendas.
- [assembler.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/assembler.py):
  - Montador de precisão. Executa cortes com `-ss` e `-t`, aplica micro-fades de áudio de 5ms para zerar cliques e estalos, concatena fatias distantes e gera o `.srt` sincronizado.
- [photo_studio.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/photo_studio.py):
  - Gerador de Reels para fotos estáticas: cria clipes verticais de 6s 1080x1920 com zoom dinâmico Ken Burns de 1.00 a 1.08.
- [icloud.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/icloud.py):
  - Wrapper do `bin/icloud_tool` (compilado em Swift nativo) para baixar arquivos do iCloud sob demanda e evictar o cache local após processar o áudio, mantendo o HD livre.
- [cutter.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/cutter.py):
  - Utilitários de manipulação e caminhos de saída (`~/.acervo-editorial/cortes/`).
- [database.py](file:///Users/felipedenuzzo/Developer/acervo-editorial/backend/app/database.py):
  - Gerenciamento de conexões SQLite e migrações automáticas de schema.

---

## 6. Frontend (`frontend/src/`)

- [App.jsx](file:///Users/felipedenuzzo/Developer/acervo-editorial/frontend/src/App.jsx):
  - SPA em React com visualização de acervo, busca, filtros de tags, player de mídia, drawer editorial.
  - Sub-navegação interna do modal editorial:
    1. **"🎯 Temas Editoriais & Montagem":** Cards de temas sugeridos pela IA com checkboxes para seleção individual ou agrupamento de múltiplos temas em 1 corte único, botão de montagem, card de entregáveis com links para baixar MP4, SRT, copiar copy e revelar no Finder.
    2. **"🔍 Modo Dev / Auditoria (Eficácia da IA)":** Tabela com o Ground Truth exato de todas as falas indexadas (timestamps, duração, pausas e texto) para conferir se a IA alucinou ou escolheu os melhores takes.
- [index.css](file:///Users/felipedenuzzo/Developer/acervo-editorial/frontend/src/index.css):
  - Design system dark cinema moderno, glassmorphism e micro-animações.

---

## 7. Como Executar, Testar e Desenvolver

### Inicialização e Encerramento
```bash
# Iniciar servidor backend em 127.0.0.1:8000
./iniciar.sh

# Encerrar servidor a qualquer momento
./encerrar.sh
```

### Compilar Frontend (quando houver alterações em `frontend/src/`)
```bash
cd frontend
npm run build
```

### Executar a Suíte de Testes Automatizados (Sem Navegador)
```bash
PYTHONPATH=. .venv/bin/pytest backend/tests/test_novo_pipeline_editorial.py -v
```

> [!IMPORTANT]
> **Regra Mandatória do Projeto:**
> **NUNCA abra o navegador programaticamente para testes ou automação.** Todos os testes e validações de integridade de montagem, transcrição, rotas e banco devem ser realizados estritamente via código (`pytest`, scripts Python, FFmpeg e chamadas cURL).

> [!WARNING]
> **Preservação de Dados do Usuário:**
> Os arquivos brutos originais do acervo em `~/Library/Mobile Documents/com~apple~CloudDocs/DNZZ` **NUNCA** devem ser modificados, renomeados ou deletados. Todos os entregáveis renderizados devem ser salvos exclusivamente em `~/.acervo-editorial/cortes/`.
