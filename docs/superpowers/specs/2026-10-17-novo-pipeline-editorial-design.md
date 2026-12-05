# Especificação Técnica: Novo Pipeline Editorial Multi-Etapas (Acervo Editorial)

**Data:** 17 de Outubro de 2026  
**Status:** Aprovado para Implementação (/goal)  
**Objetivo:** Transformar o pipeline de edição e curadoria de vídeos e fotos, substituindo a abordagem superficial de chamada única por um sistema profissional em etapas: pré-indexação cronológica estruturada, agrupamento semântico de temas (mesmo distantes no vídeo), montagem acurada com FFmpeg frame/sample-accurate, geração de `.srt` sincronizado e clipe 9:16 para fotos.

---

## 1. Problema e Diagnóstico Técnico

### 1.1 Limitações da Abordagem Anterior
* **Alucinação de Timecodes:** Pedir para um LLM deduzir minutagens exatas a partir de um arquivo de áudio longo (9 minutos) faz com que o modelo "chute" segundos aproximados.
* **Cortes no Meio das Falas:** Sem timestamps a nível de sentença/palavra fundamentados em dados reais (Ground Truth), o corte acabava partindo frases no meio ou interrompendo a entonação.
* **Falta de Montagem Não-Linear:** Vídeos brutos de criadores frequentemente contêm uma introdução num minuto e a conclusão 5 minutos depois. Uma chamada rasa não conseguia unir esses dois blocos distantes em um corte coeso.
* **Corte por Keyframe vs Frame-Accurate:** O comando FFmpeg em modo `-c copy` corta apenas em I-frames (espaçados em até 2 segundos), mutilando as bordas do áudio.

---

## 2. Nova Arquitetura do Pipeline

```
[ Vídeo Bruto no Disco/iCloud ]
             │
             ▼
   [ 1. Pré-Indexação de Fala ]
   Extrai MP3 leve -> Transcrição Estruturada com Timecodes Reais
   Tabela SQLite: `video_speech_index` (start_sec, end_sec, text, pause_after)
             │
             ▼
   [ 2. Agrupamento Semântico (Gemini 2.5 Flash) ]
   Lê o índice temporal -> Detecta Temas Editoriais Coesos
   Mapeia blocos constituintes de cada tema (inclusive partes distantes)
             │
             ▼
   [ 3. Interface do Estúdio ]
   - Visualização dos Temas Sugeridos com Preview dos Blocos
   - Ação de Selecionar 1 Tema OU Agrupar Múltiplos Temas
   - Modo Dev / Auditoria: Tabela de indexação real para checar alucinações
             │
             ▼
   [ 4. Montador & Cortador Acurado (FFmpeg Sample-Accurate) ]
   - Decodifica e apara os pontos exatos nos silêncios naturais
   - Aplica micro-fade de áudio (5ms) nas emendas para evitar estalos
   - Concatena os trechos distantes em um único fluxo contínuo
             │
             ▼
   [ 5. Pacote Final de Publicação ]
   ├── 🎬 Vídeo Montado (.mp4) em ~/.acervo-editorial/cortes/
   ├── 📄 Legenda Sincronizada (.srt) com timecodes relativos ao corte
   └── ✍️ Descrição / Copy pronta com gancho e hashtags
```

---

## 3. Especificação dos Componentes

### 3.1 Módulo de Pré-Indexação (`backend/app/speech_indexer.py`)
* **Entrada:** Caminho do vídeo bruto.
* **Processamento:**
  * Extração do áudio 16kHz mono leve via FFmpeg.
  * Chamada estruturada ao Gemini especializada em transcrição cronológica com timecodes exatos de cada frase dita:
    ```json
    [
      {
        "segment_id": 1,
        "start_time": "00:07",
        "end_time": "00:15",
        "start_sec": 7.2,
        "end_sec": 15.4,
        "text": "Você sente que está num momento de transição, mas não consegue enxergar o próximo passo?",
        "pause_after_sec": 1.2
      }
    ]
    ```
  * Persistência na tabela `video_speech_index` (cache local em SQLite WAL).
* **Garantia:** Se o arquivo já foi indexado, a leitura é instantânea via banco de dados local.

### 3.2 Módulo de Curadoria Semântica (`backend/app/ai_curator.py`)
* **Entrada:** Lista indexada de sentenças com timecodes reais.
* **Processamento:**
  * O Gemini recebe o índice de frases já com os tempos consolidados.
  * Ele atua estritamente como **Diretor Editorial e Montador**:
    * Cria o resumo geral da matéria gravada.
    * Sugere de 2 a 4 **Temas Editoriais Independentes**.
    * Para cada tema, aponta exatamente quais `segment_ids` compõem o início, o meio e a conclusão do raciocínio (podendo combinar trechos distantes).
    * Elabora gancho, justificativa editorial e texto de legenda de post.

### 3.3 Módulo Montador e Cortador Acurado (`backend/app/assembler.py`)
* **Entrada:** `file_id`, lista de segmentos ou intervalos `[ { "start_sec": float, "end_sec": float } ]`, título do clipe.
* **Montagem FFmpeg Frame/Sample-Accurate:**
  * Usa filtro `atrim` / `asetpts` e `trim` / `setpts` com re-encoding H.264 / AAC de alta qualidade (CRF 18, preset fast).
  * Aplica filtro `afade` de 5ms nos limites de emenda para transição suave de áudio sem cortes bruscos ou estalos (*clicks*).
  * Se houver 2 ou mais blocos (ex: Bloco 1 de 00:30 a 00:55 + Bloco 2 de 07:15 a 07:40), usa `concat` filter para costurá-los perfeitamente.
* **Gerador de `.srt` Sincronizado:**
  * Calcula os tempos relativos (começando em `00:00:00,000`).
  * Emite arquivo `.srt` correspondente na pasta de cortes.

### 3.4 Módulo Estúdio de Fotos com Efeito 9:16 (`backend/app/photo_studio.py`)
* **Entrada:** Imagem estática (JPG, PNG, HEIC).
* **Processamento:**
  * Cria clipe de vídeo sem áudio com 6 segundos de duração.
  * Formato vertical 9:16 (1080x1920) com enquadramento inteligente e sutil zoom Ken Burns (1.00x para 1.08x).
  * Salvo em `~/.acervo-editorial/cortes/` com texto de legenda associado.

### 3.5 Interface do Usuário (Frontend `App.jsx`)
* **Aba Curadoria & Temas:**
  * Exibe os temas sugeridos pela IA.
  * Checkboxes em cada tema permitindo selecionar um ou vários.
  * Botão de ação:
    * Se 1 tema selecionado: *"🎬 Cortar Tema Selecionado"*
    * Se 2+ temas selecionados: *"🔗 Agrupar e Montar X Temas em 1 Vídeo Único"*
  * Bloco de resultado pós-corte:
    * Player/Caminho do vídeo (.mp4);
    * Botão *"Baixar / Copiar Legenda .SRT"*;
    * Botão *"Copiar Legenda do Post"*;
    * Botão *"Localizar no Finder"*.
* **Aba Modo Dev / Auditoria (Eficácia da IA):**
  * Tabela com todas as frases indexadas, timestamps de início e fim e pausas.
  * Permite ao criador inspecionar a fidelidade da transcrição contra o áudio original.
* **Botão no Estúdio de Foto:**
  * Botão *"🎬 Criar Clipe Vertical Reels 9:16 (Vídeo sem Áudio)"*.

---

## 4. Estrutura de Banco de Dados (SQLite)

```sql
CREATE TABLE IF NOT EXISTS video_speech_index (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_id INTEGER NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    segment_index INTEGER NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    text TEXT NOT NULL,
    pause_after_sec REAL DEFAULT 0.0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_speech_file_id ON video_speech_index(file_id);
```

---

## 5. Critérios de Sucesso e Validação

1. **IMG_2234.mov:**
   * Pré-indexação completa gerada e armazenada no SQLite.
   * Temas sugeridos exibidos com blocos identificados.
   * Montagem de corte simples e corte agrupado (múltiplos trechos) executada com sucesso pelo FFmpeg.
   * Arquivo `.srt` gerado e verificado com timecode relativo perfeito.
   * Áudio sem corte no meio da palavra e sem estalo nas emendas.
2. **Foto:**
   * Geração de clipe 9:16 vertical (1080x1920) de 6 segundos testada e salva na pasta de cortes.
3. **Modo Dev:**
   * Tabela de transcrição cronológica funcional no modal para inspeção visual.
