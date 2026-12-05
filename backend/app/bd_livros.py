"""
Roteador de Fontes do BD Livros DNZZ (`INDEX DE CONTEUDO/BD_LIVROS/`).

Responsabilidades:
1. Ler `BD_LIVROS.json` (com `temas_c2`, `temas_c3`, `ganchos_por_tema`) e `fichas/*.md`;
2. Calcular nota de relação (1 a 3; fora = não listado) por tema macro, sem heurística de desempate;
3. Gerenciar histórico de uso em arquivo separado (`BD_LIVROS_USO.json`), sobrevivendo a reindexações;
4. Montar prompts estruturados para o NotebookLM (8 tipos de pergunta + formato fixo de retorno `[L]`).
"""
import json
import logging
import os
import re
import threading
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

logger = logging.getLogger("acervo.bd_livros")

_REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_INDEX_ROOT = Path(
    os.environ.get(
        "ACERVO_INDEX_DIR",
        os.environ.get("DNZZ_INDEX_DIR", str(_REPO_ROOT / "examples" / "index_exemplo")),
    )
)
DEFAULT_NOTEBOOKLM_URL = os.environ.get(
    "ACERVO_NOTEBOOKLM_URL",
    "https://notebooklm.google.com/",
)

BRT = timezone(timedelta(hours=-3))

QUESTION_TYPES: Dict[str, Dict[str, str]] = {
    "conexao": {
        "label": "Conexão Geral",
        "step": "Geral",
        "pedido": "Explique como o livro se relaciona com o tema, trazendo de 3 a 5 relações diretas ou indiretas profundas.",
    },
    "quebra_de_mito": {
        "label": "Quebra de Mito",
        "step": "Step 2",
        "pedido": "Liste crenças comuns sobre o tema que o livro contradiz frontalmente, mostrando o que a fonte demonstra no lugar.",
    },
    "historia_metafora": {
        "label": "História / Metáfora",
        "step": "Step 1",
        "pedido": "Traga casos clínicos, estudos ou metáforas concretas do livro com contexto breve e a lição principal.",
    },
    "conceito_virada": {
        "label": "Conceito-Virada",
        "step": "Step 3",
        "pedido": "Apresente o conceito-chave do autor que muda a perspectiva do leitor sobre o tema de forma lúcida e aplicável.",
    },
    "pratica": {
        "label": "Prática Executável",
        "step": "Step 3",
        "pedido": "Extraia exercícios simples e práticos presentes na fonte que o leitor possa executar hoje.",
    },
    "citacao": {
        "label": "Citação Marcante",
        "step": "Geral",
        "pedido": "Selecione trechos literais marcantes e curtos sobre o tema, com capítulo ou página.",
    },
    "contraste": {
        "label": "Contraste entre Autores",
        "step": "Geral",
        "pedido": "Compare onde os livros selecionados concordam e onde divergem ou se tensionam sobre o tema.",
    },
    "desdobramento": {
        "label": "Desdobramento",
        "step": "Rodada seguinte",
        "pedido": "Aprofunde o ponto principal da resposta anterior com novos trechos, nuance conceitual e evidência da fonte.",
    },
}

OBJECTIVE_META: Dict[str, Dict[str, Any]] = {
    "obj1_espelho": {
        "num": 1,
        "label": "1. Espelho / Identificação",
        "def": "Gerar conexão imediata ('Ele descreveu exatamente o que eu vivo')",
        "suggested_types": ["historia_metafora", "conexao"],
    },
    "obj2_quebra_crenca": {
        "num": 2,
        "label": "2. Quebra de Crença / Objeção",
        "def": "Desmistificar bloqueios ('Eu achava que era X, mas na verdade é Y')",
        "suggested_types": ["quebra_de_mito"],
    },
    "obj3_valor_simbolico": {
        "num": 3,
        "label": "3. Valor Simbólico / Desejo",
        "def": "Mover do funcional para o significado pessoal ('Isso é um marco na minha história')",
        "suggested_types": ["citacao", "conceito_virada"],
    },
    "obj4_autoridade_viva": {
        "num": 4,
        "label": "4. Autoridade Viva (Ofício)",
        "def": "Mostrar critério real de quem vive o ofício há anos, sem pose de guru",
        "suggested_types": ["contraste", "conceito_virada"],
    },
    "obj5_pequeno_compromisso": {
        "num": 5,
        "label": "5. Pequeno Compromisso",
        "def": "Tirar da passividade e gerar micro-ação prática hoje",
        "suggested_types": ["pratica", "conceito_virada"],
    },
    "obj6_compartilhamento": {
        "num": 6,
        "label": "6. Compartilhamento (Empatia Pura)",
        "def": "Mostrar empatia e similaridade com o lead, sem intenção de venda",
        "suggested_types": ["historia_metafora", "conexao"],
    },
}


def _norm(text: str) -> str:
    s = (text or "").lower().replace("_", " ")
    for a, b in [
        ("á", "a"), ("à", "a"), ("ã", "a"), ("â", "a"),
        ("é", "e"), ("ê", "e"), ("í", "i"),
        ("ó", "o"), ("ô", "o"), ("õ", "o"),
        ("ú", "u"), ("ç", "c"), ("ü", "u"),
    ]:
        s = s.replace(a, b)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def _theme_match(target_norm: str, theme_list: List[str]) -> bool:
    if not target_norm:
        return False
    for t in theme_list or []:
        nt = _norm(t)
        if nt and (nt == target_norm or target_norm in nt or nt in target_norm):
            return True
    return False


class BDLivrosIndexer:
    def __init__(self, index_root: Optional[Path] = None):
        self.index_root = Path(index_root) if index_root else DEFAULT_INDEX_ROOT
        self._uso_lock = threading.Lock()

    @property
    def bd_dir(self) -> Path:
        return self.index_root / "BD_LIVROS"

    @property
    def catalog_path(self) -> Path:
        return self.bd_dir / "BD_LIVROS.json"

    @property
    def uso_path(self) -> Path:
        return self.bd_dir / "BD_LIVROS_USO.json"

    @property
    def ranking_path(self) -> Path:
        return self.bd_dir / "BD_LIVROS_RANKING.json"

    def _load_ranking_cache(self) -> Dict[str, Any]:
        if not self.ranking_path.exists():
            return {}
        try:
            data = json.loads(self.ranking_path.read_text(encoding="utf-8"))
            return data.get("rankings", {}) if isinstance(data, dict) else {}
        except Exception as e:
            logger.warning(f"Erro ao ler BD_LIVROS_RANKING.json: {e}")
            return {}

    def _get_cached_ranking(self, tema: str, subtema: str) -> Dict[int, Dict[str, Any]]:
        if not subtema or not subtema.strip():
            return {}
        rankings = self._load_ranking_cache()
        key = f"{_norm(tema)}::{_norm(subtema)}"
        entry = rankings.get(key)
        if not entry:
            # Fallback: procura pelo subtema normalizado independente do macro-tema
            sub_norm = _norm(subtema)
            for k, v in rankings.items():
                if k.endswith(f"::{sub_norm}"):
                    entry = v
                    break
        if not entry:
            return {}
        out: Dict[int, Dict[str, Any]] = {}
        for idx, item in enumerate(entry.get("livros", []), start=1):
            try:
                num = int(item["numero"])
                out[num] = {
                    "ranking_pos": idx,
                    "ranking_nota": int(item.get("nota") or 2),
                    "ranking_motivo": str(item.get("motivo") or ""),
                    "ranking_origem": "precalculado",
                }
            except (KeyError, TypeError, ValueError):
                continue
        return out

    def load_catalog(self) -> Dict[str, Any]:
        if not self.catalog_path.exists():
            return {
                "nome": "BD Livros DNZZ",
                "total_livros": 0,
                "notebooklm_url": DEFAULT_NOTEBOOKLM_URL,
                "temas_editoriais": [],
                "livros": [],
            }
        try:
            return json.loads(self.catalog_path.read_text(encoding="utf-8"))
        except Exception as e:
            logger.warning(f"Erro ao ler BD_LIVROS.json: {e}")
            return {
                "nome": "BD Livros DNZZ",
                "total_livros": 0,
                "notebooklm_url": DEFAULT_NOTEBOOKLM_URL,
                "temas_editoriais": [],
                "livros": [],
            }

    # ------------------------------------------------------------------
    # Histórico de uso (arquivo separado: BD_LIVROS_USO.json)
    # ------------------------------------------------------------------
    def _load_uso_records(self) -> List[Dict[str, Any]]:
        if not self.uso_path.exists():
            return []
        try:
            raw = json.loads(self.uso_path.read_text(encoding="utf-8"))
            return raw if isinstance(raw, list) else raw.get("registros", [])
        except Exception as e:
            logger.warning(f"Erro ao ler BD_LIVROS_USO.json: {e}")
            return []

    def _save_uso_records(self, records: List[Dict[str, Any]]) -> None:
        self.bd_dir.mkdir(parents=True, exist_ok=True)
        self.uso_path.write_text(
            json.dumps(records, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def record_uso(
        self,
        livros: List[int],
        tema: str,
        objetivo: Any,
        tipo_pergunta: str,
    ) -> List[Dict[str, Any]]:
        now_iso = datetime.now(BRT).isoformat(timespec="seconds")
        created: List[Dict[str, Any]] = []
        with self._uso_lock:
            records = self._load_uso_records()
            for num in livros:
                entry = {
                    "id": str(uuid.uuid4()),
                    "livro_numero": int(num),
                    "tema": (tema or "").strip(),
                    "objetivo": objetivo,
                    "tipo_pergunta": (tipo_pergunta or "conexao").strip(),
                    "data": now_iso,
                }
                records.append(entry)
                created.append(entry)
            self._save_uso_records(records)
        return created

    def delete_uso(self, uso_id: str) -> bool:
        with self._uso_lock:
            records = self._load_uso_records()
            new_records = [r for r in records if r.get("id") != uso_id]
            if len(new_records) == len(records):
                return False
            self._save_uso_records(new_records)
            return True

    def _usage_summary_by_book(self) -> Dict[int, Dict[str, Any]]:
        records = self._load_uso_records()
        summary: Dict[int, Dict[str, Any]] = {}
        for r in records:
            num = int(r.get("livro_numero", 0))
            if num not in summary:
                summary[num] = {"usos_total": 0, "ultimo_uso": None}
            summary[num]["usos_total"] += 1
            data_str = str(r.get("data") or "")
            prev = summary[num]["ultimo_uso"]
            if prev is None or data_str >= prev.get("data_iso", ""):
                summary[num]["ultimo_uso"] = {
                    "tema": r.get("tema", ""),
                    "data": data_str[:10],
                    "data_iso": data_str,
                }
        for v in summary.values():
            if v["ultimo_uso"]:
                v["ultimo_uso"].pop("data_iso", None)
        return summary

    # ------------------------------------------------------------------
    # Catálogo geral e Sugestões com Nota 1–3
    # ------------------------------------------------------------------
    def list_books(
        self,
        theme: Optional[str] = None,
        query: Optional[str] = None,
    ) -> Dict[str, Any]:
        cat = self.load_catalog()
        livros = cat.get("livros", [])
        n_theme = _norm(theme or "")
        n_query = _norm(query or "")

        filtered: List[Dict[str, Any]] = []
        for b in livros:
            if n_theme and not _theme_match(n_theme, b.get("temas_conectados", [])):
                continue
            if n_query:
                hay = _norm(f"{b.get('titulo', '')} {b.get('pdf_original', '')}")
                if n_query not in hay:
                    continue
            filtered.append(b)

        return {
            "nome": cat.get("nome", "BD Livros DNZZ"),
            "total_livros": len(livros),
            "filtrados": len(filtered),
            "notebooklm_url": cat.get("notebooklm_url", DEFAULT_NOTEBOOKLM_URL),
            "temas_editoriais": cat.get("temas_editoriais", []),
            "livros": filtered,
        }

    def _extract_theme_snippet(self, book: Dict[str, Any], tema_norm: str, max_chars: int = 900) -> str:
        md_rel = book.get("md_local")
        if not md_rel:
            return ""
        md_path = self.bd_dir / md_rel
        if not md_path.exists():
            return ""
        try:
            text = md_path.read_text(encoding="utf-8")
        except Exception:
            return ""
        m2 = re.search(r"(?:^|\n)#{1,3}\s*CAMADA\s*2\b", text, re.I)
        sub = text[m2.end():] if m2 else text
        for sec in re.split(r"\n(?=###\s+)", sub):
            first = sec.splitlines()[0] if sec else ""
            if tema_norm and tema_norm in _norm(first):
                body = sec.strip()
                if "sem conexao relevante" not in _norm(body[:160]):
                    return body[:max_chars] + ("..." if len(body) > max_chars else "")
        return ""

    def get_sugestoes(self, tema: str, subtema: str = "") -> List[Dict[str, Any]]:
        """
        Retorna livros sugeridos para o macro-tema.
        Se houver ranking pré-calculado em BD_LIVROS_RANKING.json para o subtema,
        os Top livros pré-rankeados aparecem primeiro (desempatados por menor uso),
        seguidos pelos demais livros do macro-tema ordenados por (nota, usos_total, numero).
        """
        tema_norm = _norm(tema)
        if not tema_norm:
            return []

        cat = self.load_catalog()
        usage_map = self._usage_summary_by_book()
        cached_rank = self._get_cached_ranking(tema, subtema)
        sugestoes: List[Dict[str, Any]] = []

        for b in cat.get("livros", []):
            in_c2 = _theme_match(tema_norm, b.get("temas_c2", []))
            in_c3 = _theme_match(tema_norm, b.get("temas_c3", []))
            num = int(b["numero"])
            rank_info = cached_rank.get(num)

            if in_c2 and in_c3:
                nota = 1
                camadas = ["C2", "C3"]
            elif in_c2:
                nota = 2
                camadas = ["C2"]
            elif in_c3:
                nota = 3
                camadas = ["C3"]
            elif rank_info:
                nota = 3
                camadas = ["C1"]
            else:
                continue

            # Busca o gancho correspondente ao tema
            gancho = ""
            for k, v in (b.get("ganchos_por_tema") or {}).items():
                if _norm(k) == tema_norm or tema_norm in _norm(k) or _norm(k) in tema_norm:
                    gancho = v
                    break

            u = usage_map.get(num, {"usos_total": 0, "ultimo_uso": None})
            trecho = self._extract_theme_snippet(b, tema_norm, max_chars=850)

            sugestoes.append({
                "numero": num,
                "titulo": b["titulo"],
                "nota": nota,
                "camadas": camadas,
                "gancho": gancho,
                "usos_total": u["usos_total"],
                "ultimo_uso": u["ultimo_uso"],
                "trecho_ficha": trecho,
                "ranking_pos": rank_info["ranking_pos"] if rank_info else None,
                "ranking_nota": rank_info["ranking_nota"] if rank_info else None,
                "ranking_motivo": rank_info["ranking_motivo"] if rank_info else "",
                "ranking_origem": rank_info["ranking_origem"] if rank_info else None,
            })

        sugestoes.sort(
            key=lambda item: (
                0 if item["ranking_pos"] is not None else 1,
                item["ranking_nota"] if item["ranking_nota"] is not None else 99,
                item["usos_total"],
                item["ranking_pos"] if item["ranking_pos"] is not None else 99,
                item["nota"],
                item["numero"],
            )
        )
        return sugestoes

    def rank_books_with_ai(
        self,
        tema: str,
        subtema: str = "",
        objetivo: Any = "obj1_espelho",
        instrucao_extra: str = "",
        provider: str = "gemini",
    ) -> List[Dict[str, Any]]:
        """Rankeia sob demanda os Top 6 livros via IA considerando instrução extra, tema livre e objetivo."""
        from backend.app.llm_router import llm_router

        base_list = self.get_sugestoes(tema=tema, subtema="")
        if not base_list:
            cat = self.load_catalog()
            usage_map = self._usage_summary_by_book()
            base_list = [
                {
                    "numero": int(b["numero"]),
                    "titulo": b["titulo"],
                    "nota": 2,
                    "camadas": ["C2"],
                    "gancho": "",
                    "usos_total": usage_map.get(int(b["numero"]), {}).get("usos_total", 0),
                    "ultimo_uso": usage_map.get(int(b["numero"]), {}).get("ultimo_uso"),
                    "trecho_ficha": "",
                    "ranking_pos": None,
                    "ranking_nota": None,
                    "ranking_motivo": "",
                    "ranking_origem": None,
                }
                for b in cat.get("livros", [])
            ]

        obj_info = OBJECTIVE_META.get(str(objetivo)) if isinstance(objetivo, str) else None
        obj_line = f"{obj_info['label']} — {obj_info['def']}" if obj_info else str(objetivo or "")

        books_ctx = "\n".join(
            f"- #{c['numero']} | {c['titulo']} (usos: {c['usos_total']})"
            + (f" — Gancho: {c['gancho'][:140]}" if c.get("gancho") else "")
            for c in base_list
        )

        prompt = f"""Você é o Curador Editorial da marca DNZZ.
Escolha os 6 LIVROS MAIS CERTEIROS da lista abaixo para este roteiro específico:

- Macro-tema: {tema or '(Livre)'}
- Subtema / Título: {subtema or '(Livre)'}
- Objetivo do conteúdo: {obj_line}
- Orientação / foco extra do autor: {instrucao_extra or '(Nenhuma)'}

LIVROS CANDIDATOS:
{books_ctx}

Regras:
- Retorne até 6 livros (use o número exato #N).
- Priorize o encaixe cirúrgico com o subtema e a orientação extra.
- Dê uma nota de 1 a 4 (1 = encaixe cirúrgico, 2 = muito bom, 3 = bom complemento, 4 = tangencial).
- Escreva um motivo bem curto (máx. 14 palavras) explicando o encaixe.

Retorne ESTRITAMENTE JSON:
{{
  "livros": [
    {{"numero": 12, "nota": 1, "motivo": "Motivo curto do encaixe."}}
  ]
}}"""

        res = llm_router.generate_json(
            prompt=prompt,
            system_instruction="Retorne apenas JSON válido no formato solicitado.",
            provider=provider,
            temperature=0.2,
        )
        if not res.get("success") or not isinstance(res.get("data"), dict):
            raise RuntimeError(res.get("error") or "Falha ao rankear livros com IA.")

        rank_map: Dict[int, Dict[str, Any]] = {}
        for idx, b in enumerate(res["data"].get("livros", [])[:6], start=1):
            try:
                num = int(b.get("numero"))
                rank_map[num] = {
                    "ranking_pos": idx,
                    "ranking_nota": max(1, min(4, int(b.get("nota") or 2))),
                    "ranking_motivo": str(b.get("motivo") or "").strip()[:150],
                    "ranking_origem": "ia_sob_demanda",
                }
            except (TypeError, ValueError):
                continue

        for item in base_list:
            ri = rank_map.get(item["numero"])
            if ri:
                item.update(ri)
            else:
                item["ranking_pos"] = None
                item["ranking_nota"] = None
                item["ranking_motivo"] = ""
                item["ranking_origem"] = None

        base_list.sort(
            key=lambda item: (
                0 if item["ranking_pos"] is not None else 1,
                item["ranking_nota"] if item["ranking_nota"] is not None else 99,
                item["ranking_pos"] if item["ranking_pos"] is not None else 99,
                item["usos_total"],
                item["nota"],
                item["numero"],
            )
        )
        return base_list

    # ------------------------------------------------------------------
    # Gerador de Prompt para o NotebookLM (Seções 8 e 9)
    # ------------------------------------------------------------------
    def build_notebooklm_prompt(
        self,
        tema: str,
        conceito_chave: str = "",
        perguntas_publico: Optional[List[str]] = None,
        a_resumo: Optional[List[str]] = None,
        r_citacoes: Optional[List[str]] = None,
        objetivo: Any = "obj1_espelho",
        livros: Optional[List[int]] = None,
        tipos: Optional[List[str]] = None,
        resposta_anterior: str = "",
    ) -> str:
        cat = self.load_catalog()
        by_num = {int(b["numero"]): b["titulo"] for b in cat.get("livros", [])}
        selected_titles = sorted(
            [by_num[int(n)] for n in (livros or []) if int(n) in by_num],
            key=lambda s: _norm(s),
        )

        fonte_line = "\n".join(selected_titles) if selected_titles else "(Nenhuma fonte selecionada)"

        # Resolve objetivo (aceita string key ou número 1..6)
        obj_info = None
        if isinstance(objetivo, int) or (isinstance(objetivo, str) and objetivo.isdigit()):
            target_num = int(objetivo)
            for v in OBJECTIVE_META.values():
                if v["num"] == target_num:
                    obj_info = v
                    break
        elif isinstance(objetivo, str):
            obj_info = OBJECTIVE_META.get(objetivo)
        obj_line = f"{obj_info['label']} — {obj_info['def']}" if obj_info else str(objetivo or "Definir com clareza")

        tipos_clean = [t for t in (tipos or ["conexao"]) if t in QUESTION_TYPES][:3]
        if not tipos_clean:
            tipos_clean = ["conexao"]
        pedidos_text = "\n".join(f"- [{QUESTION_TYPES[t]['label']}] {QUESTION_TYPES[t]['pedido']}" for t in tipos_clean)

        perguntas_str = "\n".join(f"  * {p}" for p in (perguntas_publico or [])[:6]) or "  * (Não informadas)"
        a_str = "\n".join(f"- {a}" for a in (a_resumo or [])) or "- (Nenhum conteúdo anterior marcado)"
        r_str = "\n".join(f"- {r}" for r in (r_citacoes or []))

        parts = [
            fonte_line,
            "",
            "Contexto:",
            f"- Tema: {tema or '(Tema livre)'}",
            f"- Conceito-chave: {conceito_chave or '(A definir)'}",
            f"- Perguntas do público:\n{perguntas_str}",
            "",
            "Já foi dito em conteúdos anteriores (não repetir):",
            a_str,
        ]
        if r_str:
            parts.extend(["", "Destaques Readwise já selecionados (complementar, não repetir):", r_str])

        parts.extend([
            "",
            f"Objetivo do conteúdo: {obj_line}",
            "",
            "Pedido:",
            pedidos_text,
        ])

        if "desdobramento" in tipos_clean and resposta_anterior.strip():
            parts.extend([
                "",
                "Resposta anterior para desdobrar:",
                resposta_anterior.strip()[:1600],
            ])

        parts.extend([
            "",
            "Formato de resposta (repita o bloco para cada item, máximo 5):",
            "- Livro:",
            "- Tipo: (tese | história | metáfora | quebra de mito | conceito | prática | citação)",
            "- Trecho ou paráfrase curta:",
            "- Capítulo ou página:",
            "- Serve a qual Step (1 a 4) e por quê:",
        ])
        return "\n".join(parts)


bd_livros_indexer = BDLivrosIndexer()
