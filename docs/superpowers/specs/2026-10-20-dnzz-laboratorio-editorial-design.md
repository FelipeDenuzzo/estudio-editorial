# DNZZ — Laboratório Editorial: Especificação de Design e Arquitetura

## 1. Visão Geral e Objetivo
O **DNZZ — Laboratório Editorial** é uma aplicação independente desenvolvida no repositório do Acervo Editorial, projetada para operacionalizar a curadoria e estratégia editorial de Felipe Denuzzo, preservando a cadeia rigorosa:

$$\text{FONTE} \longrightarrow \text{EVIDÊNCIA} \longrightarrow \text{QUESTÃO} \longrightarrow \text{TEMA} \longrightarrow \text{TESE} \longrightarrow \text{ESTRATÉGIA} \longrightarrow \text{CONTEÚDO} \longrightarrow \text{REVISÃO}$$

### Diferencial
A aplicação não gera texto genérico ou cópia automatizada de autorreferências. Ela exige o cruzamento comprovado de **pelo menos duas categorias distintas de fontes de conteúdo**, valida citações e evidências com localizadores autênticos, aplica o tom maduro e poético de Felipe Denuzzo, assegura governança sobre a aprovação prévia de estratégias e oferece revisão assistida com alertas de integridade conceitual.

---

## 2. Isolamento e Relação com o Acervo Editorial
- **Aplicação Separada:** A aplicação reside em `dnzz_laboratorio/`, com backend próprio em FastAPI, interface moderna e banco SQLite isolado (`~/.dnzz-laboratorio/dnzz_laboratorio.db`).
- **Porta:** Escuta em porta dedicada (`8001`), não interferindo no servidor do Acervo (`8000`).
- **Contrato de Integração Versionado:** Define um schema JSON/Pydantic `AcervoIntegrationContract (v1.0.0)` para exportação/sincronização futura com o catálogo de mídias do Acervo Editorial.
- **Integração Desacoplada com Notion:** Opera de forma 100% autônoma e funcional em modo local/offline. Quando configurado com credenciais válidas, permite exportação confirmada para a base oficial do Notion.

---

## 3. As Três Camadas de Conhecimento
1. **Fontes de Conteúdo (Categorias Obrigatórias para Cruzamento):**
   - `referencias_anotacoes`: Readwise, destaques de livros, anotações pessoais, estudos.
   - `acervo_editorial`: Temas anteriores, briefings, roteiros, transcrições de vídeos/podcasts.
   - `pesquisa_publico`: Perguntas de audiência, pesquisas de interesse, comentários, hipóteses editoriais.
2. **Biblioteca de Método (Não conta como categoria de cruzamento):**
   - Propósito e Coerência (Simon Sinek - Círculo Dourado)
   - Construção Narrativa (Adilson Xavier - Storytelling)
   - Influência e Persuasão Ética (Robert Cialdini)
3. **Identidade e Limites DNZZ (Diretrizes e Restrições):**
   - Autenticidade, silêncio visual, sobriedade, integração reflexiva.
   - Limites éticos estritos: Tarô como linguagem simbólica (sem fatalismo/adivinhação); Psicologia como reflexão/educação (sem alegação clínica); Fotografia como metáfora do olhar consciente.
   - Proibição de autoajuda vazia, gatilhos de culpa/urgência forçada, ou biografias ficcionais.

---

## 4. Arquitetura Modular em Python & FastAPI
A aplicação é dividida em módulos desacoplados em `dnzz_laboratorio/backend/app/`:

- `config.py`: Gestão de diretórios (`~/.dnzz-laboratorio/`), chaves de API, variáveis de ambiente.
- `database.py`: Gerenciamento do banco SQLite com transações atômicas e WAL mode.
- `models.py`: Modelos Pydantic v2 com validação estrita de dados e tipos para todas as entidades.
- `importer.py`: Importação de texto puro, Markdown, arquivos `.txt`/`.md`, PDFs com extração via `pypdf`, URLs com sanitização anti-SSRF, e páginas Notion.
- `evidence_extractor.py`: Extração e rotulagem de evidências com localizadores auditáveis, resumo interpretativo separado do texto original, proteção contra injeção de instruções (Prompt Injection).
- `topic_engine.py`: Motor de cruzamento semântico. Exige 2+ categorias independentes. Bloqueia avanço de temas exploratórios/insuficientes. Valida existência prévia dos IDs de evidências.
- `acervo_comparator.py`: Heurística explicável comparando títulos, teses, perguntas e roteiros com o acervo existente para prevenir redundâncias involuntárias.
- `strategy_manager.py`: Briefing e aprovação formal de argumento. Invalida aprovações vigentes caso a tese ou evidências sejam alteradas.
- `content_generator.py`: Geração especializada para formatos **Reel** (gancho, texto falado, indicações visuais, estimativa de duração WPM) e **Carrossel** (função do slide, título/texto, sugestão visual, legenda). Suporte a adaptação mantendo as evidências originais.
- `reviewer.py`: Análise estruturada do conteúdo em 12 critérios (fidelidade, clareza, tom DNZZ, promessas, separação de citações e paráfrases). Gera alertas com severidade e sugestões.
- `notion_service.py`: Integração com API oficial do Notion: descoberta de esquema, mapeamento de propriedades, visualização prévia, confirmação do usuário e proteção contra duplicatas.
- `acervo_contract.py`: Contrato e serializador para integração de baixo acoplamento com o Acervo Editorial.
- `llm_client.py`: Camada de abstração para Google Gemini (Vertex AI / Studio), Anthropic Claude, Perplexity e um Gerador Heurístico Local (para uso 100% offline ou sem chaves).

---

## 5. Interface Web SPA
- Criada com design system DNZZ: estética contemplativa, paleta sóbria (cinza ardósia, verde petróleo `#133832`, acentos dourados quentes `#C5A059`, tipografia refinada).
- Fluxo guiado em 6 etapas:
  1. Fontes (Importação e Conferência de Extração)
  2. Evidências (Auditoria de citações, localizadores e conceitos)
  3. Temas (Geração de propostas cruzadas, checagem com acervo e seleção)
  4. Estratégia (Edição de briefing e aprovação explícita da tese)
  5. Conteúdo (Geração de Reel/Carrossel, revisão estruturada, edição e aprovação)
  6. Acervo & Notion (Visualização de exportação, sincronização e configurações)
- Feedback em tempo real com estados de carregamento, alertas acionáveis, histórico de versões e modo demonstração com 1 clique.
