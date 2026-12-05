"""
Indexador de Temas DNZZ (Bastidor / Background).

Lê as matrizes geradas em `INDEX DE CONTEUDO/TEMAS/[TEMA]/Matrizes/` e permite
executar em background a indexação de novas listas de perguntas do público,
cruzando com ReadwiseSUB e CONTEUDOS JA FEITOS.
"""
import csv
import io
import logging
import os
import re
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional

from backend.app.llm_router import llm_router

logger = logging.getLogger("acervo.topic_indexer")

_REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INDEX_ROOT = Path(
    os.environ.get(
        "ACERVO_INDEX_DIR",
        os.environ.get("DNZZ_INDEX_DIR", str(_REPO_ROOT / "examples" / "index_exemplo")),
    )
)


class TopicIndexer:
    def __init__(self, index_root: Optional[Path] = None):
        self.index_root = Path(index_root) if index_root else DEFAULT_INDEX_ROOT
        self._lock = threading.Lock()
        self._status: Dict[str, Any] = {
            "is_running": False,
            "theme_name": None,
            "progress": 0,
            "step": "idle",
            "message": "",
            "error": None,
            "last_completed_theme": None,
        }

    @property
    def temas_dir(self) -> Path:
        return self.index_root / "TEMAS"

    @property
    def readwise_dir(self) -> Path:
        return self.index_root / "ReadwiseSUB"

    @property
    def conteudos_dir(self) -> Path:
        return self.index_root / "CONTEUDOS JA FEITOS"

    def get_status(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._status)

    def _set_status(self, **kwargs: Any) -> None:
        with self._lock:
            self._status.update(kwargs)

    @staticmethod
    def _split_pipe_field(value: Optional[str]) -> List[str]:
        if not value:
            return []
        return [part.strip() for part in str(value).split("|") if part.strip()]

    @staticmethod
    def _read_semicolon_csv(path: Path) -> List[Dict[str, str]]:
        if not path.exists():
            return []
        with open(path, "r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f, delimiter=";")
            return [dict(row) for row in reader]

    def list_indexed_themes(self) -> List[Dict[str, Any]]:
        """Retorna todas as pastas de temas em TEMAS/ com seus tópicos da Matriz 4."""
        if not self.temas_dir.exists():
            return []

        themes_out: List[Dict[str, Any]] = []
        for theme_folder in sorted(self.temas_dir.iterdir()):
            if not theme_folder.is_dir() or theme_folder.name.startswith("."):
                continue

            theme_key = theme_folder.name
            matrizes_dir = theme_folder / "Matrizes"
            if not matrizes_dir.exists():
                continue

            m4_candidates = sorted(matrizes_dir.glob("4-hierarquia_temas_dnzz_*.csv"))
            m4_candidates = [p for p in m4_candidates if not p.name.endswith("_notion.csv")]
            m3_candidates = sorted(matrizes_dir.glob("3-indexacao_cruzada_temas_*.csv"))

            m4_rows = self._read_semicolon_csv(m4_candidates[0]) if m4_candidates else []
            m3_rows = self._read_semicolon_csv(m3_candidates[0]) if m3_candidates else []

            if not m3_rows and not m4_rows:
                continue

            m4_by_theme: Dict[str, Dict[str, str]] = {}
            for r4 in m4_rows:
                t_name = (r4.get("Tema") or "").strip()
                if t_name:
                    m4_by_theme[t_name] = r4

            topics: List[Dict[str, Any]] = []
            if m3_rows:
                # Usa TODOS os temas de perguntas do público da Matriz 3 (sem filtro de [A]/[R])
                for idx, r3 in enumerate(m3_rows, start=1):
                    tema = (r3.get("Tema") or "").strip()
                    if not tema:
                        continue
                    r4 = m4_by_theme.get(tema, {})
                    perguntas = self._split_pipe_field(r3.get("Perguntas_do_Publico"))
                    conteudos = self._split_pipe_field(
                        r4.get("Pontos_Contato_Conteudos_Ja_Feitos") or r3.get("Pontos_Contato_Conteudos_Ja_Feitos")
                    )
                    readwise = self._split_pipe_field(
                        r4.get("Pontos_Contato_Readwise") or r3.get("Pontos_Contato_Readwise")
                    )
                    ordem_raw = r4.get("Ordem_DNZZ") or r3.get("ID_Tema") or idx
                    try:
                        ordem_val = int(ordem_raw)
                    except (TypeError, ValueError):
                        ordem_val = idx
                    topics.append({
                        "ordem_dnzz": ordem_val,
                        "tema": tema,
                        "fase_jornada": (r4.get("Fase_Jornada_DNZZ") or "").strip(),
                        "pilar_dnzz": (r4.get("Pilar_DNZZ_Conectado") or "").strip(),
                        "grupo_origem": (r4.get("Grupo_Origem") or r3.get("Grupo_Origem") or "").strip(),
                        "qtd_perguntas": int(r3.get("Qtd_Perguntas") or len(perguntas) or 0),
                        "total_pontos_contato": len(conteudos) + len(readwise),
                        "conceito_chave": (r4.get("Conceito_Chave_DNZZ") or "").strip(),
                        "perguntas": perguntas,
                        "conteudos_anteriores": conteudos,
                        "citacoes_readwise": readwise,
                    })
                topics.sort(key=lambda t: (0 if t["conceito_chave"] else 1, t["ordem_dnzz"], t["tema"]))
            else:
                for r4 in m4_rows:
                    tema = (r4.get("Tema") or "").strip()
                    if not tema:
                        continue
                    conteudos = self._split_pipe_field(r4.get("Pontos_Contato_Conteudos_Ja_Feitos"))
                    readwise = self._split_pipe_field(r4.get("Pontos_Contato_Readwise"))
                    topics.append({
                        "ordem_dnzz": int(r4.get("Ordem_DNZZ") or 0),
                        "tema": tema,
                        "fase_jornada": (r4.get("Fase_Jornada_DNZZ") or "").strip(),
                        "pilar_dnzz": (r4.get("Pilar_DNZZ_Conectado") or "").strip(),
                        "grupo_origem": (r4.get("Grupo_Origem") or "").strip(),
                        "qtd_perguntas": int(r4.get("Qtd_Perguntas") or 0),
                        "total_pontos_contato": int(r4.get("Total_Pontos_Contato") or (len(conteudos) + len(readwise))),
                        "conceito_chave": (r4.get("Conceito_Chave_DNZZ") or "").strip(),
                        "perguntas": [],
                        "conteudos_anteriores": conteudos,
                        "citacoes_readwise": readwise,
                    })

            custom_labels = {
                "MASCULINIDADE": "Identidade & Autoestima",
            }
            themes_out.append({
                "theme_key": theme_key,
                "label": custom_labels.get(theme_key, theme_key.replace("_", " ").title()),
                "topic_count": len(topics),
                "topics": topics,
            })

        return themes_out

    def search_acervo_titles(self, query: str = "", limit: int = 40) -> List[str]:
        """Busca dinâmica em todos os títulos de CONTEUDOS JA FEITOS (insumo [A])."""
        q = (query or "").strip().lower()
        results: List[str] = []
        if not self.conteudos_dir.exists():
            return results
        for md in sorted(self.conteudos_dir.rglob("CONTEUDO_*.md")):
            name = md.stem.replace("CONTEUDO_", "")
            name = re.sub(r"\s+[0-9a-f]{24,}$", "", name).strip()
            if not name or name == "ANTERIORES":
                continue
            if q and q not in name.lower():
                continue
            if name not in results:
                results.append(name)
            if len(results) >= limit:
                break
        return results

    def _collect_acervo_titles(self, limit: int = 80) -> List[str]:
        return self.search_acervo_titles(query="", limit=limit)

    def _collect_readwise_samples(self, limit: int = 60) -> List[str]:
        """Coleta citações do banco local (ReadwiseSUB) e fichas do BD_LIVROS como contexto."""
        samples: List[str] = []
        try:
            from backend.app.database import db_manager
            with db_manager.get_connection() as conn:
                rows = conn.execute(
                    "SELECT author, book_title, quote_text FROM readwise_quotes ORDER BY id DESC LIMIT ?",
                    (limit,),
                ).fetchall()
                for r in rows:
                    samples.append(f"{r['author']} - {r['book_title']}: \"{r['quote_text'][:220]}\"")
        except Exception:
            pass
        try:
            from backend.app.bd_livros import bd_livros_indexer
            cat = bd_livros_indexer.load_catalog()
            for b in cat.get("livros", [])[:25]:
                temas = ", ".join(b.get("temas_conectados", []))
                samples.append(f"[BD LIVROS] {b['titulo']} (Temas: {temas})")
        except Exception:
            pass
        return samples

    @staticmethod
    def _parse_raw_questions(raw_text: str) -> List[str]:
        """Extrai perguntas limpas de um CSV ou texto linha a linha."""
        raw_text = (raw_text or "").strip()
        if not raw_text:
            return []

        lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
        questions: List[str] = []

        # Detecta CSV com cabeçalho
        if lines and ("," in lines[0] or ";" in lines[0]):
            delim = ";" if lines[0].count(";") >= lines[0].count(",") else ","
            try:
                reader = csv.reader(io.StringIO(raw_text), delimiter=delim)
                rows = list(reader)
                if rows:
                    header_lower = [c.strip().lower() for c in rows[0]]
                    col_idx = 0
                    for idx, col in enumerate(header_lower):
                        if any(k in col for k in ("pergunta", "question", "item", "query", "keyword", "sugest")):
                            col_idx = idx
                            break
                    start_row = 1 if any(k in "".join(header_lower) for k in ("pergunta", "question", "item", "query", "keyword")) else 0
                    for r in rows[start_row:]:
                        if col_idx < len(r):
                            val = r[col_idx].strip().strip('"').strip()
                            if val and val not in questions:
                                questions.append(val)
                    if questions:
                        return questions
            except Exception:
                pass

        for ln in lines:
            cleaned = re.sub(r"^\d+[\.\)\-\s]+", "", ln).strip().strip('"').strip(";").strip()
            if cleaned.lower() in ("item original", "pergunta", "perguntas", "question"):
                continue
            if cleaned and cleaned not in questions:
                questions.append(cleaned)
        return questions

    def run_index_sync(
        self,
        theme_name: str,
        raw_questions_text: str,
        provider: str = "gemini",
    ) -> Dict[str, Any]:
        """Executa o pipeline de indexação (Etapas 0 -> 4) e grava as matrizes em TEMAS/[TEMA]/Matrizes/."""
        clean_theme_key = re.sub(r"[^A-Za-z0-9_]+", "_", theme_name.strip().upper()).strip("_")
        if not clean_theme_key:
            raise ValueError("Nome do tema inválido.")

        questions = self._parse_raw_questions(raw_questions_text)
        if not questions:
            raise ValueError("Nenhuma pergunta válida encontrada para indexar.")

        self._set_status(
            is_running=True,
            theme_name=clean_theme_key,
            progress=15,
            step="preparando",
            message=f"Preparando {len(questions)} perguntas para {clean_theme_key}...",
            error=None,
        )

        try:
            theme_dir = self.temas_dir / clean_theme_key
            matrizes_dir = theme_dir / "Matrizes"
            final_dir = theme_dir / "Material final"
            matrizes_dir.mkdir(parents=True, exist_ok=True)
            final_dir.mkdir(parents=True, exist_ok=True)

            # Etapa 0: Salva perguntas limpas
            raw_csv_path = theme_dir / f"{clean_theme_key} - Perguntas do publico.csv"
            with open(raw_csv_path, "w", encoding="utf-8-sig", newline="") as f:
                writer = csv.writer(f, delimiter=";")
                writer.writerow(["Item original"])
                for q in questions:
                    writer.writerow([q])

            self._set_status(
                progress=35,
                step="agrupando_perguntas",
                message="Agrupando perguntas do público em temas editoriais via IA (sem filtro de [A]/[R])...",
            )

            numbered_qs = "\n".join(f"{i+1}. {q}" for i, q in enumerate(questions))

            prompt = f"""Você é o Engenheiro Semântico e Estrategista Editorial da marca DNZZ.
Analise estas {len(questions)} perguntas do público sobre o tema "{clean_theme_key.replace('_', ' ')}":

PERGUNTAS DO PÚBLICO:
{numbered_qs}

Agrupe TODAS as perguntas relevantes em TEMAS editoriais distintos (sem descartar temas por falta de conteúdos anteriores ou citações), e distribua nas 5 Fases da Jornada de Consciência DNZZ:
- Fase 1: Origem & Essência (Propósito e Missão) | Pilar: Essência e Autoconhecimento
- Fase 2: Identidade & Arquétipo (Entender Papel / Símbolos) | Pilar: Arte e Simbolismo (O Criador / O Sábio)
- Fase 3: A Psique & O Sentimento de Si (Autoestima / Mecânica Psíquica) | Pilar: Psicologia e Consciência
- Fase 4: A Sombra & O Espelho (Causas, Feridas e Reconhecer Sinais) | Pilar: O Espelho da Consciência
- Fase 5: A Presença em Ação (Práticas, Convivência e Transformação) | Pilar: Transformação e Inspiração

Retorne ESTRITAMENTE JSON:
{{
  "temas": [
    {{
      "tema": "Nome claro e magnético do tema",
      "grupo_origem": "G1 ... (intenção da dúvida)",
      "fase_jornada": "Fase X: ...",
      "pilar_dnzz": "Pilar correspondente",
      "question_indices": [1, 2],
      "conceito_chave": "Tese autoral DNZZ em 1 a 2 frases sem clichês de autoajuda."
    }}
  ]
}}"""

            res = llm_router.generate_json(
                prompt=prompt,
                system_instruction="Retorne apenas JSON válido com a estrutura solicitada.",
                provider=provider,
                temperature=0.2,
            )

            if not res.get("success") or not isinstance(res.get("data"), dict):
                raise RuntimeError(res.get("error") or "Falha ao estruturar temas com IA.")

            self._set_status(
                progress=80,
                step="gravando_matrizes",
                message="Gerando arquivos de matrizes (Etapas 1 a 4)...",
            )

            temas_ai = res["data"].get("temas", [])

            # Grava Matriz 3 e Matriz 4 no padrão oficial (utf-8-sig, ;)
            m3_path = matrizes_dir / f"3-indexacao_cruzada_temas_{clean_theme_key}.csv"
            m4_path = matrizes_dir / f"4-hierarquia_temas_dnzz_{clean_theme_key}.csv"
            m4_notion_path = matrizes_dir / f"4-hierarquia_temas_dnzz_{clean_theme_key}_notion.csv"

            m3_rows_out = []
            m4_rows_out = []

            for idx, item in enumerate(temas_ai, start=1):
                q_idxs = [i for i in item.get("question_indices", []) if isinstance(i, int) and 1 <= i <= len(questions)]
                q_texts = [questions[i - 1] for i in q_idxs]

                m3_rows_out.append([
                    idx,
                    item.get("tema", f"Tema {idx}"),
                    item.get("grupo_origem", "G1 Geral"),
                    len(q_idxs),
                    ", ".join(str(i) for i in q_idxs),
                    " | ".join(q_texts),
                    "",
                    0,
                    "",
                    0,
                    0,
                    "SIM",
                ])

                m4_rows_out.append([
                    len(m4_rows_out) + 1,
                    item.get("fase_jornada", "Fase 3: A Psique & O Sentimento de Si"),
                    item.get("pilar_dnzz", "Psicologia e Consciência"),
                    idx,
                    item.get("tema", f"Tema {idx}"),
                    item.get("grupo_origem", "G1 Geral"),
                    len(q_idxs),
                    ", ".join(str(i) for i in q_idxs),
                    0,
                    "",
                    "",
                    item.get("conceito_chave", ""),
                ])

            m3_header = [
                "ID_Tema", "Tema", "Grupo_Origem", "Qtd_Perguntas", "IDs_Perguntas",
                "Perguntas_do_Publico", "Pontos_Contato_Conteudos_Ja_Feitos", "Qtd_Contatos_Ja_Feitos",
                "Pontos_Contato_Readwise", "Qtd_Contatos_Readwise", "Total_Pontos_Contato",
                "Atende_Minimo_2_Contatos",
            ]
            with open(m3_path, "w", encoding="utf-8-sig", newline="") as f:
                w = csv.writer(f, delimiter=";")
                w.writerow(m3_header)
                w.writerows(m3_rows_out)

            m4_header = [
                "Ordem_DNZZ", "Fase_Jornada_DNZZ", "Pilar_DNZZ_Conectado", "ID_Tema_Origem",
                "Tema", "Grupo_Origem", "Qtd_Perguntas", "IDs_Perguntas", "Total_Pontos_Contato",
                "Pontos_Contato_Conteudos_Ja_Feitos", "Pontos_Contato_Readwise", "Conceito_Chave_DNZZ",
            ]
            with open(m4_path, "w", encoding="utf-8-sig", newline="") as f:
                w = csv.writer(f, delimiter=";")
                w.writerow(m4_header)
                w.writerows(m4_rows_out)

            with open(m4_notion_path, "w", encoding="utf-8-sig", newline="") as f:
                w = csv.writer(f, delimiter=",")
                w.writerow([
                    "Tema", "Ordem_DNZZ", "Fase_Jornada_DNZZ", "Pilar_DNZZ_Conectado",
                    "Qtd_Perguntas", "Total_Pontos_Contato", "Conceito_Chave_DNZZ",
                ])
                for r in m4_rows_out:
                    w.writerow([r[4], r[0], r[1], r[2], r[6], r[8], r[11]])

            self._set_status(
                is_running=False,
                progress=100,
                step="concluido",
                message=f"Indexação de {clean_theme_key} concluída ({len(m4_rows_out)} temas prontos).",
                last_completed_theme=clean_theme_key,
            )
            return {
                "status": "success",
                "theme_key": clean_theme_key,
                "questions_count": len(questions),
                "topics_count": len(m4_rows_out),
            }
        except Exception as e:
            logger.exception(f"Erro ao indexar tema {clean_theme_key}: {e}")
            self._set_status(
                is_running=False,
                progress=0,
                step="erro",
                message=str(e),
                error=str(e),
            )
            raise

    def start_background_index(
        self,
        theme_name: str,
        raw_questions_text: str,
        provider: str = "gemini",
    ) -> Dict[str, Any]:
        if self.get_status().get("is_running"):
            raise RuntimeError("Já existe uma indexação em andamento em segundo plano.")

        t = threading.Thread(
            target=self._safe_run_bg,
            args=(theme_name, raw_questions_text, provider),
            daemon=True,
        )
        t.start()
        return {"status": "started", "theme_name": theme_name}

    def _safe_run_bg(self, theme_name: str, raw_questions_text: str, provider: str) -> None:
        try:
            self.run_index_sync(theme_name, raw_questions_text, provider)
        except Exception:
            pass


topic_indexer = TopicIndexer()
