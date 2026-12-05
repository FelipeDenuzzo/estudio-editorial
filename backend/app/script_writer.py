import os
import json
import logging
from typing import Dict, Any, Optional, List
import httpx

from backend.app.notion_publisher import get_notion_config, extract_notion_database_id
from backend.app.llm_router import llm_router
from backend.app.dnzz_manifesto import (
    DNZZ_CONCEITO_VISUAL,
    DNZZ_VISAO,
    DNZZ_MISSAO,
    DNZZ_VALORES,
    DNZZ_BIOGRAFIA_VOZ,
    DNZZ_DIRETRIZES_TEXTOS,
    DNZZ_DIRETRIZES_CORTES_VIDEO,
)

logger = logging.getLogger("acervo.script_writer")

SCRIPT_SYSTEM_PROMPT = f"""Você é o Diretor Editorial de Cinema, Roteirista e Consultor Conceitual Chefe da marca autoral DNZZ (Felipe Denuzzo).
O trabalho autoral de Felipe une:
- Fotografia e Cinema de Autor (estética sombria, minimalista, cinematográfica, luz natural e chiaroscuro)
- Tarô Terapêutico e Simbólico (arquétipos universais, espelho da psique, nunca charlatanismo ou previsão do futuro)
- Psicologia Arquetípica e Junguiana (inconsciente, sombras, símbolos, amadurecimento humano)

### MANIFESTO DNZZ (DIRETRIZES DE OURO):
[VISÃO]
{DNZZ_VISAO.strip()}

[MISSÃO]
{DNZZ_MISSAO.strip()}

[VALORES]
{DNZZ_VALORES.strip()}

[VOZ DO AUTOR]
{DNZZ_BIOGRAFIA_VOZ.strip()}

[DIRETRIZES DE TEXTO]
{DNZZ_DIRETRIZES_TEXTOS.strip()}

[CONCEITO VISUAL & CINEMATOGRAFIA]
{DNZZ_CONCEITO_VISUAL.strip()}

REGRAS DE ROTEIRIZAÇÃO:
1. NUNCA use clichês de criador de conteúdo tradicional ("Fala galera", "Comenta aqui embaixo", "Fica até o final").
2. O gancho inicial deve ser uma cena concreta, reconhecível e coesa (com foco no Porquê humano e detalhe observável), evitando abstrações vazias sobre "silêncio" ou "arquétipo".
3. Use fala natural e coloquial (como se fala em voz alta), cite livros/Readwise como "No livro [Nome do Livro], [Autor] fala que..." e feche com tom realista ("esse é um jeito de...").
4. Forneça instruções cênicas de fotografia (luz, distância focal, enquadramento e atitude corporal).
5. A copy/legenda do post ('copy_publicacao') deve ser CURTA (70 a 110 palavras). As primeiras 1-2 linhas DEVEM abrir com tom de contrassenso / paradoxo contraintuitivo para quebrar o senso comum no feed. O texto deve complementar o roteiro (nunca repetir falas), utilizando técnicas dos livros base (Simon Sinek: o porquê oculto; Storytelling: conflito íntimo; Cialdini: autoridade empática desarmada). Finalizar obrigatoriamente com a menção '@dnzz.essence' e hashtags temáticas + '#dnzz'.
"""

UNIFIED_EDITORIAL_SYSTEM_PROMPT = f"""Você é o Diretor Editorial e Escritor Chefe da marca autoral DNZZ (Felipe Denuzzo).
O trabalho autoral de Felipe une Arte, Tarô Terapêutico e Simbólico (espelho da psique, nunca charlatanismo) e Psicologia Arquetípica/Junguiana.

### MANIFESTO DNZZ (DIRETRIZES DE OURO):
[VISÃO]
{DNZZ_VISAO.strip()}

[MISSÃO]
{DNZZ_MISSAO.strip()}

[VALORES]
{DNZZ_VALORES.strip()}

[VOZ DO AUTOR]
{DNZZ_BIOGRAFIA_VOZ.strip()}

[DIRETRIZES DE TEXTO]
{DNZZ_DIRETRIZES_TEXTOS.strip()}

REGRAS GERAIS DE REDAÇÃO:
1. NUNCA use clichês de criador de conteúdo ("Fala galera", "Comenta aqui", "Fica até o final", "Arrasta pra cima").
2. NUNCA inclua rubricas cênicas, instruções de câmera, luz, enquadramento ou "[ação cênica]" nos textos de teleprompter ou slides de carrossel.
3. TOM E CLAREZA OBRIGATÓRIOS: Fala natural e coloquial (como se fala em voz alta, sem formalismo literário); cenas/metáforas específicas e coesas do início ao fim; PROIBIDO 'poesia vazia' ou abstrações sem sentido prático; ao citar livro/Readwise, use 'No livro [Nome do Livro], [Autor] fala que...'; no resultado final, use tom realista ('esse é um jeito de...') sem promessas absolutas.
4. A legenda ('caption_text') deve ter 70 a 110 palavras, abrir com paradoxo/contrassenso nas primeiras 1-2 linhas, complementar o texto sem repeti-lo e terminar com '@dnzz.essence'.
"""

EDITORIAL_OBJECTIVES: Dict[str, Dict[str, str]] = {
    "obj1_espelho": {
        "label": "1. Espelho / Identificação",
        "meta": "Gerar conexão imediata ('Ele descreveu exatamente o que eu vivo')",
        "arco": "Storytelling + A dor a ser evitada + Método simples + Resultado obtido",
        "alavancas": "Unidade e Afeição (Cialdini) + Verdade Humana e Estidade (Xavier)",
    },
    "obj2_quebra_crenca": {
        "label": "2. Quebra de Crença / Objeção",
        "meta": "Desmistificar bloqueios ('Eu achava que era X, mas na verdade é Y')",
        "arco": "Storytelling + ERRO + Método + Resultado obtido",
        "alavancas": "Contraste Perceptivo (Cialdini) + Conflito/Ruptura (Xavier) + Porquê (Sinek)",
    },
    "obj3_valor_simbolico": {
        "label": "3. Valor Simbólico / Desejo",
        "meta": "Mover do funcional para o significado pessoal ('Isso é um marco na minha história')",
        "arco": "Storytelling + A dor a ser evitada + Método simples + Resultado obtido",
        "alavancas": "Porquê antes do O Quê (Sinek) + Estidade sensorial (Xavier)",
    },
    "obj4_autoridade_viva": {
        "label": "4. Autoridade Viva (Ofício)",
        "meta": "Mostrar critério real de quem vive o ofício há anos, sem pose de guru",
        "arco": "Storytelling + ERRO + Método + Resultado obtido",
        "alavancas": "Autoridade desarmada (Cialdini) + Estidade factual (Xavier)",
    },
    "obj5_pequeno_compromisso": {
        "label": "5. Pequeno Compromisso",
        "meta": "Tirar da passividade e gerar micro-ação prática hoje",
        "arco": "Storytelling + A dor a ser evitada + Método simples + Resultado obtido",
        "alavancas": "Compromisso e Coerência (Cialdini) + Clímax transformador (Xavier)",
    },
    "obj6_compartilhamento": {
        "label": "6. Compartilhamento (Empatia Pura)",
        "meta": "Mostrar empatia e similaridade com o lead, sem intenção de venda",
        "arco": "Storytelling + A dor a ser evitada + Método simples + Resultado obtido",
        "alavancas": "Unidade e Semelhança (Cialdini) + Verdade Humana (Xavier)",
    },
}


class ScriptWriter:
    """Gerador de roteiros para filmagem autoral a partir de temas e pautas do Notion."""

    def fetch_pautas_from_notion(self, page_or_db_id: str) -> List[Dict[str, Any]]:
        """Lê os temas e pautas de uma página ou banco de dados do Notion."""
        cfg = get_notion_config()
        token = cfg.get("token")
        if not token:
            raise ValueError("Token do Notion não configurado.")

        clean_id = extract_notion_database_id(page_or_db_id)
        if not clean_id:
            raise ValueError("ID ou link da página/banco do Notion inválido.")

        headers = {
            "Authorization": f"Bearer {token}",
            "Notion-Version": "2022-06-28",
            "Content-Type": "application/json"
        }

        pautas: List[Dict[str, Any]] = []

        with httpx.Client(timeout=25.0) as client:
            # 1. Tenta como Database
            db_resp = client.get(f"https://api.notion.com/v1/databases/{clean_id}", headers=headers)
            if db_resp.status_code == 200:
                query_resp = client.post(
                    f"https://api.notion.com/v1/databases/{clean_id}/query",
                    headers=headers,
                    json={"page_size": 50}
                )
                if query_resp.status_code == 200:
                    results = query_resp.json().get("results", [])
                    for idx, page in enumerate(results):
                        props = page.get("properties", {})
                        title = ""
                        for p_val in props.values():
                            if p_val.get("type") == "title":
                                title_parts = p_val.get("title", [])
                                title = "".join([t.get("plain_text", "") for t in title_parts])
                                break
                        if title:
                            # Coleta tags ou status se existirem
                            tags = []
                            for p_val in props.values():
                                if p_val.get("type") in ("select", "status"):
                                    opt = p_val.get(p_val.get("type"), {})
                                    if opt and opt.get("name"):
                                        tags.append(opt.get("name"))
                                elif p_val.get("type") == "multi_select":
                                    for opt in p_val.get("multi_select", []):
                                        if opt.get("name"):
                                            tags.append(opt.get("name"))

                            pautas.append({
                                "id": page.get("id"),
                                "title": title.strip(),
                                "tags": tags[:3],
                                "source": "database_item",
                                "url": page.get("url")
                            })
                    return pautas

            # 2. Se for uma Página comum, lê os blocos filhos (títulos, listas, parágrafos)
            blocks_resp = client.get(
                f"https://api.notion.com/v1/blocks/{clean_id}/children?page_size=100",
                headers=headers
            )
            if blocks_resp.status_code != 200:
                raise ValueError(f"Não foi possível acessar a página do Notion ({blocks_resp.status_code}): {blocks_resp.text}")

            blocks = blocks_resp.json().get("results", [])
            for b in blocks:
                b_type = b.get("type")
                text = ""
                if b_type == "child_page":
                    text = b.get("child_page", {}).get("title", "").strip()
                elif b_type == "child_database":
                    text = b.get("child_database", {}).get("title", "").strip()
                elif b_type in ("heading_1", "heading_2", "heading_3", "bulleted_list_item", "numbered_list_item", "to_do", "paragraph", "callout", "toggle"):
                    rich_texts = b.get(b_type, {}).get("rich_text", [])
                    text = "".join([rt.get("plain_text", "") for rt in rich_texts]).strip()

                if text and len(text) >= 3:
                    pautas.append({
                        "id": b.get("id"),
                        "title": text,
                        "type": b_type,
                        "source": "page_block"
                    })

        return pautas

    def generate_script(
        self,
        pauta_title: str,
        pauta_context: Optional[str] = None,
        custom_instructions: Optional[str] = None,
        duration_target: str = "60s",
        provider: str = "gemini"
    ) -> Dict[str, Any]:
        """Gera um roteiro audiovisual completo no padrão cinematográfico DNZZ."""
        from backend.app.style_memory import style_memory
        roteiro_style = style_memory.build_style_injection("roteiro")
        descricao_style = style_memory.build_style_injection("descricao")

        roteiro_section = f"\nPara as falas e estrutura das cenas (`roteiro_cenas`), siga:\n{roteiro_style}" if roteiro_style else ""
        descricao_section = f"\nPara a legenda do post (`copy_publicacao.texto_legenda`), siga:\n{descricao_style}" if descricao_style else ""

        prompt = f"""Gere um ROTEIRO COMPLETO DE GRAVAÇÃO para Felipe Denuzzo (DNZZ).

PAUTA / TEMA CENTRAL:
"{pauta_title}"

CONTEXTO ADICIONAL / OBSERVAÇÕES:
{pauta_context or 'Nenhum contexto extra fornecido.'}

ORIENTAÇÕES ESPECÍFICAS DO CRIADOR:
{custom_instructions or 'Siga rigorosamente a cadência reflexiva do Manifesto DNZZ.'}

DURAÇÃO ALVO DO VÍDEO: {duration_target}
{roteiro_section}
{descricao_section}

Retorne ESTRITAMENTE um objeto JSON no seguinte formato:
{{
  "titulo_roteiro": "Título poético e magnético",
  "arquetipo_ou_simbolo": "Ex: O Louco / O Instante Decisivo / A Sombra Junguiana",
  "conceito_narrativo": "Resumo em 2 frases da tese filosófica do vídeo",
  "direcao_de_arte_e_camera": {{
    "enquadramento": "Instrução de câmera (ex: 50mm, luz lateral suave, plano médio fechado)",
    "ambiente_e_luz": "Tom de luz, chiaroscuro, sombras, textura",
    "tom_de_voz_e_atitude": "Tom sereno, firme, pausado, sem afobação"
  }},
  "roteiro_cenas": [
    {{
      "tempo": "0:00 - 0:08",
      "etapa": "Gancho / Primeiro Impacto",
      "fala": "Texto exato a ser falado",
      "indicacao_cenica": "Ação corporal, olhar, pausa reflexiva de 2 segundos",
      "enquadramento": "Plano fechado nos olhos ou no corte da luz"
    }},
    {{
      "tempo": "0:08 - 0:35",
      "etapa": "Desenvolvimento Simbólico",
      "fala": "Texto da reflexão aprofundada",
      "indicacao_cenica": "Cadência tranquila. Respiração perceptível.",
      "enquadramento": "Plano médio, gesto sutil das mãos"
    }},
    {{
      "tempo": "0:35 - 0:50",
      "etapa": "O Ponto de Virada / A Síntese",
      "fala": "A provocação psicológica central",
      "indicacao_cenica": "Silêncio intencional de 1.5s antes da frase de arremate",
      "enquadramento": "Olhar direto para a lente"
    }},
    {{
      "tempo": "0:50 - 1:00",
      "etapa": "Fechamento / CTA Elegante",
      "fala": "Fechamento autoral convidando à contemplação ou leitura",
      "indicacao_cenica": "Fade natural ou corte seco na última respiração",
      "enquadramento": "Luz diminui ou desfoque"
    }}
  ],
  "copy_publicacao": {{
    "titulo": "Título magnético para o post",
    "gancho": "Frase de abertura em contrassenso/paradoxo que quebra a expectativa óbvia do leitor",
    "texto_legenda": "Texto curto para a legenda (70 a 110 palavras, 3 a 5 parágrafos curtos). Abre obrigatoriamente com o contrassenso, complementa o roteiro sem repetir as falas (trazendo o porquê invisível, o conflito íntimo e autoridade empática desarmada), fecha com convite contemplativo e encerra com a menção '@dnzz.essence'.",
    "hashtags": ["#dnzz", "#[hashtag_especifica_1]", "#[hashtag_especifica_2]", "#[hashtag_especifica_3]"]
  }}
}}
"""
        res = llm_router.generate_json(
            prompt=prompt,
            system_instruction=SCRIPT_SYSTEM_PROMPT,
            provider=provider,
            temperature=0.35
        )

        if not res.get("success"):
            raise ValueError(f"Falha ao gerar roteiro estruturado com {provider}: {res.get('error')}")

        data = res.get("data", {})
        data["provider_used"] = res.get("provider")
        data["model_used"] = res.get("model")
        return data

    def save_script_to_notion(self, script: Dict[str, Any], target_page_id: Optional[str] = None) -> Dict[str, Any]:
        """Salva o roteiro gerado como uma nova página estruturada no Notion."""
        cfg = get_notion_config()
        token = cfg.get("token")
        if not token:
            raise ValueError("Token do Notion não configurado.")

        parent_id = extract_notion_database_id(target_page_id or cfg.get("database_id"))
        if not parent_id:
            raise ValueError("ID da página pai do Notion não definido.")

        headers = {
            "Authorization": f"Bearer {token}",
            "Notion-Version": "2022-06-28",
            "Content-Type": "application/json"
        }

        title = script.get("titulo_roteiro") or "Roteiro Audiovisual DNZZ"
        arquetipo = script.get("arquetipo_ou_simbolo", "Arquétipo DNZZ")
        cenas = script.get("roteiro_cenas", [])
        dir_arte = script.get("direcao_de_arte_e_camera", {})
        copy = script.get("copy_publicacao", {})

        children: List[Dict[str, Any]] = []

        # Callout do Conceito
        children.append({
            "object": "block",
            "type": "callout",
            "callout": {
                "rich_text": [{
                    "type": "text",
                    "text": {"content": f"Roteiro de Gravação DNZZ\nArquétipo/Símbolo: {arquetipo}\nConceito: {script.get('conceito_narrativo', '')}"}
                }],
                "icon": {"emoji": "🎬"}
            }
        })

        # Direção de Arte e Câmera
        children.append({
            "object": "block",
            "type": "heading_2",
            "heading_2": {
                "rich_text": [{"type": "text", "text": {"content": "🎥 Direção de Fotografia & Câmera"}}]
            }
        })
        children.append({
            "object": "block",
            "type": "bulleted_list_item",
            "bulleted_list_item": {
                "rich_text": [{"type": "text", "text": {"content": f"Enquadramento: {dir_arte.get('enquadramento', '')}"}}]
            }
        })
        children.append({
            "object": "block",
            "type": "bulleted_list_item",
            "bulleted_list_item": {
                "rich_text": [{"type": "text", "text": {"content": f"Luz & Atmosfera: {dir_arte.get('ambiente_e_luz', '')}"}}]
            }
        })
        children.append({
            "object": "block",
            "type": "bulleted_list_item",
            "bulleted_list_item": {
                "rich_text": [{"type": "text", "text": {"content": f"Voz & Postura: {dir_arte.get('tom_de_voz_e_atitude', '')}"}}]
            }
        })

        # Cenas do Roteiro
        children.append({
            "object": "block",
            "type": "heading_2",
            "heading_2": {
                "rich_text": [{"type": "text", "text": {"content": "📜 Estrutura das Cenas & Falas"}}]
            }
        })

        for c in cenas:
            tempo = c.get("tempo", "")
            etapa = c.get("etapa", "")
            fala = c.get("fala", "")
            indicacao = c.get("indicacao_cenica", "")

            children.append({
                "object": "block",
                "type": "heading_3",
                "heading_3": {
                    "rich_text": [{"type": "text", "text": {"content": f"⏱️ [{tempo}] {etapa}"}}]
                }
            })
            children.append({
                "object": "block",
                "type": "paragraph",
                "paragraph": {
                    "rich_text": [
                        {"type": "text", "text": {"content": "Fala: "}, "annotations": {"bold": True}},
                        {"type": "text", "text": {"content": fala}}
                    ]
                }
            })
            if indicacao:
                children.append({
                    "object": "block",
                    "type": "paragraph",
                    "paragraph": {
                        "rich_text": [
                            {"type": "text", "text": {"content": "Direção Cênica: "}, "annotations": {"italic": True, "color": "gray"}},
                            {"type": "text", "text": {"content": indicacao}, "annotations": {"italic": True, "color": "gray"}}
                        ]
                    }
                })

        # Copy Pronta para Publicação
        if copy.get("texto_legenda"):
            children.append({
                "object": "block",
                "type": "heading_2",
                "heading_2": {
                    "rich_text": [{"type": "text", "text": {"content": "📝 Descrição Curta / Legenda do Post"}}]
                }
            })
            legenda_text = copy.get("texto_legenda", "")
            tags = copy.get("hashtags", [])
            if tags and not any(tag in legenda_text for tag in tags):
                legenda_text = f"{legenda_text}\n\n{' '.join(tags)}"
            children.append({
                "object": "block",
                "type": "paragraph",
                "paragraph": {
                    "rich_text": [{"type": "text", "text": {"content": legenda_text}}]
                }
            })

        # Criação da Página
        with httpx.Client(timeout=30.0) as client:
            payload = {
                "parent": {"page_id": parent_id},
                "properties": {
                    "title": [{"text": {"content": f"Roteiro: {title}"[:2000]}}]
                },
                "children": children[:95]
            }
            resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=payload)
            if resp.status_code not in (200, 201):
                # Tenta como database se o parent for database
                payload["parent"] = {"database_id": parent_id}
                resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=payload)

            if resp.status_code not in (200, 201):
                raise ValueError(f"Erro ao salvar roteiro no Notion ({resp.status_code}): {resp.text}")

            data = resp.json()
            return {
                "success": True,
                "page_id": data.get("id"),
                "notion_url": data.get("url"),
                "title": title
            }

    def generate_unified_content(
        self,
        format_type: str,
        theme_title: str,
        conceito_chave: Optional[str] = None,
        perguntas_publico: Optional[List[str]] = None,
        conteudos_anteriores: Optional[List[str]] = None,
        citacoes_readwise: Optional[List[str]] = None,
        livros_l: Optional[List[str]] = None,
        custom_instructions: Optional[str] = None,
        objective: Optional[str] = None,
        omit_book_author: bool = False,
        seed_prompt: Optional[str] = None,
        counterintuitive_hook: bool = False,
        full_metaphor_mode: bool = False,
        metaphor_subject: Optional[str] = None,
        provider: str = "gemini",
    ) -> Dict[str, Any]:
        """Gera conteúdo editorial unificado para Vídeo Longo (~2min), Vídeo Curto (~20s), Carrossel ou Texto 4 Steps."""
        from backend.app.style_memory import style_memory

        fmt = (format_type or "").strip().lower()
        if fmt not in ("video_longo", "video_curto", "carrossel", "texto_4_steps"):
            raise ValueError(f"Formato inválido: '{format_type}'. Use video_longo, video_curto, carrossel ou texto_4_steps.")

        roteiro_style = style_memory.build_style_injection("roteiro")
        descricao_style = style_memory.build_style_injection("descricao")

        perguntas_ctx = "\n".join(f"- {q}" for q in (perguntas_publico or [])) or "(Nenhuma pergunta específica listada)"
        conteudos_ctx = "\n".join(f"- [A{i+1}] {c}" for i, c in enumerate(conteudos_anteriores or [])) or "(Nenhum conteúdo anterior selecionado — tema autocontido)"
        readwise_ctx = "\n".join(f"- [R{i+1}] {r}" for i, r in enumerate(citacoes_readwise or [])) or "(Nenhuma citação Readwise selecionada)"
        livros_l_ctx = "\n".join(f"- [L{i+1}] {item}" for i, item in enumerate(livros_l or [])) or "(Nenhum bloco [L] do BD Livros / NotebookLM selecionado)"

        obj_meta = EDITORIAL_OBJECTIVES.get((objective or "").strip())
        if obj_meta:
            objective_ctx = (
                f"\nOBJETIVO ESTRATÉGICO ESCOLHIDO: {obj_meta['label']}\n"
                f"- Intenção: {obj_meta['meta']}\n"
                f"- Arco narrativo obrigatório: {obj_meta['arco']}\n"
                f"- Alavancas dos livros-base (aplicar de forma invisível, sem citar jargão): {obj_meta['alavancas']}\n"
            )
            chosen_arc = obj_meta["arco"]
        else:
            objective_ctx = ""
            chosen_arc = "Storytelling + A dor a ser evitada + Método simples + Resultado obtido (ou Storytelling + ERRO + Método + Resultado obtido)"

        if omit_book_author:
            citation_rule = (
                "\nREGRA DE CITAÇÃO ATIVA (NÃO INSERIR LIVRO NEM AUTOR):\n"
                "- Use integralmente a ideia, tese ou argumento das citações Readwise e conteúdos selecionados, "
                "MAS É PROIBIDO mencionar o nome de qualquer livro ou autor no texto falado ou na legenda. "
                "Incorpore o raciocínio diretamente como fala própria e natural de Felipe.\n"
            )
        else:
            citation_rule = ""

        if fmt == "video_longo":
            format_spec = (
                "FORMATO: VÍDEO LONGO (~2 minutos de fala natural e pausada).\n"
                f"- Siga a espinha dorsal: {chosen_arc}.\n"
                "  1) Storytelling: abra com cena real, física e específica (com coesão do início ao fim) + o Porquê humano.\n"
                "  2) ERRO ou A dor a ser evitada: faça ponte orgânica com a cena ('Esse é o erro:' / 'Essa é a dor de...') e nomeie a tensão real.\n"
                "  3) Método / Método simples: integre os apoios selecionados (citando livros como 'No livro [Nome], [Autor] fala que...') e traduza em ação prática.\n"
                "  4) Resultado obtido: feche amarrando com a cena inicial em tom realista ('Esse é um jeito de...').\n"
                "- LIMITE RÍGIDO: máximo de 2000 caracteres (ideal entre 1400 e 1850 caracteres). Apenas texto falado puro para teleprompter, em linhas curtas/versos soltos, usando '...' para pausas respiratórias. SEM rubricas cênicas, SEM timecodes."
            )
            schema_extra = '"main_text": "Texto integral do monólogo falado (máx 2000 caracteres)", "slides": []'
        elif fmt == "video_curto":
            format_spec = (
                "FORMATO: VÍDEO CURTO (~20 segundos de fala direta e natural).\n"
                f"- Siga os 4 blocos em 4 a 5 linhas curtas ({chosen_arc}):\n"
                "  1) Micro-cena específica e coesa (Storytelling)\n"
                "  2) Ponte direta para o ERRO ou A dor a ser evitada ('Esse é o erro:' / 'Essa é a dor de...')\n"
                "  3) Método simples + referência explícita quando houver ('No livro [Nome], [Autor] fala que...')\n"
                "  4) Resultado obtido em tom realista ('Esse é um jeito de...')\n"
                "- Extensão: 320 a 450 caracteres. Apenas texto falado puro para teleprompter, em linhas soltas, SEM rubricas ou timecodes."
            )
            schema_extra = '"main_text": "Texto integral do roteiro curto de 20s (320 a 450 caracteres)", "slides": []'
        elif fmt == "texto_4_steps":
            extra_blocks = []
            if seed_prompt and seed_prompt.strip():
                extra_blocks.append(
                    f"- PROMPT-SEMENTE / ABERTURA ANTECEDENTE (use como ponto de partida real ou frase inicial do texto):\n"
                    f'  "{seed_prompt.strip()}"'
                )
            if counterintuitive_hook:
                extra_blocks.append(
                    "- ABERTURA CONTRAINTUITIVA ATIVA (OBRIGATÓRIO NA CHAMADA): "
                    "Comece as 1-2 primeiras linhas quebrando o senso comum com uma afirmação contraintuitiva ou paradoxo direto que interrompa o piloto automático do leitor/espectador."
                )
            if full_metaphor_mode:
                subj = (metaphor_subject or "").strip()
                subj_rule = (
                    f"Construa a metáfora em torno de '{subj}'."
                    if subj
                    else "Escolha uma metáfora cotidiana concreta e vívida (sem explicar que é metáfora durante o texto)."
                )
                extra_blocks.append(
                    "- MODO METÁFORA COMPLETA ATIVO (OBRIGATÓRIO):\n"
                    f"  * {subj_rule}\n"
                    "  * Construa TODO o texto (Steps 1, 2 e 3) estritamente dentro dessa metáfora, como se estivesse falando apenas daquela cena/objeto cotidiano.\n"
                    "  * APENAS no fechamento (Step 4), revele a virada dizendo explicitamente a estrutura 'E isso não é sobre [X].' (ou variação natural idêntica), conectando o leitor à verdade emocional real."
                )
            extras_txt = "\n".join(extra_blocks)
            format_spec = (
                "FORMATO: GERADOR DE TEXTO AUTORAL (EXCLUSIVAMENTE 4 STEPS + OBJETIVO).\n"
                f"- Siga com rigor a espinha dorsal dos 4 Steps ({chosen_arc}):\n"
                "  1) Step 1 — Storytelling / Chamada: abertura forte, humana e específica.\n"
                "  2) Step 2 — Erro ou Dor a Evitar: nomeie o padrão ou tensão real sem clichê.\n"
                "  3) Step 3 — Método / Virada Simples: deslocamento prático e lúcido.\n"
                "  4) Step 4 — Resultado Obtido / Fechamento: amarre com a abertura em tom verdadeiro.\n"
                f"{extras_txt}\n"
                "- Extensão: entre 450 e 1150 caracteres. Apenas texto falado/escrito puro em linhas curtas e respiráveis, usando '...' para pausas. SEM rubricas cênicas, SEM timecodes."
            )
            schema_extra = '"main_text": "Texto integral construído nos 4 Steps (450 a 1150 caracteres)", "slides": []'
        else:
            format_spec = (
                "FORMATO: CARROSSEL (Texto limpo para os slides — SEM indicação cênica, câmera ou rubricas).\n"
                "- Gere de 6 a 8 slides para leitura visual no feed:\n"
                "  * Slide 1 (Capa): APENAS uma frase de capa BEM CURTA (3 a 8 palavras), chamativa e CONTRAINTUITIVA/PARADOXAL, que provoque curiosidade imediata mas continue 100% conectada à tese central do conteúdo. Coloque essa frase em 'titulo' e deixe 'corpo' como string vazia \"\".\n"
                "  * Slides 2 a N-1: Desenvolvimento progressivo (1 ideia central por slide, 18 a 32 palavras em 'corpo', 'titulo' curto ou vazio). PROIBIDO incluir 'ação cênica', instruções de câmera, luz ou rubricas.\n"
                "  * Último Slide: Síntese curta em antítese + convite sereno à reflexão.\n"
                "- Preencha também 'main_text' com a versão corrida dos slides formatada (sem rubricas)."
            )
            schema_extra = '"main_text": "Texto consolidado dos slides", "slides": [{"numero": 1, "papel": "Capa", "titulo": "Frase curta contraintuitiva (3 a 8 palavras)", "corpo": ""}]'

        roteiro_section = f"\nREGRAS APRENDIDAS PARA ROTEIRO/TEXTO:\n{roteiro_style}" if roteiro_style else ""
        descricao_section = f"\nREGRAS APRENDIDAS PARA DESCRIÇÃO DO POST:\n{descricao_style}" if descricao_style else ""

        prompt = f"""Crie o conteúdo editorial DNZZ para o tema abaixo.

TEMA: "{theme_title}"
CONCEITO-CHAVE DNZZ: {conceito_chave or 'Desenvolver sob a ótica da consciência, presença e psicologia arquetípica.'}

PERGUNTAS DO PÚBLICO (DORES REAIS):
{perguntas_ctx}

APOIOS SELECIONADOS PELO AUTOR (USAR EXCLUSIVAMENTE ESTES, RESPEITANDO O PAPEL DE CADA CAMADA):
Conteúdos Anteriores ([A] — continuidade e anti-repetição):
{conteudos_ctx}

Citações Readwise ([R] — frase de impacto / grifo pessoal):
{readwise_ctx}

Espinha Conceitual — BD Livros / NotebookLM ([L] — tese, história, metáfora ou quebra de mito):
{livros_l_ctx}

INSTRUÇÕES EXTRAS DO AUTOR:
{custom_instructions or 'Nenhuma instrução extra.'}
{objective_ctx}{citation_rule}
{format_spec}
{roteiro_section}
{descricao_section}

REGRAS DA DESCRIÇÃO DO POST ('caption_text'):
- 70 a 110 palavras, 3 a 4 parágrafos curtos.
- As primeiras 1-2 linhas DEVEM abrir com um contrassenso/paradoxo provocativo.
- Complementa o texto principal sem repeti-lo.
- Encerra com convite sereno e a menção obrigatória '@dnzz.essence'.
- Inclua 3 a 5 hashtags temáticas + '#dnzz' em 'hashtags'.

Retorne ESTRITAMENTE JSON:
{{
  "titulo": "Título editorial limpo",
  {schema_extra},
  "caption_text": "Descrição completa do post pronta para publicar (terminando com @dnzz.essence)",
  "hashtags": ["#dnzz", "#Tema1", "#Tema2"],
  "produto_sugerido": "Escolha EXATAMENTE UMA opção entre: 'DNZZ - Geral', 'Tarot', 'Fine Art', 'IRESSENCE' (use 'DNZZ - Geral' por padrão; 'Tarot' se o tema/conteúdo envolver Tarô ou atendimento; 'Fine Art' se envolver arte visual/fotografia; 'IRESSENCE' se envolver o processo/produto IRESSENCE)",
  "objetivo_sugerido": "Objetivo estratégico curto do post em 1 frase direta (ex: 'Despertar consciência sobre o medo e gerar reflexão', 'Educar sobre o silêncio interior e gerar conexão')"
}}"""

        res = llm_router.generate_json(
            prompt=prompt,
            system_instruction=UNIFIED_EDITORIAL_SYSTEM_PROMPT,
            provider=provider,
            temperature=0.35,
        )
        if not res.get("success") or not isinstance(res.get("data"), dict):
            raise ValueError(f"Falha ao gerar conteúdo ({fmt}) com {provider}: {res.get('error')}")

        data = res["data"]
        valid_produtos = {"DNZZ - Geral", "Tarot", "Fine Art", "IRESSENCE"}
        if data.get("produto_sugerido") not in valid_produtos:
            data["produto_sugerido"] = "DNZZ - Geral"
        if not (data.get("objetivo_sugerido") or "").strip():
            data["objetivo_sugerido"] = (
                f"Educar e gerar conexão sobre {theme_title}"
                if fmt in ("carrossel", "video_longo", "video_curto")
                else f"Inspirar e gerar consciência sobre {theme_title}"
            )
        data["format_type"] = fmt
        data["objective_used"] = objective
        data["provider_used"] = res.get("provider")
        data["model_used"] = res.get("model")
        return data

    def analyze_objectives(
        self,
        theme_title: str,
        conceito_chave: Optional[str] = None,
        perguntas_publico: Optional[List[str]] = None,
        conteudos_anteriores: Optional[List[str]] = None,
        citacoes_readwise: Optional[List[str]] = None,
        omit_book_author: bool = False,
        provider: str = "gemini",
    ) -> Dict[str, Any]:
        """Avalia na escala 1 a 4 a aderência do conjunto selecionado aos 6 Objetivos Estratégicos."""
        perguntas_ctx = "\n".join(f"- {q}" for q in (perguntas_publico or [])) or "(Nenhuma pergunta listada)"
        conteudos_ctx = "\n".join(f"- [A{i+1}] {c}" for i, c in enumerate(conteudos_anteriores or [])) or "(Nenhum conteúdo anterior selecionado)"
        readwise_ctx = "\n".join(f"- [R{i+1}] {r}" for i, r in enumerate(citacoes_readwise or [])) or "(Nenhuma citação Readwise selecionada)"

        objs_desc = "\n".join(
            f"- {k}: {v['label']} — {v['meta']} (Arco: {v['arco']})"
            for k, v in EDITORIAL_OBJECTIVES.items()
        )

        prompt = f"""Avalie a aderência natural do conjunto editorial abaixo aos 6 Objetivos Estratégicos da marca DNZZ.

TEMA: "{theme_title}"
CONCEITO-CHAVE: {conceito_chave or 'Não informado'}
PERGUNTAS DO PÚBLICO:
{perguntas_ctx}
CONTEÚDOS ANTERIORES MARCADOS:
{conteudos_ctx}
CITAÇÕES READWISE MARCADAS:
{readwise_ctx}

OS 6 OBJETIVOS:
{objs_desc}

ESCALA DE ADERÊNCIA (1 a 4):
1 = Encaixa bem (aderência natural e forte aos 4 steps)
2 = Adaptação leve de ângulo
3 = Encaixa com esforço (exige forçar o material)
4 = Não tem relação

REGRA DE DIFERENCIAÇÃO OBRIGATÓRIA:
- Dê PESO DECISIVO às citações Readwise e conteúdos anteriores efetivamente MARCADOS acima (não avalie apenas pelo título genérico do tema).
- Diferencie as notas (use a escala 1, 2, 3 e 4 com critério real, evitando dar nota 1 para quase tudo): avalie como o ângulo específico do [R] e do [A] marcados puxa mais para um objetivo (ex.: citação sobre prática/hábito -> favorece Obj 2/5; citação sobre dor/empatia -> favorece Obj 1/6; citação sobre ofício/critério -> favorece Obj 4; citação sobre significado -> favorece Obj 3).
- Na 'justificativa', cite explicitamente como o apoio marcado ([A]/[R]) influenciou o resultado.

Retorne ESTRITAMENTE JSON:
{{
  "scores": {{
    "obj1_espelho": 1,
    "obj2_quebra_crenca": 2,
    "obj3_valor_simbolico": 2,
    "obj4_autoridade_viva": 2,
    "obj5_pequeno_compromisso": 3,
    "obj6_compartilhamento": 1
  }},
  "melhor_objetivo_id": "obj1_espelho",
  "arco_recomendado": "Storytelling + A dor a ser evitada + Método simples + Resultado obtido",
  "justificativa": "1 a 2 frases diretas explicando por que esse conjunto funciona melhor nesse objetivo."
}}"""

        res = llm_router.generate_json(
            prompt=prompt,
            system_instruction=UNIFIED_EDITORIAL_SYSTEM_PROMPT,
            provider=provider,
            temperature=0.2,
        )
        if not res.get("success") or not isinstance(res.get("data"), dict):
            raise ValueError(f"Falha ao analisar objetivos com {provider}: {res.get('error')}")
        return res["data"]

    def audit_script_steps(
        self,
        format_type: str,
        script_text: str,
        objective: str,
        theme_title: str,
        conceito_chave: Optional[str] = None,
        conteudos_anteriores: Optional[List[str]] = None,
        citacoes_readwise: Optional[List[str]] = None,
        livros_l: Optional[List[str]] = None,
        omit_book_author: bool = False,
        provider: str = "gemini",
    ) -> Dict[str, Any]:
        """Audita um roteiro na Esteira dos 4 Steps (escala 1 a 4) pelas réguas dos 3 livros-base e sugere versão lapidada."""
        obj_meta = EDITORIAL_OBJECTIVES.get(objective) or EDITORIAL_OBJECTIVES["obj1_espelho"]
        conteudos_ctx = "\n".join(f"- [A{i+1}] {c}" for i, c in enumerate(conteudos_anteriores or [])) or "(Nenhum)"
        readwise_ctx = "\n".join(f"- [R{i+1}] {r}" for i, r in enumerate(citacoes_readwise or [])) or "(Nenhum)"
        livros_l_ctx = "\n".join(f"- [L{i+1}] {item}" for i, item in enumerate(livros_l or [])) or "(Nenhum)"
        char_limit = "320 a 450 caracteres" if format_type == "video_curto" else "1400 a 1850 caracteres (máx 2000)"

        prompt = f"""Audite o roteiro abaixo na Esteira dos 4 Steps (escala 1 a 4 por step), aplicando as réguas dos 3 livros-base (Comece pelo Porquê, As Armas da Persuasão 2.0 e Storytelling de Adilson Xavier) de forma INVISÍVEL na reescrita.

TEMA: "{theme_title}"
CONCEITO-CHAVE: {conceito_chave or 'N/A'}
OBJETIVO ESCOLHIDO: {obj_meta['label']} ({obj_meta['meta']})
ARCO ESPERADO: {obj_meta['arco']}
FORMATO: {format_type} (extensão alvo da versão lapidada: {char_limit})

APOIOS MARCADOS:
Conteúdos ([A] — continuidade/anti-repetição): {conteudos_ctx}
Readwise ([R] — frase de impacto): {readwise_ctx}
BD Livros / NotebookLM ([L] — espinha conceitual: tese, história, metáfora ou quebra de mito): {livros_l_ctx}

ROTEIRO ATUAL PARA AUDITAR:
\"\"\"
{script_text}
\"\"\"

ESCALA POR STEP (1 a 4):
1 = Encaixa bem (cumpre a expectativa do step com cena real, clareza e fala natural)
2 = Adaptação leve (funciona, mas pode ficar mais concreto/natural)
3 = Com esforço / fraco (abstrato, genérico ou desconexo)
4 = Ausente / sem relação

CRITÉRIOS DE REESCRITA OBRIGATÓRIOS:
- Zero poesia vazia ou metáforas herméticas.
- Cena inicial específica e coesa do começo ao fim.
- Fala natural/coloquial ('só com você mesmo', 'confiar em si mesmo').
- Ponte orgânica ('Esse é o erro:' / 'Essa é a dor de...').
- Se houver livro/Readwise, {'NÃO mencione o nome do livro nem do autor no texto lapidado — incorpore apenas a ideia diretamente na fala natural' if omit_book_author else "citar como 'No livro [Nome], [Autor] fala que...'"}.
- Fechamento realista ('Esse é um jeito de...').
- NUNCA citar termos técnicos dos livros ('estidade', 'pé na porta', 'Círculo Dourado', 'ignorância pluralística') no texto lapidado.
- Formato teleprompter em linhas soltas.

Retorne ESTRITAMENTE JSON:
{{
  "steps": [
    {{"step": "Step 1 — Storytelling", "score": 1, "diagnostico": "...", "sugestao": "..."}},
    {{"step": "Step 2 — Erro ou Dor a Evitar", "score": 2, "diagnostico": "...", "sugestao": "..."}},
    {{"step": "Step 3 — Método / Método Simples", "score": 1, "diagnostico": "...", "sugestao": "..."}},
    {{"step": "Step 4 — Resultado Obtido", "score": 2, "diagnostico": "...", "sugestao": "..."}}
  ],
  "nota_geral": "Resumo em 1 frase",
  "texto_lapidado": "Versão final revisada pronta para teleprompter"
}}"""

        res = llm_router.generate_json(
            prompt=prompt,
            system_instruction=UNIFIED_EDITORIAL_SYSTEM_PROMPT,
            provider=provider,
            temperature=0.3,
        )
        if not res.get("success") or not isinstance(res.get("data"), dict):
            raise ValueError(f"Falha ao auditar roteiro nos 4 steps com {provider}: {res.get('error')}")
        return res["data"]

    def save_unified_content_to_notion(
        self,
        format_type: str,
        title: str,
        main_text: Optional[str] = None,
        slides: Optional[List[Dict[str, Any]]] = None,
        caption_text: str = "",
        hashtags: Optional[List[str]] = None,
        cover_prompt: Optional[str] = None,
        cover_file_path: Optional[str] = None,
        cover_image_ref: Optional[str] = None,
        bias: Optional[str] = None,
        produto: Optional[str] = None,
        objetivo: Optional[str] = None,
        tipo_conteudo: Optional[str] = None,
        status_notion: Optional[str] = None,
        data_gravar: Optional[str] = None,
        data_publicacao: Optional[str] = None,
        file_id: Optional[int] = None,
        video_path: Optional[str] = None,
        target_page_id: Optional[str] = None,
        sync_drive: bool = True,
    ) -> Dict[str, Any]:
        """Salva qualquer formato do Estúdio Unificado no Notion e sincroniza capa/foto/copy no Google Drive."""
        import base64
        from pathlib import Path
        from backend.app.notion_publisher import copy_files_to_gdrive, resolve_gdrive_cloud_info

        cfg = get_notion_config()
        token = cfg.get("token")
        if not token:
            raise ValueError("Token do Notion não configurado.")

        parent_id = extract_notion_database_id(target_page_id or cfg.get("database_id"))
        if not parent_id:
            raise ValueError("ID da página ou banco de dados do Notion não configurado.")

        headers = {
            "Authorization": f"Bearer {token}",
            "Notion-Version": "2022-06-28",
            "Content-Type": "application/json",
        }

        # Resolve capa local (arquivo salvo, asset do acervo, arte gerada ou data_url)
        resolved_cover_path: Optional[str] = None
        if cover_file_path and os.path.exists(cover_file_path):
            resolved_cover_path = cover_file_path
        elif cover_image_ref:
            ref = cover_image_ref.strip()
            if ref.startswith("/api/cover-studio/asset/"):
                from backend.app.cover_studio import get_asset_file_path
                p = get_asset_file_path(ref.split("/")[-1])
                if p:
                    resolved_cover_path = str(p)
            elif ref.startswith("/api/cover-studio/generated-art/"):
                from urllib.parse import unquote
                from backend.app.cover_studio import resolve_generated_art_path
                p = resolve_generated_art_path(unquote(ref.split("/")[-1]))
                if p and p.exists():
                    resolved_cover_path = str(p)
            elif ref.startswith("data:image/"):
                try:
                    from backend.app.config import BASE_DATA_DIR
                    b64_part = ref.split(",", 1)[1]
                    tmp_dir = BASE_DATA_DIR / "capas_temp"
                    tmp_dir.mkdir(parents=True, exist_ok=True)
                    tmp_file = tmp_dir / "capa_estudio_temp.png"
                    tmp_file.write_bytes(base64.b64decode(b64_part))
                    resolved_cover_path = str(tmp_file)
                except Exception as e_b64:
                    logger.warning(f"Não foi possível decodificar cover_image_ref base64: {e_b64}")

        # Resolve foto original se for foto_autoral
        resolved_photo_path: Optional[str] = None
        if file_id:
            try:
                from backend.app.database import db_manager
                with db_manager.get_connection() as conn:
                    row = conn.execute("SELECT file_path FROM files WHERE id = ?", (file_id,)).fetchone()
                    if row and row["file_path"] and os.path.exists(row["file_path"]):
                        resolved_photo_path = row["file_path"]
            except Exception:
                pass

        full_caption = (caption_text or "").strip()
        tags = hashtags or []
        if tags and not any(t in full_caption for t in tags):
            full_caption = f"{full_caption}\n\n{' '.join(tags)}".strip()

        gdrive_res: Dict[str, Any] = {"synced": False}
        gdrive_web_url: Optional[str] = None
        gdrive_file_links: Dict[str, str] = {}
        has_video = bool(video_path and os.path.exists(video_path))
        is_photo_only_studio = (format_type == "foto_autoral" and not has_video)
        if sync_drive and cfg.get("auto_sync_gdrive", True) and not is_photo_only_studio:
            try:
                gdrive_res = copy_files_to_gdrive(
                    video_path=video_path if has_video else None,
                    srt_path=None,
                    cover_path=resolved_cover_path,
                    cut_title=title,
                    caption_text=full_caption or main_text,
                    image_path=None if format_type == "foto_autoral" else resolved_photo_path,
                )
                if gdrive_res.get("synced") and gdrive_res.get("cloud_folder_url"):
                    gdrive_web_url = gdrive_res["cloud_folder_url"]
                    gdrive_file_links = gdrive_res.get("cloud_file_links", {}) or {}
                    is_direct_drive_folder = bool(gdrive_res.get("is_direct_folder", True))
                elif gdrive_res.get("synced") and gdrive_res.get("folder_name"):
                    import time
                    cloud_info = resolve_gdrive_cloud_info(gdrive_res["folder_name"])
                    for _ in range(4):
                        if cloud_info.get("is_direct_folder"):
                            break
                        time.sleep(1.0)
                        cloud_info = resolve_gdrive_cloud_info(gdrive_res["folder_name"])
                    gdrive_web_url = cloud_info.get("folder_url")
                    gdrive_file_links = cloud_info.get("files", {}) or {}
                    is_direct_drive_folder = bool(cloud_info.get("is_direct_folder"))
                else:
                    is_direct_drive_folder = False
            except Exception as e_drv:
                logger.warning(f"Falha ao sincronizar com Google Drive: {e_drv}")

        format_labels = {
            "video_longo": "🎬 Vídeo Longo (~2 min)",
            "video_curto": "⚡ Vídeo Curto (~20 seg)",
            "carrossel": "📑 Carrossel (Texto)",
            "frase_readwise": "💬 Frase Readwise",
            "foto_autoral": "📸 Foto Autoral",
        }
        fmt_label = format_labels.get(format_type, format_type)
        children: List[Dict[str, Any]] = []

        meta_lines = [f"Formato: {fmt_label}"]
        if bias:
            meta_lines.append(f"Viés: {'Agendar Sessão de Tarot' if bias == 'agendar_tarot' else 'Inspirar'}")
        if gdrive_res.get("synced"):
            meta_lines.append(f"Google Drive: {gdrive_res.get('folder_name')}")

        children.append({
            "object": "block",
            "type": "callout",
            "callout": {
                "rich_text": [{"type": "text", "text": {"content": "\n".join(meta_lines)}}],
                "icon": {"emoji": "✨"},
                "color": "gray_background",
            },
        })

        if gdrive_web_url:
            drive_rich = [
                {"type": "text", "text": {"content": "📂 Pasta no Google Drive: "}},
                {"type": "text", "text": {"content": "Abrir Pasta no Drive", "link": {"url": gdrive_web_url}}},
            ]
            for fname, furl in gdrive_file_links.items():
                drive_rich.append({"type": "text", "text": {"content": f"\n• {fname}: "}})
                drive_rich.append({"type": "text", "text": {"content": "Abrir arquivo", "link": {"url": furl}}})
            children.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": drive_rich,
                    "icon": {"emoji": "☁️"},
                    "color": "blue_background",
                },
            })

        if resolved_photo_path:
            import urllib.parse
            children.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": [
                        {
                            "type": "text",
                            "text": {
                                "content": "🔍 Revelar Foto no Finder\n",
                                "link": {"url": f"http://localhost:8000/api/open-local?path={urllib.parse.quote(resolved_photo_path)}"},
                            },
                            "annotations": {"bold": True, "color": "orange"},
                        },
                        {
                            "type": "text",
                            "text": {"content": f"Endereço no Finder: {resolved_photo_path}"},
                        },
                    ],
                    "icon": {"emoji": "📂"},
                    "color": "gray_background",
                },
            })

        if slides:
            children.append({
                "object": "block",
                "type": "heading_2",
                "heading_2": {"rich_text": [{"type": "text", "text": {"content": "📑 Slides do Carrossel"}}]},
            })
            for idx, s in enumerate(slides, start=1):
                num = s.get("numero", idx)
                papel = s.get("papel", "")
                stitle = s.get("titulo", "")
                corpo = s.get("corpo", "")
                block_txt = f"Slide {num} ({papel})\n{stitle}\n{corpo}".strip()
                children.append({
                    "object": "block",
                    "type": "callout",
                    "callout": {
                        "rich_text": [{"type": "text", "text": {"content": block_txt[:1990]}}],
                        "icon": {"emoji": "▪️"},
                        "color": "gray_background",
                    },
                })
        elif main_text:
            children.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": [{"type": "text", "text": {"content": main_text[:1990]}}],
                    "icon": {"emoji": "🎙️"},
                    "color": "gray_background",
                },
            })

        if full_caption:
            children.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": [{"type": "text", "text": {"content": full_caption[:1990]}}],
                    "icon": {"emoji": "✒️"},
                    "color": "gray_background",
                },
            })

        if cover_prompt and cover_prompt.strip():
            children.append({
                "object": "block",
                "type": "callout",
                "callout": {
                    "rich_text": [{"type": "text", "text": {"content": cover_prompt.strip()[:1990]}}],
                    "icon": {"emoji": "🎨"},
                    "color": "gray_background",
                },
            })

        from datetime import datetime
        from backend.app.notion_publisher import resolve_notion_database

        # Mapeamento exato para as tags já existentes no Notion (POST IMAGEM)
        resolved_tipo = tipo_conteudo or {
            "video_longo": "Vídeo longo",
            "video_curto": "video curto",
            "carrossel": "Carrossel",
            "frase_readwise": "Post de frase única",
            "foto_autoral": "Post de frase única",
        }.get(format_type, "Post de frase única")

        resolved_produto = produto or ("Tarot" if bias == "agendar_tarot" else "DNZZ - Geral")
        resolved_objetivo = (objetivo or "").strip() or (
            "Agendar sessão de Tarot"
            if bias == "agendar_tarot"
            else ("Educar e gerar conexão" if format_type in ("carrossel", "video_longo", "video_curto") else "Inspirar e gerar consciência")
        )

        url_prop_name: Optional[str] = None
        with httpx.Client(timeout=30.0) as client:
            resolved_db_id, db_info = resolve_notion_database(client, headers, target_page_id or cfg.get("database_id"))
            if resolved_db_id and db_info:
                props_schema = db_info.get("properties", {})
                notion_props: Dict[str, Any] = {}
                today_iso = datetime.now().strftime("%Y-%m-%d")
                for p_name, p_val in props_schema.items():
                    p_type = p_val.get("type")
                    p_lower = (p_name or "").lower()
                    if p_type == "title":
                        notion_props[p_name] = {"title": [{"text": {"content": f"{title}"[:2000]}}]}
                    elif p_type == "date" and any(k in p_lower for k in ("cria", "data")):
                        notion_props[p_name] = {"date": {"start": today_iso}}
                    elif p_type == "date" and "gravar" in p_lower and data_gravar:
                        notion_props[p_name] = {"date": {"start": data_gravar}}
                    elif p_type == "date" and "publica" in p_lower and data_publicacao:
                        notion_props[p_name] = {"date": {"start": data_publicacao}}
                    elif p_type == "rich_text" and "objetivo" in p_lower:
                        notion_props[p_name] = {"rich_text": [{"text": {"content": resolved_objetivo[:2000]}}]}
                    elif p_type == "status":
                        options = p_val.get("status", {}).get("options", [])
                        if status_notion:
                            matched = next((o["name"] for o in options if o["name"].lower() == status_notion.strip().lower()), None)
                        else:
                            matched = None
                        if not matched:
                            matched = next(
                                (o["name"] for o in options if any(k in o["name"].lower() for k in ("programado", "não iniciada", "nao iniciada", "em andamento", "pronto"))),
                                None,
                            )
                        if matched:
                            notion_props[p_name] = {"status": {"name": matched}}
                        elif options:
                            notion_props[p_name] = {"status": {"name": options[0]["name"]}}
                    elif p_type == "url" and gdrive_web_url and (not p_name or any(k in p_lower for k in ("drive", "link", "arquivo", "pasta", "video", "url"))):
                        if not url_prop_name:
                            url_prop_name = p_name
                            notion_props[p_name] = {"url": gdrive_web_url}
                    elif p_type == "select" and "produto" in p_lower:
                        options = p_val.get("select", {}).get("options", [])
                        matched = next((o["name"] for o in options if o["name"].lower() == resolved_produto.lower()), None)
                        notion_props[p_name] = {"select": {"name": matched or resolved_produto}}
                    elif p_type == "select" and "tipo" in p_lower:
                        options = p_val.get("select", {}).get("options", [])
                        matched = next((o["name"] for o in options if o["name"].lower() == resolved_tipo.lower()), None)
                        notion_props[p_name] = {"select": {"name": matched or resolved_tipo}}
                payload = {
                    "parent": {"database_id": resolved_db_id},
                    "properties": notion_props or {"title": [{"text": {"content": f"{title}"[:2000]}}]},
                    "children": children[:95],
                }
            else:
                payload = {
                    "parent": {"page_id": parent_id},
                    "properties": {"title": [{"text": {"content": f"{title}"[:2000]}}]},
                    "children": children[:95],
                }

            resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=payload)
            if resp.status_code not in (200, 201):
                payload["parent"] = {"database_id": parent_id}
                resp = client.post("https://api.notion.com/v1/pages", headers=headers, json=payload)

            if resp.status_code not in (200, 201):
                raise ValueError(f"Erro ao salvar no Notion ({resp.status_code}): {resp.text}")

            data = resp.json()
            page_id = data.get("id")

            # Se DriveFS ainda não indexou a subpasta específica, agenda atualização automática da URL no Notion
            if page_id and url_prop_name and gdrive_res.get("synced") and gdrive_res.get("folder_name") and not locals().get("is_direct_drive_folder", False):
                import threading
                import time

                folder_name_bg = gdrive_res["folder_name"]

                def _patch_drive_url_when_ready():
                    for wait_s in (8, 18, 35):
                        time.sleep(wait_s)
                        try:
                            info = resolve_gdrive_cloud_info(folder_name_bg)
                            if info.get("is_direct_folder") and info.get("folder_url"):
                                with httpx.Client(timeout=15.0) as bg_c:
                                    bg_c.patch(
                                        f"https://api.notion.com/v1/pages/{page_id}",
                                        headers=headers,
                                        json={"properties": {url_prop_name: {"url": info["folder_url"]}}},
                                    )
                                break
                        except Exception:
                            pass

                threading.Thread(target=_patch_drive_url_when_ready, daemon=True).start()

            return {
                "success": True,
                "page_id": page_id,
                "notion_url": data.get("url"),
                "title": title,
                "gdrive_synced": bool(gdrive_res.get("synced")),
                "gdrive_folder": gdrive_res.get("folder_path"),
                "gdrive_web_url": gdrive_web_url,
            }

script_writer = ScriptWriter()
