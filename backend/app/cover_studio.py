import os
import logging
from pathlib import Path
from typing import Dict, Any, Optional, List
from backend.app.config import BASE_DATA_DIR
from backend.app.llm_router import llm_router

logger = logging.getLogger("acervo.cover_studio")

_REPO_ROOT = Path(__file__).resolve().parents[2]
DNZZ_ROOT = Path(
    os.environ.get("ACERVO_COVER_ASSETS_DIR", str(_REPO_ROOT / "examples" / "cover_assets"))
)
MATERIAL_DIR = DNZZ_ROOT / "MATERIAL"
IA_MATERIAL_DIR = MATERIAL_DIR / "IA"

ASSET_MAP = {
    "tarot_master": MATERIAL_DIR / "Cartas de tarot" / "a lua.png",
    "tarot_objetos": MATERIAL_DIR / "Cartas de tarot" / "rainha de espadas.png",
    "tarot_levitacao": MATERIAL_DIR / "Cartas de tarot" / "20260129_0743_image.png",
    "tarot_atmosferico": MATERIAL_DIR / "Cartas de tarot" / "uomoblu_A_figure_made_of_light_surrounded_by_prismatic_beams_of_c17e1edc-d56f-495d-b168-f7702d84491c.png",
    "flare_equilibrado": MATERIAL_DIR / "Fundo prisma" / "20251103_1317_Reflexos Prismáticos Minimalistas_simple_compose_01k9584q0gf4n94ebgazzey83p.png",
    "flare_low_key": MATERIAL_DIR / "Fundo prisma" / "mov1.png",
    "flare_warm_paper": MATERIAL_DIR / "Fundo prisma" / "20251104_1320_Reflexos Prismáticos Poéticos_simple_compose_01k97tn8ytf4ntd0j6j2820v47.png",
    "logo_chromatic": DNZZ_ROOT / "LOGO" / "Logo-DNZZ-COR-FUNDO-PRETO.png",
    "logo_white": DNZZ_ROOT / "LOGO" / "Logo-DNZZ-PB-FUNDO-PRETO.png",
    "prism_overlay": MATERIAL_DIR / "Fundo prisma" / "mov2.png",
    "carousel_outro": BASE_DATA_DIR / "assets" / "carousel_outro_dnzz.jpg",
}

COVER_STUDIO_CATALOG: Dict[str, Any] = {
    "groups": [
        {
            "id": "tarot_silhouettes",
            "name": "🔮 Silhueta Atmosférica",
            "description": "Construtor modular baseado na estética atmosférica 9:16: silhueta em levitação com contra-luz centralizada, flares prismáticos, contraste cinematográfico e vazamento de luz (nunca preto chapado).",
            "negative_prompt": "text, words, typography, tarot card border, banner, numbers, logos, symbols, flat lighting, daylight, busy background, bright background, pure pitch-black void, oversaturated skin, cartoon, 3d render",
            "asset_key": "tarot_atmosferico",
            "builder": {
                "genders": [
                    {"id": "feminino", "label": "Feminino", "clause": "silhouette of a woman with a short bob haircut"},
                    {"id": "masculino", "label": "Masculino", "clause": "silhouette of a man with short, textured hair"},
                    {"id": "androgeno", "label": "Andrógino", "clause": "silhouette of an androgynous figure with a refined, short sculpted haircut"},
                ],
                "outfits": [
                    {"id": "vestido_translucido", "label": "Vestido translúcido", "clause": "wearing a flowing, sheer translucent midi dress that catches the backlighting"},
                    {"id": "vestido_translucido_longo", "label": "Vestido translúcido longo", "clause": "wearing a floor-length, flowing sheer translucent gown that trails gracefully in the air"},
                    {"id": "vestido_translucido_jovem", "label": "Vestido translúcido jovem", "clause": "wearing a light, youthful, breezy sheer translucent dress with delicate movement"},
                    {"id": "nua", "label": "Nua (artístico)", "clause": "an artistic, tasteful nude silhouette partially veiled by dense luminous mist and dramatic rim lighting"},
                    {"id": "blazer_tradicional", "label": "Blazer tradicional cheio de regras", "clause": "wearing a structured, formal tailored blazer and crisp classic trousers with rigid, traditional lines"},
                    {"id": "blazer_casual_jovem", "label": "Blazer casual jovem", "clause": "wearing a relaxed, modern casual blazer with rolled sleeves and effortless youthful draping"},
                    {"id": "blazer_serio", "label": "Blazer sério", "clause": "wearing an austere, minimalist dark tailored blazer with clean, severe lines"},
                    {"id": "roupa_louco_tarot", "label": "Roupa do Louco (Tarot)", "clause": "wearing a bohemian, poetic Tarot Fool-inspired layered tunic with flowing sleeves and loose ribbons catching the breeze"},
                    {"id": "manto_translucido", "label": "Envolto em manto translúcido", "clause": "wrapped in an expansive, flowing sheer translucent cloak billowing gently around the body"},
                    {"id": "mestre_oriental", "label": "Vestimenta de mestre oriental translúcido", "clause": "wearing a flowing, sheer translucent Eastern master robe (kimono/hanfu-inspired) with wide, graceful sleeves"},
                ],
                "poses": [
                    {"id": "flutuacao_serena", "label": "Flutuação Serena (3/4 Direita)", "clause": "gently levitating just above a dark reflective floor in a serene right-facing three-quarter profile, one arm softly extended outward in a suspended gesture"},
                    {"id": "fluida_esquerda", "label": "Fluida para a Esquerda", "clause": "gently levitating just above a dark reflective floor in a dynamic left-facing three-quarter profile, one arm bent gracefully upward and the other reaching slightly downward"},
                    {"id": "perfil_elevado_direita", "label": "Perfil Elevado para Direita", "clause": "levitating higher off the dark reflective floor in a full, graceful right-facing profile, knees slightly bent as if rising, arms gently curved"},
                    {"id": "frontal_expandida", "label": "Frontal Expandida (Voo)", "clause": "gently levitating above a dark reflective floor in an open, nearly frontal pose, both arms softly extended outward to the sides in an expansive gesture of flight"},
                    {"id": "encolhida_introvertida", "label": "Encolhida & Introvertida", "clause": "gently levitating just above a dark reflective floor in a compact, introspective left-facing three-quarter profile, knees slightly drawn up and arms held closer to the body"},
                    {"id": "declive_mergulho", "label": "Em Declive / Mergulho (Direita)", "clause": "levitating above a dark reflective floor in an angled, slightly descending dive pose leaning forward toward the right in a three-quarter profile, one arm extended downward and the other trailing behind"},
                ],
                "light_directions": [
                    {"id": "natural", "label": "Padrão de Naturalidade", "clause": "Centered directly behind the figure, a radial starburst backlight emits natural volumetric beams outward in all directions, with scattered iridescent caustics and a balanced central shadow cast forward on the dark reflective floor"},
                    {"id": "cima", "label": "Apontada para Cima", "clause": "Centered directly behind the figure, a radial starburst backlight is angled upward, sending luminous volumetric rays high into the upper mist with minimal light hitting the floor and a long, clean central shadow cast forward"},
                    {"id": "baixo", "label": "Apontada para Baixo", "clause": "Centered directly behind the figure, a radial starburst backlight is angled downward, projecting bright volumetric rays and vivid prismatic caustics down onto the dark reflective floor alongside the elongated forward shadow"},
                    {"id": "direita", "label": "Apontada para a Direita", "clause": "Centered directly behind the figure, a radial starburst backlight is angled toward the right, sweeping volumetric rays, prismatic caustics, and the figure's long shadow diagonally across the floor to the right"},
                    {"id": "esquerda", "label": "Apontada para a Esquerda", "clause": "Centered directly behind the figure, a radial starburst backlight is angled toward the left, sweeping volumetric rays, prismatic caustics, and the figure's long shadow diagonally across the floor to the left"},
                ],
                "light_intensities": [
                    {"id": "suave", "label": "Suave & Difusa", "clause": "soft, moderate-intensity glow creating delicate, gentle rim lighting around the silhouette"},
                    {"id": "equilibrada", "label": "Equilibrada (Original)", "clause": "crisp, balanced high-contrast brilliance tracing a clean rim light along the silhouette"},
                    {"id": "intensa", "label": "Intensa & Cortante", "clause": "blinding, high-powered intensity piercing through the mist with sharp, dramatic rim lighting"},
                    {"id": "explosiva", "label": "Explosiva (Halo Máximo)", "clause": "explosive, ultra-intense radiance wrapping a dazzling high-contrast halo around the entire figure"},
                ],
                "flare_saturations": [
                    {"id": "dessaturada", "label": "Dessaturada / Pastel", "clause": "The lens flares, prismatic streaks, and floor caustics are low in saturation, featuring muted pastel hues (soft warm gold, pale blue, faint lavender) blending quietly into the haze."},
                    {"id": "natural", "label": "Natural Equilibrada (Original)", "clause": "The lens flares, prismatic rainbow chromatic streaks, and scattered floor caustics have natural, balanced saturation (warm amber, cyan, soft violet)."},
                    {"id": "quente", "label": "Quente (Âmbar & Ouro)", "clause": "The lens flares, prismatic streaks, and floor caustics feature warm-toned saturation, rich in glowing amber, soft orange, and delicate gold with subtle touches of cyan."},
                    {"id": "fria", "label": "Fria (Ciano, Azul & Violeta)", "clause": "The lens flares, prismatic streaks, and floor caustics are saturated in a cool palette of intense cyan, vibrant blue, and deep violet with faint hints of amber."},
                    {"id": "muito_saturada", "label": "Muito Saturada", "clause": "The lens flares, prismatic rainbow chromatic streaks (vibrant amber, fiery orange, deep cyan, violet), and floor caustics are highly saturated and vivid, cutting sharply through the mist."},
                    {"id": "supersaturada", "label": "Supersaturada / Neon", "clause": "The lens flares, prismatic rainbow chromatic streaks (neon-like amber, brilliant cyan, vibrant violet), and floor caustics are ultra-saturated and prominent across the dark misty air."},
                ],
            },
            "modular_options": [],
            "options": [
                {
                    "id": "tarot_atmospheric_builder",
                    "title": "Silhueta Atmosférica (Construtor)",
                    "subtitle": "Gere variações personalizadas mantendo flare, contraste e vazamento de luz",
                    "asset_key": "tarot_atmosferico",
                    "prompt": ""
                }
            ]
        },
        {
            "id": "abstract_flares",
            "name": "✨ Refração & Flares",
            "description": "Construtor modular de refração prismática, flashes de luz pura e caústicas orgânicas em 9:16 sobre fundos escuros ou papel fine art.",
            "negative_prompt": "text, watermark, typography, logo, letters, words, messy, figurative objects, human silhouette, 3d render, plastic, oversaturated",
            "asset_key": "flare_equilibrado",
            "builder": {
                "backgrounds": [
                    {"id": "dark_espresso", "label": "☕ Dark Espresso (Low-Key)", "clause": "dark moody espresso and charcoal-slate background with soft lifted blacks"},
                    {"id": "indigo_slate", "label": "🌌 Índigo Profundo", "clause": "deep dark indigo slate background with subtle atmospheric depth"},
                    {"id": "charcoal_mist", "label": "🌫️ Ardósia & Névoa Escura", "clause": "deep charcoal-slate studio background veiled in subtle luminous mist"},
                    {"id": "warm_paper", "label": "📜 Papel Fine Art Beige (Warm)", "clause": "warm neutral textured fine-art paper background with organic tactility"},
                ],
                "beam_shapes": [
                    {"id": "linear", "label": "📐 Feixes Lineares Cruzados", "clause": "linear intersecting crisp optical prism light beams"},
                    {"id": "fan", "label": "🪭 Feixe em Leque Orgânico", "clause": "curved fan-shaped prismatic rainbow caustic beams"},
                    {"id": "diagonal", "label": "⚡ Diagonal Dinâmica Marcada", "clause": "sharp diagonal dynamic rainbow spectral light streak"},
                    {"id": "caustics_pool", "label": "🌊 Cáusticas & Reflexos Difusos", "clause": "organic undulating glass-refraction caustics and soft overlapping light waves"},
                ],
                "light_positions": [
                    {"id": "center_balance", "label": "Equilibrada no Centro", "clause": "centered organically across the vertical frame"},
                    {"id": "top_down", "label": "Cascata (Cima → Baixo)", "clause": "entering from the upper-left corner and cascading diagonally downward across the frame"},
                    {"id": "bottom_up", "label": "Vazamento (Baixo → Cima)", "clause": "rising organically from the lower edge upward into the center"},
                    {"id": "side_sweep", "label": "Varredura Lateral", "clause": "sweeping across the frame from left to right with soft directional motion blur"},
                ],
                "intensities": [
                    {"id": "soft", "label": "Suave & Etérea", "clause": "soft, diffused glow with gentle shadows and delicate optical transitions"},
                    {"id": "balanced", "label": "Equilibrada (Estúdio)", "clause": "crisp, balanced studio contrast with clean geometric light shadows and natural lens flare"},
                    {"id": "intense", "label": "Intensa & Marcada", "clause": "high-contrast, piercing optical brilliance with sharp glass refraction edges"},
                ],
                "palettes": [
                    {"id": "equilibrado", "label": "Âmbar, Ciano, Esmeralda & Índigo (Original)", "clause": "overlapping gradients of amber, cyan, emerald green, and deep indigo blue"},
                    {"id": "low_key", "label": "Cobalto, Menta & Cobre (Low-Key)", "clause": "vibrant rays of cobalt blue, luminous mint green, and warm copper flare"},
                    {"id": "warm_ochre", "label": "Ocre, Lima, Turquesa & Violeta (Warm)", "clause": "shades of ochre, lime, turquoise, and soft violet"},
                    {"id": "cool_prism", "label": "Fria (Ciano, Azul & Violeta)", "clause": "cool-toned prismatic spectrum of intense cyan, vibrant blue, and deep violet"},
                    {"id": "desaturated", "label": "Dessaturada / Pastel", "clause": "muted, desaturated pastel spectrum of pale gold, soft sky blue, and faint lavender"},
                ],
            },
            "modular_options": [],
            "options": [
                {
                    "id": "flare_builder",
                    "title": "Refração & Flares (Construtor)",
                    "subtitle": "Gere variações personalizadas mantendo proporção 9:16 e estética prismática DNZZ",
                    "asset_key": "flare_equilibrado",
                    "prompt": ""
                }
            ]
        }
    ]
}

def get_cover_catalog() -> Dict[str, Any]:
    return COVER_STUDIO_CATALOG

def get_asset_file_path(asset_key: str) -> Optional[Path]:
    p = ASSET_MAP.get(asset_key)
    if p and p.exists():
        return p
    return None

def get_generated_art_dir() -> Path:
    from backend.app.cutter import DEFAULT_CUTS_DIR
    art_dir = DEFAULT_CUTS_DIR / "capas" / "ia_generated"
    art_dir.mkdir(parents=True, exist_ok=True)
    return art_dir

def resolve_generated_art_path(filename: str) -> Optional[Path]:
    """Localiza uma arte salva no acervo (ia_generated ou DNZZ/MATERIAL/IA) com proteção contra path traversal."""
    safe_name = Path(filename).name
    if not safe_name or safe_name != filename:
        return None
    for base_dir in (get_generated_art_dir(), IA_MATERIAL_DIR):
        candidate = base_dir / safe_name
        if candidate.exists() and candidate.is_file():
            return candidate
    return None


def _get_used_arts_registry_path() -> Path:
    from backend.app.cutter import DEFAULT_CUTS_DIR
    reg_dir = DEFAULT_CUTS_DIR / "capas"
    reg_dir.mkdir(parents=True, exist_ok=True)
    return reg_dir / ".used_generated_arts.json"


def _read_used_arts_registry() -> Dict[str, set]:
    import json
    reg_path = _get_used_arts_registry_path()
    result = {"filenames": set(), "hashes": set()}
    if not reg_path.exists():
        return result
    try:
        data = json.loads(reg_path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            result["filenames"] = {str(x).strip().lower() for x in data if str(x).strip()}
        elif isinstance(data, dict):
            result["filenames"] = {str(x).strip().lower() for x in (data.get("filenames") or []) if str(x).strip()}
            result["hashes"] = {str(x).strip().lower() for x in (data.get("hashes") or []) if str(x).strip()}
    except Exception as e:
        logger.warning(f"Erro ao ler registro de artes usadas: {e}")
    return result


def get_used_generated_arts() -> set[str]:
    """Retorna os nomes normalizados das artes de fundo já utilizadas (ocultas da UI, mantidas em disco)."""
    return _read_used_arts_registry()["filenames"]


def mark_generated_art_used(filename: str) -> None:
    """Marca uma arte de fundo (nome + SHA-256) como utilizada para sair da visualização, mantendo o arquivo em disco."""
    import hashlib
    import json
    clean = Path(filename or "").name.strip().lower()
    if not clean:
        return
    reg = _read_used_arts_registry()
    changed = False
    if clean not in reg["filenames"]:
        reg["filenames"].add(clean)
        changed = True
    target = resolve_generated_art_path(Path(filename or "").name.strip())
    if target and target.exists():
        file_hash = hashlib.sha256(target.read_bytes()).hexdigest().lower()
        if file_hash not in reg["hashes"]:
            reg["hashes"].add(file_hash)
            changed = True
    if not changed:
        return
    reg_path = _get_used_arts_registry_path()
    reg_path.write_text(
        json.dumps(
            {"filenames": sorted(reg["filenames"]), "hashes": sorted(reg["hashes"])},
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )


def list_generated_arts() -> List[Dict[str, Any]]:
    """Retorna a lista de artes disponíveis (exclui as já usadas na visualização, mantendo os arquivos em disco)."""
    from datetime import datetime
    from urllib.parse import quote

    used_arts = get_used_generated_arts()
    supported_exts = {".png", ".jpg", ".jpeg", ".webp"}
    items = []
    seen_names = set()
    art_dir = get_generated_art_dir()

    art_files = [
        f for f in art_dir.iterdir()
        if f.is_file() and f.name.startswith("GEMINI_") and f.suffix.lower() in supported_exts
    ]
    for f in art_files:
        seen_names.add(f.name)
        if f.name.lower() in used_arts:
            continue
        stat = f.stat()
        items.append({
            "filename": f.name,
            "image_url": f"/api/cover-studio/generated-art/{quote(f.name)}",
            "created_at": datetime.fromtimestamp(stat.st_mtime).strftime("%d/%m/%Y %H:%M"),
            "size_kb": round(stat.st_size / 1024, 1),
            "source": "ia_generated",
            "_mtime": stat.st_mtime,
        })

    if IA_MATERIAL_DIR.exists():
        ia_files = [
            f for f in IA_MATERIAL_DIR.iterdir()
            if f.is_file() and not f.name.startswith(".") and f.suffix.lower() in supported_exts
        ]
        for f in ia_files:
            if f.name in seen_names or f.name.lower() in used_arts:
                continue
            stat = f.stat()
            items.append({
                "filename": f.name,
                "image_url": f"/api/cover-studio/generated-art/{quote(f.name)}",
                "created_at": datetime.fromtimestamp(stat.st_mtime).strftime("%d/%m/%Y %H:%M"),
                "size_kb": round(stat.st_size / 1024, 1),
                "source": "material_ia",
                "_mtime": stat.st_mtime,
            })

    items.sort(key=lambda x: x.pop("_mtime", 0), reverse=True)
    return items


def save_uploaded_generated_art(filename: str, content: bytes) -> Dict[str, Any]:
    """Salva uma arte enviada pelo usuário diretamente no acervo local, evitando duplicatas e bloqueando artes já usadas."""
    import hashlib
    import re
    import uuid
    from datetime import datetime
    from urllib.parse import quote

    content_hash = hashlib.sha256(content).hexdigest().lower()
    reg = _read_used_arts_registry()

    orig_name = Path(filename or "arte_gemini.png").name
    stem = re.sub(r"[^a-zA-Z0-9_\-\. ]+", "_", Path(orig_name).stem).strip(" ._") or "arte_gemini"
    ext = Path(orig_name).suffix.lower()
    if ext not in (".png", ".jpg", ".jpeg", ".webp"):
        ext = ".png"

    if IA_MATERIAL_DIR.exists():
        target_dir = IA_MATERIAL_DIR
        final_name = f"{stem}{ext}"
    else:
        target_dir = get_generated_art_dir()
        final_name = f"GEMINI_{stem}{ext}" if not stem.startswith("GEMINI_") else f"{stem}{ext}"

    # Verifica se esta imagem (por hash SHA-256 ou nome) já foi utilizada anteriormente
    if content_hash in reg["hashes"] or final_name.lower() in reg["filenames"]:
        return {
            "filename": orig_name,
            "already_used": True,
            "skipped": True,
        }

    # Verifica se já existe exatamente a mesma imagem (mesmo SHA-256) no acervo disponível
    for existing in target_dir.iterdir():
        if existing.is_file() and not existing.name.startswith(".") and existing.stat().st_size == len(content):
            if hashlib.sha256(existing.read_bytes()).hexdigest().lower() == content_hash:
                if existing.name.lower() in reg["filenames"]:
                    return {"filename": existing.name, "already_used": True, "skipped": True}
                return {
                    "filename": existing.name,
                    "image_url": f"/api/cover-studio/generated-art/{quote(existing.name)}",
                    "path": str(existing),
                    "duplicate": True,
                }

    dest = target_dir / final_name
    if dest.exists():
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        dest = target_dir / f"{dest.stem}_{ts}_{uuid.uuid4().hex[:4]}{ext}"

    dest.write_bytes(content)
    logger.info(f"Arte enviada pelo usuário salva no acervo: {dest}")
    return {
        "filename": dest.name,
        "image_url": f"/api/cover-studio/generated-art/{quote(dest.name)}",
        "path": str(dest),
    }

def generate_cover_art_with_gemini(
    prompt: str,
    asset_key: Optional[str] = None,
    group_id: Optional[str] = None,
    custom_instructions: Optional[str] = None,
    aspect_ratio: str = "9:16",
    file_id: Optional[int] = None,
    project: str = "media-eng",
    location: str = "us-central1",
) -> Dict[str, Any]:
    """
    Gera uma arte inédita em alta resolução 9:16 com a melhor relação de custo-benefício do GCP:
    1. Se GEMINI_API_KEY estiver configurada: Custo $0,00 no Free Tier do Google AI Studio.
    2. Caso contrário: Modelo Flash (gemini-2.5-flash-image) no Vertex AI (~$0.02 a $0.03 por imagem).
    3. Referência de entrada otimizada para diminuir tokens consumidos ao mínimo absoluto.
    """
    import os
    import io
    import base64
    import re
    from datetime import datetime
    from google import genai
    from google.genai import types

    # Limpa comandos do Midjourney se presentes no prompt
    clean_prompt = re.sub(r"--\w+\s+[^\s]+", "", prompt)
    clean_prompt = re.sub(r"--\w+", "", clean_prompt).strip()
    
    # Suaviza termos que possam acionar falsos positivos no filtro de segurança IMAGE_SAFETY
    clean_prompt = clean_prompt.replace("contours of the body", "profile of the dark silhouette")
    clean_prompt = clean_prompt.replace("human figure", "contemplative shadow figure")

    if custom_instructions:
        clean_prompt = (
            f"{clean_prompt}. "
            f"THEMATIC INSPIRATION & EMOTIONAL METAPHOR FROM THIS SPECIFIC CUT CONTENT: {custom_instructions}. "
            f"Translate the emotional essence and philosophical tone of this topic into the posture, gesture, "
            f"and energy of the dark silhouette and the intensity and flow of the chromatic prism light beams, "
            f"preserving the minimalist, mysterious, and fine-art atmosphere."
        )

    # Reforço de diretrizes estéticas do manifesto DNZZ
    full_instruction = (
        f"Generate a vertical 9:16 fine-art artistic photograph following the dark, mystical, and ethereal aesthetic: "
        f"{clean_prompt}. "
        f"Key visual anchors: low-key lighting, pitch-black background, radiant rim lighting back-lit contouring, "
        f"dramatic chromatic prism refraction and sharp spectral lens flares. "
        f"STRICT NEGATIVE CONSTRAINTS: absolutely no text, no letters, no typography, no tarot card border, "
        f"no card frame, no numbers, no banners, no watermark, no logos."
    )

    api_key = os.environ.get("GEMINI_API_KEY")
    if api_key:
        client = genai.Client(api_key=api_key)
        provider_mode = "Google AI Studio (Free Tier / Custo R$ 0,00)"
        estimated_cost = "$0.00 (Free Tier)"
        logger.info(f"Usando {provider_mode}")
    else:
        client = genai.Client(vertexai=True, project=project, location=location)
        provider_mode = f"GCP Vertex AI ({project} - Menor Custo Flash)"
        estimated_cost = "~$0.02 (Gemini 2.5 Flash)"
        logger.info(f"Usando {provider_mode}")

    safety_settings = [
        types.SafetySetting(category="HARM_CATEGORY_HATE_SPEECH", threshold="BLOCK_ONLY_HIGH"),
        types.SafetySetting(category="HARM_CATEGORY_HARASSMENT", threshold="BLOCK_ONLY_HIGH"),
        types.SafetySetting(category="HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold="BLOCK_ONLY_HIGH"),
        types.SafetySetting(category="HARM_CATEGORY_DANGEROUS_CONTENT", threshold="BLOCK_ONLY_HIGH"),
    ]

    contents: list = []
    ref_image_path = get_asset_file_path(asset_key) if asset_key else None
    
    if ref_image_path and ref_image_path.exists():
        try:
            try:
                from PIL import Image as PILImage
                with PILImage.open(ref_image_path) as pil_img:
                    pil_img.thumbnail((1024, 1024), PILImage.Resampling.LANCZOS)
                    if pil_img.mode != "RGB":
                        pil_img = pil_img.convert("RGB")
                    buf = io.BytesIO()
                    pil_img.save(buf, format="JPEG", quality=85, optimize=True)
                    ref_bytes = buf.getvalue()
                    mime = "image/jpeg"
            except Exception as e_pil:
                logger.warning(f"Fallback para imagem pura: {e_pil}")
                ref_bytes = ref_image_path.read_bytes()
                mime = "image/png" if ref_image_path.suffix.lower() == ".png" else "image/jpeg"

            contents.append(types.Part.from_bytes(data=ref_bytes, mime_type=mime))
            contents.append(
                f"Use this reference image as the primary aesthetic and lighting guide. "
                f"Create a NEW, ORIGINAL, DIFFERENT image matching this exact tone and lighting style. "
                f"{full_instruction}"
            )
        except Exception as e_ref:
            logger.warning(f"Não foi possível carregar imagem de referência {ref_image_path}: {e_ref}")
            contents = [full_instruction]
    else:
        contents = [full_instruction]

    generated_image_bytes = None

    try:
        # 1. Tentativa principal multimodal com safety_settings calibrados
        res = client.models.generate_content(
            model="gemini-2.5-flash-image",
            contents=contents,
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE", "TEXT"],
                safety_settings=safety_settings
            )
        )

        for candidate in (res.candidates or []):
            for part in (candidate.content.parts or []):
                if part.inline_data and part.inline_data.data:
                    generated_image_bytes = part.inline_data.data
                    break
            if generated_image_bytes:
                break
    except Exception as e_first:
        err_str = str(e_first)
        if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
            raise ValueError("Limite temporário de requisições por minuto do Gemini atingido. Aguarde cerca de 30 segundos antes de gerar a próxima imagem.")
        logger.warning(f"Erro na geração multimodal com referência: {e_first}. Tentando geração direta com prompt refinado...")

    # 2. Se a primeira tentativa não retornou imagem (ex: IMAGE_SAFETY na referência), tenta direto pelo prompt
    if not generated_image_bytes:
        try:
            logger.info("Executando fallback direto de geração de imagem sem imagem de referência...")
            res_fb = client.models.generate_content(
                model="gemini-2.5-flash-image",
                contents=[full_instruction],
                config=types.GenerateContentConfig(
                    response_modalities=["IMAGE", "TEXT"],
                    safety_settings=safety_settings
                )
            )
            for candidate in (res_fb.candidates or []):
                for part in (candidate.content.parts or []):
                    if part.inline_data and part.inline_data.data:
                        generated_image_bytes = part.inline_data.data
                        break
                if generated_image_bytes:
                    break
        except Exception as e_second:
            err_str = str(e_second)
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                raise ValueError("Limite temporário de requisições por minuto do Gemini atingido. Aguarde cerca de 30 segundos antes de gerar a próxima imagem.")
            logger.error(f"Erro no fallback do Gemini: {e_second}")

    if not generated_image_bytes:
        raise ValueError("O modelo Gemini não retornou dados de imagem válidos (filtro de segurança acionado ou sem resposta visual). Tente ajustar o estilo para 'Flares Abstratos' ou aguarde alguns segundos.")

    # Salva o arquivo gerado na pasta do acervo
    art_dir = get_generated_art_dir()
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    clean_key = (asset_key or "arte").replace("/", "_")
    filename = f"GEMINI_{clean_key}_{timestamp}.png"
    file_path = art_dir / filename

    with open(file_path, "wb") as f:
        f.write(generated_image_bytes)

    content_dir_path = None
    if file_id:
        try:
            from backend.app.database import db_manager
            from backend.app.cutter import DEFAULT_CUTS_DIR, sanitize_filename
            with db_manager.get_connection() as conn:
                row = conn.execute("SELECT file_path FROM files WHERE id = ?", (file_id,)).fetchone()
                if row and row["file_path"]:
                    stem = sanitize_filename(Path(row["file_path"]).stem)
                    content_dir = DEFAULT_CUTS_DIR / stem
                    content_dir.mkdir(parents=True, exist_ok=True)
                    content_file_path = content_dir / filename
                    with open(content_file_path, "wb") as f_out:
                        f_out.write(generated_image_bytes)
                    content_dir_path = str(content_file_path)
                    logger.info(f"Arte gerada salva também na pasta do conteúdo: {content_file_path}")
        except Exception as e_content_save:
            logger.warning(f"Não foi possível salvar cópia na pasta do conteúdo {file_id}: {e_content_save}")

    b64_str = base64.b64encode(generated_image_bytes).decode("utf-8")
    data_url = f"data:image/png;base64,{b64_str}"
    image_url = f"/api/cover-studio/generated-art/{filename}"

    logger.info(f"Arte gerada com sucesso pelo Gemini em {file_path} ({len(generated_image_bytes)} bytes) via {provider_mode}")

    return {
        "status": "success",
        "file_path": content_dir_path or str(file_path),
        "filename": filename,
        "image_url": image_url,
        "data_url": data_url,
        "prompt_used": clean_prompt,
        "estimated_cost": estimated_cost,
        "provider_mode": provider_mode,
        "content_folder_saved": bool(content_dir_path),
    }


def suggest_cover_prompt_from_script(
    theme: Optional[str] = None,
    script_text: str = "",
    preferred_style: Optional[str] = "auto",
    file_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    Analisa o roteiro/transcrição na íntegra e um tema, traduzindo a essência emocional
    e filosófica em um prompt de imagem otimizado para Midjourney v6.1 e Gemini Image.
    Preserva rigorosamente a identidade visual e o DNA DNZZ:
    - Fundo preto puro (pitch-black #000000) ou ardósia/espresso profundo
    - Silhueta escura arquetípica com contra-luz potente (rim lighting) ou feixes prismáticos abstratos
    - Refração prismática óptica cromática (âmbar, ciano, esmeralda, índigo, cobre, violeta)
    - Raios volumétricos, lens flares e caústicas
    - Proporção vertical 9:16 (--ar 9:16 --v 6.1)
    - Restrições negativas estritas (sem texto, sem tipografia, sem moldura de carta de tarô, sem bordas)
    """
    from backend.app.llm_router import llm_router

    clean_script = (script_text or "").strip()
    clean_theme = (theme or "").strip()

    # Se file_id foi fornecido e o script está vazio, tenta recuperar a transcrição do banco
    if not clean_script and file_id:
        try:
            from backend.app.database import db_manager
            with db_manager.get_connection() as conn:
                rows = conn.execute(
                    "SELECT text FROM video_speech_index WHERE file_id = ? ORDER BY segment_index ASC",
                    (file_id,)
                ).fetchall()
                if rows:
                    clean_script = " ".join([r["text"] for r in rows if r["text"]])
                else:
                    # Fallback para derived_materials
                    mat = conn.execute(
                        "SELECT caption_copy, theme_title FROM derived_materials WHERE file_id = ? ORDER BY id DESC LIMIT 1",
                        (file_id,)
                    ).fetchone()
                    if mat:
                        clean_script = mat["caption_copy"] or ""
                        if not clean_theme and mat["theme_title"]:
                            clean_theme = mat["theme_title"]
        except Exception as e_db:
            logger.warning(f"Erro ao recuperar transcrição do banco para file_id {file_id}: {e_db}")

    system_instruction = (
        "Você é o Diretor de Arte e Criador Conceitual Visual da marca autoral DNZZ (Felipe Denuzzo).\n"
        "Sua missão é ler um roteiro de vídeo (ou transcrição na íntegra) e extrair a METÁFORA VISUAL ARQUETÍPICA "
        "perfeita para estampar a capa do vídeo, transformando ideias abstratas em uma cena cinematográfica contemplativa.\n\n"
        "DIRETRIZES VISUAIS INEGOCIÁVEIS DNZZ (DNA VISUAL DO ACERVO):\n"
        "1. FUNDO: Sempre pitch-black puro (#000000) ou ardósia/espresso escuro e atmosférico. Zero luz de dia, zero cenários poluídos.\n"
        "2. ILUMINAÇÃO: Low-key lighting dramático. Contra-luz potente (rim lighting) contornando a silhueta ou elemento simbólico com borda brilhante intensa. Raios volumétricos (god rays) e clarão central estourado atrás da figura.\n"
        "3. REFRAÇÃO PRISMÁTICA & FLARES: Cristais ou lentes prismáticas decompondo a luz em feixes espectrais multicoloridos (gradientes ricos de âmbar, ciano, esmeralda, azul cobalto, índigo e cobre quente). Cáusticas de vidro óptico e lens flares estelares cortando a escuridão.\n"
        "4. SUJEITO/ARQUÉTIPO: Silhueta escura humana (mulher ou figura contemplativa solitária, sem rosto visível) OU objeto simbólico reflexivo (espelho crescente, cálice/tigela de prata, lâmina metálica, feixe de prisma puro) OU figura levitando/em comunhão com a luz. Conecte a postura diretamente à tese central do roteiro.\n"
        "5. FORMATAÇÃO DO PROMPT: O prompt final DEVE estar em INGLÊS, altamente descritivo e pronto para Midjourney v6.1 ou Gemini Image, finalizado com '--ar 9:16 --v 6.1'.\n"
        "6. NEGATIVE PROMPT: 'text, words, typography, tarot card border, banner, card frame, numbers, logos, symbols, flat lighting, daylight, busy background, cartoon, 3d render, oversaturated skin, watermark'.\n\n"
        "Você DEVE responder EXCLUSIVAMENTE em formato JSON com as seguintes chaves:\n"
        "{\n"
        '  "prompt": "<prompt descritivo completo em inglês com estética visual DNZZ>",\n'
        '  "negative_prompt": "<string com negative prompt>",\n'
        '  "archetype_rationale": "<1 a 2 frases poéticas em português explicando a metáfora visual escolhida>",\n'
        '  "suggested_title": "<título curto e forte em CAIXA ALTA para a capa>",\n'
        '  "suggested_subtitle": "DNZZ • ENSAIO ARQUETÍPICO",\n'
        '  "recommended_asset_key": "<uma das chaves: tarot_master, tarot_objetos, tarot_levitacao, tarot_atmosferico, flare_equilibrado, flare_low_key, flare_warm_paper>"\n'
        "}"
    )

    style_directive = ""
    if preferred_style == "abstract_flares":
        style_directive = "Preferência de estilo: Composição ABSTRATA de refração prismática, cáusticas orgânicas e feixes de luz pura cortando a escuridão (sem figuras humanas)."
    elif preferred_style == "tarot_silhouettes":
        style_directive = "Preferência de estilo: Silhueta arquetípica enigmática com iluminação de contra-luz potente (rim lighting) e dispersão prismática."

    user_prompt = (
        f"TEMA DO CONTEÚDO: {clean_theme or 'Ensaio Filosófico e Arquetípico'}\n\n"
        f"DIRETRIZ DE ESTILO: {style_directive or 'Equilíbrio harmonioso entre arquétipo e prisma luminoso'}\n\n"
        f"ROTEIRO / TRANSCRIÇÃO NA ÍNTEGRA DO VÍDEO:\n"
        f"\"\"\"\n{clean_script[:4000] if clean_script else 'Vídeo contemplativo sobre autoconhecimento, sombras interiores e clareza.'}\n\"\"\"\n\n"
        f"Gere o JSON com o prompt de imagem DNZZ perfeito para esta narrativa."
    )

    llm_res = llm_router.generate_json(
        prompt=user_prompt,
        system_instruction=system_instruction,
        provider="gemini",
        temperature=0.3
    )

    if llm_res.get("success") and isinstance(llm_res.get("data"), dict):
        data = llm_res["data"]
        prompt = data.get("prompt", "")
        # Garante que o prompt contenha --ar 9:16 se não tiver
        if "--ar" not in prompt:
            prompt = f"{prompt.rstrip()} --ar 9:16 --v 6.1"

        return {
            "status": "success",
            "prompt": prompt,
            "negative_prompt": data.get("negative_prompt", "text, words, typography, tarot card border, banner, numbers, logos, symbols, flat lighting, daylight, cartoon, 3d render"),
            "archetype_rationale": data.get("archetype_rationale", "Metáfora visual calibrada para o tema e tom do roteiro."),
            "suggested_title": data.get("suggested_title", (clean_theme or "ENSAIO ARQUETÍPICO").upper()),
            "suggested_subtitle": data.get("suggested_subtitle", "DNZZ • ENSAIO ARQUETÍPICO"),
            "recommended_asset_key": data.get("recommended_asset_key", "tarot_master"),
            "provider_used": llm_res.get("provider", "gemini")
        }

    # Fallback caso o modelo de texto falhe
    fallback_prompt = (
        f"Fine art studio photography, low-key lighting, dark silhouette of an ethereal solitary figure in profile, "
        f"back-lit by an intense blinding core light, dramatic volumetric god rays and chromatic prism refraction bursting from behind, "
        f"sharp lens flares and iridescent rainbow spectral streaks of amber and cobalt blue cutting across the darkness, "
        f"rim lighting tracing the contours of the body, mystical and atmospheric mood, high contrast, pure pitch-black background, "
        f"thematic essence of {clean_theme or 'inner transformation'}, clean composition, no text, no typography --ar 9:16 --v 6.1"
    )
    return {
        "status": "success",
        "prompt": fallback_prompt,
        "negative_prompt": "text, words, typography, tarot card border, banner, numbers, logos, symbols, flat lighting, daylight, cartoon, 3d render",
        "archetype_rationale": f"Silhueta arquetípica com contra-luz estourado e feixes prismáticos inspirada em '{clean_theme or 'autoconhecimento'}'.",
        "suggested_title": (clean_theme or "ENSAIO ARQUETÍPICO").upper(),
        "suggested_subtitle": "DNZZ • ENSAIO ARQUETÍPICO",
        "recommended_asset_key": "tarot_master",
        "provider_used": "fallback"
    }


POSE_OR_ELEMENT_CLAUSES = {
    "levitating": "full-body pure dark silhouette suspended gracefully in mid-air",
    "profile_contemplative": "pure dark silhouette in contemplative side profile",
    "kneeling": "pure dark silhouette kneeling in quiet introspection",
    "arms_open": "pure dark silhouette standing tall with arms slightly open toward the light",
    "mirror_orb": "pure dark silhouette holding a reflective glass prism orb catching light",
    "abstract_linear": "pure optical glass prism casting sharp intersecting spectral light beams, no human figure",
    "abstract_fan": "curved fan-shaped prismatic rainbow caustic beams piercing darkness, no human figure",
    "abstract_diagonal": "sharp diagonal dynamic rainbow spectral light streak cutting across darkness, no human figure",
    "abstract_caustics": "organic optical glass prism caustics with soft amber, cyan and emerald gradients, no human figure",
}

LIGHTING_MOOD_CLAUSES = {
    "starburst_prismatic": "blinding white starburst flare bursting from behind the heart center with sharp rainbow chromatic dispersion",
    "rim_amber_cobalt": "intense rim lighting tracing contours with warm amber and deep cobalt blue prismatic streaks",
    "volumetric_fog": "dense volumetric mist illuminated by spectral god rays and optical prism caustics on dark reflective ground",
    "minimal_low_key": "minimalist low-key chiaroscuro with subtle copper and emerald prism light leak",
    "dark_espresso": "deep dark slate and espresso background pierced by cobalt blue, mint and warm copper flares",
    "indigo_soft": "deep dark indigo background with soft iridescent spectral dispersion and gentle motion blur",
}

FRAMING_CLAUSES = {
    "medium_profile": "medium portrait framing, Hasselblad medium format fine-art conceptual photography",
    "wide_void": "wide minimalist composition surrounded by pure solid pitch-black void, generous negative space",
    "close_silhouette": "close-up silhouette contour with delicate rim lighting and optical prism flare",
    "macro_prism": "macro optical lens perspective with subtle glass refraction distortion",
    "analog_grain": "minimalist fine-art studio composition with subtle analog film grain and generous negative space",
}


def compose_custom_cover_prompt(
    style_group: str = "tarot_silhouettes",
    pose_or_element: str = "levitating",
    lighting_mood: str = "starburst_prismatic",
    framing: str = "medium_profile",
    theme: Optional[str] = None,
    script_text: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Constrói um prompt de capa DNZZ flexível a partir das escolhas do usuário,
    preservando a mecânica e o DNA visual padronizado (silhueta/prisma, low-key, 9:16).
    """
    pose_clause = POSE_OR_ELEMENT_CLAUSES.get(pose_or_element, POSE_OR_ELEMENT_CLAUSES["levitating"])
    light_clause = LIGHTING_MOOD_CLAUSES.get(lighting_mood, LIGHTING_MOOD_CLAUSES["starburst_prismatic"])
    frame_clause = FRAMING_CLAUSES.get(framing, FRAMING_CLAUSES["medium_profile"])

    if style_group == "abstract_flares" and not str(pose_or_element).startswith("abstract_"):
        pose_clause = POSE_OR_ELEMENT_CLAUSES["abstract_linear"]

    theme_hint = f", evoking the essence of {theme.strip()}" if theme and theme.strip() else ""
    prompt = (
        f"Fine-art conceptual photography, {frame_clause}, {pose_clause}, "
        f"{light_clause}, pure solid pitch-black void background, "
        f"cinematic optical prism caustics{theme_hint}, clean composition "
        f"--no face, eyes, facial features, nose, mouth, frontal portrait, text, typography, tarot card border, street, casual "
        f"--ar 9:16 --v 6.1 --style raw"
    )
    negative_prompt = "face, eyes, facial features, nose, mouth, frontal portrait, text, words, typography, tarot card border, banner, numbers, logos, street, casual, daylight"

    return {
        "status": "success",
        "prompt": prompt,
        "negative_prompt": negative_prompt,
        "selections": {
            "style_group": style_group,
            "pose_or_element": pose_or_element,
            "lighting_mood": lighting_mood,
            "framing": framing,
        },
        "suggested_title": (theme or "ENSAIO ARQUETÍPICO").upper(),
    }


def export_static_cover_video(
    data_url: str,
    title: str = "capa_estatica",
    duration_sec: int = 8,
) -> Dict[str, Any]:
    """
    Converte a arte/capa 9:16 (PNG/JPG base64) em um vídeo MP4 estático (1080x1920)
    pronto para o Meta Planner (permitindo adicionar música diretamente lá).
    """
    import base64
    import subprocess
    from datetime import datetime
    from backend.app.cutter import DEFAULT_CUTS_DIR, FFMPEG_PATH, sanitize_filename

    if not data_url or "," not in data_url:
        raise ValueError("Imagem inválida para exportação em vídeo.")

    dur = max(3, min(30, int(duration_sec or 8)))
    capas_dir = DEFAULT_CUTS_DIR / "capas"
    capas_dir.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_title = sanitize_filename(title or "capa_estatica")[:50]
    tmp_img = capas_dir / f"_tmp_{safe_title}_{timestamp}.png"
    out_mp4 = capas_dir / f"VIDEO_CAPA_{safe_title}_{dur}s_{timestamp}.mp4"

    b64_part = data_url.split(",", 1)[1]
    tmp_img.write_bytes(base64.b64decode(b64_part))

    try:
        cmd = [
            FFMPEG_PATH,
            "-y",
            "-loop", "1",
            "-i", str(tmp_img),
            "-t", str(dur),
            "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1",
            "-c:v", "libx264",
            "-tune", "stillimage",
            "-r", "30",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(out_mp4),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Erro no FFmpeg ao gerar vídeo estático: {res.stderr[-300:]}")
    finally:
        if tmp_img.exists():
            tmp_img.unlink(missing_ok=True)

    return {
        "status": "success",
        "filename": out_mp4.name,
        "file_path": str(out_mp4),
        "video_url": f"/api/cover-studio/static-video/{out_mp4.name}",
        "duration_sec": dur,
    }


def export_animated_quote_video(
    frames: List[Dict[str, Any]],
    title: str = "frase_animada",
) -> Dict[str, Any]:
    """
    Concatena uma sequência de frames PNG 9:16 (cada um com sua duração em segundos)
    em um vídeo MP4 (1080x1920) para frases animadas por blocos ou palavras.
    """
    import base64
    import subprocess
    from datetime import datetime
    from backend.app.cutter import DEFAULT_CUTS_DIR, FFMPEG_PATH, sanitize_filename

    if not frames:
        raise ValueError("Nenhum frame enviado para gerar o vídeo animado.")

    capas_dir = DEFAULT_CUTS_DIR / "capas"
    capas_dir.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    safe_title = sanitize_filename(title or "frase_animada")[:50]
    out_mp4 = capas_dir / f"VIDEO_FRASE_{safe_title}_{timestamp}.mp4"
    concat_txt = capas_dir / f"_concat_{safe_title}_{timestamp}.txt"
    tmp_files: List[Path] = []
    total_dur = 0.0

    try:
        concat_lines: List[str] = []
        for idx, item in enumerate(frames):
            data_url = item.get("data_url", "")
            dur = max(0.1, min(30.0, float(item.get("duration_sec", 0.6))))
            if "," not in data_url:
                continue
            tmp_png = capas_dir / f"_tmp_frame_{timestamp}_{idx:03d}.png"
            tmp_png.write_bytes(base64.b64decode(data_url.split(",", 1)[1]))
            tmp_files.append(tmp_png)
            escaped_path = str(tmp_png).replace("'", "'\\''")
            concat_lines.append(f"file '{escaped_path}'")
            concat_lines.append(f"duration {dur:.3f}")
            total_dur += dur

        if not tmp_files:
            raise ValueError("Frames inválidos para exportação.")

        # FFmpeg concat demuxer exige repetir o último arquivo sem duration
        last_escaped = str(tmp_files[-1]).replace("'", "'\\''")
        concat_lines.append(f"file '{last_escaped}'")
        concat_txt.write_text("\n".join(concat_lines), encoding="utf-8")

        cmd = [
            FFMPEG_PATH,
            "-y",
            "-f", "concat",
            "-safe", "0",
            "-i", str(concat_txt),
            "-vf", "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1",
            "-c:v", "libx264",
            "-r", "30",
            "-pix_fmt", "yuv420p",
            "-movflags", "+faststart",
            str(out_mp4),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"Erro no FFmpeg ao gerar vídeo animado: {res.stderr[-300:]}")
    finally:
        for p in tmp_files:
            p.unlink(missing_ok=True)
        if concat_txt.exists():
            concat_txt.unlink(missing_ok=True)

    return {
        "status": "success",
        "filename": out_mp4.name,
        "file_path": str(out_mp4),
        "video_url": f"/api/cover-studio/static-video/{out_mp4.name}",
        "duration_sec": round(total_dur, 2),
    }


