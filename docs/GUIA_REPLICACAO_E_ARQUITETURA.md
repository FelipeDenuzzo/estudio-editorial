# Guia Completo de Arquitetura e Replicação — Estúdio Editorial

Este guia explica **de ponta a ponta** como funciona o **Estúdio Editorial** — desde a entrada de perguntas do público (UX) até a geração final de roteiros, carrosséis e **imagens/capas por IA** — para que qualquer criador ou equipe possa replicar a aplicação para sua própria marca ou nicho.

---

## 1. O que é Fixo vs. O que é Mutável

| Camada | Tipo | Descrição | Onde fica |
|---|---|---|---|
| **Motor Editorial** | Fixo | Estúdio Guiado (Formato → Tema → 6 Objetivos → Roteador `[L]` → Roteiro + Auditoria 4 Steps → Cover Studio). | `frontend/src/`, `backend/app/script_writer.py`, `backend/app/cover_studio.py` |
| **Index de Pautas (CSVs)** | **Mutável** | Alimentado por **quantos CSVs você quiser** (perguntas do público, pesquisas de UX, comentários, FAQs). | `ACERVO_INDEX_DIR/TEMAS/` |
| **Biblioteca de Livros (`BD_LIVROS`) + NotebookLM** | **Mutável** | Seus PDFs no NotebookLM + fichas locais em 3 camadas + ranking pré-calculado. | `ACERVO_INDEX_DIR/BD_LIVROS/` |
| **Identidade Visual (`Cover Studio`)** | **Mutável** | Fundos, presets de estilo de prompt visual e fontes para capas 9:16 e carrosséis 4:5. | `ACERVO_COVER_ASSETS_DIR` + `backend/app/cover_studio.py` |

---

## 2. Etapa 1: Entrada de Perguntas do Público (Quantos CSVs Quiser)

Você pode alimentar o Index com **quantos arquivos CSV (ou listas de texto) quiser** — perguntas de caixinha, comentários de vídeos, pesquisas de UX, dúvidas de suporte ou termos de busca.

- Na aba **Bastidor & Index** (ou via `POST /api/index/run`), informe o nome do **Macro-Tema** (ex.: `CLAREZA_EMOCIONAL`) e cole ou importe o CSV.
- O `topic_indexer.py` agrupa **100% das perguntas** em subtemas editoriais e salva em:
  ```
  <ACERVO_INDEX_DIR>/TEMAS/<MACRO_TEMA>/Matrizes/
    3-indexacao_cruzada_temas_<MACRO_TEMA>.csv
    4-hierarquia_temas_dnzz_<MACRO_TEMA>.csv
  ```
- Não existe filtro restritivo por conteúdos anteriores ou Readwise: todas as dores reais do público ficam disponíveis como pauta.

---

## 3. Etapa 2: Biblioteca de Livros (`BD_LIVROS`) + NotebookLM

### 3.1 Sugestão de Livros Livres (Domínio Público) para Começar
Para respeitar direitos autorais ao testar ou compartilhar projetos, comece com obras em **domínio público** (ex.: *Meditações* de Marco Aurélio, *Cartas a Lucílio* de Sêneca, *A Arte da Guerra* de Sun Tzu, *O Profeta* de Khalil Gibran, *Dom Casmurro* de Machado de Assis).

### 3.2 Extração em 3 Camadas no NotebookLM (1 PDF por vez)
1. Suba seus PDFs em um caderno do **NotebookLM** e coloque a URL do caderno em `ACERVO_NOTEBOOKLM_URL` no `.env`.
2. Para evitar mistura entre autores, marque **exatamente 1 PDF e 0 notas** por vez e rode o prompt abaixo:

```text
Analise EXCLUSIVAMENTE a fonte selecionada. Ignore qualquer conhecimento externo.

Gere uma ficha editorial estruturada em 3 CAMADAS:

## CAMADA 1 — FICHA GERAL DO LIVRO
- Título e Autor:
- Tese central (em até 3 frases):
- Principais conceitos-chave (lista de 5 a 8):
- Dores humanas e perguntas do público que este livro ajuda a responder:
- Tags temáticas:

## CAMADA 2 — CRUZAMENTO COM OS MACRO-TEMAS EDITORIAIS
Para cada macro-tema abaixo, avalie se o livro tem conexão real e profunda.
Macro-temas: [LISTE OS MACRO-TEMAS DO SEU PROJETO]

Para cada macro-tema, use o formato:
### [Nome do Macro-Tema]
(Se não houver relação real, escreva apenas: "Sem conexão relevante.")
- Como o livro aborda o tema:
- Ângulo não-óbvio / gancho:
- Conceito ou metáfora aplicável:

## CAMADA 3 — APLICAÇÕES E GANCHOS EDITORIAIS PRONTOS
Para os macro-temas onde o livro tem contribuição forte, liste:
### [Nome do Macro-Tema]
- Gancho editorial pronto (frase de abertura ou quebra de crença):
- História, estudo de caso ou metáfora do livro (com capítulo/página se disponível):
- Prática ou virada de chave aplicável:
```

3. Salve cada ficha como `.md` em `<ACERVO_INDEX_DIR>/BD_LIVROS/fichas/` e cadastre a entrada em `BD_LIVROS.json`.
4. Rode os dois scripts portáteis do repositório:
   ```bash
   # Atualiza temas_c2, temas_c3 e ganchos_por_tema
   ACERVO_INDEX_DIR=./minha_pasta python3 scripts/reindexar_bd_livros.py

   # Pré-calcula os Top 6 livros por subtema em BD_LIVROS_RANKING.json
   PYTHONPATH=. ACERVO_INDEX_DIR=./minha_pasta .venv/bin/python scripts/precalcular_ranking_bd_livros.py
   ```

---

## 4. Etapa 3: Estúdio Guiado (Formato → Objetivo → `[L]` → Roteiro)

1. **Formato (Etapa 1):** a tela abre sem nenhum formato pré-selecionado; cada card é um botão direto para a Etapa 2 (*Vídeo Longo*, *Vídeo Curto*, *Carrossel*, *Gerador de Texto 4 Steps*, *Frase* ou *Foto*).
2. **2.1 Objetivo Estratégico:** escolha 1 dos 6 Objetivos (ou clique em **Analisar Aderência**).
3. **2.2 Roteador `BD_LIVROS` → NotebookLM → `[L]`:**
   - Exibe instantaneamente os **Top 6 livros pré-rankeados** (`★ Top N · Nota X` + justificativa curta) desempatados por menor uso.
   - Se você escrever uma orientação personalizada em *Instrução extra opcional*, clique em **✨ Re-rankear com IA** (`POST /api/bd-livros/rankear`).
   - Os **Tipos de Pergunta** são pré-sugeridos de forma **lógica** pelo Objetivo 2.1.
   - Ao colar a resposta do NotebookLM, o parser descarta o último parágrafo (sugestão automática de próximos passos), divide os blocos `[L1], [L2]...` **desmarcados por padrão** e registra o uso em `BD_LIVROS_USO.json` (com botão *Desfazer*).
4. **Roteiro & Auditoria 4 Steps:** `POST /api/studio/generate` e `POST /api/studio/audit-steps` usam `[L]` como coluna própria (*Espinha Conceitual*), sem misturar com outros insumos.

---

## 5. Etapa 4: Geração Final de Imagens, Capas e Carrosséis (`Cover Studio`)

A geração visual acontece integrada ao final do Estúdio (`backend/app/cover_studio.py` + `frontend/src/CoverStudioModal.jsx`):

1. **Composição de Prompt Visual (`POST /api/cover-studio/compose-prompt` e `/suggest-prompt`):**
   - A partir do tema e do roteiro gerado na Etapa 3, o sistema sugere prompts visuais coerentes com o clima emocional do conteúdo (sem texto dentro da imagem gerada pela IA).
2. **Geração de Imagem por IA (`POST /api/cover-studio/generate-ai-art`):**
   - Gera imagens em alta resolução via API configurada (Gemini / Imagen) e salva no catálogo local de artes geradas (`/api/cover-studio/generated-arts`).
   - Também aceita upload manual de imagens ou seleção de fundos em `ACERVO_COVER_ASSETS_DIR`.
3. **Montagem de Capas (9:16) e Carrosséis (4:5):**
   - No `CoverStudioModal.jsx`, você aplica títulos, subtítulos, enquadramento, contraste e tipografia diretamente sobre a imagem gerada (canvas interativo).
4. **Exportação Final:**
   - **Imagem PNG/JPG:** capa individual ou pasta completa de slides de carrossel (`POST /api/cover-studio/export-carousel-folder`).
   - **Vídeo Estático / Animado:** exportação de arte com movimento/duração para Reels/Shorts (`POST /api/cover-studio/export-static-video` e `/export-animated-quote-video`).
   - **Notion (opcional):** envia roteiro, descrição e capa direto para sua base editorial (`POST /api/studio/save-notion`).
