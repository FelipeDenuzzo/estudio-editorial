"""
Memória de Estilo DNZZ — Aprendizado Contínuo via Diff (Antes x Depois).

Mantém regras aprovadas e exemplos reais de correção do autor estritamente
separados por categoria:
- 'roteiro': roteiros de fala e estrutura narrativa para vídeos/Reels
- 'descricao': legendas, copys e descrições de publicação
"""
import logging
from typing import Any, Dict, List, Optional

from backend.app.database import db_manager as db
from backend.app.llm_router import llm_router

logger = logging.getLogger(__name__)

VALID_CATEGORIES = ("roteiro", "descricao")

CATEGORY_LABELS = {
    "roteiro": "Roteiros (Fala e Estrutura de Vídeo)",
    "descricao": "Descrições e Legendas de Post",
}


class StyleMemoryManager:
    def _validate_category(self, category: str) -> str:
        cat = (category or "").strip().lower()
        if cat not in VALID_CATEGORIES:
            raise ValueError(
                f"Categoria inválida: '{category}'. Use 'roteiro' ou 'descricao'."
            )
        return cat

    def _row_to_dict(self, row: Any) -> Dict[str, Any]:
        d = dict(row)
        d["is_active"] = bool(d.get("is_active", 1))
        return d

    def list_learnings(
        self,
        category: Optional[str] = None,
        active_only: bool = False,
    ) -> List[Dict[str, Any]]:
        query = "SELECT * FROM style_learnings"
        clauses: List[str] = []
        params: List[Any] = []

        if category:
            cat = self._validate_category(category)
            clauses.append("category = ?")
            params.append(cat)

        if active_only:
            clauses.append("is_active = 1")

        if clauses:
            query += " WHERE " + " AND ".join(clauses)

        query += " ORDER BY id DESC"

        with db.get_connection() as conn:
            rows = conn.execute(query, params).fetchall()
            return [self._row_to_dict(r) for r in rows]

    def get_learning(self, learning_id: int) -> Optional[Dict[str, Any]]:
        with db.get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM style_learnings WHERE id = ?",
                (learning_id,),
            ).fetchone()
            return self._row_to_dict(row) if row else None

    def analyze_and_learn(
        self,
        category: str,
        original_text: str,
        corrected_text: str,
        custom_note: Optional[str] = None,
        manual_rule: Optional[str] = None,
        provider: Optional[str] = None,
    ) -> Dict[str, Any]:
        cat = self._validate_category(category)
        orig = (original_text or "").strip()
        corr = (corrected_text or "").strip()

        if not orig or not corr:
            raise ValueError(
                "Tanto o texto original da IA quanto o texto corrigido por você são obrigatórios."
            )

        if orig == corr and not (manual_rule or custom_note):
            raise ValueError(
                "O texto corrigido está idêntico ao original. Faça ajustes no texto para extrair uma regra de estilo."
            )

        note = (custom_note or "").strip()

        if manual_rule and manual_rule.strip():
            learned_rule = manual_rule.strip()
            rationale = note or "Regra cadastrada manualmente pelo autor."
        else:
            existing_rules = [
                r["learned_rule"]
                for r in self.list_learnings(category=cat, active_only=True)[:8]
            ]
            existing_ctx = (
                "\n".join(f"- {r}" for r in existing_rules)
                if existing_rules
                else "(Nenhuma regra cadastrada ainda nesta categoria)"
            )

            cat_desc = CATEGORY_LABELS[cat]
            system_instruction = (
                "Você é um editor-chefe especialista em engenharia de estilo e voz autoral da marca DNZZ "
                "(estética minimalista, contemplativa, filosófica, profunda, zero clichês motivacionais). "
                "Sua tarefa é comparar um texto gerado por IA (Antes) com a versão revisada pelo autor (Depois) "
                "e sintetizar UMA regra editorial clara, generalizável e acionável para futuros textos desta categoria."
            )

            note_block = f'\nOBSERVAÇÃO DO AUTOR SOBRE A MUDANÇA:\n"{note}"\n' if note else ""

            prompt = f"""Analise a diferença (Diff Antes × Depois) nesta categoria: **{cat_desc}**.

REGRAS ATIVAS ATUAIS NESTA CATEGORIA (evite duplicar exatamente a mesma formulação):
{existing_ctx}

TEXTO ORIGINAL (GERADO PELA IA):
\"\"\"
{orig[:3000]}
\"\"\"

TEXTO CORRIGIDO PELO AUTOR (VERSÃO FINAL DESEJADA):
\"\"\"
{corr[:3000]}
\"\"\"
{note_block}
Responda ESTRITAMENTE em JSON com esta estrutura:
{{
  "learned_rule": "1 ou 2 frases diretas no imperativo descrevendo a regra de estilo a seguir daqui em diante (tom, vocabulário a usar/evitar, ritmo, tamanho de frase, estrutura ou abertura/fechamento).",
  "rationale": "Resumo objetivo de 1 frase explicando o padrão observado entre o texto original e o texto corrigido."
}}"""

            res = llm_router.generate_json(
                prompt=prompt,
                system_instruction=system_instruction,
                provider=provider or "gemini",
                temperature=0.2,
            )

            if not res.get("success") or not isinstance(res.get("data"), dict):
                err = res.get("error") or "Falha ao analisar diferença de estilo com a IA."
                raise RuntimeError(f"Erro na análise de estilo: {err}")

            data = res["data"]
            learned_rule = (data.get("learned_rule") or "").strip()
            rationale = (data.get("rationale") or "").strip()

            if not learned_rule:
                raise RuntimeError(
                    "A IA não retornou uma regra de estilo válida (learned_rule vazio)."
                )

        with db.get_connection() as conn:
            cur = conn.execute(
                """
                INSERT INTO style_learnings (
                    category, original_text, corrected_text,
                    learned_rule, rationale, is_active
                ) VALUES (?, ?, ?, ?, ?, 1)
                """,
                (cat, orig, corr, learned_rule, rationale or note),
            )
            new_id = cur.lastrowid

        created = self.get_learning(new_id)
        if not created:
            raise RuntimeError("Falha ao recuperar aprendizado salvo no banco de dados.")
        return created

    def toggle_learning(self, learning_id: int, is_active: bool) -> Dict[str, Any]:
        with db.get_connection() as conn:
            cur = conn.execute(
                """
                UPDATE style_learnings
                SET is_active = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (1 if is_active else 0, learning_id),
            )
            if cur.rowcount == 0:
                raise ValueError(f"Aprendizado {learning_id} não encontrado.")
        item = self.get_learning(learning_id)
        assert item is not None
        return item

    def update_learning(
        self,
        learning_id: int,
        learned_rule: str,
        rationale: Optional[str] = None,
        is_active: Optional[bool] = None,
    ) -> Dict[str, Any]:
        rule = (learned_rule or "").strip()
        if not rule:
            raise ValueError("A regra aprendida não pode ficar vazia.")

        existing = self.get_learning(learning_id)
        if not existing:
            raise ValueError(f"Aprendizado {learning_id} não encontrado.")

        new_rationale = existing.get("rationale") if rationale is None else rationale.strip()
        new_active = existing["is_active"] if is_active is None else bool(is_active)

        with db.get_connection() as conn:
            conn.execute(
                """
                UPDATE style_learnings
                SET learned_rule = ?, rationale = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (rule, new_rationale, 1 if new_active else 0, learning_id),
            )

        updated = self.get_learning(learning_id)
        assert updated is not None
        return updated

    def delete_learning(self, learning_id: int) -> bool:
        with db.get_connection() as conn:
            cur = conn.execute(
                "DELETE FROM style_learnings WHERE id = ?",
                (learning_id,),
            )
            return cur.rowcount > 0

    def build_style_injection(
        self,
        category: str,
        max_rules: int = 12,
        max_examples: int = 3,
    ) -> str:
        cat = self._validate_category(category)
        active = self.list_learnings(category=cat, active_only=True)
        if not active:
            return ""

        rules = active[:max_rules]
        examples = active[:max_examples]

        header = (
            "=== MEMÓRIA DE ESTILO DO AUTOR — ROTEIROS (OBRIGATÓRIO SEGUIR) ==="
            if cat == "roteiro"
            else "=== MEMÓRIA DE ESTILO DO AUTOR — DESCRIÇÕES & LEGENDAS (OBRIGATÓRIO SEGUIR) ==="
        )

        lines: List[str] = [
            "",
            header,
            "Regras aprendidas a partir de correções reais do autor (priorize sobre hábitos genéricos de IA):",
        ]
        for idx, item in enumerate(rules, start=1):
            lines.append(f"{idx}. {item['learned_rule']}")

        if examples:
            lines.append("")
            lines.append("--- CALIBRAÇÃO POR EXEMPLOS REAIS (ANTES DA IA -> CORRIGIDO PELO AUTOR) ---")
            for idx, ex in enumerate(examples, start=1):
                orig_snip = ex["original_text"][:550].strip()
                corr_snip = ex["corrected_text"][:550].strip()
                lines.append(f"[Exemplo {idx}]")
                lines.append(f"ANTES (evitar): {orig_snip}")
                lines.append(f"DEPOIS (referência de voz): {corr_snip}")

        lines.append("=== FIM DA MEMÓRIA DE ESTILO ===")
        return "\n".join(lines)


style_memory = StyleMemoryManager()
