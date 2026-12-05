import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Sparkles,
  Film,
  Zap,
  Layers,
  Quote,
  Camera,
  Check,
  Copy,
  Brain,
  Send,
  ExternalLink,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  Sliders,
  Wand2,
  Search,
  Shuffle,
  CheckCircle2,
  FolderOpen,
} from 'lucide-react';
import OperationProgressBar from './OperationProgressBar';
import CoverStudioModal from './CoverStudioModal';
import SpellcheckPanel, { runSpellcheck } from './SpellcheckPanel';
import BDLivrosRouterPanel from './BDLivrosRouterPanel';

const API_BASE = '/api';

const FORMAT_OPTIONS = [
  {
    id: 'video_longo',
    label: 'Vídeo Longo (~2 min)',
    subtitle: 'Monólogo falado em 4 atos para teleprompter.',
    chips: ['Roteiro 2min', 'Descrição', 'Capa 9:16'],
    icon: Film,
    hasCover: true,
  },
  {
    id: 'video_curto',
    label: 'Vídeo Curto (~20 seg)',
    subtitle: 'Pílula direta com gancho magnético e virada.',
    chips: ['Roteiro 20s', 'Descrição', 'Capa 9:16'],
    icon: Zap,
    hasCover: true,
  },
  {
    id: 'carrossel',
    label: 'Carrossel (Texto + Artes 4:5)',
    subtitle: 'Slides estruturados + artes 4:5 (capa, conteúdo e final).',
    chips: ['Slides', 'Descrição', 'Artes 4:5'],
    icon: Layers,
    hasCover: true,
  },
  {
    id: 'frase_readwise',
    label: 'Frase do Readwise',
    subtitle: 'Citações já separadas do seu acervo literário.',
    chips: ['Citação', 'Descrição', 'Arte/Capa'],
    icon: Quote,
    hasCover: true,
  },
  {
    id: 'foto_autoral',
    label: 'Foto Minha (Galeria)',
    subtitle: 'Legenda reflexiva com viés Inspirar ou Agendar Tarot.',
    chips: ['Foto', 'Viés', 'Descrição'],
    icon: Camera,
    hasCover: false,
  },
  {
    id: 'texto_4_steps',
    label: 'Gerador de Texto (4 Steps)',
    subtitle: '4 Steps + Objetivo + Prompt-semente (gancho livre, contraintuitivo ou metáfora).',
    chips: ['4 Steps', 'Prompt-Semente', 'Metáfora / Contraintuitivo'],
    icon: Sparkles,
    hasCover: true,
  },
];

const EDITORIAL_OBJECTIVES = [
  { id: 'obj1_espelho', label: '1. Espelho / Identificação', hint: 'Conexão imediata ("isso sou eu")' },
  { id: 'obj2_quebra_crenca', label: '2. Quebra de Crença', hint: 'Desmistificar erro ou objeção' },
  { id: 'obj3_valor_simbolico', label: '3. Valor Simbólico', hint: 'Significado além do funcional' },
  { id: 'obj4_autoridade_viva', label: '4. Autoridade Viva', hint: 'Vivência real do ofício' },
  { id: 'obj5_pequeno_compromisso', label: '5. Pequeno Compromisso', hint: 'Micro-ação prática hoje' },
  { id: 'obj6_compartilhamento', label: '6. Compartilhamento', hint: 'Empatia pura e similaridade' },
];

const COVER_OPTIONS_BY_STYLE = {
  tarot_silhouettes: {
    poseLabel: 'Postura / Símbolo:',
    poses: [
      { id: 'levitating', label: 'Flutuando no Vazio' },
      { id: 'profile_contemplative', label: 'Perfil Contemplativo' },
      { id: 'kneeling', label: 'Ajoelhada em Introspecção' },
      { id: 'arms_open', label: 'Braços Abertos para a Luz' },
      { id: 'mirror_orb', label: 'Segurando Orbe/Prisma' },
    ],
    lightings: [
      { id: 'starburst_prismatic', label: 'Starburst no Coração + Prisma' },
      { id: 'rim_amber_cobalt', label: 'Rim Light Âmbar & Cobalto' },
      { id: 'volumetric_fog', label: 'Névoa Volumétrica & Cáusticas' },
      { id: 'minimal_low_key', label: 'Low-Key Minimalista Cobre/Esmeralda' },
    ],
    framings: [
      { id: 'medium_profile', label: 'Plano Médio (Hasselblad)' },
      { id: 'wide_void', label: 'Plano Aberto no Vazio Preto' },
      { id: 'close_silhouette', label: 'Close no Contorno de Luz' },
    ],
  },
  abstract_flares: {
    poseLabel: 'Elemento Óptico (Sem Figura):',
    poses: [
      { id: 'abstract_linear', label: 'Feixes Lineares Cruzados' },
      { id: 'abstract_fan', label: 'Feixe em Leque (Arco-Íris)' },
      { id: 'abstract_diagonal', label: 'Diagonal Marcada de Luz' },
      { id: 'abstract_caustics', label: 'Cáusticas Orgânicas Difusas' },
    ],
    lightings: [
      { id: 'dark_espresso', label: 'Dark Espresso + Cobre & Cobalto' },
      { id: 'indigo_soft', label: 'Índigo Profundo + Espectro Suave' },
      { id: 'minimal_low_key', label: 'Preto Absoluto + Cobre/Esmeralda' },
    ],
    framings: [
      { id: 'wide_void', label: 'Minimalista com Espaço Negativo' },
      { id: 'macro_prism', label: 'Macro Óptico de Prisma' },
      { id: 'analog_grain', label: 'Textura Analógica Fine-Art' },
    ],
  },
};

const QUOTE_THEMES = [
  { id: 'all', label: '✨ Todos os Temas' },
  { id: 'Psicologia & Psicanálise', label: '🧠 Psicologia' },
  { id: 'Consciência & Espiritualidade', label: '🌿 Consciência' },
  { id: 'Arquétipos, Mitologia & Tarot', label: '🃏 Arquétipos & Tarot' },
  { id: 'A Sombra, Vulnerabilidade & Cura', label: '⚔️ Sombra & Cura' },
  { id: 'Propósito, Disciplina & Ação', label: '👑 Propósito' },
  { id: 'Arte, Criação & Olhar Poético', label: '🎨 Arte & Olhar' },
  { id: 'Comunicação & Vínculos', label: '🤝 Comunicação' },
];

export default function UnifiedStudio({
  addToast,
  selectedGlobalAiProvider = 'gemini',
  preselectedPhoto = null,
  exportedCover = null,
  notionDraft = null,
  onClearNotionDraft,
  onPickPhotoFromGallery,
  onOpenCoverStudio,
  onOpenStyleMemory,
}) {
  const [step, setStep] = useState(1); // 1: Formato, 2: Matéria-prima, 3: Texto & Aprendizado, 4: Capa & Salvar
  const [formatType, setFormatType] = useState('');

  // Index Themes (for video_longo, video_curto, carrossel)
  const [indexedThemes, setIndexedThemes] = useState([]);
  const [loadingThemes, setLoadingThemes] = useState(false);
  const [selectedThemeKey, setSelectedThemeKey] = useState('');
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [freeThemeTitle, setFreeThemeTitle] = useState('');
  const [selectedConteudos, setSelectedConteudos] = useState([]);
  const [selectedReadwise, setSelectedReadwise] = useState([]);
  const [customInstructions, setCustomInstructions] = useState('');
  const [selectedObjective, setSelectedObjective] = useState('obj1_espelho');
  const [omitBookAuthor, setOmitBookAuthor] = useState(false);
  const [objectiveAnalysis, setObjectiveAnalysis] = useState(null);
  const [analyzingObjectives, setAnalyzingObjectives] = useState(false);
  const [stepsAudit, setStepsAudit] = useState(null);
  const [auditingSteps, setAuditingSteps] = useState(false);

  // Readwise Quotes (for frase_readwise)
  const [quotesList, setQuotesList] = useState([]);
  const [quoteSearch, setQuoteSearch] = useState('');
  const [quoteThemeFilter, setQuoteThemeFilter] = useState('all');
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState(null);

  // Gallery Photos (for foto_autoral)
  const [photosList, setPhotosList] = useState([]);
  const [photoSearch, setPhotoSearch] = useState('');
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(preselectedPhoto);
  const [photoBias, setPhotoBias] = useState('inspirar'); // 'inspirar' | 'agendar_tarot'

  // Generated & Edited Content (Step 3)
  const [generating, setGenerating] = useState(false);
  const [contentTitle, setContentTitle] = useState('');
  const [originalMainText, setOriginalMainText] = useState('');
  const [mainText, setMainText] = useState('');
  const [slides, setSlides] = useState([]);
  const [originalCaption, setOriginalCaption] = useState('');
  const [captionText, setCaptionText] = useState('');
  const [hashtags, setHashtags] = useState([]);
  const [learningCategory, setLearningCategory] = useState(null);
  const [learningNote, setLearningNote] = useState('');
  const [lastLearnedFeedback, setLastLearnedFeedback] = useState(null);
  const [activeStyleRules, setActiveStyleRules] = useState({ roteiro: [], descricao: [] });
  const [livrosLBlocks, setLivrosLBlocks] = useState([]);
  const [selectedLivrosL, setSelectedLivrosL] = useState([]);

  const handleOpenNotebookLM = useCallback(async (mode = 'afinamento') => {
    const nlmUrl = 'https://notebooklm.google.com/';
    const topicLabel = selectedTopic?.tema || freeThemeTitle?.trim() || contentTitle?.trim() || selectedThemeKey?.replace(/_/g, ' ') || 'Tema DNZZ';
    const draftPreview = (mainText || '').trim().slice(0, 1400);
    const promptText = `Usando APENAS as fontes selecionadas, ajude a afinar e aprofundar este rascunho sobre "${topicLabel}":\n\n${draftPreview || '[COLE SEU RASCUNHO AQUI]'}\n\nTraga:\n1. 2 citações literais curtas (com livro e capítulo/página) que fortaleçam a tese.\n2. 1 história, caso clínico ou metáfora concreta das fontes para elevar o gancho.\n3. 1 tensão ou contraste entre autores que torne o roteiro mais original.`;
    try {
      await navigator.clipboard.writeText(promptText);
      addToast?.('Prompt copiado! Cole com Cmd+V no NotebookLM — LIVROS.', 'success');
    } catch {
      addToast?.('Abrindo NotebookLM — LIVROS.', 'info');
    }
    window.open(nlmUrl, '_blank', 'noopener,noreferrer');
  }, [selectedTopic, freeThemeTitle, contentTitle, selectedThemeKey, mainText, addToast]);
  const [showActiveRulesPreview, setShowActiveRulesPreview] = useState(false);
  const [usedLogSets, setUsedLogSets] = useState({ fotos: [], temas: [], frases: [] });
  const [usageLogItems, setUsageLogItems] = useState([]);
  const [togglingUsedTema, setTogglingUsedTema] = useState(null);
  const [markingUsed, setMarkingUsed] = useState(false);
  const [markedUsedDone, setMarkedUsedDone] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  // Flexible Cover Studio (Step 4)
  const [coverMode, setCoverMode] = useState('acervo'); // 'acervo' | 'ia'
  const [coverStyleGroup, setCoverStyleGroup] = useState('tarot_silhouettes');
  const [coverPose, setCoverPose] = useState('levitating');
  const [coverLighting, setCoverLighting] = useState('starburst_prismatic');
  const [coverFraming, setCoverFraming] = useState('medium_profile');
  const [coverPrompt, setCoverPrompt] = useState('');
  const [generatingCoverArt, setGeneratingCoverArt] = useState(false);
  const [generatedCoverImage, setGeneratedCoverImage] = useState(null);
  const [acervoCoverAssets, setAcervoCoverAssets] = useState([]);
  const [selectedAcervoCoverKey, setSelectedAcervoCoverKey] = useState(null);

  // Notion Save
  const [notionProduto, setNotionProduto] = useState('DNZZ - Geral');
  const [notionTipoConteudo, setNotionTipoConteudo] = useState('Vídeo longo');
  const [notionStatus, setNotionStatus] = useState('Programado');
  const [notionObjetivo, setNotionObjetivo] = useState('');
  const [notionDataGravar, setNotionDataGravar] = useState('');
  const [notionDataPublicacao, setNotionDataPublicacao] = useState('');
  const [localExportedCover, setLocalExportedCover] = useState(null);
  const coverStudioRef = useRef(null);
  const [savingNotion, setSavingNotion] = useState(false);
  const [savedNotionUrl, setSavedNotionUrl] = useState(null);
  const [studioVideoPath, setStudioVideoPath] = useState(null);
  const [spellchecking, setSpellchecking] = useState(false);
  const [spellcheckReport, setSpellcheckReport] = useState(null);
  const [seedPrompt, setSeedPrompt] = useState('');
  const [counterintuitiveHook, setCounterintuitiveHook] = useState(false);
  const [fullMetaphorMode, setFullMetaphorMode] = useState(false);
  const [metaphorSubject, setMetaphorSubject] = useState('');

  useEffect(() => {
    const tipoMap = {
      video_longo: 'Vídeo longo',
      video_curto: 'video curto',
      carrossel: 'Carrossel',
      frase_readwise: 'Post de frase única',
      foto_autoral: 'Post de frase única',
    };
    setNotionTipoConteudo(tipoMap[formatType] || 'Post de frase única');
  }, [formatType]);

  const currentFormatMeta = FORMAT_OPTIONS.find((f) => f.id === formatType) || FORMAT_OPTIONS[0];

  const loadIndexedThemes = useCallback(async () => {
    setLoadingThemes(true);
    try {
      const res = await fetch(`${API_BASE}/index/themes`);
      if (res.ok) {
        const data = await res.json();
        const list = data.themes || [];
        setIndexedThemes(list);
        if (list.length > 0 && !selectedThemeKey) {
          setSelectedThemeKey(list[0].theme_key);
        }
      }
    } catch (e) {
      console.error('Erro ao carregar temas indexados:', e);
    } finally {
      setLoadingThemes(false);
    }
  }, [selectedThemeKey]);

  const loadQuotes = useCallback(async (random = false) => {
    setLoadingQuotes(true);
    try {
      const params = new URLSearchParams({ status: 'disponivel', page_size: '18' });
      if (quoteThemeFilter !== 'all') params.append('theme', quoteThemeFilter);
      if (quoteSearch.trim()) params.append('search', quoteSearch.trim());
      if (random) params.append('random', 'true');
      const res = await fetch(`${API_BASE}/quotes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuotesList(data.quotes || []);
      }
    } catch (e) {
      console.error('Erro ao buscar citações:', e);
    } finally {
      setLoadingQuotes(false);
    }
  }, [quoteSearch, quoteThemeFilter]);

  const loadPhotos = useCallback(async () => {
    setLoadingPhotos(true);
    try {
      const params = new URLSearchParams({ media_type: 'image', limit: '24' });
      if (photoSearch.trim()) params.append('search', photoSearch.trim());
      const res = await fetch(`${API_BASE}/files?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setPhotosList(data.items || data.files || []);
      }
    } catch (e) {
      console.error('Erro ao buscar fotos:', e);
    } finally {
      setLoadingPhotos(false);
    }
  }, [photoSearch]);

  const loadAcervoCovers = useCallback(async () => {
    try {
      const [catRes, genRes] = await Promise.all([
        fetch(`${API_BASE}/cover-studio/catalog`),
        fetch(`${API_BASE}/cover-studio/generated-arts`),
      ]);
      const items = [];
      if (catRes.ok) {
        const catData = await catRes.json();
        for (const g of catData.groups || []) {
          for (const opt of g.options || []) {
            items.push({
              id: `asset_${opt.asset_key}`,
              label: opt.title,
              url: `${API_BASE}/cover-studio/asset/${opt.asset_key}`,
              prompt: opt.prompt,
              source: 'Acervo DNZZ',
            });
          }
        }
      }
      if (genRes.ok) {
        const genData = await genRes.json();
        for (const art of (genData.items || genData.arts || []).slice(0, 24)) {
          items.push({
            id: `gen_${art.filename}`,
            label: art.filename,
            url: art.image_url,
            prompt: '',
            source: art.source === 'material_ia' ? 'Acervo IA' : 'Gerada antes',
          });
        }
      }
      setAcervoCoverAssets(items);
    } catch (e) {
      console.error('Erro ao carregar artes do acervo:', e);
    }
  }, []);

  useEffect(() => {
    if (step === 4 && currentFormatMeta.hasCover && acervoCoverAssets.length === 0) {
      loadAcervoCovers();
    }
  }, [step, currentFormatMeta.hasCover, acervoCoverAssets.length, loadAcervoCovers]);

  useEffect(() => {
    if (preselectedPhoto) {
      setSelectedPhoto(preselectedPhoto);
      setFormatType('foto_autoral');
      setStep(2);
    }
  }, [preselectedPhoto]);

  useEffect(() => {
    if (notionDraft) {
      setFormatType(notionDraft.formatType || 'foto_autoral');
      setSelectedPhoto(notionDraft.selectedPhoto || null);
      setContentTitle(notionDraft.title || '');
      setCaptionText(notionDraft.captionText || '');
      setHashtags(notionDraft.hashtags || []);
      setStudioVideoPath(notionDraft.videoPath || null);
      setSavedNotionUrl(null);
      setMarkedUsedDone(false);
      setNotionTipoConteudo(notionDraft.videoPath ? 'video curto' : 'Post de frase única');
      setStep(5);
      if (onClearNotionDraft) onClearNotionDraft();
    }
  }, [notionDraft, onClearNotionDraft]);

  useEffect(() => {
    if (exportedCover) {
      if (exportedCover.data_url) {
        setGeneratedCoverImage(exportedCover.data_url);
      }
      if (exportedCover.filename) {
        setCoverPrompt((prev) =>
          prev || `Capa editada e salva no acervo: ${exportedCover.filename}`
        );
      }
    }
  }, [exportedCover]);

  const loadActiveStyleRules = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/style-memory?active_only=true`);
      if (res.ok) {
        const data = await res.json();
        const items = data.items || [];
        setActiveStyleRules({
          roteiro: items.filter((i) => i.category === 'roteiro').slice(0, 12),
          descricao: items.filter((i) => i.category === 'descricao').slice(0, 12),
        });
      }
    } catch (e) {
      console.error('Erro ao carregar regras ativas de estilo:', e);
    }
  }, []);

  const loadUsedLogSets = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/usage-log?limit=500`);
      if (res.ok) {
        const data = await res.json();
        setUsageLogItems(data.items || []);
        setUsedLogSets({
          fotos: data.used_fotos || [],
          temas: data.used_temas || [],
          frases: data.used_frases || [],
        });
      }
    } catch (e) {
      console.error('Erro ao carregar log de conteúdos usados:', e);
    }
  }, []);

  useEffect(() => {
    loadIndexedThemes();
    loadActiveStyleRules();
    loadUsedLogSets();
  }, [loadIndexedThemes, loadActiveStyleRules, loadUsedLogSets]);

  useEffect(() => {
    if (step === 2) {
      loadActiveStyleRules();
    }
  }, [step, loadActiveStyleRules]);

  useEffect(() => {
    if (step === 2 && formatType === 'frase_readwise') {
      loadQuotes(false);
    }
  }, [step, formatType, quoteThemeFilter, loadQuotes]);

  useEffect(() => {
    if (step === 2 && formatType === 'frase_readwise' && quotesList.length === 0) {
      loadQuotes();
    }
    if (step === 2 && formatType === 'foto_autoral' && photosList.length === 0) {
      loadPhotos();
    }
  }, [step, formatType, quotesList.length, photosList.length, loadQuotes, loadPhotos]);

  const activeThemeGroup = indexedThemes.find((t) => t.theme_key === selectedThemeKey);

  const handleSelectTopic = (topic, themeKeyOverride = null) => {
    if (themeKeyOverride) setSelectedThemeKey(themeKeyOverride);
    setSelectedTopic(topic);
    setFreeThemeTitle(topic.tema);
    setSelectedConteudos(topic.conteudos_anteriores?.slice(0, 2) || []);
    setSelectedReadwise(topic.citacoes_readwise?.slice(0, 2) || []);
    setObjectiveAnalysis(null);
  };

  const handleThemeTitleInputChange = (val) => {
    setFreeThemeTitle(val);
    const norm = val.trim().toLowerCase();
    if (!norm) {
      setSelectedTopic(null);
      return;
    }
    for (const grp of indexedThemes) {
      const exact = (grp.topics || []).find((t) => (t.tema || '').trim().toLowerCase() === norm);
      if (exact) {
        if (selectedThemeKey !== grp.theme_key) setSelectedThemeKey(grp.theme_key);
        if (selectedTopic?.tema !== exact.tema) {
          setSelectedTopic(exact);
          setSelectedConteudos(exact.conteudos_anteriores?.slice(0, 2) || []);
          setSelectedReadwise(exact.citacoes_readwise?.slice(0, 2) || []);
        }
        return;
      }
    }
  };

  const themeSearchTerm = freeThemeTitle.trim().toLowerCase();
  const isFilteringByTypedTitle =
    Boolean(themeSearchTerm) && (!selectedTopic || selectedTopic.tema.trim().toLowerCase() !== themeSearchTerm);
  const displayedTopics = isFilteringByTypedTitle
    ? indexedThemes.flatMap((grp) =>
        (grp.topics || [])
          .filter(
            (t) =>
              (t.tema || '').toLowerCase().includes(themeSearchTerm) ||
              (t.conceito_chave || '').toLowerCase().includes(themeSearchTerm)
          )
          .map((t) => ({ ...t, _themeKey: grp.theme_key, _themeLabel: grp.label }))
      )
    : (activeThemeGroup?.topics || []).map((t) => ({
        ...t,
        _themeKey: activeThemeGroup.theme_key,
        _themeLabel: activeThemeGroup.label,
      }));

  const toggleSelection = (item, list, setter) => {
    setObjectiveAnalysis(null);
    if (list.includes(item)) {
      setter(list.filter((i) => i !== item));
    } else {
      setter([...list, item]);
    }
  };

  const handleAnalyzeObjectives = async () => {
    const themeTitle = (freeThemeTitle || selectedTopic?.tema || '').trim();
    if (!themeTitle) {
      addToast('Escolha um tema do Index ou digite um tema livre primeiro.', 'warning');
      return;
    }
    setAnalyzingObjectives(true);
    try {
      const res = await fetch(`${API_BASE}/studio/analyze-objectives`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme_title: themeTitle,
          conceito_chave: selectedTopic?.conceito_chave || undefined,
          perguntas_publico: selectedTopic?.perguntas || [],
          conteudos_anteriores: selectedConteudos,
          citacoes_readwise: selectedReadwise,
          provider: selectedGlobalAiProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro ao analisar objetivos.');
      const analysis = data.analysis || {};
      setObjectiveAnalysis(analysis);
      if (analysis.melhor_objetivo_id) {
        setSelectedObjective(analysis.melhor_objetivo_id);
      }
      addToast('Aderência dos 6 Objetivos calculada (escala 1 a 4)!', 'success');
    } catch (e) {
      addToast(e.message || 'Erro ao analisar objetivos.', 'error');
    } finally {
      setAnalyzingObjectives(false);
    }
  };

  const handleAuditSteps = async () => {
    const themeTitle = (freeThemeTitle || selectedTopic?.tema || contentTitle || '').trim();
    const isPhoto = formatType === 'foto_autoral';
    const targetText = isPhoto ? captionText : mainText;
    if (!targetText.trim()) {
      addToast(
        isPhoto
          ? 'Gere ou escreva a legenda antes de passar pelos 4 Steps.'
          : 'Gere ou escreva um roteiro antes de passar pela Esteira.',
        'warning'
      );
      return;
    }
    setAuditingSteps(true);
    try {
      const res = await fetch(`${API_BASE}/studio/audit-steps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format_type: formatType,
          script_text: targetText,
          objective: isPhoto ? undefined : selectedObjective,
          theme_title: themeTitle || 'Tema DNZZ',
          conceito_chave: selectedTopic?.conceito_chave || undefined,
          conteudos_anteriores: selectedConteudos,
          citacoes_readwise: selectedReadwise,
          livros_l: selectedLivrosL,
          omit_book_author: omitBookAuthor,
          provider: selectedGlobalAiProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro na auditoria da Esteira.');
      setStepsAudit(data.audit || null);
      addToast(isPhoto ? 'Legenda auditada nos 4 Steps!' : 'Roteiro auditado nos 4 Steps!', 'success');
    } catch (e) {
      addToast(e.message || 'Erro ao auditar nos 4 Steps.', 'error');
    } finally {
      setAuditingSteps(false);
    }
  };

  const handleGenerateContent = async () => {
    setGenerating(true);
    setSavedNotionUrl(null);
    setGeneratedCoverImage(null);
    setMarkedUsedDone(false);
    try {
      if (formatType === 'frase_readwise') {
        if (!selectedQuote) {
          addToast('Selecione uma citação do Readwise primeiro.', 'warning');
          setGenerating(false);
          return;
        }
        const res = await fetch(`${API_BASE}/quotes/${selectedQuote.id}/generate-caption`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            custom_instructions: customInstructions.trim() || undefined,
            provider: selectedGlobalAiProvider,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Erro ao gerar descrição da frase.');
        const cap = data.caption || {};
        const quoteBlock = `"${selectedQuote.quote_text}"\n— ${selectedQuote.author} (${selectedQuote.book_title})`;
        const leg = data.quote?.generated_caption || cap.texto_legenda || data.texto_legenda || '';
        setContentTitle(`${selectedQuote.author} — ${selectedQuote.book_title}`);
        setOriginalMainText(quoteBlock);
        setMainText(quoteBlock);
        setSlides([]);
        setOriginalCaption(leg);
        setCaptionText(leg);
        setHashtags(cap.hashtags || ['#dnzz']);
        setNotionProduto('DNZZ - Geral');
        setNotionObjetivo(
          `Inspirar e gerar consciência com citação de ${selectedQuote.author || 'acervo Readwise'}`
        );
        setStep(3);
      } else if (formatType === 'foto_autoral') {
        if (!selectedPhoto) {
          addToast('Selecione uma foto da sua galeria primeiro.', 'warning');
          setGenerating(false);
          return;
        }
        const res = await fetch(`${API_BASE}/studio/photo-caption`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file_id: selectedPhoto.id,
            bias: photoBias,
            custom_instructions: customInstructions.trim() || undefined,
            provider: selectedGlobalAiProvider,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Erro ao gerar descrição da foto.');
        setContentTitle(data.titulo || selectedPhoto.filename);
        setOriginalMainText('');
        setMainText('');
        setSlides([]);
        setOriginalCaption(data.texto_legenda || '');
        setCaptionText(data.texto_legenda || '');
        setHashtags(data.hashtags || ['#dnzz']);
        if (photoBias === 'agendar_tarot') {
          setNotionProduto('Tarot');
          setNotionObjetivo('Agendar sessão de Tarot');
        } else {
          setNotionProduto('Fine Art');
          setNotionObjetivo('Gerar conexão estética e consciência através de fotografia autoral');
        }
        setStep(3);
      } else {
        const is4StepsText = formatType === 'texto_4_steps';
        const themeTitle = (freeThemeTitle || selectedTopic?.tema || (is4StepsText ? seedPrompt.slice(0, 70) : '')).trim();
        if (!themeTitle) {
          addToast(
            is4StepsText
              ? 'Digite um tema ou um prompt-semente para gerar o texto.'
              : 'Escolha um tema do Index ou digite um tema livre.',
            'warning'
          );
          setGenerating(false);
          return;
        }
        const res = await fetch(`${API_BASE}/studio/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            format_type: formatType,
            theme_title: themeTitle,
            conceito_chave: is4StepsText ? undefined : (selectedTopic?.conceito_chave || undefined),
            perguntas_publico: is4StepsText ? [] : (selectedTopic?.perguntas || []),
            conteudos_anteriores: is4StepsText ? [] : selectedConteudos,
            citacoes_readwise: is4StepsText ? [] : selectedReadwise,
            livros_l: selectedLivrosL,
            custom_instructions: customInstructions.trim() || undefined,
            objective: selectedObjective,
            omit_book_author: omitBookAuthor,
            seed_prompt: is4StepsText ? (seedPrompt.trim() || undefined) : undefined,
            counterintuitive_hook: is4StepsText ? counterintuitiveHook : false,
            full_metaphor_mode: is4StepsText ? fullMetaphorMode : false,
            metaphor_subject: is4StepsText && fullMetaphorMode ? (metaphorSubject.trim() || undefined) : undefined,
            provider: selectedGlobalAiProvider,
          }),
        });
        setStepsAudit(null);
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Erro ao gerar conteúdo.');
        const c = data.content || {};
        const formattedSlides = (c.slides || []).map((s) => ({ ...s }));
        const mainStr =
          formatType === 'carrossel' && formattedSlides.length > 0
            ? formattedSlides
                .map((s, idx) => {
                  const head = `Slide ${s.numero ?? idx + 1}${s.papel ? ` (${s.papel})` : ''}`;
                  const titlePart = s.titulo ? `: ${s.titulo}` : '';
                  const bodyPart = s.corpo ? `\n${s.corpo}` : '';
                  return `${head}${titlePart}${bodyPart}`.trim();
                })
                .join('\n\n')
            : c.main_text || '';
        setContentTitle(c.titulo || themeTitle);
        setOriginalMainText(mainStr);
        setMainText(mainStr);
        setSlides(formattedSlides);
        setOriginalCaption(c.caption_text || '');
        setCaptionText(c.caption_text || '');
        setHashtags(c.hashtags || ['#dnzz']);
        setNotionProduto(c.produto_sugerido || 'DNZZ - Geral');
        setNotionObjetivo(
          c.objetivo_sugerido ||
            (formatType === 'carrossel'
              ? `Educar e gerar conexão sobre ${c.titulo || themeTitle}`
              : `Despertar consciência e reflexão sobre ${c.titulo || themeTitle}`)
        );
        setStep(3);
      }
      addToast('Conteúdo gerado com as diretrizes DNZZ!', 'success');
    } catch (e) {
      addToast(e.message, 'danger');
    } finally {
      setGenerating(false);
    }
  };

  const handleLearnFromEdit = async (category) => {
    const orig = category === 'roteiro' ? originalMainText : originalCaption;
    const corr = category === 'roteiro' ? mainText : captionText;
    if (!orig || !corr || orig.trim() === corr.trim()) {
      addToast('Faça alguma alteração no texto antes de registrar o aprendizado.', 'warning');
      return;
    }
    setLearningCategory(category);
    try {
      const res = await fetch(`${API_BASE}/style-memory/learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          original_text: orig,
          corrected_text: corr,
          custom_note: learningNote.trim() || null,
          provider: selectedGlobalAiProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro ao registrar aprendizado.');
      if (category === 'roteiro') setOriginalMainText(corr);
      else setOriginalCaption(corr);
      setLearningNote('');
      setLastLearnedFeedback({
        category,
        rule: data?.item?.learned_rule || 'Regra registrada com sucesso.',
      });
      addToast(`Aprendizado salvo na Memória de Estilo (${category})!`, 'success');
    } catch (e) {
      addToast(e.message, 'danger');
    } finally {
      setLearningCategory(null);
    }
  };

  const handleComposeCoverPrompt = async (overrides = {}) => {
    const styleGrp = overrides.style_group ?? coverStyleGroup;
    const poseVal = overrides.pose_or_element ?? coverPose;
    const lightVal = overrides.lighting_mood ?? coverLighting;
    const frameVal = overrides.framing ?? coverFraming;
    try {
      const res = await fetch(`${API_BASE}/cover-studio/compose-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          style_group: styleGrp,
          pose_or_element: poseVal,
          lighting_mood: lightVal,
          framing: frameVal,
          theme: contentTitle,
          script_text: mainText,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCoverPrompt(data.prompt || '');
        if (Object.keys(overrides).length === 0) {
          addToast('Prompt de capa DNZZ atualizado (custo zero)!', 'success');
        }
      }
    } catch (e) {
      addToast(`Erro ao compor prompt: ${e.message}`, 'danger');
    }
  };

  const handleCoverStyleChange = (newStyle) => {
    const cfg = COVER_OPTIONS_BY_STYLE[newStyle];
    const nextPose = cfg.poses[0].id;
    const nextLight = cfg.lightings[0].id;
    const nextFrame = cfg.framings[0].id;
    setCoverStyleGroup(newStyle);
    setCoverPose(nextPose);
    setCoverLighting(nextLight);
    setCoverFraming(nextFrame);
    handleComposeCoverPrompt({
      style_group: newStyle,
      pose_or_element: nextPose,
      lighting_mood: nextLight,
      framing: nextFrame,
    });
  };

  const handleGenerateCoverImage = async () => {
    if (!coverPrompt.trim()) {
      await handleComposeCoverPrompt();
    }
    setGeneratingCoverArt(true);
    try {
      const res = await fetch(`${API_BASE}/cover-studio/generate-ai-art`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: coverPrompt,
          theme_title: contentTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro ao gerar imagem de capa.');
      setGeneratedCoverImage(data.data_url || data.image_url);
      addToast('Capa 9:16 gerada!', 'success');
    } catch (e) {
      addToast(e.message, 'danger');
    } finally {
      setGeneratingCoverArt(false);
    }
  };

  const handleSaveToNotion = async () => {
    setSavingNotion(true);
    try {
      const res = await fetch(`${API_BASE}/studio/save-notion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format_type: formatType,
          title: contentTitle || 'Conteúdo DNZZ',
          main_text: mainText || undefined,
          slides: formatType === 'carrossel' ? slides : [],
          caption_text: captionText,
          hashtags,
          cover_prompt: coverPrompt || undefined,
          cover_file_path: (localExportedCover?.file_path || exportedCover?.file_path) || undefined,
          cover_image_ref: generatedCoverImage || undefined,
          bias: formatType === 'foto_autoral' ? photoBias : undefined,
          produto: notionProduto || (photoBias === 'agendar_tarot' ? 'Tarot' : 'DNZZ - Geral'),
          objetivo: notionObjetivo.trim() || undefined,
          tipo_conteudo: notionTipoConteudo || undefined,
          status_notion: notionStatus || undefined,
          data_gravar: notionDataGravar || undefined,
          data_publicacao: notionDataPublicacao || undefined,
          quote_id: formatType === 'frase_readwise' ? selectedQuote?.id : undefined,
          file_id: formatType === 'foto_autoral' ? selectedPhoto?.id : undefined,
          video_path: studioVideoPath || undefined,
          sync_drive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const errMsg = Array.isArray(data.detail)
          ? data.detail.map((d) => d.msg || JSON.stringify(d)).join(' | ')
          : data.detail || 'Erro ao salvar no Notion.';
        throw new Error(errMsg);
      }
      setSavedNotionUrl(data.notion_url);
      if (!markedUsedDone) {
        await handleMarkAsUsed(true);
      }
      addToast(
        data.gdrive_synced
          ? 'Salvo no Notion, sincronizado no Drive e marcado como enviado!'
          : 'Conteúdo salvo no Notion e marcado como enviado!',
        'success'
      );
    } catch (e) {
      addToast(e.message, 'danger');
    } finally {
      setSavingNotion(false);
    }
  };

  const copyText = (text, key) => {
    navigator.clipboard.writeText(text || '');
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleRevealSelectedPhotoFolder = async () => {
    if (!selectedPhoto?.id) return;
    try {
      const res = await fetch(`${API_BASE}/files/${selectedPhoto.id}/reveal`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Não foi possível abrir a pasta da foto.');
      addToast('Pasta da foto aberta no Finder!', 'success');
    } catch (e) {
      addToast(e.message, 'danger');
    }
  };

  const handleToggleTopicUsed = async (topicTitle, e) => {
    if (e) e.stopPropagation();
    if (!topicTitle || togglingUsedTema) return;
    setTogglingUsedTema(topicTitle);
    try {
      const existingItem = usageLogItems.find(
        (it) => it.item_type === 'tema' && it.identifier === topicTitle
      );
      const isAlreadyUsed = usedLogSets.temas.includes(topicTitle) || Boolean(existingItem);
      if (isAlreadyUsed && existingItem?.id) {
        const res = await fetch(`${API_BASE}/usage-log/${existingItem.id}`, { method: 'DELETE' });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.detail || 'Erro ao desmarcar tema.');
        }
        await loadUsedLogSets();
        addToast(`"${topicTitle}" desmarcado de Já Usado.`, 'info');
      } else if (!isAlreadyUsed) {
        const res = await fetch(`${API_BASE}/usage-log`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            item_type: 'tema',
            identifier: topicTitle,
            title: topicTitle,
            format_type: formatType,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Erro ao marcar tema como usado.');
        await loadUsedLogSets();
        addToast(`"${topicTitle}" marcado como Já Usado!`, 'success');
      }
    } catch (err) {
      addToast(err.message, 'danger');
    } finally {
      setTogglingUsedTema(null);
    }
  };

  const handleMarkAsUsed = async (silent = false) => {
    setMarkingUsed(true);
    try {
      let payload;
      if (formatType === 'foto_autoral' && selectedPhoto) {
        payload = {
          item_type: 'foto',
          identifier: selectedPhoto.filename,
          title: contentTitle || selectedPhoto.filename,
          format_type: formatType,
        };
      } else if (formatType === 'frase_readwise' && selectedQuote) {
        payload = {
          item_type: 'frase',
          identifier: `quote:${selectedQuote.id}`,
          title: contentTitle || `${selectedQuote.author} — ${selectedQuote.book_title}`,
          format_type: formatType,
          quote_id: selectedQuote.id,
        };
      } else {
        payload = {
          item_type: 'tema',
          identifier: selectedTopic?.tema || contentTitle || freeThemeTitle || 'Conteúdo DNZZ',
          title: contentTitle || freeThemeTitle || selectedTopic?.tema || 'Conteúdo DNZZ',
          format_type: formatType,
        };
      }
      const res = await fetch(`${API_BASE}/usage-log`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro ao registrar no log.');
      setMarkedUsedDone(true);
      await loadUsedLogSets();
      if (!silent) {
        addToast('Marcado no log como Já Usado!', 'success');
      }
    } catch (e) {
      if (!silent) {
        addToast(e.message, 'danger');
      }
    } finally {
      setMarkingUsed(false);
    }
  };

  const coverContextForCurrentFormat = useMemo(() => {
    if (formatType === 'carrossel') {
      const blocks = (mainText || '')
        .split(/\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean);
      const parsedSlides =
        blocks.length > 0
          ? blocks.map((blk, i) => {
              const firstLineEnd = blk.indexOf('\n');
              const firstLine = firstLineEnd >= 0 ? blk.slice(0, firstLineEnd) : blk;
              const rest = firstLineEnd >= 0 ? blk.slice(firstLineEnd + 1).trim() : '';
              const cleanedTitle = firstLine.replace(/^Slide\s+\d+\s*(\([^)]*\))?\s*:?\s*/i, '').trim();
              return {
                numero: i + 1,
                papel: i === 0 ? 'Capa' : 'Conteúdo',
                titulo: cleanedTitle,
                corpo: rest,
                isOutro: false,
              };
            })
          : slides.map((s, i) => ({ ...s, numero: s.numero ?? i + 1, isOutro: false }));

      return {
        mode: 'carousel_art',
        slides: parsedSlides,
        caption_copy: captionText,
      };
    }

    return formatType === 'frase_readwise'
      ? {
          mode: 'quote_art',
          quoteText: selectedQuote?.quote_text || mainText,
          author: selectedQuote?.author || '',
          bookTitle: selectedQuote?.book_title || '',
          caption_copy: captionText,
        }
      : { script: mainText, caption_copy: captionText };
  }, [formatType, mainText, slides, captionText, selectedQuote]);

  const openMontadorForCurrentFormat = () => {
    onOpenCoverStudio?.(contentTitle, coverContextForCurrentFormat);
  };

  const mainEdited = mainText && originalMainText && mainText.trim() !== originalMainText.trim();
  const captionEdited = captionText && originalCaption && captionText.trim() !== originalCaption.trim();

  const activeOperation = generating
    ? {
        title: `Gerando ${currentFormatMeta.label} com IA...`,
        badge: selectedGlobalAiProvider.toUpperCase(),
        estimatedSeconds: 10,
        steps: [
          'Lendo diretrizes DNZZ e regras da Memória de Estilo...',
          'Estruturando texto principal com os apoios selecionados...',
          'Redigindo descrição do post e hashtags...',
        ],
      }
    : learningCategory
    ? {
        title: 'Analisando sua correção e aprendendo padrão...',
        badge: 'Memória de Estilo',
        estimatedSeconds: 5,
        steps: [
          'Comparando texto original x texto editado por você...',
          'Extraindo regra editorial permanente...',
        ],
      }
    : generatingCoverArt
    ? {
        title: 'Gerando arte de capa 9:16 com IA...',
        badge: 'Estúdio de Capas',
        estimatedSeconds: 14,
        steps: [
          'Aplicando estética fine-art e refração prismática DNZZ...',
          'Renderizando imagem vertical 9:16...',
        ],
      }
    : savingNotion
    ? {
        title: 'Salvando e organizando no Notion...',
        badge: 'Notion Sync',
        estimatedSeconds: 5,
        steps: [
          'Montando blocos estruturados (texto, legenda e capa)...',
          'Enviando página para o seu banco do Notion...',
        ],
      }
    : null;

  return (
    <section className="unified-studio" aria-label="Estúdio Guiado de Criação DNZZ">
      <div className="studio-hero-header">
        <div>
          <h2 className="studio-hero-title">Estúdio Guiado DNZZ</h2>
          <p className="studio-hero-sub">
            Escolha o formato, puxe a matéria-prima do acervo, refine com aprendizado e salve no Notion.
          </p>
        </div>
      </div>

      {/* Stepper Header */}
      <nav className="studio-stepper" aria-label="Etapas da criação">
        {[
          { num: 1, label: 'Formato' },
          { num: 2, label: 'Matéria-Prima' },
          { num: 3, label: 'Texto & Aprendizado' },
          { num: 4, label: 'Montar Capa' },
          { num: 5, label: 'Notion' },
        ].map((s) => (
          <button
            key={s.num}
            type="button"
            className={`studio-step-pill ${step === s.num ? 'active' : step > s.num ? 'done' : ''}`}
            onClick={async () => {
              if (step === 4 && s.num === 5 && currentFormatMeta.hasCover && coverStudioRef.current?.exportCover) {
                await coverStudioRef.current.exportCover();
              }
              setStep(s.num);
            }}
          >
            <span className="studio-step-num">
              {step > s.num ? <Check size={13} /> : s.num}
            </span>
            <span>{s.label}</span>
          </button>
        ))}
      </nav>

      {/* Caminho Selecionado (lembrete nas etapas de edição/publicação) */}
      {step >= 3 && (() => {
        const cleanFormat = currentFormatMeta.label.replace(/\s*\([^)]*\)/g, '').trim();
        const pathParts = [cleanFormat];
        if (formatType === 'frase_readwise') {
          if (selectedQuote?.author || selectedQuote?.book_title) {
            pathParts.push(selectedQuote.author || selectedQuote.book_title);
          }
        } else if (formatType === 'foto_autoral') {
          pathParts.push(photoBias === 'agendar_tarot' ? 'Agendar Tarot' : 'Inspirar');
        } else {
          const themeDisplay = activeThemeGroup?.label || (freeThemeTitle || selectedTopic?.tema || '').trim();
          if (themeDisplay) {
            pathParts.push(themeDisplay);
          }
          const objMeta = EDITORIAL_OBJECTIVES.find((o) => o.id === selectedObjective);
          if (objMeta) {
            const cleanObj = objMeta.label.replace(/^\d+\.\s*/, '').trim();
            pathParts.push(cleanObj);
          }
        }
        return (
          <div
            style={{
              margin: '10px 0 14px',
              padding: '8px 14px',
              borderRadius: '8px',
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              fontSize: '13px',
              color: 'rgba(255,255,255,0.85)',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '6px',
            }}
            aria-label="Caminho selecionado"
          >
            <span style={{ opacity: 0.55, fontSize: '12px', marginRight: '4px' }}>Caminho:</span>
            <span>{pathParts.join(' / ')}</span>
          </div>
        );
      })()}

      {activeOperation && (
        <div role="status" aria-live="polite">
          <OperationProgressBar
            isActive={true}
            title={activeOperation.title}
            badge={activeOperation.badge}
            steps={activeOperation.steps}
            estimatedSeconds={activeOperation.estimatedSeconds}
          />
        </div>
      )}

      {/* STEP 1: FORMATO */}
      {step === 1 && (
        <div className="studio-card">
          <fieldset className="studio-fieldset">
            <legend className="studio-legend">O que vamos criar agora?</legend>
            <div className="format-grid">
              {FORMAT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={`format-card format-card--${opt.id}`}
                    onClick={() => {
                      setFormatType(opt.id);
                      setStep(2);
                    }}
                    style={{ textAlign: 'left', cursor: 'pointer' }}
                  >
                    <div className="format-card-icon">
                      <Icon size={20} />
                    </div>
                    <div>
                      <div className="format-card-title">{opt.label}</div>
                      <div className="format-card-sub">{opt.subtitle}</div>
                    </div>
                    <div className="format-chips">
                      {opt.chips.map((ch) => (
                        <span key={ch} className="format-chip">{ch}</span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>
        </div>
      )}

      {/* STEP 2: MATÉRIA-PRIMA */}
      {step === 2 && (
        <div className="studio-card">
          {/* 2A: Vídeos ou Carrossel -> Index de Temas */}
          {(formatType === 'video_longo' || formatType === 'video_curto' || formatType === 'carrossel') && (
            <div className="studio-section">
              <div className="studio-section-header">
                <h3>Escolha o Tema (do Index) ou Tema Livre</h3>
              </div>

              {indexedThemes.length > 0 && (
                <div className="studio-row-2col">
                  <div className="studio-field">
                    <label htmlFor="macro-theme-select">Acervo Temático (Index):</label>
                    <select
                      id="macro-theme-select"
                      value={selectedThemeKey}
                      onChange={(e) => {
                        setSelectedThemeKey(e.target.value);
                        setSelectedTopic(null);
                        setFreeThemeTitle('');
                        setObjectiveAnalysis(null);
                      }}
                    >
                      {indexedThemes.map((t) => (
                        <option key={t.theme_key} value={t.theme_key}>
                          {t.label} ({t.topic_count} temas)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="studio-field">
                    <label htmlFor="free-theme-input">Título do Tema (busque do Notion ou edite livremente):</label>
                    <input
                      id="free-theme-input"
                      type="text"
                      value={freeThemeTitle}
                      onChange={(e) => handleThemeTitleInputChange(e.target.value)}
                      placeholder="Digite ou cole o título do Notion (ex: Relação com ansiedade)..."
                    />
                  </div>
                </div>
              )}

              {(activeThemeGroup || isFilteringByTypedTitle) && (
                <div className="topics-list">
                  {displayedTopics.map((topic) => {
                    const isSelected = selectedTopic?.tema === topic.tema;
                    const alreadyDone = usedLogSets.temas.includes(topic.tema);
                    const isTogglingThis = togglingUsedTema === topic.tema;
                    return (
                      <div
                        key={`${topic._themeKey}-${topic.ordem_dnzz}-${topic.tema}`}
                        role="button"
                        tabIndex={0}
                        className={`topic-pill-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectTopic(topic, topic._themeKey)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectTopic(topic, topic._themeKey);
                          }
                        }}
                        style={
                          alreadyDone && !isSelected
                            ? { borderColor: 'rgba(52, 211, 153, 0.45)', background: 'rgba(16, 185, 129, 0.08)' }
                            : undefined
                        }
                      >
                        <div className="topic-pill-top" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          {isFilteringByTypedTitle && topic._themeLabel && (
                            <span className="topic-phase" style={{ color: '#c084fc' }}>{topic._themeLabel}</span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleToggleTopicUsed(topic.tema, e)}
                            disabled={isTogglingThis}
                            title={alreadyDone ? 'Clique para desmarcar "Já usado"' : 'Marcar este tema como já usado'}
                            style={{
                              marginLeft: 'auto',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              cursor: 'pointer',
                              border: alreadyDone
                                ? '1px solid rgba(52, 211, 153, 0.5)'
                                : '1px solid rgba(148, 163, 184, 0.25)',
                              background: alreadyDone
                                ? 'rgba(16, 185, 129, 0.18)'
                                : 'rgba(15, 23, 42, 0.45)',
                              color: alreadyDone ? '#34d399' : '#94a3b8',
                            }}
                          >
                            {isTogglingThis ? (
                              <RefreshCw size={10} className="spin" />
                            ) : alreadyDone ? (
                              <Check size={10} />
                            ) : null}
                            <span>{alreadyDone ? 'Já usado' : 'Marcar usado'}</span>
                          </button>
                        </div>
                        <div className="topic-pill-title">{topic.tema}</div>
                      </div>
                    );
                  })}
                </div>
              )}

              {selectedTopic?.conceito_chave && (
                <div className="conceito-preview-box">
                  <strong>Conceito-Chave DNZZ:</strong> {selectedTopic.conceito_chave}
                </div>
              )}
            </div>
          )}

          {/* 2B: Frase do Readwise */}
          {formatType === 'frase_readwise' && (
            <div className="studio-section">
              <div className="studio-section-header">
                <h3>Escolha uma Frase Já Separada do Readwise</h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="search"
                    value={quoteSearch}
                    onChange={(e) => setQuoteSearch(e.target.value)}
                    placeholder="Buscar autor, livro ou palavra..."
                    aria-label="Buscar citações do Readwise"
                  />
                  <button type="button" className="btn btn-secondary" onClick={() => loadQuotes(false)}>
                    <Search size={14} />
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => loadQuotes(true)}>
                    <Shuffle size={14} />
                    <span>Sortear</span>
                  </button>
                </div>
              </div>

              <div className="quote-theme-pills" role="group" aria-label="Filtrar citações por tema">
                {QUOTE_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`quote-theme-pill ${quoteThemeFilter === t.id ? 'active' : ''}`}
                    onClick={() => setQuoteThemeFilter(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="quotes-pick-grid">
                {quotesList.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={`quote-pick-card ${selectedQuote?.id === q.id ? 'selected' : ''}`}
                    onClick={() => setSelectedQuote(q)}
                  >
                    <p className="quote-pick-text">"{q.quote_text}"</p>
                    <span className="quote-pick-meta">{q.author} • {q.book_title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* 2C: Foto Minha (Galeria) + Viés */}
          {formatType === 'foto_autoral' && (
            <div className="studio-section">
              <fieldset className="studio-fieldset" style={{ marginBottom: '18px' }}>
                <legend className="studio-legend">Qual o viés da descrição para esta foto?</legend>
                <div className="bias-radio-row">
                  <label htmlFor="bias-inspirar" className={`bias-card ${photoBias === 'inspirar' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      id="bias-inspirar"
                      name="photo_bias"
                      value="inspirar"
                      checked={photoBias === 'inspirar'}
                      onChange={() => setPhotoBias('inspirar')}
                      className="visually-hidden"
                    />
                    <strong>🌿 Inspirar</strong>
                    <span>Reflexão contemplativa pura, sem convite comercial.</span>
                  </label>
                  <label htmlFor="bias-tarot" className={`bias-card ${photoBias === 'agendar_tarot' ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      id="bias-tarot"
                      name="photo_bias"
                      value="agendar_tarot"
                      checked={photoBias === 'agendar_tarot'}
                      onChange={() => setPhotoBias('agendar_tarot')}
                      className="visually-hidden"
                    />
                    <strong>🔮 Agendar Sessão de Tarot</strong>
                    <span>Reflexão simbólica + convite sereno para leitura individual.</span>
                  </label>
                </div>
              </fieldset>

              {selectedPhoto && (
                <div className="selected-photo-banner">
                  <img
                    src={selectedPhoto.thumbnail_url || `/api/files/${selectedPhoto.id}/preview`}
                    alt={selectedPhoto.filename}
                  />
                  <div>
                    <strong style={{ color: '#f8fafc', display: 'block' }}>Foto Selecionada:</strong>
                    <span style={{ color: '#e9d5ff', fontSize: '0.86rem' }}>{selectedPhoto.filename}</span>
                  </div>
                </div>
              )}

              <div className="studio-section-header">
                <h3>Selecione uma Foto da Galeria</h3>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input
                    type="search"
                    value={photoSearch}
                    onChange={(e) => setPhotoSearch(e.target.value)}
                    placeholder="Buscar por nome do arquivo..."
                    aria-label="Buscar fotos da galeria"
                  />
                  <button type="button" className="btn btn-secondary" onClick={loadPhotos}>
                    <Search size={14} />
                  </button>
                  {onPickPhotoFromGallery && (
                    <button type="button" className="btn btn-secondary" onClick={onPickPhotoFromGallery}>
                      <Camera size={14} />
                      <span>Abrir Galeria Completa</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="photos-pick-grid">
                {photosList.map((p) => {
                  const isUsedPhoto =
                    p.derived_count > 0 ||
                    (p.filename && usedLogSets.fotos.includes(p.filename.toLowerCase()));
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`photo-pick-card ${selectedPhoto?.id === p.id ? 'selected' : ''}`}
                      onClick={() => setSelectedPhoto(p)}
                    >
                      <img src={p.thumbnail_url || `/api/files/${p.id}/preview`} alt={p.filename} />
                      <span>{p.filename}</span>
                      {isUsedPhoto && (
                        <span style={{ color: '#34d399', fontWeight: 700, fontSize: '0.68rem' }}>
                          ✓ Já usada
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 2D: Gerador de Texto (4 Steps + Objetivo + Prompt-Semente) */}
          {formatType === 'texto_4_steps' && (
            <div className="studio-section" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="studio-section-header">
                <h3>Gerador de Texto — 4 Steps + Objetivo + Prompt-Semente</h3>
              </div>

              <div className="studio-field">
                <label htmlFor="steps4-theme-input">Tema ou Assunto Central (opcional se já estiver no prompt-semente):</label>
                <input
                  id="steps4-theme-input"
                  type="text"
                  value={freeThemeTitle}
                  onChange={(e) => setFreeThemeTitle(e.target.value)}
                  placeholder="Ex: Medo de recomeçar, Ansiedade de controle, Leitura de Tarô..."
                />
              </div>

              <div className="studio-field">
                <label htmlFor="steps4-seed-prompt">Prompt-Semente / Frase breve que antecede o texto (para gerar ideias e guiar a abertura):</label>
                <textarea
                  id="steps4-seed-prompt"
                  rows={3}
                  value={seedPrompt}
                  onChange={(e) => setSeedPrompt(e.target.value)}
                  placeholder="Digite uma frase breve, gancho ou ideia inicial..."
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.09)',
                }}
              >
                <strong style={{ fontSize: '0.82rem', color: '#e9d5ff' }}>Opções de Construção da Chamada / Estrutura:</strong>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={counterintuitiveHook}
                    onChange={(e) => setCounterintuitiveHook(e.target.checked)}
                  />
                  <span><strong>Abertura contraintuitiva na chamada</strong> — começar quebrando o senso comum logo nas 1–2 primeiras linhas</span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={fullMetaphorMode}
                    onChange={(e) => setFullMetaphorMode(e.target.checked)}
                  />
                  <span><strong>Texto inteiro como metáfora</strong> — conduzir toda a narrativa na metáfora e revelar no final: <em>"e isso não é sobre X"</em></span>
                </label>

                {fullMetaphorMode && (
                  <div className="studio-field" style={{ marginLeft: '24px', marginTop: '2px' }}>
                    <label htmlFor="steps4-metaphor-x" style={{ fontSize: '0.78rem' }}>
                      Sobre o que parece ser ("X") — opcional (deixe vazio para a IA escolher a metáfora):
                    </label>
                    <input
                      id="steps4-metaphor-x"
                      type="text"
                      value={metaphorSubject}
                      onChange={(e) => setMetaphorSubject(e.target.value)}
                      placeholder="Ex: café frio, gaveta bagunçada, fotografia fora de foco..."
                    />
                  </div>
                )}
              </div>

              <div className="studio-field">
                <label>Objetivo Editorial:</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '8px', marginTop: '4px' }}>
                  {EDITORIAL_OBJECTIVES.map((obj) => {
                    const active = selectedObjective === obj.id;
                    return (
                      <button
                        key={obj.id}
                        type="button"
                        onClick={() => setSelectedObjective(obj.id)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: active ? '1.5px solid #a855f7' : '1px solid rgba(255,255,255,0.1)',
                          background: active ? 'rgba(168, 85, 247, 0.16)' : 'rgba(255,255,255,0.03)',
                          color: '#f8fafc',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{obj.label}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)', marginTop: '2px' }}>{obj.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div className="studio-field" style={{ marginTop: '14px' }}>
            <label htmlFor="studio-custom-notes">Instrução extra opcional (tom, foco ou detalhe):</label>
            <input
              id="studio-custom-notes"
              type="text"
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="Ex: Enfatizar a coragem de dizer não, tom mais direto..."
            />
          </div>

          <div
            style={{
              marginTop: '12px',
              padding: '10px 14px',
              borderRadius: '10px',
              background: 'rgba(168, 85, 247, 0.08)',
              border: '1px solid rgba(168, 85, 247, 0.28)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', color: '#e9d5ff', fontWeight: 600 }}>
                🧠 Regras da Memória de Estilo que serão aplicadas ({activeStyleRules.roteiro.length} de roteiro • {activeStyleRules.descricao.length} de descrição)
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={() => setShowActiveRulesPreview((v) => !v)}
                >
                  {showActiveRulesPreview ? 'Ocultar regras' : 'Ver regras antes de gerar'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                  onClick={onOpenStyleMemory}
                >
                  Gerenciar
                </button>
              </div>
            </div>
            {showActiveRulesPreview && (
              <div style={{ marginTop: '10px', fontSize: '0.8rem', color: '#cbd5e1', display: 'grid', gap: '8px' }}>
                {activeStyleRules.roteiro.length === 0 && activeStyleRules.descricao.length === 0 ? (
                  <span className="muted-hint">Nenhuma regra ativa cadastrada ainda.</span>
                ) : (
                  <>
                    {activeStyleRules.roteiro.length > 0 && formatType !== 'foto_autoral' && formatType !== 'frase_readwise' && (
                      <div>
                        <strong style={{ color: '#fde047' }}>Roteiro / Texto:</strong>
                        <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                          {activeStyleRules.roteiro.map((r) => (
                            <li key={r.id}>{r.learned_rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeStyleRules.descricao.length > 0 && (
                      <div>
                        <strong style={{ color: '#c084fc' }}>Descrição do Post:</strong>
                        <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                          {activeStyleRules.descricao.map((r) => (
                            <li key={r.id}>{r.learned_rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {(formatType === 'video_longo' || formatType === 'video_curto' || formatType === 'carrossel') && (
            <div className="studio-section" style={{ marginTop: '14px', padding: '14px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.1)', background: 'rgba(255,255,255,0.02)' }}>
              <div className="studio-section-header" style={{ marginBottom: '12px' }}>
                <div>
                  <h4 style={{ margin: 0 }}>2.1 Objetivo Estratégico do Roteiro (Pré-Geração)</h4>
                  <p className="muted-hint" style={{ margin: '4px 0 0 0', fontSize: '12px' }}>
                    Escolha o objetivo antes de gerar ou clique abaixo para medir a aderência (1 = encaixa bem, 4 = sem relação).
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleAnalyzeObjectives}
                  disabled={analyzingObjectives}
                  style={{
                    background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                    border: '1px solid rgba(167, 139, 250, 0.45)',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    padding: '10px 24px',
                    borderRadius: '10px',
                    boxShadow: '0 4px 18px rgba(99, 102, 241, 0.38)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    letterSpacing: '0.01em',
                  }}
                >
                  <Sliders size={16} />
                  <span>{analyzingObjectives ? 'Analisando Aderência...' : 'Analisar Aderência (1 a 4)'}</span>
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '8px' }}>
                {EDITORIAL_OBJECTIVES.map((obj) => {
                  const score = objectiveAnalysis?.scores?.[obj.id];
                  const isBest = objectiveAnalysis?.melhor_objetivo_id === obj.id;
                  const active = selectedObjective === obj.id;
                  return (
                    <button
                      key={obj.id}
                      type="button"
                      onClick={() => setSelectedObjective(obj.id)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        border: active ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.12)',
                        background: active ? 'rgba(16,185,129,0.12)' : 'rgba(255,255,255,0.03)',
                        color: 'inherit',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ fontSize: '13px' }}>{obj.label}</strong>
                        {score != null && (
                          <span style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: score === 1 ? 'rgba(16,185,129,0.25)' : score === 2 ? 'rgba(59,130,246,0.25)' : 'rgba(245,158,11,0.25)',
                            color: score === 1 ? '#6ee7b7' : score === 2 ? '#93c5fd' : '#fcd34d',
                          }}>
                            Nota {score}{isBest ? ' ★' : ''}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', opacity: 0.75, marginTop: '4px' }}>{obj.hint}</div>
                    </button>
                  );
                })}
              </div>

              {objectiveAnalysis?.justificativa && (
                <div style={{ marginTop: '10px', padding: '10px', borderRadius: '8px', background: 'rgba(16,185,129,0.08)', fontSize: '12px' }}>
                  <strong>Recomendação:</strong> {objectiveAnalysis.arco_recomendado} — {objectiveAnalysis.justificativa}
                </div>
              )}
            </div>
          )}

          {(formatType === 'video_longo' || formatType === 'video_curto' || formatType === 'carrossel' || formatType === 'texto_4_steps') &&
            Boolean(selectedTopic || freeThemeTitle.trim() || (formatType === 'texto_4_steps' && seedPrompt.trim())) && (
            <BDLivrosRouterPanel
              macroThemeKey={selectedThemeKey}
              topicTitle={selectedTopic?.tema || freeThemeTitle || (formatType === 'texto_4_steps' ? seedPrompt.slice(0, 80) : '')}
              conceitoChave={selectedTopic?.conceito_chave || ''}
              perguntasPublico={selectedTopic?.perguntas || []}
              selectedConteudos={selectedConteudos}
              selectedReadwise={selectedReadwise}
              selectedObjective={selectedObjective}
              customInstructions={customInstructions}
              livrosLBlocks={livrosLBlocks}
              setLivrosLBlocks={setLivrosLBlocks}
              selectedLivrosL={selectedLivrosL}
              setSelectedLivrosL={setSelectedLivrosL}
              addToast={addToast}
            />
          )}

          <div className="studio-footer-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
              <ArrowLeft size={16} />
              <span>Voltar</span>
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              {(formatType === 'video_longo' || formatType === 'video_curto' || formatType === 'carrossel') && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer', opacity: 0.9 }}>
                  <input
                    type="checkbox"
                    checked={omitBookAuthor}
                    onChange={(e) => setOmitBookAuthor(e.target.checked)}
                  />
                  <span>Não inserir livro nem autor</span>
                </label>
              )}
              <button type="button" className="btn btn-primary" onClick={handleGenerateContent} disabled={generating}>
                <Sparkles size={16} />
                <span>{generating ? 'Gerando com IA...' : 'Gerar Conteúdo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: TEXTO & APRENDIZADO */}
      {step === 3 && (
        <div className="studio-card">
          <div className="studio-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <label htmlFor="content-title-input" style={{ margin: 0 }}>Título Editorial (para organização no Notion):</label>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '12px', padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                onClick={() => handleOpenNotebookLM('afinamento')}
              >
                <ExternalLink size={13} />
                <span>Afinar no NotebookLM (Copiar Prompt)</span>
              </button>
            </div>
            <input
              id="content-title-input"
              type="text"
              value={contentTitle}
              onChange={(e) => setContentTitle(e.target.value)}
            />
          </div>

          <div className={formatType !== 'foto_autoral' ? 'studio-editor-2col' : ''}>
            {formatType !== 'foto_autoral' && (
              <div className="studio-field">
                <div className="field-label-row">
                  <label htmlFor="main-text-editor">
                    {formatType === 'carrossel'
                      ? 'Texto dos Slides do Carrossel:'
                      : formatType === 'frase_readwise'
                      ? 'Citação Selecionada:'
                      : 'Roteiro Falado (Teleprompter):'}
                  </label>
                  <span className={`char-counter ${formatType === 'video_longo' && mainText.length > 2000 ? 'warn' : 'ok'}`}>
                    {mainText.length} caracteres
                  </span>
                </div>
                <textarea
                  id="main-text-editor"
                  rows={12}
                  value={mainText}
                  onChange={(e) => setMainText(e.target.value)}
                />
                <div className="inline-actions-row">
                  <button type="button" className="btn btn-secondary" onClick={() => copyText(mainText, 'main')}>
                    {copiedField === 'main' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedField === 'main' ? 'Copiado!' : 'Copiar Texto'}</span>
                  </button>
                  {mainEdited && formatType !== 'frase_readwise' && (
                    <button
                      type="button"
                      className="btn-learn"
                      onClick={() => handleLearnFromEdit('roteiro')}
                      disabled={learningCategory === 'roteiro'}
                    >
                      <Brain size={14} />
                      <span>{learningCategory === 'roteiro' ? 'Aprendendo...' : 'Aprender com minha correção'}</span>
                    </button>
                  )}
                  {(formatType === 'video_longo' || formatType === 'video_curto' || formatType === 'texto_4_steps') && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleAuditSteps}
                      disabled={auditingSteps}
                    >
                      <Wand2 size={14} />
                      <span>{auditingSteps ? 'Auditando Steps...' : 'Analisar na Esteira (4 Steps)'}</span>
                    </button>
                  )}
                </div>
                {stepsAudit && (formatType === 'video_longo' || formatType === 'video_curto') && (
                  <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)', fontSize: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                      <strong>Esteira dos 4 Steps — {stepsAudit.nota_geral}</strong>
                      {stepsAudit.texto_lapidado && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '5px 10px', fontSize: '12px' }}
                          onClick={() => {
                            setMainText(stepsAudit.texto_lapidado);
                            addToast('Versão lapidada aplicada ao roteiro!', 'success');
                          }}
                        >
                          <CheckCircle2 size={14} />
                          <span>Aplicar Versão Lapidada</span>
                        </button>
                      )}
                    </div>
                    <div style={{ display: 'grid', gap: '6px' }}>
                      {(stepsAudit.steps || []).map((st, idx) => (
                        <div key={idx} style={{ padding: '8px', borderRadius: '6px', background: 'rgba(0,0,0,0.22)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>{st.step}</strong>
                            <span style={{
                              fontWeight: 700,
                              padding: '1px 7px',
                              borderRadius: '999px',
                              background: st.score === 1 ? 'rgba(16,185,129,0.25)' : st.score === 2 ? 'rgba(59,130,246,0.25)' : 'rgba(245,158,11,0.25)',
                              color: st.score === 1 ? '#6ee7b7' : st.score === 2 ? '#93c5fd' : '#fcd34d',
                            }}>
                              Nota {st.score}
                            </span>
                          </div>
                          <div style={{ opacity: 0.85, marginTop: '3px' }}>{st.diagnostico}</div>
                          {st.sugestao && <div style={{ opacity: 0.75, marginTop: '2px', fontStyle: 'italic' }}>Sugestão: {st.sugestao}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="studio-field">
              <div className="field-label-row">
                <label htmlFor="caption-editor">Descrição do Post & Hashtags:</label>
                <span className="char-counter">{captionText.split(/\s+/).filter(Boolean).length} palavras</span>
              </div>
              <textarea
                id="caption-editor"
                rows={12}
                value={captionText}
                onChange={(e) => setCaptionText(e.target.value)}
              />
              <div className="inline-actions-row">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => copyText(`${captionText}\n\n${hashtags.join(' ')}`.trim(), 'caption')}
                >
                  {copiedField === 'caption' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedField === 'caption' ? 'Copiado!' : 'Copiar Descrição + Hashtags'}</span>
                </button>
                {captionEdited && (
                  <button
                    type="button"
                    className="btn-learn"
                    onClick={() => handleLearnFromEdit('descricao')}
                    disabled={learningCategory === 'descricao'}
                  >
                    <Brain size={14} />
                    <span>{learningCategory === 'descricao' ? 'Aprendendo...' : 'Aprender com minha correção'}</span>
                  </button>
                )}
                <button type="button" className="btn btn-secondary" onClick={onOpenStyleMemory}>
                  <Brain size={14} />
                  <span>Ver Regras Aprendidas</span>
                </button>
                {formatType === 'foto_autoral' && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleAuditSteps}
                    disabled={auditingSteps}
                  >
                    <Wand2 size={14} />
                    <span>{auditingSteps ? 'Auditando Steps...' : 'Analisar na Esteira (4 Steps)'}</span>
                  </button>
                )}
                {formatType === 'foto_autoral' && selectedPhoto?.id && (
                  <button type="button" className="btn btn-secondary" onClick={handleRevealSelectedPhotoFolder}>
                    <FolderOpen size={14} />
                    <span>Mostrar Pasta da Foto</span>
                  </button>
                )}
              </div>
              {formatType === 'foto_autoral' && stepsAudit && (
                <div style={{ marginTop: '12px', padding: '12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.03)', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                    <strong>📋 Auditoria dos 4 Steps (Nota 1 = excelente · 3 = melhorar)</strong>
                    {stepsAudit.texto_lapidado && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '5px 10px', fontSize: '12px' }}
                        onClick={() => {
                          setCaptionText(stepsAudit.texto_lapidado);
                          addToast('Versão lapidada aplicada à legenda!', 'success');
                        }}
                      >
                        <CheckCircle2 size={14} />
                        <span>Aplicar Versão Lapidada</span>
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'grid', gap: '6px' }}>
                    {(stepsAudit.steps || []).map((st, idx) => (
                      <div key={idx} style={{ padding: '8px', borderRadius: '6px', background: 'rgba(0,0,0,0.22)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>{st.step}</strong>
                          <span style={{
                            fontWeight: 700,
                            padding: '1px 7px',
                            borderRadius: '999px',
                            background: st.score === 1 ? 'rgba(16,185,129,0.25)' : st.score === 2 ? 'rgba(59,130,246,0.25)' : 'rgba(245,158,11,0.25)',
                            color: st.score === 1 ? '#6ee7b7' : st.score === 2 ? '#93c5fd' : '#fcd34d',
                          }}>
                            Nota {st.score}
                          </span>
                        </div>
                        <div style={{ opacity: 0.85, marginTop: '3px' }}>{st.diagnostico}</div>
                        {st.sugestao && <div style={{ opacity: 0.75, marginTop: '2px', fontStyle: 'italic' }}>Sugestão: {st.sugestao}</div>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ marginTop: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={spellchecking}
                onClick={async () => {
                  setSpellchecking(true);
                  try {
                    const fieldsToCheck = [
                      { id: 'contentTitle', label: 'Título Editorial', text: contentTitle },
                      ...(formatType !== 'foto_autoral'
                        ? [{ id: 'mainText', label: formatType === 'carrossel' ? 'Texto dos Slides' : 'Texto Principal / Roteiro', text: mainText }]
                        : []),
                      { id: 'captionText', label: 'Descrição do Post', text: captionText },
                    ];
                    const data = await runSpellcheck(fieldsToCheck, selectedGlobalAiProvider);
                    setSpellcheckReport(data);
                    if ((data.total_issues || 0) === 0) {
                      addToast('Corretor ortográfico: nenhum erro encontrado!', 'success');
                    }
                  } catch (err) {
                    addToast(err.message || 'Erro ao verificar ortografia.', 'danger');
                  } finally {
                    setSpellchecking(false);
                  }
                }}
                title="Verifica ortografia apenas nas caixas editáveis acima"
              >
                <Check size={15} />
                <span>{spellchecking ? 'Verificando ortografia...' : 'Verificar Ortografia'}</span>
              </button>
            </div>
            <SpellcheckPanel
              report={spellcheckReport}
              onApplyField={(field) => {
                if (field.id === 'contentTitle') setContentTitle(field.corrected_text);
                if (field.id === 'mainText') setMainText(field.corrected_text);
                if (field.id === 'captionText') setCaptionText(field.corrected_text);
                setSpellcheckReport((prev) =>
                  prev
                    ? { ...prev, results: prev.results.filter((r) => r.id !== field.id) }
                    : null
                );
                addToast(`Correção aplicada em "${field.label}".`, 'success');
              }}
              onApplyAll={(fields) => {
                fields.forEach((f) => {
                  if (f.id === 'contentTitle') setContentTitle(f.corrected_text);
                  if (f.id === 'mainText') setMainText(f.corrected_text);
                  if (f.id === 'captionText') setCaptionText(f.corrected_text);
                });
                setSpellcheckReport(null);
                addToast('Correções ortográficas aplicadas aos textos!', 'success');
              }}
              onClose={() => setSpellcheckReport(null)}
            />
          </div>

          {lastLearnedFeedback && (
            <div className="notion-success-banner" role="status" aria-live="polite" style={{ marginTop: '12px' }}>
              <CheckCircle2 size={16} />
              <span>
                <strong>Regra aprendida ({lastLearnedFeedback.category}):</strong> {lastLearnedFeedback.rule}
              </span>
            </div>
          )}

          <div className="studio-footer-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(2)}>
              <ArrowLeft size={16} />
              <span>Voltar</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                if (currentFormatMeta.hasCover) {
                  setStep(4);
                } else {
                  setStep(5);
                }
              }}
            >
              <span>{currentFormatMeta.hasCover ? 'Criar Capa' : 'Revisar & Salvar no Notion'}</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: MONTAR CAPA (Montador Inline com abas no topo) */}
      {step === 4 && (
        <div className="studio-card" style={{ padding: '14px' }}>
          {currentFormatMeta.hasCover ? (
            <CoverStudioModal
              embedded={true}
              isOpen={true}
              exportRef={coverStudioRef}
              onClose={() => setStep(5)}
              initialTitle={contentTitle}
              initialContext={coverContextForCurrentFormat}
              themeTitle={contentTitle}
              onCoverSaved={(savedData) => {
                if (savedData) {
                  setLocalExportedCover(savedData);
                  if (savedData.data_url || savedData.image_url) {
                    setGeneratedCoverImage(savedData.data_url || savedData.image_url);
                  }
                }
              }}
              addToast={addToast}
            />
          ) : (
            <div className="cover-builder-box">
              <p className="muted-hint">Este formato não utiliza montagem de capa separada.</p>
            </div>
          )}

          <div className="studio-footer-actions" style={{ marginTop: '14px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setStep(3)}>
              <ArrowLeft size={16} />
              <span>Voltar ao Texto</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (currentFormatMeta.hasCover && coverStudioRef.current?.exportCover) {
                  await coverStudioRef.current.exportCover();
                }
                setStep(5);
              }}
            >
              <span>Ir para o Notion</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: NOTION */}
      {step === 5 && (
        <div className="studio-card">
          <div className="save-summary-box">
            <h4>Pronto para organizar no Notion</h4>
            <p style={{ marginBottom: '12px' }}>
              Formato: <strong>{currentFormatMeta.label}</strong> • Título: <strong>{contentTitle}</strong>
            </p>
            <div className="studio-row-2col" style={{ marginBottom: '12px' }}>
              <div className="studio-field" style={{ marginBottom: 0 }}>
                <label htmlFor="notion-produto-select">Produto (Notion):</label>
                <select
                  id="notion-produto-select"
                  value={notionProduto}
                  onChange={(e) => setNotionProduto(e.target.value)}
                >
                  <option value="DNZZ - Geral">DNZZ - Geral</option>
                  <option value="Tarot">Tarot</option>
                  <option value="Fine Art">Fine Art</option>
                  <option value="IRESSENCE">IRESSENCE</option>
                </select>
              </div>
              <div className="studio-field" style={{ marginBottom: 0 }}>
                <label htmlFor="notion-tipo-select">Tipo de Conteúdo (Notion):</label>
                <select
                  id="notion-tipo-select"
                  value={notionTipoConteudo}
                  onChange={(e) => setNotionTipoConteudo(e.target.value)}
                >
                  <option value="Vídeo longo">Vídeo longo</option>
                  <option value="video curto">video curto</option>
                  <option value="Carrossel">Carrossel</option>
                  <option value="Post de frase única">Post de frase única</option>
                </select>
              </div>
            </div>
            <div className="studio-row-2col" style={{ marginBottom: '12px' }}>
              <div className="studio-field" style={{ marginBottom: 0 }}>
                <label htmlFor="notion-status-select">Status (Notion):</label>
                <select
                  id="notion-status-select"
                  value={notionStatus}
                  onChange={(e) => setNotionStatus(e.target.value)}
                >
                  <option value="Não iniciada">Não iniciada</option>
                  <option value="Em andamento">Em andamento</option>
                  <option value="Programado">Programado</option>
                  <option value="Concluído">Concluído</option>
                  <option value="Publicado">Publicado</option>
                </select>
              </div>
              <div className="studio-field" style={{ marginBottom: 0 }}>
                <label htmlFor="notion-objetivo-input">Objetivo (Notion):</label>
                <input
                  id="notion-objetivo-input"
                  type="text"
                  value={notionObjetivo}
                  onChange={(e) => setNotionObjetivo(e.target.value)}
                  placeholder={
                    formatType === 'foto_autoral' && photoBias === 'agendar_tarot'
                      ? 'Agendar sessão de Tarot'
                      : 'Ex: Inspirar e gerar consciência'
                  }
                />
              </div>
            </div>
            <div className="studio-row-2col" style={{ marginBottom: '4px' }}>
              <div className="studio-field" style={{ marginBottom: 0 }}>
                <label htmlFor="notion-gravar-date">Data para GRAVAR (Notion):</label>
                <input
                  id="notion-gravar-date"
                  type="date"
                  value={notionDataGravar}
                  onChange={(e) => setNotionDataGravar(e.target.value)}
                />
              </div>
              <div className="studio-field" style={{ marginBottom: 0 }}>
                <label htmlFor="notion-publicacao-date">Data de Publicação (Notion):</label>
                <input
                  id="notion-publicacao-date"
                  type="date"
                  value={notionDataPublicacao}
                  onChange={(e) => setNotionDataPublicacao(e.target.value)}
                />
              </div>
            </div>
            {savedNotionUrl && (
              <div className="notion-success-banner" role="status" aria-live="polite">
                <CheckCircle2 size={16} />
                <span>Salvo no Notion e marcado como enviado!</span>
                <a href={savedNotionUrl} target="_blank" rel="noreferrer">
                  Abrir Página <ExternalLink size={13} />
                </a>
              </div>
            )}
          </div>

          <div className="studio-footer-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setStep(currentFormatMeta.hasCover ? 4 : 3)}
            >
              <ArrowLeft size={16} />
              <span>{currentFormatMeta.hasCover ? 'Voltar para Capa' : 'Voltar ao Texto'}</span>
            </button>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {formatType === 'foto_autoral' && selectedPhoto?.id && (
                <button type="button" className="btn btn-secondary" onClick={handleRevealSelectedPhotoFolder}>
                  <FolderOpen size={16} />
                  <span>Mostrar Pasta da Foto</span>
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleMarkAsUsed(false)}
                disabled={markingUsed || markedUsedDone}
              >
                <CheckCircle2 size={16} />
                <span>{markedUsedDone ? 'Enviado / Usado ✓' : 'Marcar como Já Usado'}</span>
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSaveToNotion} disabled={savingNotion}>
                <Send size={16} />
                <span>{savingNotion ? 'Salvando no Notion...' : 'Salvar Tudo no Notion'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
