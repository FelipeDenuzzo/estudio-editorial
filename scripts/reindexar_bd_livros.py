#!/usr/bin/env python3
"""
Reindexa BD_LIVROS.json separando temas ativos por camada (temas_c2 e temas_c3)
e extraindo ganchos editoriais das fichas locais (.md).

Não altera BD_LIVROS_USO.json nem BD_LIVROS_RANKING.json.

Uso:
  ACERVO_INDEX_DIR=./examples/index_exemplo python3 scripts/reindexar_bd_livros.py
"""
import json
import os
import re
import unicodedata
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
INDEX_DIR = Path(os.environ.get("ACERVO_INDEX_DIR", str(REPO_ROOT / "examples" / "index_exemplo")))
BD_DIR = INDEX_DIR / "BD_LIVROS"
CATALOG_PATH = BD_DIR / "BD_LIVROS.json"


def _norm(text: str) -> str:
    s = unicodedata.normalize("NFD", str(text or ""))
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return " ".join(s.lower().strip().split())


def parse_layers(md_text: str):
    m2 = re.search(r"(?:^|\n)#{1,3}\s*CAMADA\s*2\b", md_text, re.I)
    m3 = re.search(r"(?:^|\n)#{1,3}\s*CAMADA\s*3\b", md_text, re.I)
    c2_text = md_text[m2.end(): m3.start() if m3 else len(md_text)] if m2 else ""
    c3_text = md_text[m3.end():] if m3 else ""

    temas_c2, temas_c3, ganchos = [], [], {}

    def _extract(block: str, dest: list):
        for sec in re.split(r"\n(?=###\s+)", block):
            lines = [ln.strip() for ln in sec.splitlines() if ln.strip()]
            if not lines or not lines[0].startswith("###"):
                continue
            tema = re.sub(r"^###\s+", "", lines[0]).strip()
            body = "\n".join(lines[1:])
            if "sem conexao relevante" in _norm(body[:160]):
                continue
            if tema and tema not in dest:
                dest.append(tema)
            for ln in lines[1:]:
                if any(k in _norm(ln) for k in ("gancho", "angulo nao-obvio")):
                    val = ln.split(":", 1)[1].strip() if ":" in ln else ln
                    if val and tema not in ganchos:
                        ganchos[tema] = val

    _extract(c2_text, temas_c2)
    _extract(c3_text, temas_c3)
    return temas_c2, temas_c3, ganchos


def main() -> None:
    if not CATALOG_PATH.exists():
        raise SystemExit(f"Catálogo não encontrado em: {CATALOG_PATH}")
    cat = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    updated = 0
    for b in cat.get("livros", []):
        md_rel = b.get("md_local")
        if not md_rel:
            continue
        md_path = BD_DIR / md_rel
        if not md_path.exists():
            continue
        c2, c3, ganchos = parse_layers(md_path.read_text(encoding="utf-8"))
        b["temas_c2"] = c2
        b["temas_c3"] = c3
        b["temas_conectados"] = sorted(set(c2) | set(c3))
        b["ganchos_por_tema"] = ganchos
        updated += 1
    CATALOG_PATH.write_text(json.dumps(cat, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] {updated} livro(s) reindexado(s) em {CATALOG_PATH}")


if __name__ == "__main__":
    main()
