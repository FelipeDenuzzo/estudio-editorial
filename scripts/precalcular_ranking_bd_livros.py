#!/usr/bin/env python3
"""
Pré-calcula o ranking semântico (Top 6 livros por subtema) cruzando
os subtemas do Index (TEMAS/) com o catálogo do BD_LIVROS.json.

Salva incrementalmente em BD_LIVROS_RANKING.json (pula subtemas já no cache).

Uso:
  PYTHONPATH=. ACERVO_INDEX_DIR=./examples/index_exemplo \
    .venv/bin/python scripts/precalcular_ranking_bd_livros.py
"""
import argparse
import json
import os
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Any, Dict

REPO_ROOT = Path(__file__).resolve().parents[1]
INDEX_DIR = Path(os.environ.get("ACERVO_INDEX_DIR", str(REPO_ROOT / "examples" / "index_exemplo")))
BD_DIR = INDEX_DIR / "BD_LIVROS"
RANKING_PATH = BD_DIR / "BD_LIVROS_RANKING.json"


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFD", str(text or ""))
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return " ".join(s.lower().strip().split())


def make_key(macro_theme_key: str, subtema: str) -> str:
    return f"{_norm(macro_theme_key)}::{_norm(subtema)}"


def load_cache() -> Dict[str, Any]:
    if RANKING_PATH.exists():
        try:
            data = json.loads(RANKING_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("rankings"), dict):
                return data
        except Exception:
            pass
    return {"updated_at": "", "rankings": {}}


def save_cache(cache: Dict[str, Any]) -> None:
    cache["updated_at"] = datetime.now().isoformat(timespec="seconds")
    RANKING_PATH.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="Recalcula mesmo subtemas já no cache")
    parser.add_argument("--batch-size", type=int, default=12, help="Subtemas por chamada de IA")
    parser.add_argument("--provider", type=str, default="gemini", help="Provider LLM (gemini/openai)")
    args = parser.parse_args()

    from backend.app.topic_indexer import TopicIndexer
    from backend.app.bd_livros import BDLivrosIndexer
    from backend.app.llm_router import llm_router

    t_indexer = TopicIndexer(index_root=INDEX_DIR)
    b_indexer = BDLivrosIndexer(index_root=INDEX_DIR)
    cache = load_cache()
    rankings: Dict[str, Any] = cache["rankings"]
    themes = t_indexer.list_indexed_themes()

    total_processed = 0
    for theme in themes:
        macro_key = theme["theme_key"]
        macro_label = theme["label"]
        topics = theme.get("topics", [])
        candidates = b_indexer.get_sugestoes(macro_key)
        if not candidates:
            cat = b_indexer.load_catalog()
            candidates = [{"numero": int(b["numero"]), "titulo": b["titulo"], "gancho": ""} for b in cat.get("livros", [])]

        pending = [t for t in topics if args.force or make_key(macro_key, t["tema"]) not in rankings]
        if not pending:
            continue

        books_ctx = "\n".join(
            f"- #{c['numero']} | {c['titulo']}" + (f" — Gancho: {c['gancho'][:140]}" if c.get("gancho") else "")
            for c in candidates
        )
        for i in range(0, len(pending), args.batch_size):
            batch = pending[i : i + args.batch_size]
            subtemas_ctx = "\n".join(f"{idx + 1}. {t['tema']}" for idx, t in enumerate(batch))
            prompt = f"""Você é um Curador Editorial.
Para cada subtema abaixo (do macro-tema "{macro_label}"), escolha até 6 LIVROS MAIS CERTEIROS da lista:

LIVROS CANDIDATOS:
{books_ctx}

SUBTEMAS:
{subtemas_ctx}

Retorne ESTRITAMENTE JSON:
{{"resultados": [{{"subtema_idx": 1, "livros": [{{"numero": 1, "nota": 1, "motivo": "Motivo curto (máx. 12 palavras)."}}]}}]}}"""

            res = llm_router.generate_json(prompt=prompt, system_instruction="Retorne apenas JSON válido.", provider=args.provider, temperature=0.2)
            if not res.get("success") or not isinstance(res.get("data"), dict):
                continue
            valid_nums = {int(c["numero"]) for c in candidates}
            for item in res["data"].get("resultados", []):
                s_idx = item.get("subtema_idx")
                if not isinstance(s_idx, int) or not (1 <= s_idx <= len(batch)):
                    continue
                topic_obj = batch[s_idx - 1]
                ranked_books = []
                for b in item.get("livros", []):
                    try:
                        num = int(b.get("numero"))
                    except (TypeError, ValueError):
                        continue
                    if num in valid_nums:
                        ranked_books.append({"numero": num, "nota": max(1, min(4, int(b.get("nota") or 2))), "motivo": str(b.get("motivo") or "").strip()[:140]})
                if ranked_books:
                    rankings[make_key(macro_key, topic_obj["tema"])] = {"macro_theme": macro_key, "subtema": topic_obj["tema"], "livros": ranked_books[:6]}
                    total_processed += 1
            save_cache(cache)

    print(f"[OK] Pré-cálculo concluído! Novos: {total_processed} | Total no cache: {len(rankings)}")


if __name__ == "__main__":
    main()
