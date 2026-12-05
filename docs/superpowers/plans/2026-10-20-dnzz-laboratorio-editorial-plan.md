# DNZZ — Laboratório Editorial Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir uma aplicação autônoma e completa (backend FastAPI, frontend SPA sofisticado, persistência SQLite e integração opcional com Notion) que implementa a cadeia editorial rigorosa de Felipe Denuzzo: Fonte -> Evidência -> Questão -> Tema -> Tese -> Estratégia -> Conteúdo -> Revisão.

**Architecture:** A aplicação viverá isolada em `dnzz_laboratorio/`, usando FastAPI e SQLite persistente com esquemas Pydantic v2 estritos. Toda a inteligência editorial é modularizada em motores de extração, cruzamento semântico, comparador com acervo, governança de aprovação de briefing, gerador especializado (Reel e Carrossel) e revisor em 12 critérios.

**Tech Stack:** Python 3.11, FastAPI, Pydantic v2, SQLite (WAL mode), pypdf, httpx, HTML5/CSS3/ES6 Moderno com estética DNZZ (verde petróleo `#133832`, dourado `#C5A059`, ardósia, tipografia Inter/Cinzel).

**Spec:** `docs/superpowers/specs/2026-10-20-dnzz-laboratorio-editorial-design.md`

## Global Constraints
- Isolamento absoluto do Acervo Editorial existente: banco, portas e arquivos não colidem.
- Port do Laboratório: 8001 (Acervo Editorial roda na 8000).
- Dados do Laboratório em `~/.dnzz-laboratorio/` (`dnzz_laboratorio.db`, `uploads/`, `exports/`).
- O cruzamento de temas exige estritamente pelo menos 2 categorias distintas de fontes de conteúdo (`referencias_anotacoes`, `acervo_editorial`, `pesquisa_publico`). Método e Identidade não contam como categoria.
- O modelo ou motor de IA só pode referenciar IDs de evidências que realmente existem na base.
- Geração de conteúdo é estritamente bloqueada se a estratégia correspondente não estiver no estado 'aprovada'.
- Alteração na tese de um tema ou briefing invalida automaticamente a aprovação prévia.
- Adaptação de Reel para Carrossel deve preservar a cadeia de evidências e tese.
- Sem credenciais externas, a aplicação funciona perfeitamente em modo local/manual com dados demonstrativos claramente identificados.
- Não simular sucesso: operações externas (Notion, URLs) só retornam sucesso após validação real.

## Review Focus
1. SSRF e URLs maliciosas: rejeitar IPs privados, loopback (127.0.0.1, localhost) e esquemas que não sejam http/https.
2. Prompt injection em fontes: tratar textos como dados passivos, nunca executando instruções embutidas neles.
3. Alucinação de IDs de evidência: rejeitar rigorosamente qualquer tema ou argumento cuja evidência não pertença ao banco de dados.
4. Perda de dados durante reinicialização: garantir transações atômicas no SQLite e testes de ciclo de vida.
5. Falsa sensação de sucesso no Notion: exigir confirmação do usuário e verificar status HTTP 200/201 real da API.

---

### Task 1: Setup da Estrutura de Diretórios e Configuração Central
**Files:**
- Create: `dnzz_laboratorio/backend/app/__init__.py`
- Create: `dnzz_laboratorio/backend/app/config.py`
- Create: `dnzz_laboratorio/backend/tests/__init__.py`
- Test: `dnzz_laboratorio/backend/tests/test_config.py`

**Interfaces:**
- Produces: `get_settings()`, diretórios base `~/.dnzz-laboratorio/` criados com segurança.

- [ ] **Step 1: Escrever teste para configuração e criação de diretórios**
- [ ] **Step 2: Rodar teste e verificar falha inicial**
- [ ] **Step 3: Implementar `config.py` com dataclass / BaseSettings**
- [ ] **Step 4: Rodar teste e verificar aprovação**

---

### Task 2: Modelos Pydantic e Contrato de Integração com Acervo Editorial
**Files:**
- Create: `dnzz_laboratorio/backend/app/models.py`
- Create: `dnzz_laboratorio/backend/app/acervo_contract.py`
- Test: `dnzz_laboratorio/backend/tests/test_models.py`

**Interfaces:**
- Produces: `Source`, `Evidence`, `Topic`, `Strategy`, `ContentPiece`, `ReviewIssue`, `AcervoIntegrationContract`.

- [ ] **Step 1: Escrever teste validando integridade de dados e schemas**
- [ ] **Step 2: Implementar modelos Pydantic com enums de categorias, estados e validações**
- [ ] **Step 3: Implementar contrato serializável de integração com Acervo Editorial**
- [ ] **Step 4: Executar testes de modelos**

---

### Task 3: Banco de Dados SQLite Persistente e CRUD Completo
**Files:**
- Create: `dnzz_laboratorio/backend/app/database.py`
- Test: `dnzz_laboratorio/backend/tests/test_database.py`

**Interfaces:**
- Produces: `get_db()`, `init_db()`, repositório com operações atômicas para todas as entidades.

- [ ] **Step 1: Escrever testes cobrindo inserção, consulta, persistência entre reinicializações**
- [ ] **Step 2: Implementar esquema SQLite com chaves estrangeiras, índices e WAL mode**
- [ ] **Step 3: Executar testes de banco**

---

### Task 4: Módulo de Importação com Validação de Qualidade e Segurança (Texto, PDF, URL, Notion)
**Files:**
- Create: `dnzz_laboratorio/backend/app/importer.py`
- Test: `dnzz_laboratorio/backend/tests/test_importer.py`

**Interfaces:**
- Produces: `import_text()`, `import_file()`, `import_url()` com proteção SSRF, detecção de texto corrompido e deduplicação por hash SHA-256.

- [ ] **Step 1: Escrever testes para importação de texto/md, PDF sem texto (alerta), falha de URL (sem tratar como lida) e deduplicação**
- [ ] **Step 2: Implementar `importer.py` com sanitização e extração**
- [ ] **Step 3: Executar testes de importação**

---

### Task 5: Extração e Gestão de Evidências com Proteção Prompt-Injection
**Files:**
- Create: `dnzz_laboratorio/backend/app/evidence_extractor.py`
- Test: `dnzz_laboratorio/backend/tests/test_evidence.py`

**Interfaces:**
- Produces: `extract_evidences_from_source(source_id)` com localizadores, tipos, separação de resumo e texto original.

- [ ] **Step 1: Escrever testes para extração de evidências, garantia de não-substituição de original por paráfrase e proteção contra injeções**
- [ ] **Step 2: Implementar `evidence_extractor.py`**
- [ ] **Step 3: Executar testes**

---

### Task 6: Motor de Cruzamento Semântico e Comparação com Acervo
**Files:**
- Create: `dnzz_laboratorio/backend/app/topic_engine.py`
- Create: `dnzz_laboratorio/backend/app/acervo_comparator.py`
- Test: `dnzz_laboratorio/backend/tests/test_topic_engine.py`

**Interfaces:**
- Produces: `generate_candidate_topics()`, `compare_with_acervo()`.
- Regras estritas: Bloqueio de temas com menos de 2 categorias de fontes; rejeição de IDs inexistentes; cálculo explicável de sustentação.

- [ ] **Step 1: Escrever testes unitários para a regra de ouro (2+ categorias distintas), bloqueio de temas exploratórios e validação de IDs**
- [ ] **Step 2: Implementar motor de cruzamento e comparador explicável com o acervo**
- [ ] **Step 3: Executar testes de motor de temas**

---

### Task 7: Briefing, Aprovação de Argumento e Governança
**Files:**
- Create: `dnzz_laboratorio/backend/app/strategy_manager.py`
- Test: `dnzz_laboratorio/backend/tests/test_strategy.py`

**Interfaces:**
- Produces: `create_or_update_strategy()`, `approve_strategy()`, `invalidate_approval_on_thesis_change()`.

- [ ] **Step 1: Escrever testes para exigência de aprovação explícita e invalidação automática na mudança de tese**
- [ ] **Step 2: Implementar `strategy_manager.py`**
- [ ] **Step 3: Executar testes**

---

### Task 8: Geração Especializada de Conteúdo (Reel & Carrossel) e Adaptação
**Files:**
- Create: `dnzz_laboratorio/backend/app/content_generator.py`
- Create: `dnzz_laboratorio/backend/app/llm_client.py`
- Test: `dnzz_laboratorio/backend/tests/test_content_generator.py`

**Interfaces:**
- Produces: `generate_reel()`, `generate_carousel()`, `adapt_content()`.

- [ ] **Step 1: Escrever testes verificando bloqueio de geração sem estratégia aprovada, preservação de evidências na adaptação e formatação correta de Reel e Carrossel**
- [ ] **Step 2: Implementar gerador com diretrizes de tom DNZZ e cliente LLM modular**
- [ ] **Step 3: Executar testes de geração**

---

### Task 9: Revisor Estruturado em 12 Critérios e Alertas
**Files:**
- Create: `dnzz_laboratorio/backend/app/reviewer.py`
- Test: `dnzz_laboratorio/backend/tests/test_reviewer.py`

**Interfaces:**
- Produces: `review_content(piece_id)` com alertas detalhados (trecho, problema, severidade, sugestão, evidência relacionada).

- [ ] **Step 1: Escrever testes cobrindo detecção de promessas de cura, falta de relato pessoal gerando aviso, repetição de clichês e separação de citação/paráfrase**
- [ ] **Step 2: Implementar `reviewer.py`**
- [ ] **Step 3: Executar testes do revisor**

---

### Task 10: Integração Desacoplada com o Notion e Exportação Segura
**Files:**
- Create: `dnzz_laboratorio/backend/app/notion_service.py`
- Test: `dnzz_laboratorio/backend/tests/test_notion.py`

**Interfaces:**
- Produces: `preview_notion_payload()`, `export_to_notion(confirmed=True)`, `check_notion_connection()`.

- [ ] **Step 1: Escrever testes para exigência de confirmação explícita, tratamento de falhas sem falso sucesso e prevenção de duplicatas**
- [ ] **Step 2: Implementar `notion_service.py`**
- [ ] **Step 3: Executar testes de integração Notion**

---

### Task 11: Rotas da API FastAPI e Servidor da Aplicação
**Files:**
- Create: `dnzz_laboratorio/backend/app/main.py`
- Create: `dnzz_laboratorio/backend/app/demo_data.py`
- Test: `dnzz_laboratorio/backend/tests/test_api_endpoints.py`

**Interfaces:**
- Produces: FastAPI app com rotas para todas as etapas do fluxo editorial, dados demonstrativos identificados e endpoints REST auditáveis.

- [ ] **Step 1: Escrever testes de integração para todos os endpoints da API**
- [ ] **Step 2: Implementar `main.py` e rotas completas**
- [ ] **Step 3: Implementar gerador de dados de demonstração (seed demo)**
- [ ] **Step 4: Executar testes da API**

---

### Task 12: Suíte Completa dos 17 Testes de Aceite e Teste E2E
**Files:**
- Create: `dnzz_laboratorio/backend/tests/test_acceptance_suite.py`

- [ ] **Step 1: Escrever os 17 testes de aceite listados na Seção 15 do PDF**
- [ ] **Step 2: Escrever o teste de ponta a ponta (E2E)**
- [ ] **Step 3: Executar a suíte completa com pytest e comprovar 100% de sucesso**

---

### Task 13: Interface do Usuário (Frontend SPA com Design System DNZZ)
**Files:**
- Create: `dnzz_laboratorio/frontend/index.html`
- Create: `dnzz_laboratorio/frontend/app.js`
- Create: `dnzz_laboratorio/frontend/styles.css`

**Interfaces:**
- Produces: Interface moderna, estética sofisticada DNZZ, navegação nas 6 etapas, conferência de leitura, auditoria de evidências, aprovação de briefings, gerador de Reel/Carrossel, revisão com alertas e exportação.

- [ ] **Step 1: Implementar HTML semântico com navegação e painéis das 6 etapas**
- [ ] **Step 2: Implementar folha de estilo refinada com tema DNZZ e micro-interações**
- [ ] **Step 3: Implementar lógica reativa em JS conectada à API REST**
- [ ] **Step 4: Testar e validar visualmente via browser subagent**

---

### Task 14: Scripts de Execução, README, `.env.example` e Documentação Final
**Files:**
- Create: `dnzz_laboratorio/iniciar_laboratorio.sh`
- Create: `dnzz_laboratorio/encerrar_laboratorio.sh`
- Create: `dnzz_laboratorio/README.md`
- Create: `dnzz_laboratorio/.env.example`

- [ ] **Step 1: Criar scripts de inicialização no macOS com suporte a abertura automática de browser**
- [ ] **Step 2: Criar `.env.example` e documentação de configuração**
- [ ] **Step 3: Escrever README completo detalhando arquitetura, testes e entregáveis**
- [ ] **Step 4: Testar scripts de inicialização e encerramento**
