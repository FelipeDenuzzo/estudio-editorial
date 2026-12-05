import os
import re
import hashlib
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
from datetime import datetime

from backend.app.database import db_manager
from backend.app.llm_router import llm_router

logger = logging.getLogger("acervo.readwise_indexer")

_REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_READWISE_DIR = Path(
    os.environ.get("ACERVO_READWISE_DIR", str(_REPO_ROOT / "examples" / "readwise_exemplo"))
)

# Temas Oficiais DNZZ
THEME_PSICOLOGIA = "Psicologia & Psicanálise"
THEME_CONSCIENCIA = "Consciência & Espiritualidade"
THEME_ARQUETIPOS = "Arquétipos, Mitologia & Tarot"
THEME_SOMBRA = "A Sombra, Vulnerabilidade & Cura"
THEME_PROPOSITO = "Propósito, Disciplina & Ação"
THEME_ARTE = "Arte, Criação & Olhar Poético"
THEME_COMUNICACAO = "Comunicação & Vínculos"

# Mapeamento prioritário por Livro / Autor
BOOK_THEME_RULES = [
    # Psicologia & Psicanálise
    (r"freud|winnicott|psicanal|cl[ií]nica psicanal|psicodiagn|tornar-se pessoa|mira no amor|sa[uú]de mental|carl r\. rogers|ana suy|da pediatria", THEME_PSICOLOGIA),
    # Consciência & Espiritualidade
    (r"cura qu[aâ]ntica|deepak chopra|iogue|yogananda|espiritual|doutrina esp[ií]rita|evangelho segundo o espiritismo|nosso lar|mensageiros|reiki|aura|novo mundo|energia ao quadrado|b[ií]blia|qu[ií]micos do c[eé]rebro|eckhart tolle|allan kardec|psicometria|ho'oponopono|pam grout", THEME_CONSCIENCIA),
    # Arquétipos, Mitologia & Tarot
    (r"tarot|caibalion|mitologia|escola dos deuses|her[oó]i|s[ií]mbolo|decifrando sonhos", THEME_ARQUETIPOS),
    # A Sombra & Vulnerabilidade
    (r"coragem de ser imperfeito|bren[eé] brown|morte e o morrer|n[aã]o pise no meu vazio|sociedade do cansa[cç]o|depress|luto|experi[eê]ncias contempor[aâ]neas|k[uü]bler-ross", THEME_SOMBRA),
    # Arte, Criação & Olhar
    (r"ato criativo|rick rubin|paix[aã]o segundo g|arte|fotografia|cinema|clarice lispector|beatriz medina", THEME_ARTE),
    # Comunicação & Vínculos
    (r"comunica[cç][aã]o n[aã]o violenta|cnv|storytelling|storybrand|convencer|persuas[aã]o|tribos|marshall rosenberg|seth godin|donald miller", THEME_COMUNICACAO),
    # Propósito, Disciplina & Ação
    (r"disciplina [eé] destino|ryan holiday|essencialismo|pense & enriquec|homem [eé] aquilo que pensa|100% presente|joel moraes|ikigai|prop[oó]sito|antifr[aá]gil|psicologia financeira|dopamina|nassim taleb|napoleon hill|greg mckeown|stefano calicchio|morgan housel", THEME_PROPOSITO),
]

# Palavras-chave para reforço temático no texto
KEYWORD_RULES = [
    (THEME_PSICOLOGIA, [
        "inconsciente", "psicanálise", "psicanalise", "recalque", "pulsão", "pulsao", "ego", "superego",
        "transferência", "transferencia", "neurose", "psicose", "fantasia", "sintoma", "narcisismo",
        "castração", "castracao", "angústia", "angustia", "lacan", "freud", "jung", "id"
    ]),
    (THEME_CONSCIENCIA, [
        "quântica", "quantica", "quantum", "fóton", "foton", "consciência", "consciencia",
        "espiritual", "meditação", "meditacao", "universo", "unidade", "deus", "alma",
        "iluminação", "iluminacao", "vibração", "vibracao", "energia", "ayurveda", "presença", "presenca"
    ]),
    (THEME_ARQUETIPOS, [
        "arquétipo", "arquetipo", "arquétipos", "arquetipos", "tarot", "tarô", "taro",
        "símbolo", "simbolo", "símbolos", "simbolos", "mitologia", "mito", "mitos", "arcanos",
        "herói", "heroi", "oráculo", "oraculo", "hermético", "hermetico"
    ]),
    (THEME_SOMBRA, [
        "sombra", "vulnerabilidade", "vulnerável", "vulneravel", "vergonha", "culpa",
        "imperfeição", "imperfeicao", "ferida", "feridas", "dor", "luto", "morte", "morrer",
        "medo", "vazio", "fraqueza", "autocompaixão", "autocompaixao"
    ]),
    (THEME_PROPOSITO, [
        "disciplina", "propósito", "proposito", "foco", "essencialismo", "hábito", "habito",
        "antifrágil", "antifragil", "resiliência", "resiliencia", "vontade", "coragem",
        "ação", "acao", "meta", "destino", "sucesso", "esforço", "esforco", "trabalho"
    ]),
    (THEME_ARTE, [
        "arte", "artista", "criação", "criacao", "criativo", "fotografia", "foto",
        "imagem", "silêncio", "silencio", "contemplação", "contemplacao", "beleza", "poesia"
    ]),
    (THEME_COMUNICACAO, [
        "escuta", "empatia", "conversa", "diálogo", "dialogo", "ouvir", "conexão", "conexao",
        "história", "historia", "storytelling", "narrativa", "comunicação", "comunicacao"
    ])
]


def classify_theme(book_title: str, author: str, quote_text: str) -> Tuple[str, List[str]]:
    """Classifica a citação dentro dos temas e arquétipos DNZZ."""
    combined_meta = f"{book_title} {author}".lower()
    quote_lower = quote_text.lower()
    
    # 1. Tenta identificar por livro / autor (peso 4)
    matched_theme = None
    for pattern, theme in BOOK_THEME_RULES:
        if re.search(pattern, combined_meta, re.IGNORECASE):
            matched_theme = theme
            break

    # 2. Verifica palavras-chave no conteúdo da citação
    detected_tags: List[str] = []
    scores: Dict[str, int] = {
        THEME_PSICOLOGIA: 0,
        THEME_CONSCIENCIA: 0,
        THEME_ARQUETIPOS: 0,
        THEME_SOMBRA: 0,
        THEME_PROPOSITO: 0,
        THEME_ARTE: 0,
        THEME_COMUNICACAO: 0,
    }

    if matched_theme:
        scores[matched_theme] += 4

    for theme, keywords in KEYWORD_RULES:
        for kw in keywords:
            if re.search(r"\b" + re.escape(kw) + r"\b", quote_lower):
                scores[theme] += 1
                if kw.capitalize() not in detected_tags and len(detected_tags) < 5:
                    detected_tags.append(kw.capitalize())

    best_theme = max(scores, key=scores.get)
    if scores[best_theme] == 0:
        best_theme = THEME_PROPOSITO

    return best_theme, detected_tags


class ReadwiseIndexer:
    """Indexador de destaques do Readwise para o acervo editorial DNZZ."""

    @staticmethod
    def clean_highlight_text(text: str) -> Tuple[str, Optional[str]]:
        """Remove links de localização do Kindle/Readwise e extrai a referência se houver."""
        loc_pattern = r"\(\[Location\s*([\d\-]+)\]\([^\)]+\)\)"
        loc_match = re.search(loc_pattern, text)
        source_loc = f"Location {loc_match.group(1)}" if loc_match else None
        
        cleaned = re.sub(loc_pattern, "", text)
        cleaned = cleaned.strip()
        cleaned = re.sub(r"^\s*[\"“\']", "", cleaned)
        cleaned = re.sub(r"[\"”\']\s*$", "", cleaned)
        return cleaned.strip(), source_loc

    def parse_section(self, section_text: str, fallback_title: str) -> List[Dict[str, Any]]:
        """Processa o texto de uma única obra / livro."""
        lines = section_text.split("\n")
        book_title = fallback_title
        author = "Desconhecido"
        category = "Books"
        header_finished = False

        raw_items: List[Dict[str, Any]] = []
        current_quote_lines: List[str] = []
        current_note_lines: List[str] = []
        is_reading_note = False

        for line in lines:
            stripped = line.strip()

            if not header_finished:
                if stripped.startswith("# "):
                    book_title = stripped[2:].strip()
                    continue
                if stripped.startswith("Author:"):
                    author = stripped.replace("Author:", "").strip()
                    continue
                if stripped.startswith("Category:"):
                    category = stripped.replace("Category:", "").strip()
                    continue
                if stripped.startswith("Highlights:"):
                    header_finished = True
                    continue
                if "Location" in stripped and ("http" in stripped or "readwise" in stripped or "amazon" in stripped):
                    header_finished = True
                else:
                    continue

            if stripped.startswith("**Note:**"):
                is_reading_note = True
                note_text = stripped.replace("**Note:**", "").strip()
                if raw_items:
                    existing_note = raw_items[-1].get("user_note") or ""
                    raw_items[-1]["user_note"] = f"{existing_note} {note_text}".strip() if existing_note else note_text
                elif note_text:
                    current_note_lines.append(note_text)
                continue

            if is_reading_note:
                if stripped == "" or ("Location" in stripped and ("readwise" in stripped or "amazon" in stripped)):
                    is_reading_note = False
                else:
                    if raw_items:
                        existing_note = raw_items[-1].get("user_note") or ""
                        raw_items[-1]["user_note"] = f"{existing_note} {stripped}".strip() if existing_note else stripped
                    else:
                        current_note_lines.append(stripped)
                    continue

            if stripped == "":
                if current_quote_lines:
                    full_quote = " ".join(current_quote_lines).strip()
                    note = " ".join(current_note_lines).strip() if current_note_lines else None
                    if len(full_quote) >= 15:
                        raw_items.append({"raw_text": full_quote, "user_note": note})
                    current_quote_lines = []
                    current_note_lines = []
                continue

            if "Location" in stripped and ("readwise" in stripped or "amazon" in stripped):
                current_quote_lines.append(stripped)
                full_quote = " ".join(current_quote_lines).strip()
                note = " ".join(current_note_lines).strip() if current_note_lines else None
                if len(full_quote) >= 15:
                    raw_items.append({"raw_text": full_quote, "user_note": note})
                current_quote_lines = []
                current_note_lines = []
                continue

            current_quote_lines.append(stripped)

        if current_quote_lines:
            full_quote = " ".join(current_quote_lines).strip()
            note = " ".join(current_note_lines).strip() if current_note_lines else None
            if len(full_quote) >= 15:
                raw_items.append({"raw_text": full_quote, "user_note": note})

        results = []
        for item in raw_items:
            clean_text, source_loc = self.clean_highlight_text(item["raw_text"])
            if len(clean_text) < 15:
                continue

            theme, tags = classify_theme(book_title, author, clean_text)
            norm_hash = hashlib.sha256(clean_text.lower().encode("utf-8")).hexdigest()

            results.append({
                "quote_text": clean_text,
                "quote_hash": norm_hash,
                "author": author,
                "book_title": book_title,
                "category": category,
                "source_location": source_loc,
                "user_notes": item["user_note"],
                "theme": theme,
                "tags": tags,
            })

        return results

    def parse_markdown_file(self, file_path: Path) -> List[Dict[str, Any]]:
        """Lê um arquivo markdown e trata tanto arquivos individuais quanto agregados."""
        try:
            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()
        except Exception as e:
            logger.error(f"Erro ao ler arquivo {file_path}: {e}")
            return []

        # Se houver múltiplos "# " no arquivo (como em arquivos agregados), divide por seções
        sections = re.split(r"\n(?=# [^\n]+)", content)
        all_results = []
        for sec in sections:
            if not sec.strip():
                continue
            fallback = file_path.stem.replace("READWISE_", "")
            fallback = re.sub(r"\s+[a-f0-9]{32}$", "", fallback).strip()
            parsed = self.parse_section(sec, fallback)
            all_results.extend(parsed)

        return all_results

    def sync_library(self, directory: Optional[Path] = None) -> Dict[str, Any]:
        """Sincroniza todos os arquivos da biblioteca do Readwise com o banco SQLite."""
        target_dir = Path(directory) if directory else DEFAULT_READWISE_DIR
        if not target_dir.exists() or not target_dir.is_dir():
            raise FileNotFoundError(f"Diretório do Readwise não encontrado: {target_dir}")

        # Se existirem arquivos READWISE_*.md individuais, prioriza eles e ignora conteudos_readwise.md
        individual_files = list(target_dir.glob("READWISE_*.md"))
        if individual_files:
            target_files = individual_files
        else:
            target_files = [f for f in target_dir.glob("*.md")]

        total_files = len(target_files)
        added_count = 0
        skipped_count = 0
        all_parsed = []

        for md_file in target_files:
            quotes = self.parse_markdown_file(md_file)
            all_parsed.extend(quotes)

        # Inserção atômica no banco de dados SQLite
        with db_manager.get_connection() as conn:
            import json
            for q in all_parsed:
                try:
                    conn.execute(
                        """
                        INSERT INTO quotes (
                            quote_text, quote_hash, author, book_title, category,
                            source_location, user_notes, theme, tags, status
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'disponivel')
                        """,
                        (
                            q["quote_text"],
                            q["quote_hash"],
                            q["author"],
                            q["book_title"],
                            q["category"],
                            q["source_location"],
                            q["user_notes"],
                            q["theme"],
                            json.dumps(q["tags"], ensure_ascii=False),
                        )
                    )
                    added_count += 1
                except Exception:
                    # Hash duplicado (já indexado previamente)
                    skipped_count += 1

            cur = conn.cursor()
            cur.execute("SELECT COUNT(*) FROM quotes;")
            total_db = cur.fetchone()[0]

        return {
            "total_files_scanned": total_files,
            "quotes_found_in_files": len(all_parsed),
            "new_quotes_added": added_count,
            "existing_quotes_skipped": skipped_count,
            "total_quotes_in_database": total_db,
        }

    def get_quotes(
        self,
        theme: Optional[str] = None,
        status: Optional[str] = None,
        search: Optional[str] = None,
        author: Optional[str] = None,
        book_title: Optional[str] = None,
        page: int = 1,
        page_size: int = 24,
        random_order: bool = False
    ) -> Dict[str, Any]:
        """Consulta citações com suporte a filtros temáticos, paginação e status."""
        query = "SELECT * FROM quotes WHERE 1=1"
        params: List[Any] = []

        if theme and theme != "all" and theme != "Todos" and theme != "todos":
            query += " AND theme = ?"
            params.append(theme)

        if status and status != "all" and status != "todos":
            query += " AND status = ?"
            params.append(status)

        if author:
            query += " AND author LIKE ?"
            params.append(f"%{author}%")

        if book_title:
            query += " AND book_title LIKE ?"
            params.append(f"%{book_title}%")

        if search:
            query += " AND (quote_text LIKE ? OR author LIKE ? OR book_title LIKE ? OR user_notes LIKE ?)"
            s_term = f"%{search}%"
            params.extend([s_term, s_term, s_term, s_term])

        count_query = query.replace("SELECT *", "SELECT COUNT(*)", 1)
        with db_manager.get_connection() as conn:
            cur = conn.cursor()
            cur.execute(count_query, params)
            total_items = cur.fetchone()[0]

            if random_order:
                query += " ORDER BY RANDOM()"
            else:
                query += " ORDER BY id DESC"

            limit = max(1, page_size)
            offset = max(0, (page - 1) * limit)
            query += f" LIMIT {limit} OFFSET {offset}"

            cur.execute(query, params)
            rows = [dict(row) for row in cur.fetchall()]

        import json
        for r in rows:
            if isinstance(r.get("tags"), str):
                try:
                    r["tags"] = json.loads(r["tags"])
                except Exception:
                    r["tags"] = []

        return {
            "total": total_items,
            "page": page,
            "page_size": page_size,
            "total_pages": (total_items + page_size - 1) // page_size if page_size else 1,
            "quotes": rows,
        }

    def get_stats(self) -> Dict[str, Any]:
        """Estatísticas globais de citações e temas."""
        with db_manager.get_connection() as conn:
            cur = conn.cursor()
            
            cur.execute("SELECT COUNT(*) FROM quotes;")
            total_quotes = cur.fetchone()[0]

            cur.execute("SELECT COUNT(*) FROM quotes WHERE status = 'disponivel';")
            total_available = cur.fetchone()[0]

            cur.execute("SELECT COUNT(*) FROM quotes WHERE status = 'postado';")
            total_posted = cur.fetchone()[0]

            cur.execute("SELECT COUNT(DISTINCT book_title) FROM quotes;")
            total_books = cur.fetchone()[0]

            cur.execute("SELECT theme, COUNT(*) as cnt FROM quotes GROUP BY theme ORDER BY cnt DESC;")
            theme_counts = {row["theme"]: row["cnt"] for row in cur.fetchall()}

            cur.execute("SELECT author, COUNT(*) as cnt FROM quotes GROUP BY author ORDER BY cnt DESC LIMIT 10;")
            top_authors = [{"author": row["author"], "count": row["cnt"]} for row in cur.fetchall()]

            cur.execute("SELECT book_title, COUNT(*) as cnt FROM quotes GROUP BY book_title ORDER BY cnt DESC LIMIT 15;")
            top_books = [{"book_title": row["book_title"], "count": row["cnt"]} for row in cur.fetchall()]

        return {
            "total_quotes": total_quotes,
            "total_available": total_available,
            "total_posted": total_posted,
            "total_books": total_books,
            "theme_counts": theme_counts,
            "top_authors": top_authors,
            "top_books": top_books,
        }

    def update_quote_status(self, quote_id: int, status: str, posted_at: Optional[str] = None) -> Dict[str, Any]:
        """Atualiza o status de uma citação (ex: de disponivel para postado)."""
        valid_statuses = ("disponivel", "selecionada", "postado", "descartada")
        if status not in valid_statuses:
            raise ValueError(f"Status inválido. Escolha entre: {valid_statuses}")

        with db_manager.get_connection() as conn:
            if status == "postado" and not posted_at:
                posted_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            elif status == "disponivel":
                posted_at = None

            conn.execute(
                """
                UPDATE quotes
                SET status = ?, posted_at = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (status, posted_at, quote_id)
            )

            cur = conn.cursor()
            cur.execute("SELECT * FROM quotes WHERE id = ?", (quote_id,))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"Citação ID {quote_id} não encontrada.")

            import json
            data = dict(row)
            if isinstance(data.get("tags"), str):
                try:
                    data["tags"] = json.loads(data["tags"])
                except Exception:
                    data["tags"] = []
            return data

    def save_generated_caption(self, quote_id: int, caption: str) -> Dict[str, Any]:
        """Salva a legenda gerada no banco para a citação."""
        with db_manager.get_connection() as conn:
            conn.execute(
                """
                UPDATE quotes
                SET generated_caption = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (caption, quote_id)
            )

            cur = conn.cursor()
            cur.execute("SELECT * FROM quotes WHERE id = ?", (quote_id,))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"Citação ID {quote_id} não encontrada.")

            import json
            data = dict(row)
            if isinstance(data.get("tags"), str):
                try:
                    data["tags"] = json.loads(data["tags"])
                except Exception:
                    data["tags"] = []
            return data

    def generate_caption_for_quote(
        self,
        quote_id: int,
        custom_instructions: Optional[str] = None,
        provider: Optional[str] = "gemini"
    ) -> Dict[str, Any]:
        """Gera uma legenda autoral DNZZ completa (70 a 110 palavras, paradoxo/contrassenso) para a citação."""
        with db_manager.get_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM quotes WHERE id = ?", (quote_id,))
            row = cur.fetchone()
            if not row:
                raise ValueError(f"Citação ID {quote_id} não encontrada.")
            quote = dict(row)

        quote_text = quote.get("quote_text", "")
        author = quote.get("author", "Desconhecido")
        book = quote.get("book_title", "Acervo DNZZ")
        theme = quote.get("theme", "Geral")
        user_notes = quote.get("user_notes") or ""

        from backend.app.style_memory import style_memory
        style_block = style_memory.build_style_injection("descricao")

        prompt = f"""Você é o Diretor Editorial e Redator Chefe da marca autoral DNZZ (Felipe Denuzzo).
Sua missão é redigir a LEGENDA OFICIAL DE PUBLICAÇÃO (copy de post de lâmina única ou feed) baseada nesta citação do acervo:

CITAÇÃO SELECIONADA:
"{quote_text}"
Autor da citação: {author}
Livro / Obra de origem: {book}
Pilar / Tema DNZZ: {theme}
{f"Nota pessoal de Felipe Denuzzo: {user_notes}" if user_notes else ""}

ORIENTAÇÕES ESPECÍFICAS DO CRIADOR:
{custom_instructions or "Siga rigorosamente a cadência reflexiva do Manifesto DNZZ."}

DIRETRIZES OBRIGATÓRIAS DE REDAÇÃO DNZZ (FASE 5C):
1. EXTENSÃO CURTA E PRECISA: Estritamente de 70 a 110 palavras (3 a 5 parágrafos curtos). Seja cirúrgico, sem prolixidade.
2. ABERTURA EM CONTRASSENSO: As primeiras 1-2 linhas DEVEM abrir com tom de contrassenso / paradoxo provocativo para quebrar a expectativa óbvia do leitor na rolagem do feed (ex: 'A sua maior fraqueza não é... É...').
3. COMPLEMENTARIDADE: NUNCA repita mecanicamente a frase da citação na legenda. A legenda é um complemento reflexivo que aprofunda a tese utilizando as lentes dos Livros Base:
   - Simon Sinek: Iluminar o porquê oculto e essencial da inquietação humana.
   - Storytelling: Conflito íntimo entre aparência externa e verdade interior.
   - Robert Cialdini: Autoridade empática desarmada.
4. FECHAMENTO INTIMISTA: Convite sereno ao silêncio, à introspecção e ao olhar interior (sem fórmulas vazias de engajamento).
5. ASSINATURA OBRIGATÓRIA: Fechar com a menção '@dnzz.essence'.
6. HASHTAGS CIRÚRGICAS: Incluir obrigatoriamente a hashtag da marca '#dnzz' e mais 3 a 5 hashtags específicas do tema abordado.
{style_block}

FORMATO ESTRITO DE RESPOSTA:
Entregue EXCLUSIVAMENTE o texto final da legenda pronto para publicação, sem comentários introdutórios, sem aspas externas e sem explicações.
"""
        res = llm_router.generate_text(
            prompt=prompt,
            provider=provider or "gemini",
            temperature=0.35
        )
        if not res or not res.get("text"):
            raise ValueError(f"Falha na geração de legenda com {provider}: resposta vazia")

        caption = res.get("text", "").strip()
        return self.save_generated_caption(quote_id, caption)



readwise_indexer = ReadwiseIndexer()
