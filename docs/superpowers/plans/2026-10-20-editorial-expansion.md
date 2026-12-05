# Plano de Expansão Editorial: Notion Database, Roteirizador DNZZ, Claude/Perplexity e Correções

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o Roteirizador de Pautas integrado ao Notion, suporte a múltiplos modelos de IA (Gemini, Claude e Perplexity), estrutura de Banco de Dados com campos de agendamento/mídia/link clicável do Drive no Notion, e correção de erros de comunicação na publicação.

**Architecture:** Módulo `llm_router.py` centralizando chamadas para Gemini 2.5 Flash, Anthropic Claude e Perplexity AI; aprimoramento do `notion_publisher.py` para mapear propriedades de bancos de dados relacionais do Notion e gerar links HTTP válidos para o Google Drive; novo módulo `script_writer.py` para gerar roteiros autorais a partir de pautas do Notion alinhadas ao Manifesto DNZZ; e componentes visuais no frontend React.

**Tech Stack:** Python 3.12, FastAPI, httpx, google-genai, Notion API, Perplexity API, React (Vite), Vanilla CSS, FFmpeg.

**Spec:** Requisitos do usuário em 20/10/2026: Opção 2 (Claude/Perplexity), Organização da base do Notion (Datas, Status, Mídia, Link clicável), Análise de unificação de bases, Geração de Roteiros por pautas do Notion, Resolução do erro no print.

## Global Constraints
- Preservar integridade do Manifesto DNZZ (voz do autor, tarô terapêutico, psicologia arquetípica, cadência e silêncios reflexivos).
- Não quebrar a esteira de montagem de vídeo e legendas existente.
- Não abrir navegador externo de forma autônoma; validar tudo via código/APIs.
- Links do Google Drive no Notion devem ser links HTTP clicáveis no navegador (`https://drive.google.com/drive/...`).

---

### Task 1: Correção do Erro de Publicação e Link Clicável do Drive no Notion

**Files:**
- Modify: `backend/app/notion_publisher.py`
- Modify: `backend/app/main.py`
- Modify: `frontend/src/App.jsx`
- Test: `tests/test_notion_publisher.py`

- [ ] **Passo 1.1:** Analisar e tratar exceções em `publish_to_notion_and_drive` (timeout estendido para 45s, tratamento robusto de erros HTTP da API do Notion, retorno de erro legível).
- [ ] **Passo 1.2:** Implementar geração de link web clicável do Google Drive (`https://drive.google.com/drive/u/0/search?q={quoted_title}`), inserindo como `url` na propriedade do Notion e como link clicável `bookmark` / `rich_text` no corpo da página.
- [ ] **Passo 1.3:** Atualizar `App.jsx` para exibir o detalhe exato do erro retornado pelo backend quando a publicação falhar, em vez da mensagem genérica de fallback.
- [ ] **Passo 1.4:** Executar teste de publicação com um material de teste e verificar a resposta.

---

### Task 2: Estruturação da Base de Dados no Notion e Análise de Unificação

**Files:**
- Modify: `backend/app/notion_publisher.py`
- Modify: `backend/app/main.py`
- Create: `docs/notion_database_unification_analysis.md`
- Test: Notion MCP queries

- [ ] **Passo 2.1:** Produzir análise detalhada de viabilidade da unificação entre a página nova (`ACERVO DNZZ`) e o banco de dados existente (`2add96e1961580a1a95ef79840d90138`), cobrindo estrutura de campos, permissões da integração Notion e visualizações inline.
- [ ] **Passo 2.2:** No `notion_publisher.py`, suportar propriedades completas de banco de dados do Notion:
  - `Nome` / `Título` (title)
  - `Data de Criação` (created_time ou date)
  - `Data de Postagem` (date)
  - `Status` (status/select: "Ideia", "Em Produção", "Pronto para Postar", "Postado")
  - `Mídia` (multi_select: "Instagram Reels", "YouTube Shorts", "TikTok", "Feed", "Carrossel")
  - `Google Drive` (url clicável)
- [ ] **Passo 2.3:** Permitir alternar dinamicamente o `database_id` configurado e verificar schema existente.

---

### Task 3: Suporte a Múltiplos Modelos de IA (Gemini, Claude e Perplexity)

**Files:**
- Create: `backend/app/llm_router.py`
- Modify: `backend/app/ai_curator.py`
- Modify: `backend/app/main.py`
- Modify: `frontend/src/App.jsx`
- Test: `tests/test_llm_router.py`

- [ ] **Passo 3.1:** Criar `backend/app/llm_router.py` com suporte a:
  - `gemini`: Gemini 2.5 Flash no Vertex AI (projeto `media-eng`).
  - `perplexity`: Perplexity API (usando `PERPLEXITY_API_KEY` já configurada).
  - `claude`: Anthropic Claude 3.5 Sonnet (via API Anthropic direta ou fallback inteligente para Perplexity Sonar/Gemini caso a chave direta não esteja presente).
- [ ] **Passo 3.2:** Integrar o seletor de provedor nos endpoints de geração de texto/curadoria e na UI do frontend.
- [ ] **Passo 3.3:** Testar chamada aos provedores com prompt de teste.

---

### Task 4: Gerador de Roteiros Autorais a partir de Pautas do Notion

**Files:**
- Create: `backend/app/script_writer.py`
- Modify: `backend/app/main.py`
- Create: `frontend/src/ScriptStudioModal.jsx`
- Modify: `frontend/src/App.jsx`
- Test: `tests/test_script_writer.py`

- [ ] **Passo 4.1:** Criar `script_writer.py` com funções para:
  - Ler pautas/temas de uma página ou base de dados específica do Notion.
  - Gerar Roteiro Completo no padrão DNZZ (Gancho, Desenvolvimento Simbólico/Arquetípico, Cadência de Respiração, CTA, Guia de Enquadramento/Cenário).
  - Salvar o roteiro gerado de volta no Notion como nova página ou card.
- [ ] **Passo 4.2:** Criar endpoints no FastAPI para listagem de pautas e geração/salvamento de roteiros.
- [ ] **Passo 4.3:** Criar modal/tela de Roteirizador no React (`ScriptStudioModal.jsx`) permitindo selecionar a página do Notion, escolher a pauta e gerar o roteiro com o modelo escolhido (Gemini ou Claude/Perplexity).
- [ ] **Passo 4.4:** Testar geração de roteiro ponta a ponta.

---

### Task 5: Refinamentos Visuais e Auditoria Final

**Files:**
- Modify: `frontend/src/App.jsx`
- Modify: `frontend/src/index.css`
- Test: Testes de ponta a ponta e build do frontend

- [ ] **Passo 5.1:** Expandir a área de "Resumo Geral / Propostas" para ocupar a largura total abaixo do player/thumbnail, eliminando sobreposição de textos.
- [ ] **Passo 5.2:** Executar build do frontend (`npm run build`) para garantir zero erros de compilação ou sintaxe.
- [ ] **Passo 5.3:** Reiniciar backend uvicorn e auditar status de todos os serviços.
- [ ] **Passo 5.4:** Apresentar relatório final completo ao usuário com links e instruções operacionais.
