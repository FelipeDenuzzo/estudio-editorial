# Estúdio Editorial (`estudio-editorial`)

Sistema local e open source (MIT) de **produção editorial guiada** — da entrada de perguntas reais do público (UX) até a geração final de **roteiros, carrosséis e imagens/capas por IA**.

```mermaid
flowchart LR
    A["1. CSVs de Perguntas\n(UX / Público)"] --> B["Index Temático\n(topic_indexer.py)"]
    C["2. Livros em PDF\n(NotebookLM)"] --> D["BD_LIVROS (3 Camadas)\n+ Top 6 Pré-rankeados"]
    B --> E["3. Estúdio Guiado\nFormato → Tema → Objetivo"]
    D --> F["Roteador BD_LIVROS\nPrompt → Insumo [L]"]
    E --> F
    F --> G["4. Roteiro + Auditoria\n4 Steps + Memória de Estilo"]
    G --> H["5. Cover Studio\nImagem IA + Tipografia 9:16 / 4:5\n+ Exportação / Notion"]
```

---

## O que este projeto resolve

1. **Entrada flexível de pautas (quantos CSVs quiser):** suba quantos arquivos CSV ou listas de texto desejar — perguntas do público, caixinhas de Instagram, comentários, pesquisas de UX, FAQs ou dores de clientes. O indexador agrupa tudo em temas editoriais sem descartar pautas.
2. **Roteador de Livros (`BD_LIVROS`) + NotebookLM:** em vez de depender de respostas genéricas de IA, você conecta sua biblioteca de livros (extraída em 3 camadas) e usa o **NotebookLM** como fonte fiel, trazendo teses, histórias, metáforas e quebras de mito como insumo `[L1], [L2]...`.
3. **Estrutura Editorial (6 Objetivos + 4 Steps):** cada roteiro nasce com objetivo claro (*Espelho*, *Quebra de Crença*, *Valor Simbólico*, *Autoridade Viva*, *Pequeno Compromisso* ou *Compartilhamento*) e passa por auditoria de 4 Steps e Memória de Estilo.
4. **Geração Final de Imagens, Capas e Carrosséis (`Cover Studio`):** compõe prompts visuais a partir do roteiro, gera artes por IA (Gemini / Imagen), aplica tipografia e layout em **9:16** (capas de vídeo) e **4:5** (slides de carrossel), exporta vídeos estáticos/animados e salva opcionalmente no Notion.

---

## Instalação Rápida (Teste em 2 minutos com o Kit de Exemplo)

O repositório já inclui `examples/index_exemplo/` com 1 macro-tema e 2 fichas de livros em **domínio público** (*Meditações* de Marco Aurélio e *Cartas a Lucílio* de Sêneca) para você testar imediatamente.

```bash
# 1. Clone o repositório
git clone https://github.com/FelipeDenuzzo/estudio-editorial.git
cd estudio-editorial

# 2. Ambiente Python
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# 3. Configuração (opcional: sem .env ele usa ./examples/index_exemplo automaticamente)
cp .env.example .env

# 4. Build do frontend e servidor local
cd frontend && npm install && npm run build && cd ..
.venv/bin/uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Abra **`http://localhost:8000`** no navegador.

---

## Referências Recomendadas (3 Pilares Editoriais)

Para quem quiser aprofundar a base metodológica por trás dos **4 Steps** e dos **6 Objetivos** sem depender de nenhum material proprietário, sugerimos montar sua própria estante a partir destas 3 colunas:

| Coluna 1 — Storytelling & Narrativa | Coluna 2 — Essência, Identidade & Psicologia | Coluna 3 — Vendas, Clareza & Persuasão |
|---|---|---|
| *Story* — Robert McKee | *Em Busca de Sentido* — Viktor Frankl | *As Armas da Persuasão* — Robert Cialdini |
| *A Jornada do Escritor* — Christopher Vogler | *O Poder do Mito* — Joseph Campbell | *Made to Stick (Ideias que Colam)* — Chip & Dan Heath |
| *Save the Cat!* — Blake Snyder | *Tornar-se Pessoa* — Carl Rogers | *Building a StoryBrand* — Donald Miller |

### Livros em PDF Livres (Domínio Público) para testar no NotebookLM
Para testar o fluxo de extração em 3 camadas no **NotebookLM** com total tranquilidade de direitos autorais, você pode baixar PDFs gratuitos em domínio público (ex.: [Domínio Público](http://www.dominiopublico.gov.br/) ou [Project Gutenberg](https://www.gutenberg.org/)):
- *Meditações* — Marco Aurélio
- *Cartas a Lucílio* — Sêneca
- *A Arte da Guerra* — Sun Tzu
- *O Profeta* — Khalil Gibran
- *Dom Casmurro* — Machado de Assis

---

## Documentação Completa

Consulte **[docs/GUIA_REPLICACAO_E_ARQUITETURA.md](docs/GUIA_REPLICACAO_E_ARQUITETURA.md)** para o manual completo passo a passo:
- Como subir quantos CSVs quiser de perguntas do público / UX;
- Prompt oficial de extração das **3 Camadas** no NotebookLM;
- Como rodar `scripts/reindexar_bd_livros.py` e `scripts/precalcular_ranking_bd_livros.py`;
- Como configurar e personalizar o **Cover Studio** (geração de imagens, fontes e presets visuais).

---

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](LICENSE).
