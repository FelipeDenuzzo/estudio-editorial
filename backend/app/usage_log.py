"""
Log de Conteúdos Já Feitos (Fotos, Frases e Temas/Conteúdos).

Regra de identificação:
- 'foto': identificada EXCLUSIVAMENTE pelo nome do arquivo normalizado (filename.lower()),
          para permanecer marcada mesmo se a foto mudar de pasta.
- 'frase' / 'tema' / 'conteudo': identificados pelo caminho, chave do tema ou ID da citação.
"""
import logging
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

from backend.app.database import db_manager as db

logger = logging.getLogger("acervo.usage_log")

VALID_ITEM_TYPES = ("foto", "frase", "tema", "conteudo")


def normalize_identifier(item_type: str, raw_identifier: str) -> str:
    clean_type = (item_type or "").strip().lower()
    val = (raw_identifier or "").strip()
    if clean_type == "foto":
        return Path(val).name.lower()
    return val


class UsageLogManager:
    def record_usage(
        self,
        item_type: str,
        identifier: str,
        title: Optional[str] = None,
        format_type: Optional[str] = None,
        notion_url: Optional[str] = None,
        gdrive_url: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> Dict[str, Any]:
        clean_type = (item_type or "").strip().lower()
        if clean_type not in VALID_ITEM_TYPES:
            raise ValueError(f"Tipo inválido: '{item_type}'. Use foto, frase, tema ou conteudo.")

        norm_id = normalize_identifier(clean_type, identifier)
        if not norm_id:
            raise ValueError("Identificador obrigatório para registrar no log.")

        with db.get_connection() as conn:
            cur = conn.execute(
                """
                INSERT INTO usage_logs (item_type, identifier, title, format_type, notion_url, gdrive_url, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    clean_type,
                    norm_id,
                    (title or norm_id).strip(),
                    format_type,
                    notion_url,
                    gdrive_url,
                    notes,
                ),
            )
            row = conn.execute("SELECT * FROM usage_logs WHERE id = ?", (cur.lastrowid,)).fetchone()
            return dict(row)

    def list_logs(
        self,
        item_type: Optional[str] = None,
        limit: int = 200,
    ) -> List[Dict[str, Any]]:
        query = "SELECT * FROM usage_logs"
        params: List[Any] = []
        if item_type and item_type != "all":
            clean_type = item_type.strip().lower()
            if clean_type not in VALID_ITEM_TYPES:
                raise ValueError(f"Tipo inválido: '{item_type}'.")
            query += " WHERE item_type = ?"
            params.append(clean_type)
        query += " ORDER BY id DESC LIMIT ?"
        params.append(limit)
        with db.get_connection() as conn:
            rows = conn.execute(query, params).fetchall()
            return [dict(r) for r in rows]

    def get_used_identifiers(self, item_type: str) -> Set[str]:
        clean_type = (item_type or "").strip().lower()
        with db.get_connection() as conn:
            rows = conn.execute(
                "SELECT DISTINCT identifier FROM usage_logs WHERE item_type = ?",
                (clean_type,),
            ).fetchall()
            return {r["identifier"] for r in rows if r["identifier"]}

    def delete_log(self, log_id: int) -> bool:
        with db.get_connection() as conn:
            cur = conn.execute("DELETE FROM usage_logs WHERE id = ?", (log_id,))
            return cur.rowcount > 0


usage_log = UsageLogManager()
