from typing import List, Optional, Dict, Any
from pydantic import BaseModel

class FolderCreate(BaseModel):
    folder_path: str
    include_subfolders: bool = True

class FolderUpdate(BaseModel):
    include_subfolders: Optional[bool] = None
    is_active: Optional[bool] = None

class OpenFolderRequest(BaseModel):
    folder_path: Optional[str] = None
    folder_id: Optional[int] = None

class FolderResponse(BaseModel):
    id: int
    folder_path: str
    include_subfolders: bool
    is_active: bool
    last_scanned_at: Optional[str]
    created_at: str
    file_count: int = 0

class FileItem(BaseModel):
    id: int
    folder_id: int
    filename: str
    extension: str
    mime_type: str
    file_size: int
    file_hash: str
    width: Optional[int]
    height: Optional[int]
    duration_seconds: Optional[float]
    thumbnail_url: Optional[str]
    status: str
    created_at_disk: Optional[str]
    modified_at_disk: Optional[str]
    duplicate_count: int = 0
    icloud_status: Optional[str] = None
    derived_count: int = 0

class FileDetail(FileItem):
    file_path: str
    error_message: Optional[str]
    preview_url: Optional[str]
    duplicates: List[dict] = []
    derived_materials: List[dict] = []

class ScanRequest(BaseModel):
    force_full: bool = False

class CutRequest(BaseModel):
    start_time: str
    end_time: str
    clip_title: Optional[str] = "corte"
    cut_padding_sec: Optional[float] = 0.28


class BackupResponse(BaseModel):
    status: str
    backup_path: str
    integrity: str

class AIAnalysisRequest(BaseModel):
    duration_target: str = "medium_30_60"  # "short_15_30", "medium_30_60", "long_60_90", "auto"
    editorial_focus: str = "reflexivo"     # "reflexivo", "provocativo", "storytelling", "didatico", "disruptivo"
    creativity_level: Optional[float] = 0.7  # 0.2 a 1.0 (temperatura do modelo)
    custom_instructions: Optional[str] = None
    provider: Optional[str] = None         # "gemini", "claude", "perplexity"
    force_reanalyze: bool = True

class ResetEditorialRequest(BaseModel):
    clear_derived: bool = False
    reindex_speech: bool = False

class SpeechSegment(BaseModel):
    segment_index: int
    start_sec: float
    end_sec: float
    start_time: str
    end_time: str
    text: str
    pause_after_sec: float = 0.0

class SpeechIndexResponse(BaseModel):
    file_id: int
    total_segments: int
    segments: List[SpeechSegment]

class ThematicProposal(BaseModel):
    theme_id: str
    title: str
    description: str
    hook: str
    rationale: str
    segment_indices: List[int]
    start_time_display: str
    end_time_display: str
    duration_estimated_sec: float
    caption_text: str
    hashtags: List[str] = []

class ThematicAnalysisResponse(BaseModel):
    file_id: int
    summary: str
    themes: List[ThematicProposal]

class AssembleCutRequest(BaseModel):
    theme_ids: Optional[List[str]] = None
    segment_indices: Optional[List[int]] = None
    clip_title: Optional[str] = "corte_montado"
    include_subtitles: bool = True
    cut_padding_sec: Optional[float] = 0.28  # Respiro da vírgula / cadência pós-fala em segundos

class AssembleCutResponse(BaseModel):
    status: str
    video_path: str
    video_filename: str
    srt_path: Optional[str] = None
    srt_filename: Optional[str] = None
    duration_sec: float
    caption_copy: str
    segment_count: int
    theme_id: Optional[str] = None
    theme_title: Optional[str] = None
    material_id: Optional[int] = None
    folder_path: Optional[str] = None
    gdrive_synced: Optional[bool] = False
    gdrive_folder: Optional[str] = None

class AssembleBatchRequest(BaseModel):
    theme_ids: List[str]
    include_subtitles: bool = True
    cut_padding_sec: Optional[float] = 0.28

class AssembleBatchResponse(BaseModel):
    status: str
    total_assembled: int
    results: List[AssembleCutResponse]


class PhotoClipRequest(BaseModel):
    duration_sec: int = 6
    zoom_ratio: float = 1.08
    clip_title: Optional[str] = "reels_foto"

class CaptionOption(BaseModel):
    estilo: str
    texto: str
    tom: Optional[str] = None
    gancho: Optional[str] = None
    hashtags: List[str] = []

class PhotoClipResponse(BaseModel):
    status: str
    mode: Optional[str] = "video_clip"
    video_path: Optional[str] = None
    video_filename: Optional[str] = None
    duration_sec: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None
    format: str
    cuts_description: Optional[str] = None
    image_preview_url: Optional[str] = None
    titulo_editorial: Optional[str] = None
    resumo_conteudo: Optional[str] = None
    analise_estetica: Optional[str] = None
    opcoes_legendas: List[CaptionOption] = []
    material_id: Optional[int] = None
    notion_url: Optional[str] = None
    notion_page_id: Optional[str] = None
    message: Optional[str] = None


class SaveCoverRequest(BaseModel):
    data_url: str
    title: Optional[str] = "Capa"
    file_id: Optional[int] = None
    folder_path: Optional[str] = None
    video_path: Optional[str] = None
    format: Optional[str] = "png"
    source_art_filename: Optional[str] = None


class SpellcheckField(BaseModel):
    id: str
    label: str
    text: str


class SpellcheckRequest(BaseModel):
    fields: List[SpellcheckField]
    provider: Optional[str] = "gemini"


class CarouselSlideExportItem(BaseModel):
    filename: str
    data_url: str


class ExportCarouselFolderRequest(BaseModel):
    title: str
    slides: List[CarouselSlideExportItem]
    open_finder: Optional[bool] = False


class SaveCoverResponse(BaseModel):
    status: str
    file_path: str
    filename: str
    folder_path: str
    derived_id: Optional[int] = None
    gdrive_synced: Optional[bool] = False
    gdrive_path: Optional[str] = None


class GenerateCoverArtRequest(BaseModel):
    prompt: str
    asset_key: Optional[str] = None
    group_id: Optional[str] = None
    custom_instructions: Optional[str] = None
    aspect_ratio: Optional[str] = "9:16"
    file_id: Optional[int] = None


class GenerateCoverArtResponse(BaseModel):
    status: str
    image_url: str
    filename: str
    data_url: str
    prompt_used: str
    estimated_cost: Optional[str] = "$0.02 (Gemini Flash)"
    provider_mode: Optional[str] = "Vertex AI (Custo Mínimo)"


class SuggestCoverPromptRequest(BaseModel):
    theme: Optional[str] = None
    script_text: str
    preferred_style: Optional[str] = "auto"  # "auto", "tarot_silhouettes", "abstract_flares"
    file_id: Optional[int] = None


class SuggestCoverPromptResponse(BaseModel):
    status: str
    prompt: str
    negative_prompt: str
    archetype_rationale: str
    suggested_title: Optional[str] = None
    suggested_subtitle: Optional[str] = "DNZZ • ENSAIO ARQUETÍPICO"
    recommended_asset_key: Optional[str] = "tarot_master"
    provider_used: Optional[str] = "gemini"


class NotionConfigRequest(BaseModel):
    token: str
    database_id: str
    gdrive_path: Optional[str] = None
    auto_sync_gdrive: Optional[bool] = True


class NotionTestRequest(BaseModel):
    token: Optional[str] = None
    database_id: Optional[str] = None


class NotionConfigResponse(BaseModel):
    is_configured: bool
    database_id: Optional[str] = None
    has_token: bool
    gdrive_path: Optional[str] = None
    gdrive_detected: bool


class PublishNotionRequest(BaseModel):
    cover_image_path: Optional[str] = None
    caption_copy: Optional[str] = None
    title: Optional[str] = None
    image_path: Optional[str] = None


class PublishPhotoStudioRequest(BaseModel):
    file_id: int
    material_id: Optional[int] = None
    caption_copy: str
    title: Optional[str] = None
    video_path: Optional[str] = None
    video_filename: Optional[str] = None


class PublishNotionResponse(BaseModel):
    success: bool
    notion_url: Optional[str] = None
    notion_page_id: Optional[str] = None
    gdrive_synced: bool
    gdrive_folder: Optional[str] = None
    gdrive_web_url: Optional[str] = None
    files_copied: Optional[list] = []
    title: Optional[str] = None
    detail: Optional[str] = None


class AIConfigRequest(BaseModel):
    default_text_provider: Optional[str] = "gemini"
    anthropic_api_key: Optional[str] = None
    perplexity_api_key: Optional[str] = None


class FetchPautasRequest(BaseModel):
    page_or_db_id: str


class GenerateScriptRequest(BaseModel):
    pauta_title: str
    pauta_context: Optional[str] = None
    custom_instructions: Optional[str] = None
    duration_target: Optional[str] = "60s"
    provider: Optional[str] = "gemini"


class SaveScriptNotionRequest(BaseModel):
    script_data: Dict[str, Any]
    target_page_id: Optional[str] = None


class QuoteStatusUpdate(BaseModel):
    status: str
    posted_at: Optional[str] = None


class QuoteGenerateCaptionRequest(BaseModel):
    custom_instructions: Optional[str] = None
    provider: Optional[str] = "gemini"


class QuotePublishNotionRequest(BaseModel):
    target_page_id: Optional[str] = None


class StyleLearnRequest(BaseModel):
    category: str
    original_text: str
    corrected_text: str
    custom_note: Optional[str] = None
    manual_rule: Optional[str] = None
    provider: Optional[str] = "gemini"


class StyleLearningUpdateRequest(BaseModel):
    learned_rule: Optional[str] = None
    rationale: Optional[str] = None
    is_active: Optional[bool] = None


class IndexRunRequest(BaseModel):
    theme_name: str
    raw_questions_text: str
    provider: Optional[str] = "gemini"
    background: bool = True


class StudioGenerateRequest(BaseModel):
    format_type: str  # "video_longo" | "video_curto" | "carrossel" | "texto_4_steps"
    theme_title: str
    conceito_chave: Optional[str] = None
    perguntas_publico: List[str] = []
    conteudos_anteriores: List[str] = []
    citacoes_readwise: List[str] = []
    livros_l: List[str] = []
    custom_instructions: Optional[str] = None
    objective: Optional[str] = None
    omit_book_author: bool = False
    seed_prompt: Optional[str] = None
    counterintuitive_hook: bool = False
    full_metaphor_mode: bool = False
    metaphor_subject: Optional[str] = None
    provider: Optional[str] = "gemini"


class StudioAnalyzeObjectivesRequest(BaseModel):
    theme_title: str
    conceito_chave: Optional[str] = None
    perguntas_publico: List[str] = []
    conteudos_anteriores: List[str] = []
    citacoes_readwise: List[str] = []
    omit_book_author: bool = False
    provider: Optional[str] = "gemini"


class StudioAuditStepsRequest(BaseModel):
    format_type: str
    script_text: str
    objective: str
    theme_title: str
    conceito_chave: Optional[str] = None
    conteudos_anteriores: List[str] = []
    citacoes_readwise: List[str] = []
    livros_l: List[str] = []
    omit_book_author: bool = False
    provider: Optional[str] = "gemini"


class BDLivrosPromptRequest(BaseModel):
    tema: str
    conceito_chave: Optional[str] = ""
    perguntas_publico: List[str] = []
    a_resumo: List[str] = []
    r_citacoes: List[str] = []
    objetivo: Any = "obj1_espelho"
    livros: List[int] = []
    tipos: List[str] = ["conexao"]
    resposta_anterior: Optional[str] = ""


class BDLivrosUsoRequest(BaseModel):
    livros: List[int]
    tema: str
    objetivo: Any = 1
    tipo_pergunta: str = "conexao"


class StudioPhotoCaptionRequest(BaseModel):
    file_id: int
    bias: str = "inspirar"  # "inspirar" | "agendar_tarot"
    custom_instructions: Optional[str] = None
    provider: Optional[str] = "gemini"


class StudioSaveNotionRequest(BaseModel):
    format_type: str
    title: str
    main_text: Optional[str] = None
    slides: List[Dict[str, Any]] = []
    caption_text: str
    hashtags: List[str] = []
    cover_prompt: Optional[str] = None
    cover_file_path: Optional[str] = None
    cover_image_ref: Optional[str] = None
    bias: Optional[str] = None
    produto: Optional[str] = None
    objetivo: Optional[str] = None
    tipo_conteudo: Optional[str] = None
    status_notion: Optional[str] = None
    data_gravar: Optional[str] = None
    data_publicacao: Optional[str] = None
    quote_id: Optional[int] = None
    file_id: Optional[int] = None
    video_path: Optional[str] = None
    target_page_id: Optional[str] = None
    sync_drive: bool = True


class ComposeCoverPromptRequest(BaseModel):
    style_group: str = "tarot_silhouettes"  # "tarot_silhouettes" | "abstract_flares"
    pose_or_element: str = "levitating"
    lighting_mood: str = "starburst_prismatic"
    framing: str = "medium_profile"
    theme: Optional[str] = None
    script_text: Optional[str] = None


class UsageLogCreateRequest(BaseModel):
    item_type: str  # "foto" | "frase" | "tema" | "conteudo"
    identifier: str
    title: Optional[str] = None
    format_type: Optional[str] = None
    notion_url: Optional[str] = None
    gdrive_url: Optional[str] = None
    notes: Optional[str] = None
    quote_id: Optional[int] = None


class ExportStaticVideoRequest(BaseModel):
    data_url: str
    title: Optional[str] = "capa_estatica"
    duration_sec: int = 8


class AnimatedFrameItem(BaseModel):
    data_url: str
    duration_sec: float


class ExportAnimatedVideoRequest(BaseModel):
    frames: List[AnimatedFrameItem]
    title: Optional[str] = "frase_animada"


class BDLivrosRankearRequest(BaseModel):
    tema: str = ""
    subtema: str = ""
    objetivo: Any = "obj1_espelho"
    instrucao_extra: str = ""
    provider: Optional[str] = "gemini"








