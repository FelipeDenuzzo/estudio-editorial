import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Download,
  Image,
  Type,
  X,
  Layers,
  Eye,
  EyeOff,
  RefreshCw,
  Wand2,
  Sliders,
  ExternalLink,
  Folder,
  Save,
  FileText,
  Upload
} from 'lucide-react';
import SpellcheckPanel, { runSpellcheck } from './SpellcheckPanel';

const API_BASE = '/api';

export const FONT_OPTIONS = [
  { id: 'League Spartan', name: 'League Spartan', family: "'League Spartan', sans-serif", weight: '700', sample: 'AaBbCc', isDocFont: true },
  { id: 'Anton', name: 'Anton', family: "'Anton', sans-serif", weight: '400', sample: 'AaBbCc' },
  { id: 'Questrial', name: 'Questrial', family: "'Questrial', sans-serif", weight: '400', sample: 'AaBbCc' },
  { id: 'Bebas Neue', name: 'Bebas Neue', family: "'Bebas Neue', sans-serif", weight: '400', sample: 'AABBCC' },
  { id: 'Cinzel', name: 'Cinzel', family: "'Cinzel', serif", weight: '700', sample: 'AaBbCc' },
  { id: 'Cormorant Garamond', name: 'Cormorant Garamond', family: "'Cormorant Garamond', serif", weight: '700', sample: 'AaBbCc' },
  { id: 'Inter', name: 'Inter', family: "'Inter', sans-serif", weight: '600', sample: 'AaBbCc' }
];

export default function CoverStudioModal({
  isOpen,
  onClose,
  embedded = false,
  exportRef = null,
  initialTitle = '',
  initialContext = null,
  fileId = null,
  folderPath = null,
  videoPath = null,
  themeTitle = '',
  onCoverSaved = () => { },
  addToast = () => { }
}) {
  const [contentContext, setContentContext] = useState(initialContext);
  const [useContentAsInspiration, setUseContentAsInspiration] = useState(true);
  const [catalog, setCatalog] = useState(null);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [activeTab, setActiveTab] = useState('compositor'); // 'compositor' | 'script_prompt' | 'tarot_silhouettes' | 'abstract_flares'
  const [copiedKey, setCopiedKey] = useState(null);

  // Script-to-Prompt State
  const [promptTheme, setPromptTheme] = useState(initialTitle || '');
  const [scriptText, setScriptText] = useState('');
  const [preferredPromptStyle, setPreferredPromptStyle] = useState('auto'); // 'auto' | 'tarot_silhouettes' | 'abstract_flares'
  const [generatingPrompt, setGeneratingPrompt] = useState(false);
  const [suggestedPromptResult, setSuggestedPromptResult] = useState(null);
  const [loadingTranscript, setLoadingTranscript] = useState(false);
  const [uploadedGeminiArts, setUploadedGeminiArts] = useState([]);
  const geminiUploadInputRef = useRef(null);

  // Modular variation selections per group
  const [selectedTarotModular, setSelectedTarotModular] = useState('levitating');
  const [atmoGender, setAtmoGender] = useState('feminino');
  const [atmoOutfit, setAtmoOutfit] = useState('vestido_translucido');
  const [atmoPose, setAtmoPose] = useState('flutuacao_serena');
  const [atmoLightDir, setAtmoLightDir] = useState('natural');
  const [atmoLightInt, setAtmoLightInt] = useState('equilibrada');
  const [atmoFlareSat, setAtmoFlareSat] = useState('natural');
  const [selectedFlareBg, setSelectedFlareBg] = useState('dark_espresso');
  const [selectedFlareBeam, setSelectedFlareBeam] = useState('linear');
  const [flarePosition, setFlarePosition] = useState('center_balance');
  const [flareIntensity, setFlareIntensity] = useState('balanced');
  const [flarePalette, setFlarePalette] = useState('equilibrado');

  // Compositor State
  const [coverTitle, setCoverTitle] = useState(initialTitle || 'SOBRE DEIXAR IR');
  const [coverSubtitle, setCoverSubtitle] = useState('DNZZ • ENSAIO ARQUETÍPICO');
  const [bgImageSrc, setBgImageSrc] = useState(`${API_BASE}/cover-studio/asset/tarot_master`);
  const [desaturateBaseImage, setDesaturateBaseImage] = useState(false);
  const [baseSaturation, setBaseSaturation] = useState(0); // 0 = P&B puro (sem saturação)
  const [enablePrism, setEnablePrism] = useState(true);
  const [prismOpacity, setPrismOpacity] = useState(0.35);
  const [prismOverlayKey, setPrismOverlayKey] = useState('prism_overlay');
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);
  const [enableLogo, setEnableLogo] = useState(true);
  const [logoType, setLogoType] = useState('chromatic'); // 'chromatic' | 'white'
  const [showFeedGuides, setShowFeedGuides] = useState(false);
  const [fontFamily, setFontFamily] = useState("'League Spartan', sans-serif");
  const [titleFontSize, setTitleFontSize] = useState(54);
  const [lineHeightRatio, setLineHeightRatio] = useState(1.28);
  const [edgeMarginPct, setEdgeMarginPct] = useState(11);
  const [uppercaseText, setUppercaseText] = useState(true);
  const [textPosition, setTextPosition] = useState('center'); // 'center' | 'top' | 'bottom'
  const [enableQuoteBox, setEnableQuoteBox] = useState(false);
  const [quoteBoxOpacity, setQuoteBoxOpacity] = useState(0.55);
  const [quoteBoxStyle, setQuoteBoxStyle] = useState('dark'); // 'dark' | 'warm' | 'glass'
  const [enableTextShadow, setEnableTextShadow] = useState(true);
  const [textShadowIntensity, setTextShadowIntensity] = useState(0.95);
  const [textShadowBlur, setTextShadowBlur] = useState(22);
  const [textShadowSpread, setTextShadowSpread] = useState(0);

  // Carousel 4:5 Mode State
  const [carouselSlides, setCarouselSlides] = useState([]);
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [carouselCoverBgSrc, setCarouselCoverBgSrc] = useState(`${API_BASE}/cover-studio/asset/flare_low_key`);
  const [carouselContentBgSrc, setCarouselContentBgSrc] = useState(`${API_BASE}/cover-studio/asset/flare_equilibrado`);
  const [carouselOutroBgSrc, setCarouselOutroBgSrc] = useState(`${API_BASE}/cover-studio/asset/carousel_outro`);
  const [exportingBatch, setExportingBatch] = useState(false);

  // Quote Animated Video State (isQuoteArtMode)
  const [quoteAnimMode, setQuoteAnimMode] = useState('static'); // 'static' | 'blocks' | 'words'
  const [quoteAnimStartDelay, setQuoteAnimStartDelay] = useState(0.6);
  const [quoteAnimChunkSize, setQuoteAnimChunkSize] = useState(2);
  const [quoteAnimInterval, setQuoteAnimInterval] = useState(0.65);
  const [quoteAnimHoldEnd, setQuoteAnimHoldEnd] = useState(2.5);
  const [quoteAnimAccumulate, setQuoteAnimAccumulate] = useState(true);
  const [quoteAnimPreviewing, setQuoteAnimPreviewing] = useState(false);
  const [quoteAnimOverrideText, setQuoteAnimOverrideText] = useState(null);
  const [quoteAnimHideAuthor, setQuoteAnimHideAuthor] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [staticVideoDuration, setStaticVideoDuration] = useState(8);
  const [savingToAcervo, setSavingToAcervo] = useState(false);
  const [spellchecking, setSpellchecking] = useState(false);
  const [spellcheckReport, setSpellcheckReport] = useState(null);
  const [savedCoverPath, setSavedCoverPath] = useState(null);
  const [savedCoverName, setSavedCoverName] = useState(null);
  const [generatingAI, setGeneratingAI] = useState(false);
  const [generatingAITitle, setGeneratingAITitle] = useState('');
  const [lastPromptInfo, setLastPromptInfo] = useState(null);
  const [generatedArtsList, setGeneratedArtsList] = useState([]);

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const switchingSlideRef = useRef(false);
  const carouselCoverStyleRef = useRef({
    fontFamily: "'League Spartan', sans-serif",
    titleFontSize: 56,
    lineHeightRatio: 1.15,
    edgeMarginPct: 11,
    uppercaseText: true,
    textPosition: 'center',
    enableQuoteBox: false,
    quoteBoxOpacity: 0.5,
    quoteBoxStyle: 'dark',
    enablePrism: true,
    prismOpacity: 0.4,
    prismOverlayKey: 'prism_overlay',
    flipHorizontal: false,
    flipVertical: false,
    desaturateBaseImage: false,
    baseSaturation: 0,
    enableLogo: true,
    logoType: 'chromatic',
  });
  const carouselContentStyleRef = useRef({
    fontFamily: "'Cormorant Garamond', serif",
    titleFontSize: 42,
    lineHeightRatio: 1.32,
    edgeMarginPct: 12,
    uppercaseText: false,
    textPosition: 'center',
    enableQuoteBox: true,
    quoteBoxOpacity: 0.55,
    quoteBoxStyle: 'dark',
    enablePrism: true,
    prismOpacity: 0.3,
    prismOverlayKey: 'prism_overlay',
    flipHorizontal: false,
    flipVertical: false,
    desaturateBaseImage: false,
    baseSaturation: 0,
    enableLogo: true,
    logoType: 'chromatic',
  });

  const applyStyleProfile = (profile) => {
    setFontFamily(profile.fontFamily);
    setTitleFontSize(profile.titleFontSize);
    setLineHeightRatio(profile.lineHeightRatio);
    setEdgeMarginPct(profile.edgeMarginPct ?? 11);
    setUppercaseText(profile.uppercaseText);
    setTextPosition(profile.textPosition);
    setEnableQuoteBox(profile.enableQuoteBox);
    setQuoteBoxOpacity(profile.quoteBoxOpacity);
    setQuoteBoxStyle(profile.quoteBoxStyle);
    setEnablePrism(profile.enablePrism);
    setPrismOpacity(profile.prismOpacity);
    setPrismOverlayKey(profile.prismOverlayKey);
    setFlipHorizontal(profile.flipHorizontal);
    setFlipVertical(profile.flipVertical);
    setDesaturateBaseImage(profile.desaturateBaseImage);
    setBaseSaturation(profile.baseSaturation);
    setEnableLogo(profile.enableLogo);
    setLogoType(profile.logoType);
  };

  const isQuoteArtMode = initialContext?.mode === 'quote_art';
  const isCarouselMode = initialContext?.mode === 'carousel_art';
  const isFlareOnlyMode = isQuoteArtMode || isCarouselMode;
  const lastContextSignatureRef = useRef(null);

  const applyBackgroundImage = (newSrc) => {
    setBgImageSrc(newSrc);
    if (isCarouselMode) {
      const currentSlide = carouselSlides[activeSlideIdx];
      if (currentSlide?.isOutro) {
        setCarouselOutroBgSrc(newSrc);
      } else if (activeSlideIdx === 0) {
        setCarouselCoverBgSrc(newSrc);
      } else {
        setCarouselContentBgSrc(newSrc);
      }
    }
  };

  useEffect(() => {
    const signature = JSON.stringify({
      initialTitle: initialTitle || '',
      initialContext: initialContext || null,
    });
    if (lastContextSignatureRef.current === signature) {
      return;
    }
    lastContextSignatureRef.current = signature;

    if (initialContext?.mode === 'carousel_art') {
      const baseSlides = (initialContext.slides || []).map((s, idx) => ({
        ...s,
        numero: s.numero ?? idx + 1,
        isOutro: false,
      }));
      const fullSlides = [
        ...baseSlides,
        { numero: baseSlides.length + 1, papel: 'Final', titulo: '', corpo: '', isOutro: true },
      ];
      switchingSlideRef.current = true;
      setCarouselSlides(fullSlides);
      setActiveSlideIdx(0);
      const first = fullSlides[0];
      setCoverTitle(first ? (first.corpo ? `${first.titulo ? first.titulo + '\n\n' : ''}${first.corpo}` : first.titulo) : (initialTitle || ''));
      setCoverSubtitle('DNZZ • DESLIZE PARA LER →');
      setBgImageSrc(carouselCoverBgSrc);
      applyStyleProfile(carouselCoverStyleRef.current);
      setTimeout(() => { switchingSlideRef.current = false; }, 0);
      setContentContext(initialContext);
      if (initialContext.caption_copy) setScriptText(initialContext.caption_copy);
      return;
    }
    if (initialContext?.mode === 'quote_art') {
      setCoverTitle(initialContext.quoteText || '');
      const authorLine = initialContext.bookTitle
        ? `${initialContext.author || ''} - ${initialContext.bookTitle}`
        : (initialContext.author || '');
      setCoverSubtitle(authorLine.trim());
      setBgImageSrc(`${API_BASE}/cover-studio/asset/flare_equilibrado`);
      setFontFamily("'Cormorant Garamond', serif");
      setTitleFontSize(44);
      setUppercaseText(false);
      setEnableQuoteBox(true);
      setContentContext(initialContext);
      if (initialContext.caption_copy) setScriptText(initialContext.caption_copy);
      return;
    }
    setUppercaseText(true);
    setEnableQuoteBox(false);
    if (initialTitle) {
      setCoverTitle(initialTitle.toUpperCase());
      setPromptTheme(initialTitle);
    }
    if (initialContext) {
      setContentContext(initialContext);
      if (initialContext.script && !scriptText) {
        setScriptText(initialContext.script);
      } else if (initialContext.caption_copy && !scriptText) {
        setScriptText(initialContext.caption_copy);
      }
    }
  }, [initialTitle, initialContext]);

  useEffect(() => {
    if (isOpen) {
      setActiveTab('compositor');
      if (!catalog) fetchCatalog();
      fetchGeneratedArts();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const fetchCatalog = async () => {
    setLoadingCatalog(true);
    try {
      const res = await fetch(`${API_BASE}/cover-studio/catalog`);
      if (res.ok) {
        const data = await res.json();
        setCatalog(data);
      } else {
        addToast('Erro ao carregar catálogo de estilos de capa', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com o servidor', 'danger');
    } finally {
      setLoadingCatalog(false);
    }
  };

  const fetchGeneratedArts = async () => {
    try {
      const res = await fetch(`${API_BASE}/cover-studio/generated-arts`);
      if (res.ok) {
        const data = await res.json();
        setGeneratedArtsList(data.items || []);
      }
    } catch (e) {
      // silent
    }
  };

  const handleCopyText = (text, keyName, toastMsg = 'Copiado para a área de transferência!') => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyName);
    addToast(toastMsg, 'success');
    setTimeout(() => setCopiedKey(null), 3000);
  };

  const getDynamicPrompt = (basePrompt, groupKey) => {
    if (groupKey === 'tarot_silhouettes') {
      const mod = catalog?.groups?.[0]?.modular_options?.find((m) => m.id === selectedTarotModular);
      if (mod && mod.clause) {
        // Replace or append pose
        if (basePrompt.includes('--ar 9:16')) {
          return basePrompt.replace('--ar 9:16', `, subject ${mod.clause} --ar 9:16`);
        }
        return `${basePrompt}, subject ${mod.clause}`;
      }
    } else if (groupKey === 'abstract_flares') {
      if (basePrompt.includes('--ar 9:16')) {
        return basePrompt.replace(
          '--ar 9:16',
          `, with ${selectedFlareBg} background and ${selectedFlareBeam} prism caustics --ar 9:16`
        );
      }
      return `${basePrompt}, with ${selectedFlareBg} background and ${selectedFlareBeam} prism caustics`;
    }
    return basePrompt;
  };

  // Render high-res 1080x1920 canvas for preview and download
  useEffect(() => {
    if (!isOpen || activeTab !== 'compositor') return;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => renderCanvas());
    } else {
      renderCanvas();
    }
  }, [
    isOpen,
    activeTab,
    coverTitle,
    coverSubtitle,
    bgImageSrc,
    desaturateBaseImage,
    baseSaturation,
    enablePrism,
    prismOpacity,
    prismOverlayKey,
    flipHorizontal,
    flipVertical,
    enableLogo,
    logoType,
    fontFamily,
    titleFontSize,
    lineHeightRatio,
    edgeMarginPct,
    uppercaseText,
    lineHeightRatio,
    uppercaseText,
    textPosition,
    enableQuoteBox,
    quoteBoxOpacity,
    quoteBoxStyle,
    enableTextShadow,
    textShadowIntensity,
    textShadowBlur,
    textShadowSpread,
    isCarouselMode,
    activeSlideIdx,
    carouselSlides,
    quoteAnimOverrideText,
    quoteAnimHideAuthor
  ]);

  useEffect(() => {
    if (!isCarouselMode || switchingSlideRef.current) return;
    const currentSlide = carouselSlides[activeSlideIdx];
    if (!currentSlide || currentSlide.isOutro) return;
    const targetRef = activeSlideIdx === 0 ? carouselCoverStyleRef : carouselContentStyleRef;
    targetRef.current = {
      fontFamily,
      titleFontSize,
      lineHeightRatio,
      edgeMarginPct,
      uppercaseText,
      textPosition,
      enableQuoteBox,
      quoteBoxOpacity,
      quoteBoxStyle,
      enablePrism,
      prismOpacity,
      prismOverlayKey,
      flipHorizontal,
      flipVertical,
      desaturateBaseImage,
      baseSaturation,
      enableLogo,
      logoType,
    };
  }, [
    isCarouselMode,
    activeSlideIdx,
    carouselSlides,
    fontFamily,
    titleFontSize,
    lineHeightRatio,
    edgeMarginPct,
    uppercaseText,
    textPosition,
    enableQuoteBox,
    quoteBoxOpacity,
    quoteBoxStyle,
    enablePrism,
    prismOpacity,
    prismOverlayKey,
    flipHorizontal,
    flipVertical,
    desaturateBaseImage,
    baseSaturation,
    enableLogo,
    logoType,
  ]);

  const selectCarouselSlide = (idx) => {
    const s = carouselSlides[idx];
    if (!s) return;
    switchingSlideRef.current = true;
    setActiveSlideIdx(idx);
    if (s.isOutro) {
      setBgImageSrc(carouselOutroBgSrc);
      setCoverTitle('');
      setCoverSubtitle('');
    } else if (idx === 0) {
      applyStyleProfile(carouselCoverStyleRef.current);
      setBgImageSrc(carouselCoverBgSrc);
      setCoverTitle(s.corpo ? `${s.titulo ? s.titulo + '\n\n' : ''}${s.corpo}` : (s.titulo || ''));
      setCoverSubtitle('DNZZ • DESLIZE PARA LER →');
    } else {
      applyStyleProfile(carouselContentStyleRef.current);
      setBgImageSrc(carouselContentBgSrc);
      setCoverTitle(s.corpo ? `${s.titulo ? s.titulo + '\n\n' : ''}${s.corpo}` : (s.titulo || ''));
      const contentTotal = Math.max(1, carouselSlides.length - 1);
      setCoverSubtitle(`${String(idx + 1).padStart(2, '0')} / ${String(contentTotal).padStart(2, '0')}`);
    }
    setTimeout(() => { switchingSlideRef.current = false; }, 0);
  };

  const renderCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const width = 1080;
    const height = isCarouselMode ? 1350 : 1920;
    canvas.width = width;
    canvas.height = height;

    // 1. Draw solid dark background fallback
    ctx.fillStyle = '#090a0f';
    ctx.fillRect(0, 0, width, height);

    // 2. Load and draw Background image
    const bgImg = new window.Image();
    bgImg.crossOrigin = 'anonymous';
    bgImg.src = bgImageSrc;

    bgImg.onload = () => {
      // Slide Final do Carrossel (Seguir & Compartilhar) já é uma arte pronta completa
      if (isCarouselMode && carouselSlides[activeSlideIdx]?.isOutro) {
        drawImageProp(ctx, bgImg, 0, 0, width, height);
        return;
      }
      // Draw background covering 1080x1920 (aspect fill)
      ctx.save();
      if (desaturateBaseImage) {
        ctx.filter = baseSaturation === 0 ? 'grayscale(100%)' : `saturate(${baseSaturation}%)`;
      }
      drawImageProp(ctx, bgImg, 0, 0, width, height);
      ctx.restore();

      // 3. Draw subtle vignette shadow
      const grad = ctx.createRadialGradient(width / 2, height / 2, 200, width / 2, height / 2, 1000);
      grad.addColorStop(0, 'rgba(0,0,0,0.1)');
      grad.addColorStop(1, 'rgba(0,0,0,0.65)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // 4. Draw Prism Texture Overlay if enabled (with optional H/V flip on prism)
      if (enablePrism) {
        const prismImg = new window.Image();
        prismImg.crossOrigin = 'anonymous';
        prismImg.src = `${API_BASE}/cover-studio/asset/${prismOverlayKey}`;
        prismImg.onload = () => {
          ctx.save();
          ctx.globalAlpha = Math.max(0.05, Math.min(1.0, prismOpacity));
          ctx.globalCompositeOperation = 'screen';
          if (flipHorizontal || flipVertical) {
            ctx.translate(flipHorizontal ? width : 0, flipVertical ? height : 0);
            ctx.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1);
          }
          ctx.drawImage(prismImg, 0, 0, width, height);
          ctx.restore();

          drawForegroundElements(ctx, width, height);
        };
        prismImg.onerror = () => drawForegroundElements(ctx, width, height);
      } else {
        drawForegroundElements(ctx, width, height);
      }
    };

    bgImg.onerror = () => {
      drawForegroundElements(ctx, width, height);
    };
  };

  const drawForegroundElements = (ctx, width, height) => {
    // 5. Draw Typography (Non-overlapping with dynamic vertical block measurement)
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let baseY = height * 0.5; // center
    if (textPosition === 'top') baseY = height * 0.32;
    if (textPosition === 'bottom') baseY = height * 0.68;

    // Wrap title/quote lines first to calculate exact total vertical footprint
    const preserveNaturalCase = isQuoteArtMode || isCarouselMode;
    ctx.font = `${preserveNaturalCase ? '600' : '700'} ${titleFontSize}px ${fontFamily}`;
    const rawDisplayText =
      isQuoteArtMode && quoteAnimOverrideText !== null ? quoteAnimOverrideText : coverTitle || '';
    const mainDisplayStr = uppercaseText ? rawDisplayText.toUpperCase() : rawDisplayText;
    const safeMarginPct = Math.max(4, Math.min(28, Number(edgeMarginPct) || 11));
    const maxTextWidth = width * (1 - (safeMarginPct * 2) / 100);
    const lines = mainDisplayStr ? wrapText(ctx, mainDisplayStr, maxTextWidth) : [];
    const titleLineHeight = titleFontSize * (Number(lineHeightRatio) || 1.28);
    const totalTitleHeight = lines.length > 0 ? lines.length * titleLineHeight : 0;

    const hasSubtitle = Boolean(coverSubtitle && coverSubtitle.trim()) && !(isQuoteArtMode && quoteAnimHideAuthor);
    const subtitleFontSize = preserveNaturalCase
      ? Math.max(18, Math.min(26, Math.round(titleFontSize * 0.48)))
      : Math.max(16, Math.min(24, Math.round(titleFontSize * 0.38)));
    const subtitleGap = Math.max(26, Math.round(titleFontSize * 0.55));
    const totalBlockHeight = (hasSubtitle ? subtitleFontSize + subtitleGap : 0) + totalTitleHeight;

    // Start Y for the unified block so both quote/title & author/subtitle sit together harmoniously
    let currentY = baseY - totalBlockHeight / 2;

    // Optional solid/translucent backdrop box behind text
    if (enableQuoteBox && (lines.length > 0 || hasSubtitle)) {
      let maxLineWidth = 0;
      ctx.font = `${isQuoteArtMode ? '600' : '700'} ${titleFontSize}px ${fontFamily}`;
      lines.forEach((ln) => {
        maxLineWidth = Math.max(maxLineWidth, ctx.measureText(ln).width);
      });
      if (hasSubtitle) {
        ctx.font = `600 ${subtitleFontSize}px 'Inter', sans-serif`;
        maxLineWidth = Math.max(maxLineWidth, ctx.measureText(`— ${coverSubtitle.trim()}`).width);
      }
      const maxAllowedBoxW = width - (width * safeMarginPct * 2) / 100 + 48;
      const boxW = Math.min(width - 40, Math.min(maxAllowedBoxW, Math.max(420, maxLineWidth + 112)));
      const boxH = totalBlockHeight + 88;
      const boxX = (width - boxW) / 2;
      const boxY = currentY - 44;
      const alpha = Math.max(0.05, Math.min(0.95, quoteBoxOpacity));

      ctx.save();
      if (quoteBoxStyle === 'glass') {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.45, alpha * 0.35)})`;
      } else if (quoteBoxStyle === 'warm') {
        ctx.fillStyle = `rgba(26, 18, 12, ${alpha})`;
      } else {
        ctx.fillStyle = `rgba(6, 8, 14, ${alpha})`;
      }
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxW, boxH, 24);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    const drawTextWithShadow = (txt, x, y, fillStyle, isSub = false) => {
      if (enableTextShadow) {
        const alpha = isSub ? Math.min(1, textShadowIntensity * 0.9) : textShadowIntensity;
        const blur = isSub ? Math.round(textShadowBlur * 0.7) : textShadowBlur;
        ctx.shadowColor = `rgba(0, 0, 0, ${alpha})`;
        ctx.shadowBlur = blur;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        if (textShadowSpread > 0) {
          ctx.save();
          ctx.lineJoin = 'round';
          ctx.lineWidth = (isSub ? textShadowSpread * 1.2 : textShadowSpread * 2);
          ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
          ctx.strokeText(txt, x, y);
          ctx.restore();
        }
      } else {
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }
      ctx.fillStyle = fillStyle;
      ctx.fillText(txt, x, y);
    };

    if (isQuoteArtMode) {
      // Quote lines first
      ctx.font = `600 ${titleFontSize}px ${fontFamily}`;
      lines.forEach((line) => {
        drawTextWithShadow(line, width / 2, currentY + titleLineHeight / 2, '#ffffff', false);
        currentY += titleLineHeight;
      });

      // Author - Book signature below quote
      if (hasSubtitle) {
        currentY += subtitleGap * 0.7;
        ctx.font = `500 ${subtitleFontSize}px 'Inter', sans-serif`;
        drawTextWithShadow(`— ${coverSubtitle.trim()}`, width / 2, currentY + subtitleFontSize / 2, 'rgba(255, 255, 255, 0.85)', true);
      }
    } else {
      // Subtitle above title (original cover layout)
      if (hasSubtitle) {
        ctx.font = `600 ${subtitleFontSize}px 'Inter', sans-serif`;
        ctx.letterSpacing = '5px';
        drawTextWithShadow(coverSubtitle.trim().toUpperCase(), width / 2, currentY + subtitleFontSize / 2, 'rgba(255, 255, 255, 0.82)', true);
        currentY += subtitleFontSize + subtitleGap;
      }

      ctx.font = `700 ${titleFontSize}px ${fontFamily}`;
      lines.forEach((line) => {
        drawTextWithShadow(line, width / 2, currentY + titleLineHeight / 2, '#ffffff', false);
        currentY += titleLineHeight;
      });
    }

    ctx.restore();

    // 6. Draw Logo at bottom (clean, no guidelines burned onto pixels)
    if (enableLogo) {
      const logoImg = new window.Image();
      logoImg.crossOrigin = 'anonymous';
      const logoKey = logoType === 'white' ? 'logo_white' : 'logo_chromatic';
      logoImg.src = `${API_BASE}/cover-studio/asset/${logoKey}`;

      logoImg.onload = () => {
        const logoTargetWidth = 140;
        const logoAspect = logoImg.naturalHeight / (logoImg.naturalWidth || 1);
        const logoTargetHeight = logoTargetWidth * logoAspect;
        const logoX = (width - logoTargetWidth) / 2;
        const logoY = isCarouselMode ? height - 125 : height - 170; // safe area bottom

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 14;
        ctx.drawImage(logoImg, logoX, logoY, logoTargetWidth, logoTargetHeight);
        ctx.restore();
      };
    }
  };

  const drawImageProp = (ctx, img, x, y, w, h, offsetX = 0.5, offsetY = 0.5) => {
    let iw = img.naturalWidth || img.width;
    let ih = img.naturalHeight || img.height;
    let r = Math.min(w / iw, h / ih);
    let nw = iw * r;
    let nh = ih * r;
    let cx, cy, cw, ch, ar = 1;

    if (nw < w) ar = w / nw;
    if (Math.abs(ar - 1) < 1e-14 && nh < h) ar = h / nh;
    nw *= ar;
    nh *= ar;

    cw = iw / (nw / w);
    ch = ih / (nh / h);
    cx = (iw - cw) * offsetX;
    cy = (ih - ch) * offsetY;

    if (cx < 0) cx = 0;
    if (cy < 0) cy = 0;
    if (cw > iw) cw = iw;
    if (ch > ih) ch = ih;

    ctx.drawImage(img, cx, cy, cw, ch, x, y, w, h);
  };

  const wrapText = (ctx, text, maxWidth) => {
    const paragraphs = String(text || '').split('\n');
    const lines = [];

    for (const para of paragraphs) {
      const trimmed = para.trim();
      if (!trimmed) {
        lines.push('');
        continue;
      }
      const words = trimmed.split(/\s+/);
      let currentLine = words[0] || '';
      for (let i = 1; i < words.length; i++) {
        const word = words[i];
        const width = ctx.measureText(currentLine + ' ' + word).width;
        if (width < maxWidth) {
          currentLine += ' ' + word;
        } else {
          lines.push(currentLine);
          currentLine = word;
        }
      }
      if (currentLine) lines.push(currentLine);
    }
    return lines;
  };

  const handleDownloadCover = async (format = 'image/jpeg') => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExporting(true);

    try {
      const ext = format === 'image/png' ? 'png' : 'jpg';
      const dataUrl = canvas.toDataURL(format, 0.95);

      // 1. Salva automaticamente na mesma pasta do vídeo e no Google Drive
      const savedData = await handleSaveToAcervo(false, format);

      // 2. Dispara o download no navegador com o nome da capa associado ao tema
      const link = document.createElement('a');
      const cleanTitle = (coverTitle || themeTitle || 'Capa')
        .replace(/[\/\\:\*\?\"<>\|]/g, ' - ')
        .trim();
      link.download = `${cleanTitle} - Capa.${ext}`;
      link.href = dataUrl;
      link.click();

      const folderDesc = savedData?.folder_path ? `salva na pasta do vídeo e baixada!` : `baixada com sucesso!`;
      addToast(`Capa ${ext.toUpperCase()} (1080x1920) ${folderDesc}`, 'success');
    } catch (e) {
      addToast('Erro ao exportar capa', 'danger');
    } finally {
      setExporting(false);
    }
  };

  const handleExportAllCarouselSlides = async () => {
    if (!isCarouselMode || carouselSlides.length === 0) return;
    setExportingBatch(true);
    const origIdx = activeSlideIdx;
    try {
      const renderedSlides = [];
      for (let i = 0; i < carouselSlides.length; i++) {
        selectCarouselSlide(i);
        await new Promise((r) => setTimeout(r, 420));
        const canvas = canvasRef.current;
        if (!canvas) continue;
        const dataUrl = canvas.toDataURL('image/png', 0.95);
        const num = String(i + 1).padStart(2, '0');
        const filename = carouselSlides[i].isOutro
          ? `${num}_finalizacao.png`
          : i === 0
          ? `${num}_capa.png`
          : `${num}_slide.png`;
        renderedSlides.push({ filename, data_url: dataUrl });
      }
      selectCarouselSlide(origIdx);

      const folderTitle = (initialTitle || themeTitle || 'Carrossel DNZZ').trim();
      const res = await fetch(`${API_BASE}/cover-studio/export-carousel-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: folderTitle,
          slides: renderedSlides,
          open_finder: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Erro ao salvar pasta do carrossel em Downloads.');
      }
      setSavedCoverPath(data.folder_path);
      addToast(`Carrossel salvo em Downloads/${data.folder_name}/ (${data.count} arquivos)!`, 'success');
    } catch (e) {
      addToast(`Erro na exportação em lote: ${e.message}`, 'danger');
    } finally {
      setExportingBatch(false);
    }
  };

  const buildQuoteAnimationSteps = () => {
    const full = (coverTitle || '').trim();
    if (!full || quoteAnimMode === 'static') return [];

    let chunks = [];
    if (quoteAnimMode === 'words') {
      const words = full.split(/\s+/).filter(Boolean);
      const size = Math.max(1, Number(quoteAnimChunkSize) || 1);
      for (let i = 0; i < words.length; i += size) {
        chunks.push(words.slice(i, i + size).join(' '));
      }
    } else {
      // 'blocks': split by newlines, or by punctuation/phrases if single line
      const byLines = full.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      if (byLines.length > 1) {
        const size = Math.max(1, Number(quoteAnimChunkSize) || 1);
        for (let i = 0; i < byLines.length; i += size) {
          chunks.push(byLines.slice(i, i + size).join('\n'));
        }
      } else {
        const words = full.split(/\s+/).filter(Boolean);
        const blockWords = Math.max(2, (Number(quoteAnimChunkSize) || 2) * 2);
        for (let i = 0; i < words.length; i += blockWords) {
          chunks.push(words.slice(i, i + blockWords).join(' '));
        }
      }
    }

    const steps = [];
    if (quoteAnimStartDelay > 0) {
      steps.push({ text: '', hideAuthor: true, duration: Number(quoteAnimStartDelay) });
    }

    chunks.forEach((chunk, idx) => {
      const isLast = idx === chunks.length - 1;
      const textVal = quoteAnimAccumulate ? chunks.slice(0, idx + 1).join(quoteAnimMode === 'blocks' ? '\n' : ' ') : chunk;
      steps.push({
        text: textVal,
        hideAuthor: !isLast,
        duration: isLast ? Math.max(0.5, Number(quoteAnimHoldEnd) || 2.5) : Math.max(0.15, Number(quoteAnimInterval) || 0.6),
      });
    });

    if (!quoteAnimAccumulate && chunks.length > 1) {
      steps.push({
        text: full,
        hideAuthor: false,
        duration: Math.max(1.0, Number(quoteAnimHoldEnd) || 2.5),
      });
    }
    return steps;
  };

  const handlePreviewQuoteAnimation = async () => {
    const steps = buildQuoteAnimationSteps();
    if (steps.length === 0) return;
    setQuoteAnimPreviewing(true);
    try {
      for (const st of steps) {
        setQuoteAnimOverrideText(st.text);
        setQuoteAnimHideAuthor(st.hideAuthor);
        await new Promise((r) => setTimeout(r, st.duration * 1000));
      }
    } finally {
      setQuoteAnimOverrideText(null);
      setQuoteAnimHideAuthor(false);
      setQuoteAnimPreviewing(false);
    }
  };

  const handleExportStaticVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setExportingVideo(true);
    try {
      if (isQuoteArtMode && quoteAnimMode !== 'static') {
        const steps = buildQuoteAnimationSteps();
        const framesPayload = [];
        for (const st of steps) {
          setQuoteAnimOverrideText(st.text);
          setQuoteAnimHideAuthor(st.hideAuthor);
          await new Promise((r) => setTimeout(r, 180));
          framesPayload.push({
            data_url: canvas.toDataURL('image/png', 0.92),
            duration_sec: st.duration,
          });
        }
        setQuoteAnimOverrideText(null);
        setQuoteAnimHideAuthor(false);

        const res = await fetch(`${API_BASE}/cover-studio/export-animated-quote-video`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            frames: framesPayload,
            title: coverTitle || themeTitle || 'frase_animada',
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || 'Erro ao gerar vídeo animado da frase.');
        setSavedCoverPath(data.file_path);
        setSavedCoverName(data.filename);
        const link = document.createElement('a');
        link.href = data.video_url;
        link.download = data.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        addToast(`Vídeo animado da frase (${data.duration_sec}s) gerado e baixado!`, 'success');
        return;
      }

      const dataUrl = canvas.toDataURL('image/png', 0.95);
      const res = await fetch(`${API_BASE}/cover-studio/export-static-video`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data_url: dataUrl,
          title: coverTitle || themeTitle || 'capa_estatica',
          duration_sec: staticVideoDuration,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro ao gerar vídeo estático.');
      setSavedCoverPath(data.file_path);
      setSavedCoverName(data.filename);
      const link = document.createElement('a');
      link.href = data.video_url;
      link.download = data.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      addToast(`Vídeo MP4 estático (${staticVideoDuration}s) gerado e baixado!`, 'success');
    } catch (e) {
      setQuoteAnimOverrideText(null);
      setQuoteAnimHideAuthor(false);
      addToast(e.message, 'danger');
    } finally {
      setExportingVideo(false);
    }
  };

  const extractGeneratedArtFilename = (url) => {
    if (!url || typeof url !== 'string') return null;
    const marker = '/cover-studio/generated-art/';
    const idx = url.indexOf(marker);
    if (idx === -1) return null;
    const raw = url.slice(idx + marker.length).split('?')[0];
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  };

  const handleSaveToAcervo = async (andReveal = true, format = 'image/png') => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    setSavingToAcervo(true);

    const sourceArtFilename = extractGeneratedArtFilename(bgImageSrc);

    try {
      const dataUrl = canvas.toDataURL(format, 0.95);
      const res = await fetch(`${API_BASE}/cover-studio/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data_url: dataUrl,
          title: coverTitle || themeTitle || 'Capa 9:16',
          file_id: fileId || null,
          folder_path: folderPath || null,
          video_path: videoPath || null,
          format: format === 'image/png' ? 'png' : 'jpg',
          source_art_filename: sourceArtFilename || null,
        })
      });

      if (res.ok) {
        const data = await res.json();
        setSavedCoverPath(data.file_path);
        setSavedCoverName(data.filename);
        const folderMsg = data.folder_path ? `na pasta do vídeo (${data.filename})` : 'no acervo';
        addToast(`Capa salva ${folderMsg}!`, 'success');
        if (sourceArtFilename) {
          setUploadedGeminiArts((prev) =>
            prev.filter((art) => extractGeneratedArtFilename(art.dataUrl) !== sourceArtFilename && art.name !== sourceArtFilename)
          );
          await fetchGeneratedArts();
        }
        onCoverSaved?.({ ...data, data_url: dataUrl });

        if (andReveal && data.file_path) {
          await handleLocateInFinder(data.file_path);
        }
        return data;
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao salvar capa no acervo', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação ao salvar capa no acervo', 'danger');
    } finally {
      setSavingToAcervo(false);
    }
    return null;
  };

  useEffect(() => {
    if (exportRef) {
      exportRef.current = {
        exportCover: () => handleSaveToAcervo(false, 'image/png')
      };
    }
  });

  const handleLocateInFinder = async (customPath = null) => {
    try {
      const pathToReveal = customPath || savedCoverPath || 'capas';
      const res = await fetch(`${API_BASE}/cuts/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cut_path: pathToReveal })
      });
      if (res.ok) {
        addToast('Pasta do arquivo exportado aberta no Finder do macOS!', 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao localizar pasta no Finder', 'danger');
      }
    } catch (e) {
      addToast('Erro ao acionar comando do Finder no macOS', 'danger');
    }
  };

  const handleCustomImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const uploadOne = async (file) => {
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${API_BASE}/cover-studio/upload-generated-art`, {
          method: 'POST',
          body: formData,
        });
        if (!res.ok) return null;
        const data = await res.json();
        if (data.already_used) {
          return { alreadyUsed: true, name: data.filename || file.name };
        }
        return {
          id: `${Date.now()}-${Math.random()}`,
          name: data.filename || file.name,
          dataUrl: data.image_url,
        };
      } catch {
        return null;
      }
    };

    const results = (await Promise.all(files.map(uploadOne))).filter(Boolean);
    const skippedUsed = results.filter((r) => r.alreadyUsed);
    const loaded = results.filter((r) => !r.alreadyUsed);

    if (skippedUsed.length > 0) {
      addToast(
        `${skippedUsed.length} imagem(ns) ignorada(s) por já terem sido utilizadas anteriormente: ${skippedUsed.map((s) => s.name).join(', ')}`,
        'warning'
      );
    }

    if (loaded.length > 0) {
      await fetchGeneratedArts();
      setUploadedGeminiArts((prev) => [...prev, ...loaded]);
      applyBackgroundImage(loaded[0].dataUrl);
      setActiveTab('compositor');
      addToast(
        loaded.length === 1
          ? 'Imagem salva no acervo e carregada no montador de capa!'
          : `${loaded.length} imagens salvas no acervo! A primeira foi carregada e as demais seguem disponíveis.`,
        'success'
      );
    } else if (skippedUsed.length === 0) {
      const url = URL.createObjectURL(files[0]);
      applyBackgroundImage(url);
      setActiveTab('compositor');
      addToast('Imagem carregada no montador de capa!', 'success');
    }
    e.target.value = '';
  };

  const handleSendToCompositor = (assetKey, promptText = null, groupId = null, optionTitle = null) => {
    applyBackgroundImage(`${API_BASE}/cover-studio/asset/${assetKey}`);
    if (promptText) {
      setLastPromptInfo({ promptText, assetKey, groupId, optionTitle });
    }
    setActiveTab('compositor');
    addToast('Referência enviada para o montador de capa!', 'info');
  };

  const handleGenerateAIArt = async (promptText, assetKey, groupId, optionTitle) => {
    setGeneratingAI(true);
    setGeneratingAITitle(optionTitle || 'arte inédita');
    setLastPromptInfo({ promptText, assetKey, groupId, optionTitle });
    try {
      addToast(`Solicitando geração de arte inédita ao Gemini IA...`, 'info');

      let effectiveInstructions = coverTitle ? `Tema central: ${coverTitle}` : null;
      if (useContentAsInspiration && contentContext) {
        const parts = [];
        if (contentContext.title) parts.push(`Tema/Título: ${contentContext.title}`);
        if (contentContext.hook) parts.push(`Gancho de abertura: "${contentContext.hook}"`);
        if (contentContext.angle) parts.push(`Ângulo emocional: ${contentContext.angle}`);
        if (contentContext.quote) parts.push(`Frase marcante: "${contentContext.quote}"`);
        if (contentContext.caption_copy) parts.push(`Resumo narrativo: ${contentContext.caption_copy.slice(0, 200)}`);
        if (parts.length > 0) {
          effectiveInstructions = parts.join(' | ');
        }
      }

      const res = await fetch(`${API_BASE}/cover-studio/generate-ai-art`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          asset_key: assetKey || null,
          group_id: groupId || null,
          custom_instructions: effectiveInstructions,
          aspect_ratio: '9:16',
          file_id: fileId || null
        })
      });

      if (res.ok) {
        const data = await res.json();
        setBgImageSrc(data.image_url || data.data_url);
        setActiveTab('compositor');
        fetchGeneratedArts();
        addToast(`Arte gerada com sucesso! [${data.estimated_cost || 'Custo Mínimo'}]`, 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao gerar arte com Gemini', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação ao gerar arte com Gemini', 'danger');
    } finally {
      setGeneratingAI(false);
      setGeneratingAITitle('');
    }
  };

  const handleFetchTranscriptForFile = async () => {
    if (!fileId) {
      addToast('Nenhum arquivo/corte de vídeo vinculado para buscar transcrição.', 'warning');
      return;
    }
    setLoadingTranscript(true);
    try {
      const res = await fetch(`${API_BASE}/files/${fileId}/speech-index`);
      if (res.ok) {
        const data = await res.json();
        if (data.segments && data.segments.length > 0) {
          const fullText = data.segments.map((s) => s.text).filter(Boolean).join(' ');
          setScriptText(fullText);
          addToast(`Transcrição na íntegra carregada (${data.segments.length} trechos indexados)!`, 'success');
        } else {
          addToast('Nenhum trecho de transcrição encontrado para este arquivo.', 'info');
        }
      } else {
        addToast('Não foi possível obter a transcrição do vídeo.', 'warning');
      }
    } catch (err) {
      addToast('Erro ao conectar com o serviço de transcrição.', 'danger');
    } finally {
      setLoadingTranscript(false);
    }
  };

  const handleGeneratePromptFromScript = async () => {
    if (!scriptText.trim() && !promptTheme.trim()) {
      addToast('Por favor, informe ao menos o tema ou cole o texto do roteiro.', 'warning');
      return;
    }
    setGeneratingPrompt(true);
    try {
      addToast('Analisando roteiro e extraindo metáfora visual DNZZ...', 'info');
      const res = await fetch(`${API_BASE}/cover-studio/suggest-prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme: promptTheme,
          script_text: scriptText,
          preferred_style: preferredPromptStyle,
          file_id: fileId || null
        })
      });
      if (res.ok) {
        const data = await res.json();
        setSuggestedPromptResult(data);
        if (data.suggested_title && (!coverTitle || coverTitle === 'SOBRE DEIXAR IR')) {
          setCoverTitle(data.suggested_title.toUpperCase());
        }
        if (data.prompt) {
          try {
            await navigator.clipboard.writeText(data.prompt);
            setCopiedKey('script_prompt');
            setTimeout(() => setCopiedKey(null), 2500);
          } catch {
            // fallback silencioso se clipboard bloquear
          }
        }
        addToast('Prompt DNZZ gerado e copiado para a área de transferência!', 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao gerar sugestão de prompt', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação ao sugerir prompt', 'danger');
    } finally {
      setGeneratingPrompt(false);
    }
  };

  const handleApplySuggestedTitle = () => {
    if (suggestedPromptResult?.suggested_title) {
      setCoverTitle(suggestedPromptResult.suggested_title.toUpperCase());
      if (suggestedPromptResult.suggested_subtitle) {
        setCoverSubtitle(suggestedPromptResult.suggested_subtitle);
      }
      addToast('Título e subtítulo aplicados ao Montador!', 'success');
    }
  };

  const handleGenerateArtFromSuggestedPrompt = () => {
    if (!suggestedPromptResult?.prompt) return;
    handleGenerateAIArt(
      suggestedPromptResult.prompt,
      suggestedPromptResult.recommended_asset_key || 'tarot_master',
      preferredPromptStyle === 'abstract_flares' ? 'abstract_flares' : 'tarot_silhouettes',
      `Prompt de Roteiro: ${suggestedPromptResult.suggested_title || promptTheme || 'Arte Personalizada'}`
    );
  };

  if (!isOpen && !embedded) return null;

  const tarotGroup = catalog?.groups?.find((g) => g.id === 'tarot_silhouettes');
  const flareGroup = catalog?.groups?.find((g) => g.id === 'abstract_flares');

  const innerContent = (
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={
          embedded
            ? {
                width: '100%',
                maxWidth: '100%',
                display: 'flex',
                flexDirection: 'column',
                padding: 0,
                background: 'linear-gradient(145deg, #0e111a, #08090d)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: '16px',
                overflow: 'hidden',
                position: 'relative',
              }
            : {
                maxWidth: '1260px',
                width: '95vw',
                maxHeight: '94vh',
                display: 'flex',
                flexDirection: 'column',
                padding: 0,
                background: 'linear-gradient(145deg, #0e111a, #08090d)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                boxShadow: '0 25px 70px rgba(0, 0, 0, 0.9), 0 0 35px rgba(168, 85, 247, 0.2)',
                borderRadius: '16px',
                overflow: 'hidden',
                zIndex: 301,
                position: 'relative',
              }
        }
      >
        {/* Top Animated Progress Bar on active loading or exporting or generating AI */}
        {(loadingCatalog || exporting || generatingAI) && (
          <div style={{
            height: '3px',
            width: '100%',
            background: 'linear-gradient(90deg, #6366f1, #a855f7, #38bdf8, #10b981)',
            backgroundSize: '200% 100%',
            animation: 'shimmerMove 1.4s infinite linear',
            boxShadow: '0 0 10px rgba(168, 85, 247, 0.6)'
          }} />
        )}

        {/* MODAL HEADER */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(255, 255, 255, 0.02)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 20px rgba(168, 85, 247, 0.4)'
              }}
            >
              <Sparkles size={20} color="#fff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700, fontSize: '1.05rem', color: '#fff', letterSpacing: '0.5px' }}>
                  Estúdio de Arte & Capas DNZZ
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '20px',
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: '#6ee7b7',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    letterSpacing: '0.3px'
                  }}
                  title="Custo Zero ao usar as referências do acervo ou menor custo do GCP com Gemini Flash (~$0.02)"
                >
                  🟢 Custo Zero / Menor Custo GCP (Flash)
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>
                Diretrizes do Manifesto, Prompts Calibrados e Composição Editorial 9:16
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {/* Tab switchers */}
            <div
              style={{
                display: 'flex',
                background: 'rgba(0, 0, 0, 0.4)',
                padding: '3px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}
            >
              <button
                className={`tab-btn ${activeTab === 'tarot_silhouettes' ? 'active' : ''}`}
                onClick={() => setActiveTab('tarot_silhouettes')}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  borderRadius: '6px',
                  background: activeTab === 'tarot_silhouettes' ? 'rgba(168, 85, 247, 0.25)' : 'transparent',
                  color: activeTab === 'tarot_silhouettes' ? '#d8b4fe' : 'var(--text-muted)',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                🔮 Silhueta Atmosférica
              </button>

              <button
                className={`tab-btn ${activeTab === 'abstract_flares' ? 'active' : ''}`}
                onClick={() => setActiveTab('abstract_flares')}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  borderRadius: '6px',
                  background: activeTab === 'abstract_flares' ? 'rgba(99, 102, 241, 0.25)' : 'transparent',
                  color: activeTab === 'abstract_flares' ? '#a5b4fc' : 'var(--text-muted)',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                ✨ Refração & Flares
              </button>

              <button
                className={`tab-btn ${activeTab === 'script_prompt' ? 'active' : ''}`}
                onClick={() => setActiveTab('script_prompt')}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  borderRadius: '6px',
                  background: activeTab === 'script_prompt' ? 'linear-gradient(135deg, rgba(236, 72, 153, 0.28), rgba(168, 85, 247, 0.28))' : 'transparent',
                  color: activeTab === 'script_prompt' ? '#f472b6' : 'var(--text-muted)',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <span>🪄 Prompt por Roteiro</span>
              </button>

              <button
                className={`tab-btn ${activeTab === 'compositor' ? 'active' : ''}`}
                onClick={() => setActiveTab('compositor')}
                style={{
                  padding: '6px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  borderRadius: '6px',
                  background: activeTab === 'compositor' ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                  color: activeTab === 'compositor' ? '#fff' : 'var(--text-muted)',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                🖼️ Montador de Capa (9:16)
              </button>
            </div>

            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleLocateInFinder()}
              style={{
                padding: '6px 12px',
                fontSize: '0.78rem',
                borderRadius: '8px',
                borderColor: 'rgba(56, 189, 248, 0.4)',
                color: '#38bdf8',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(56, 189, 248, 0.08)'
              }}
              title="Abrir pasta de capas exportadas no Finder do macOS"
            >
              <Folder size={14} color="#38bdf8" />
              <span>Pasta de Exportação</span>
            </button>

            <button
              className="btn btn-secondary btn-sm"
              onClick={onClose}
              style={{ padding: '6px 10px', borderRadius: '8px' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Banner de Geração Ativa com Gemini */}
        {generatingAI && (
          <div
            style={{
              padding: '10px 24px',
              background: 'linear-gradient(90deg, rgba(168, 85, 247, 0.25), rgba(56, 189, 248, 0.25))',
              borderBottom: '1px solid rgba(168, 85, 247, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              animation: 'fadeIn 0.3s ease'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <RefreshCw size={16} className="spin" color="#c084fc" />
              <div style={{ fontSize: '0.84rem', color: '#fff', fontWeight: 600 }}>
                🪄 Gerando arte inédita com Gemini IA: <span style={{ color: '#d8b4fe' }}>{generatingAITitle}</span>...
              </div>
            </div>
            <div style={{ fontSize: '0.74rem', color: '#cbd5e1' }}>
              Aplicando transferência estética das referências DNZZ (9:16 vertical)
            </div>
          </div>
        )}

        {/* MODAL BODY */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {(!catalog || loadingCatalog) ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '320px', gap: '14px' }}>
              <RefreshCw size={32} className="spin" color="#c084fc" />
              <span style={{ color: '#e2e8f0', fontSize: '0.95rem', fontWeight: 500 }}>Carregando catálogo visual e diretrizes do acervo...</span>
            </div>
          ) : (
            <>
              {/* Banner de Conteúdo Vinculado ao Corte (oculto no modo Arte de Frase e Carrossel) */}
              {contentContext && !isFlareOnlyMode && (
                <div
                  style={{
                    background: 'linear-gradient(90deg, rgba(99, 102, 241, 0.16), rgba(168, 85, 247, 0.14))',
                    border: '1px solid rgba(168, 85, 247, 0.35)',
                    borderRadius: '12px',
                    padding: '12px 18px',
                    marginBottom: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '14px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '280px' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        flexShrink: 0
                      }}
                    >
                      <Sparkles size={16} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: '#c084fc', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        🎬 Arte Calibrada com Base no Corte Selecionado:
                      </div>
                      <div style={{ fontSize: '0.92rem', color: '#fff', fontWeight: 700 }}>
                        {contentContext.title || coverTitle}
                      </div>
                      {contentContext.hook && (
                        <div style={{ fontSize: '0.76rem', color: '#cbd5e1', fontStyle: 'italic', marginTop: '2px' }}>
                          "{contentContext.hook}"
                        </div>
                      )}
                      {contentContext.angle && (
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '2px' }}>
                          Ângulo: {contentContext.angle}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 1: SILHUETA ATMOSFÉRICA (CONSTRUTOR ÚNICO) */}
              {activeTab === 'tarot_silhouettes' && tarotGroup && (() => {
                const builder = tarotGroup.builder || {};
                const pickClause = (list, id) => (list || []).find((x) => x.id === id)?.clause || (list || [])[0]?.clause || '';
                const genderClause = pickClause(builder.genders, atmoGender);
                const outfitClause = pickClause(builder.outfits, atmoOutfit);
                const poseClause = pickClause(builder.poses, atmoPose);
                const lightDirClause = pickClause(builder.light_directions, atmoLightDir);
                const lightIntClause = pickClause(builder.light_intensities, atmoLightInt);
                const flareSatClause = pickClause(builder.flare_saturations, atmoFlareSat);

                const assembledPrompt = [
                  `Fine-art editorial photography, strict vertical 9:16 aspect ratio (portrait framing).`,
                  `Fixed framing & proportions: realistic, anatomically balanced human proportions; the centered full-body ${genderClause} occupies roughly 45% to 50% of the frame height, ${outfitClause}, ${poseClause}.`,
                  `${lightDirClause}, with ${lightIntClause}.`,
                  `${flareSatClause}`,
                  `Deep charcoal-slate background with soft lifted blacks and atmospheric light-leak haze—never crushed pure black. Dreamlike ethereal minimalism, subtle analog film grain and natural optical lens flare. No text, no typography, no borders, no watermark.`
                ].filter(Boolean).join(' ');

                const refImgUrl = `${API_BASE}/cover-studio/asset/${tarotGroup.asset_key || 'tarot_atmosferico'}`;
                const dimensions = [
                  { label: 'Gênero', options: builder.genders || [], value: atmoGender, onChange: setAtmoGender },
                  { label: 'Vestimenta', options: builder.outfits || [], value: atmoOutfit, onChange: setAtmoOutfit },
                  { label: 'Pose & Lateralidade', options: builder.poses || [], value: atmoPose, onChange: setAtmoPose },
                  { label: 'Direção da Luz (Centralizada)', options: builder.light_directions || [], value: atmoLightDir, onChange: setAtmoLightDir },
                  { label: 'Intensidade da Luz', options: builder.light_intensities || [], value: atmoLightInt, onChange: setAtmoLightInt },
                  { label: 'Saturação & Paleta dos Flares', options: builder.flare_saturations || [], value: atmoFlareSat, onChange: setAtmoFlareSat },
                ];

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div
                      style={{
                        background: 'rgba(255, 255, 255, 0.025)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: '14px',
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px',
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.3)'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <div
                          style={{
                            width: '108px',
                            height: '162px',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            flexShrink: 0,
                            background: '#000',
                            position: 'relative'
                          }}
                        >
                          <img src={refImgUrl} alt="Referência Atmosférica" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <div style={{ position: 'absolute', bottom: '4px', right: '4px', background: 'rgba(0,0,0,0.7)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.65rem', color: '#fff' }}>
                            9:16
                          </div>
                        </div>

                        <div style={{ flex: 1, minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ fontWeight: 700, fontSize: '1.02rem', color: '#fff' }}>
                              {tarotGroup.name}
                            </div>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(tarotGroup.negative_prompt, 'tarot_neg', 'Negative Prompt copiado!')}
                              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                            >
                              {copiedKey === 'tarot_neg' ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                              <span>Copiar Negative Prompt</span>
                            </button>
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', lineHeight: 1.45 }}>
                            {tarotGroup.description}
                          </div>

                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleGenerateAIArt(assembledPrompt, tarotGroup.asset_key || 'tarot_atmosferico', 'tarot_silhouettes', 'Silhueta Atmosférica')}
                              disabled={generatingAI}
                              style={{
                                padding: '7px 14px',
                                fontSize: '0.8rem',
                                fontWeight: 600,
                                background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                                boxShadow: '0 2px 10px rgba(168, 85, 247, 0.4)',
                                border: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                              title="Envia o prompt montado para o Gemini IA pago (~$0.02)"
                            >
                              <Wand2 size={14} color="#fff" />
                              <span>Gerar com Gemini IA (~$0.02)</span>
                            </button>

                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(assembledPrompt, 'atmo_prompt', 'Prompt copiado para geração externa!')}
                              style={{ padding: '7px 14px', fontSize: '0.8rem', background: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.4)', color: '#6ee7b7' }}
                              title="Copia o prompt completo e independente para gerar externamente"
                            >
                              {copiedKey === 'atmo_prompt' ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                              <span>{copiedKey === 'atmo_prompt' ? 'Prompt Copiado!' : 'Copiar Prompt (Geração Externa)'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 6 Caixas de Seleção */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                        {dimensions.map((dim) => (
                          <div
                            key={dim.label}
                            style={{
                              background: 'rgba(255, 255, 255, 0.03)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              borderRadius: '10px',
                              padding: '10px 12px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px'
                            }}
                          >
                            <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#c084fc', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                              {dim.label}
                            </label>
                            <select
                              value={dim.value}
                              onChange={(e) => dim.onChange(e.target.value)}
                              style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                background: 'var(--bg-main)',
                                border: '1px solid rgba(255, 255, 255, 0.16)',
                                color: '#f8fafc',
                                fontSize: '0.82rem',
                                cursor: 'pointer'
                              }}
                            >
                              {dim.options.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>

                      {/* Prompt Montado */}
                      <div>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>
                          Prompt completo para geração (pronto para Gemini ou gerador externo):
                        </div>
                        <div
                          style={{
                            background: 'var(--bg-main)',
                            border: '1px solid var(--border)',
                            borderRadius: '8px',
                            padding: '12px 14px',
                            fontSize: '0.76rem',
                            fontFamily: 'var(--font-mono)',
                            color: '#e2e8f0',
                            lineHeight: 1.5,
                            maxHeight: '140px',
                            overflowY: 'auto'
                          }}
                        >
                          {assembledPrompt}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* TAB 2: REFRAÇÃO & FLARES (CONSTRUTOR ÚNICO) */}
              {activeTab === 'abstract_flares' && flareGroup && (() => {
                const builder = flareGroup.builder || {};
                const pickClause = (list, id) => (list || []).find((x) => x.id === id)?.clause || (list || [])[0]?.clause || '';
                const bgClause = pickClause(builder.backgrounds, selectedFlareBg);
                const beamClause = pickClause(builder.beam_shapes, selectedFlareBeam);
                const posClause = pickClause(builder.light_positions, flarePosition);
                const intClause = pickClause(builder.intensities, flareIntensity);
                const palClause = pickClause(builder.palettes, flarePalette);

                const assembledFlarePrompt = [
                  `Abstract fine-art studio photography of optical glass prism light refraction, strict vertical 9:16 aspect ratio (portrait framing).`,
                  `Set against a ${bgClause}, featuring ${beamClause} in ${palClause}.`,
                  `Fixed framing & proportions: the refraction and caustics are ${posClause}, with ${intClause}.`,
                  `Minimalist composition, pure light and shadow play, subtle analog film grain and natural optical glare. No text, no typography, no borders, no watermark.`
                ].filter(Boolean).join(' ');

                const refImgUrl = `${API_BASE}/cover-studio/asset/${flareGroup.asset_key || 'flare_equilibrado'}`;
                const dimensions = [
                  { label: 'Fundo / Superfície', options: builder.backgrounds || [], value: selectedFlareBg, onChange: setSelectedFlareBg },
                  { label: 'Geometria dos Feixes', options: builder.beam_shapes || [], value: selectedFlareBeam, onChange: setSelectedFlareBeam },
                  { label: 'Posição & Fluxo da Luz', options: builder.light_positions || [], value: flarePosition, onChange: setFlarePosition },
                  { label: 'Intensidade & Contraste', options: builder.intensities || [], value: flareIntensity, onChange: setFlareIntensity },
                  { label: 'Paleta & Saturação', options: builder.palettes || [], value: flarePalette, onChange: setFlarePalette },
                ];

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div
                      style={{
                        background: 'rgba(255, 255, 255, 0.025)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        borderRadius: '14px',
                        padding: '18px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px',
                        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.3)'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                        <div
                          style={{
                            width: '108px',
                            height: '162px',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            border: '1px solid rgba(255, 255, 255, 0.15)',
                            flexShrink: 0,
                            background: '#000',
                            position: 'relative'
                          }}
                        >
                          <img src={refImgUrl} alt="Referência Refração & Flares" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          <div style={{ position: 'absolute', bottom: '4px', right: '4px', background: 'rgba(0,0,0,0.7)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.65rem', color: '#fff' }}>
                            9:16
                          </div>
                        </div>

                        <div style={{ flex: 1, minWidth: '260px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <div style={{ fontWeight: 700, fontSize: '1.02rem', color: '#fff' }}>
                              {flareGroup.name}
                            </div>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(flareGroup.negative_prompt, 'flare_neg', 'Negative Prompt copiado!')}
                              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                            >
                              {copiedKey === 'flare_neg' ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                              <span>Copiar Negative Prompt</span>
                            </button>
                          </div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-dim)', lineHeight: 1.45 }}>
                            {flareGroup.description}
                          </div>

                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleGenerateAIArt(assembledFlarePrompt, flareGroup.asset_key || 'flare_equilibrado', 'abstract_flares', 'Refração & Flares')}
                              disabled={generatingAI}
                              style={{
                                padding: '7px 14px',
                                fontSize: '0.8rem',
                                fontWeight: 600,
                                background: 'linear-gradient(135deg, #6366f1, #38bdf8)',
                                boxShadow: '0 2px 10px rgba(99, 102, 241, 0.4)',
                                border: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                              title="Envia o prompt montado para o Gemini IA pago (~$0.02)"
                            >
                              <Wand2 size={14} color="#fff" />
                              <span>Gerar com Gemini IA (~$0.02)</span>
                            </button>

                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(assembledFlarePrompt, 'flare_prompt', 'Prompt copiado para geração externa!')}
                              style={{ padding: '7px 14px', fontSize: '0.8rem', background: 'rgba(16, 185, 129, 0.14)', borderColor: 'rgba(16, 185, 129, 0.4)', color: '#6ee7b7' }}
                              title="Copia o prompt completo e independente para gerar externamente"
                            >
                              {copiedKey === 'flare_prompt' ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                              <span>{copiedKey === 'flare_prompt' ? 'Prompt Copiado!' : 'Copiar Prompt (Geração Externa)'}</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Caixas de Seleção */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
                        {dimensions.map((dim) => (
                          <div
                            key={dim.label}
                            style={{
                              background: 'rgba(255, 255, 255, 0.03)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              borderRadius: '10px',
                              padding: '10px 12px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '6px'
                            }}
                          >
                            <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#818cf8', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                              {dim.label}
                            </label>
                            <select
                              value={dim.value}
                              onChange={(e) => dim.onChange(e.target.value)}
                              style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: '8px',
                                background: 'var(--bg-main)',
                                border: '1px solid rgba(255, 255, 255, 0.16)',
                                color: '#f8fafc',
                                fontSize: '0.82rem',
                                cursor: 'pointer'
                              }}
                            >
                              {dim.options.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>

                      {/* Prompt Montado */}
                      <div>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: '6px', fontWeight: 600 }}>
                          Prompt completo para geração (pronto para Gemini ou gerador externo):
                        </div>
                        <div
                          style={{
                            background: 'var(--bg-main)',
                            border: '1px solid var(--border)',
                            borderRadius: '8px',
                            padding: '12px 14px',
                            fontSize: '0.76rem',
                            fontFamily: 'var(--font-mono)',
                            color: '#e2e8f0',
                            lineHeight: 1.5,
                            maxHeight: '140px',
                            overflowY: 'auto'
                          }}
                        >
                          {assembledFlarePrompt}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* TAB: SCRIPT TO PROMPT */}
              {activeTab === 'script_prompt' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
                  {/* Header Banner */}
                  <div
                    style={{
                      background: 'linear-gradient(135deg, rgba(236, 72, 153, 0.12), rgba(168, 85, 247, 0.15))',
                      border: '1px solid rgba(236, 72, 153, 0.28)',
                      borderRadius: '14px',
                      padding: '16px 20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '16px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '10px',
                          background: 'linear-gradient(135deg, #ec4899, #a855f7)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#fff',
                          flexShrink: 0,
                          boxShadow: '0 4px 15px rgba(236, 72, 153, 0.35)'
                        }}
                      >
                        <Wand2 size={20} />
                      </div>
                      <div>
                        <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#fff' }}>
                          Gerador Editorial de Prompts por Roteiro & Tema
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginTop: '2px', maxWidth: '780px', lineHeight: 1.4 }}>
                          A IA lê o roteiro ou fala na íntegra, identifica a tese central e os conflitos da narrativa e traduz em uma <strong>metáfora visual arquetípica inédita</strong>, preservando fielmente os pilares visuais DNZZ (fundo preto puro, contra-luz potente, refração prismática e raios volumétricos).
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.74rem', color: '#f472b6', fontWeight: 600, background: 'rgba(0,0,0,0.3)', padding: '5px 10px', borderRadius: '6px', border: '1px solid rgba(236,72,153,0.2)' }}>
                        ✨ Midjourney v6.1 & Gemini Image Ready
                      </span>
                    </div>
                  </div>

                  {/* Input Card */}
                  <div
                    style={{
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '14px',
                      padding: '20px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '18px'
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: '18px', alignItems: 'start' }}>
                      {/* Campo de Tema */}
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          📌 Tema / Título do Vídeo:
                        </label>
                        <input
                          type="text"
                          className="form-control"
                          value={promptTheme}
                          onChange={(e) => setPromptTheme(e.target.value)}
                          placeholder="Ex: O Medo do Caos e a Ilusão do Controle..."
                          style={{
                            width: '100%',
                            background: 'rgba(0,0,0,0.4)',
                            border: '1px solid rgba(255,255,255,0.12)',
                            color: '#fff',
                            borderRadius: '8px',
                            padding: '10px 14px',
                            fontSize: '0.88rem'
                          }}
                        />
                      </div>

                      {/* Seletor de Estilo Visual */}
                      <div>
                        <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          🎨 Preferência de Estilo DNZZ:
                        </label>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {[
                            { id: 'auto', label: 'Harmônico' },
                            { id: 'tarot_silhouettes', label: 'Silhueta & Tarô' },
                            { id: 'abstract_flares', label: 'Flares Abstratos' }
                          ].map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => setPreferredPromptStyle(st.id)}
                              style={{
                                flex: 1,
                                padding: '8px 10px',
                                fontSize: '0.74rem',
                                fontWeight: preferredPromptStyle === st.id ? 700 : 500,
                                background: preferredPromptStyle === st.id ? 'rgba(168, 85, 247, 0.28)' : 'rgba(0,0,0,0.3)',
                                color: preferredPromptStyle === st.id ? '#d8b4fe' : 'var(--text-muted)',
                                border: preferredPromptStyle === st.id ? '1px solid rgba(168, 85, 247, 0.6)' : '1px solid rgba(255,255,255,0.08)',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Caixa de Texto do Roteiro */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <FileText size={14} color="#f472b6" />
                          <span>Roteiro do Vídeo na Íntegra (ou Transcrição da Fala):</span>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {fileId && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleFetchTranscriptForFile}
                              disabled={loadingTranscript}
                              style={{
                                padding: '4px 10px',
                                fontSize: '0.72rem',
                                color: '#a5b4fc',
                                borderColor: 'rgba(99, 102, 241, 0.35)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                            >
                              {loadingTranscript ? <RefreshCw size={12} className="spin" /> : <Download size={12} />}
                              <span>Puxar Transcrição Deste Vídeo</span>
                            </button>
                          )}
                          {scriptText && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setScriptText('')}
                              style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                            >
                              Limpar
                            </button>
                          )}
                        </div>
                      </div>

                      <textarea
                        rows={7}
                        value={scriptText}
                        onChange={(e) => setScriptText(e.target.value)}
                        placeholder="Cole aqui o roteiro completo, transcrição do corte ou reflexão do vídeo..."
                        style={{
                          width: '100%',
                          background: 'rgba(0,0,0,0.5)',
                          border: '1px solid rgba(255,255,255,0.12)',
                          color: '#e2e8f0',
                          borderRadius: '10px',
                          padding: '12px 14px',
                          fontSize: '0.84rem',
                          lineHeight: 1.55,
                          fontFamily: 'inherit',
                          resize: 'vertical'
                        }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                        <span>Dica: quanto mais rico o texto, mais simbólica e precisa será a metáfora visual.</span>
                        <span>{scriptText ? `${scriptText.trim().split(/\s+/).length} palavras (${scriptText.length} caracteres)` : 'Vazio'}</span>
                      </div>
                    </div>

                    {/* Botão de Disparo */}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                      <button
                        type="button"
                        onClick={handleGeneratePromptFromScript}
                        disabled={generatingPrompt || (!scriptText.trim() && !promptTheme.trim())}
                        style={{
                          background: 'linear-gradient(135deg, #ec4899, #a855f7)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: '10px',
                          padding: '12px 26px',
                          fontSize: '0.92rem',
                          fontWeight: 700,
                          cursor: generatingPrompt ? 'wait' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          boxShadow: '0 4px 18px rgba(168, 85, 247, 0.35)',
                          opacity: generatingPrompt || (!scriptText.trim() && !promptTheme.trim()) ? 0.6 : 1
                        }}
                      >
                        {generatingPrompt ? (
                          <>
                            <RefreshCw size={16} className="spin" />
                            <span>Analisando Roteiro & Formulando Cena...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles size={16} />
                            <span>Gerar Prompt Visual DNZZ</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Card de Resultado */}
                  {suggestedPromptResult && (
                    <div
                      style={{
                        background: 'linear-gradient(180deg, rgba(236, 72, 153, 0.08), rgba(0, 0, 0, 0.4))',
                        border: '1px solid rgba(236, 72, 153, 0.35)',
                        borderRadius: '14px',
                        padding: '20px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '16px'
                      }}
                    >
                      {/* Metáfora Visual / Rationale */}
                      <div
                        style={{
                          background: 'rgba(0,0,0,0.5)',
                          borderLeft: '4px solid #ec4899',
                          padding: '12px 16px',
                          borderRadius: '6px 10px 10px 6px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px'
                        }}
                      >
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#f472b6', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          🔮 Metáfora Visual Arquetípica Extraída do Roteiro:
                        </div>
                        <div style={{ fontSize: '0.86rem', color: '#e2e8f0', lineHeight: 1.5, fontStyle: 'italic' }}>
                          "{suggestedPromptResult.archetype_rationale}"
                        </div>
                      </div>

                      {/* Prompt em Inglês */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            ✨ Prompt Otimizado (Midjourney v6.1 & Gemini Image):
                          </span>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(suggestedPromptResult.prompt, 'script_prompt', 'Prompt copiado com sucesso!')}
                              style={{ padding: '5px 12px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                              {copiedKey === 'script_prompt' ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                              <span>Copiar Prompt</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleCopyText(suggestedPromptResult.negative_prompt, 'script_neg', 'Negative prompt copiado!')}
                              style={{ padding: '5px 10px', fontSize: '0.72rem' }}
                            >
                              {copiedKey === 'script_neg' ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                              <span>Copiar Negative</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                if (suggestedPromptResult?.prompt) {
                                  navigator.clipboard?.writeText(suggestedPromptResult.prompt).catch(() => {});
                                }
                                window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
                              }}
                              style={{ padding: '5px 12px', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                              <ExternalLink size={13} />
                              <span>Abrir Gemini</span>
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            background: '#090a0f',
                            border: '1px solid rgba(255, 255, 255, 0.12)',
                            borderRadius: '10px',
                            padding: '14px 16px',
                            fontSize: '0.8rem',
                            fontFamily: 'var(--font-mono)',
                            color: '#93c5fd',
                            lineHeight: 1.6,
                            maxHeight: '180px',
                            overflowY: 'auto'
                          }}
                        >
                          {suggestedPromptResult.prompt}
                        </div>
                      </div>

                      {/* Ações de Conversão */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          flexWrap: 'wrap',
                          paddingTop: '6px',
                          borderTop: '1px solid rgba(255,255,255,0.06)'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          {suggestedPromptResult.suggested_title && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleApplySuggestedTitle}
                              style={{
                                padding: '6px 12px',
                                fontSize: '0.76rem',
                                color: '#cbd5e1',
                                borderColor: 'rgba(255,255,255,0.18)'
                              }}
                            >
                              ✍️ Aplicar Título: <strong>"{suggestedPromptResult.suggested_title}"</strong>
                            </button>
                          )}
                          <input
                            ref={geminiUploadInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            style={{ display: 'none' }}
                            onChange={async (e) => {
                              const files = Array.from(e.target.files || []);
                              if (files.length === 0) return;
                              const uploadOne = async (file) => {
                                try {
                                  const formData = new FormData();
                                  formData.append('file', file);
                                  const res = await fetch(`${API_BASE}/cover-studio/upload-generated-art`, {
                                    method: 'POST',
                                    body: formData,
                                  });
                                  if (!res.ok) return null;
                                  const data = await res.json();
                                  if (data.already_used) {
                                    return { alreadyUsed: true, name: data.filename || file.name };
                                  }
                                  return {
                                    id: `${Date.now()}-${Math.random()}`,
                                    name: data.filename || file.name,
                                    dataUrl: data.image_url,
                                  };
                                } catch {
                                  return null;
                                }
                              };
                              const results = (await Promise.all(files.map(uploadOne))).filter(Boolean);
                              const skippedUsed = results.filter((r) => r.alreadyUsed);
                              const loaded = results.filter((r) => !r.alreadyUsed);
                              if (skippedUsed.length > 0) {
                                addToast(
                                  `${skippedUsed.length} arte(s) ignorada(s) por já terem sido usadas: ${skippedUsed.map((s) => s.name).join(', ')}`,
                                  'warning'
                                );
                              }
                              if (loaded.length > 0) {
                                await fetchGeneratedArts();
                                setUploadedGeminiArts((prev) => [...prev, ...loaded]);
                                applyBackgroundImage(loaded[0].dataUrl);
                                setActiveTab('compositor');
                                addToast(
                                  loaded.length === 1
                                    ? 'Arte salva no Acervo e carregada no Montador!'
                                    : `${loaded.length} artes salvas no Acervo! Clique em uma para selecionar.`,
                                  'success'
                                );
                              } else if (skippedUsed.length === 0) {
                                addToast('Erro ao enviar arte para o acervo.', 'danger');
                              }
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => geminiUploadInputRef.current?.click()}
                            style={{
                              padding: '6px 12px',
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              color: '#6ee7b7',
                              borderColor: 'rgba(16, 185, 129, 0.35)'
                            }}
                          >
                            <Upload size={14} />
                            <span>Upload Arte(s) do Gemini</span>
                          </button>
                        </div>

                        {uploadedGeminiArts.length > 0 && (
                          <div style={{ width: '100%', display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                            {uploadedGeminiArts.map((art) => {
                              const isSelected = bgImageSrc === art.dataUrl;
                              return (
                                <button
                                  key={art.id}
                                  type="button"
                                  onClick={() => {
                                    applyBackgroundImage(art.dataUrl);
                                    setActiveTab('compositor');
                                  }}
                                  title={`Usar ${art.name} no Montador`}
                                  style={{
                                    padding: '3px',
                                    borderRadius: '8px',
                                    border: isSelected ? '2px solid #10b981' : '1px solid rgba(255,255,255,0.16)',
                                    background: 'rgba(0,0,0,0.4)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: '3px',
                                  }}
                                >
                                  <img
                                    src={art.dataUrl}
                                    alt={art.name}
                                    style={{ width: '52px', height: '72px', objectFit: 'cover', borderRadius: '5px' }}
                                  />
                                  <span style={{ fontSize: '10px', color: isSelected ? '#6ee7b7' : '#94a3b8', maxWidth: '58px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {isSelected ? 'Ativa ✓' : art.name}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleGenerateArtFromSuggestedPrompt}
                          disabled={generatingAI}
                          style={{
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            color: '#fff',
                            border: 'none',
                            borderRadius: '10px',
                            padding: '10px 22px',
                            fontSize: '0.86rem',
                            fontWeight: 700,
                            cursor: generatingAI ? 'wait' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            boxShadow: '0 4px 15px rgba(16, 185, 129, 0.35)'
                          }}
                        >
                          {generatingAI ? (
                            <>
                              <RefreshCw size={14} className="spin" />
                              <span>Gerando Imagem com Gemini...</span>
                            </>
                          ) : (
                            <>
                              <Wand2 size={15} />
                              <span>🎨 Gerar Arte no Gemini Agora (~$0,02)</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: LIVE COVER COMPOSITOR */}
              {activeTab === 'compositor' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: '20px', alignItems: 'start' }}>
                  {/* Left: Controls */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
                    {isCarouselMode && carouselSlides.length > 0 && (
                      <div style={{ background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.3)', borderRadius: '12px', padding: '12px' }}>
                        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#7dd3fc', marginBottom: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ textTransform: 'uppercase' }}>
                            📑 Slides do Carrossel (4:5)
                          </span>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '0.72rem',
                              background: carouselSlides[activeSlideIdx]?.isOutro
                                ? 'rgba(16, 185, 129, 0.2)'
                                : activeSlideIdx === 0
                                  ? 'rgba(168, 85, 247, 0.25)'
                                  : 'rgba(56, 189, 248, 0.2)',
                              color: carouselSlides[activeSlideIdx]?.isOutro
                                ? '#6ee7b7'
                                : activeSlideIdx === 0
                                  ? '#e9d5ff'
                                  : '#bae6fd',
                            }}
                          >
                            {carouselSlides[activeSlideIdx]?.isOutro
                              ? '🏁 Slide Final (Seguir & Compartilhar)'
                              : activeSlideIdx === 0
                                ? '🎨 Editando estilo exclusivo da CAPA (Slide 1)'
                                : '📄 Editando estilo dos SLIDES DE CONTEÚDO (2 a N-1)'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {carouselSlides.map((sl, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => selectCarouselSlide(idx)}
                              style={{
                                padding: '6px 11px',
                                borderRadius: '8px',
                                fontSize: '0.76rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                border: activeSlideIdx === idx ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.14)',
                                background: activeSlideIdx === idx ? 'rgba(56, 189, 248, 0.22)' : 'rgba(15, 23, 42, 0.7)',
                                color: activeSlideIdx === idx ? '#fff' : '#cbd5e1',
                              }}
                            >
                              {sl.isOutro ? 'Final (Seguir)' : idx === 0 ? 'Slide 1 (Capa)' : `Slide ${idx + 1}`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Typography Box */}
                    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '16px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Type size={14} />
                        <span>Tipografia Editorial DNZZ</span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                            <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                              {isQuoteArtMode ? 'Frase (Texto Principal):' : isCarouselMode ? 'Texto deste Slide:' : 'Título da Capa:'}
                            </label>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', color: '#e2e8f0', cursor: 'pointer', fontWeight: 600 }}>
                              <input
                                type="checkbox"
                                checked={uppercaseText}
                                onChange={(e) => setUppercaseText(e.target.checked)}
                              />
                              <span>AA (Caixa Alta)</span>
                            </label>
                          </div>
                          {isFlareOnlyMode ? (
                            <textarea
                              rows={3}
                              value={coverTitle}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCoverTitle(val);
                                if (isCarouselMode && carouselSlides[activeSlideIdx] && !carouselSlides[activeSlideIdx].isOutro) {
                                  setCarouselSlides((prev) =>
                                    prev.map((s, idx) => (idx === activeSlideIdx ? { ...s, titulo: val, corpo: '' } : s))
                                  );
                                }
                              }}
                              placeholder="Digite ou edite o texto..."
                              style={{
                                width: '100%',
                                padding: '8px 12px',
                                borderRadius: '6px',
                                background: 'var(--bg-main)',
                                border: '1px solid var(--border)',
                                color: '#fff',
                                fontSize: '0.85rem',
                                resize: 'vertical',
                                fontFamily: 'inherit',
                              }}
                            />
                          ) : (
                            <input
                              type="text"
                              value={coverTitle}
                              onChange={(e) => setCoverTitle(e.target.value)}
                              placeholder="Ex: O PENHASCO SEGURO"
                              style={{
                                width: '100%',
                                padding: '8px 12px',
                                borderRadius: '6px',
                                background: 'var(--bg-main)',
                                border: '1px solid var(--border)',
                                color: '#fff',
                                fontSize: '0.85rem'
                              }}
                            />
                          )}
                        </div>

                        <div>
                          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                            {isQuoteArtMode ? 'Autor - Obra (opcional):' : 'Subtítulo / Assinatura do Ensaio:'}
                          </label>
                          <input
                            type="text"
                            value={coverSubtitle}
                            onChange={(e) => setCoverSubtitle(e.target.value)}
                            placeholder={isQuoteArtMode ? 'Ex: Clarice Lispector - A Paixão Segundo G. H.' : 'Ex: DNZZ • ARTE E TARÔ TERAPÊUTICO'}
                            style={{
                              width: '100%',
                              padding: '8px 12px',
                              borderRadius: '6px',
                              background: 'var(--bg-main)',
                              border: '1px solid var(--border)',
                              color: '#fff',
                              fontSize: '0.85rem'
                            }}
                          />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={spellchecking}
                              onClick={async () => {
                                setSpellchecking(true);
                                try {
                                  const data = await runSpellcheck([
                                    { id: 'coverTitle', label: 'Título / Texto da Capa', text: coverTitle },
                                    { id: 'coverSubtitle', label: 'Subtítulo / Assinatura', text: coverSubtitle },
                                  ]);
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
                              style={{ padding: '5px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                              title="Verifica ortografia apenas nos campos editáveis de título e subtítulo"
                            >
                              <Check size={13} />
                              <span>{spellchecking ? 'Verificando ortografia...' : 'Verificar Ortografia'}</span>
                            </button>
                          </div>
                          <SpellcheckPanel
                            report={spellcheckReport}
                            onApplyField={(field) => {
                              if (field.id === 'coverTitle') setCoverTitle(field.corrected_text);
                              if (field.id === 'coverSubtitle') setCoverSubtitle(field.corrected_text);
                              setSpellcheckReport((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      results: prev.results.filter((r) => r.id !== field.id),
                                    }
                                  : null
                              );
                              addToast(`Correção aplicada em "${field.label}".`, 'success');
                            }}
                            onApplyAll={(fields) => {
                              fields.forEach((f) => {
                                if (f.id === 'coverTitle') setCoverTitle(f.corrected_text);
                                if (f.id === 'coverSubtitle') setCoverSubtitle(f.corrected_text);
                              });
                              setSpellcheckReport(null);
                              addToast('Correções ortográficas aplicadas na capa!', 'success');
                            }}
                            onClose={() => setSpellcheckReport(null)}
                          />
                        </div>

                        {/* Caixa de Destaque / Transparência atrás do texto */}
                        <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.78rem', color: '#f8fafc', fontWeight: 600 }}>
                              <input
                                type="checkbox"
                                checked={enableQuoteBox}
                                onChange={(e) => setEnableQuoteBox(e.target.checked)}
                              />
                              <span>Caixa de destaque atrás do texto</span>
                            </label>
                            {enableQuoteBox && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <select
                                  value={quoteBoxStyle}
                                  onChange={(e) => setQuoteBoxStyle(e.target.value)}
                                  aria-label="Estilo da caixa de destaque"
                                  style={{ background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(255,255,255,0.16)', color: '#e2e8f0', fontSize: '0.72rem', padding: '2px 6px', borderRadius: '6px' }}
                                >
                                  <option value="dark">Escura (Preto)</option>
                                  <option value="warm">Quente (Espresso)</option>
                                  <option value="glass">Vidro Translúcido</option>
                                </select>
                                <span style={{ fontSize: '0.72rem', color: '#c084fc', fontFamily: 'var(--font-mono)' }}>
                                  {Math.round(quoteBoxOpacity * 100)}%
                                </span>
                              </div>
                            )}
                          </div>
                          {enableQuoteBox && (
                            <input
                              type="range"
                              min="0.15"
                              max="0.92"
                              step="0.05"
                              value={quoteBoxOpacity}
                              onChange={(e) => setQuoteBoxOpacity(Number(e.target.value))}
                              style={{ width: '100%', marginTop: '8px', accentColor: '#a855f7' }}
                              aria-label="Solidez da caixa de destaque"
                            />
                          )}
                        </div>

                        {/* Sombreamento na Fonte */}
                        <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.78rem', color: '#f8fafc', fontWeight: 600 }}>
                              <input
                                type="checkbox"
                                checked={enableTextShadow}
                                onChange={(e) => setEnableTextShadow(e.target.checked)}
                              />
                              <span>Sombreamento na fonte</span>
                            </label>
                            {enableTextShadow && (
                              <span style={{ fontSize: '0.72rem', color: '#c084fc', fontFamily: 'var(--font-mono)' }}>
                                {Math.round(textShadowIntensity * 100)}%
                              </span>
                            )}
                          </div>
                          {enableTextShadow && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginTop: '10px' }}>
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                                  <span>Opacidade</span>
                                  <span style={{ color: '#c084fc', fontFamily: 'var(--font-mono)' }}>{Math.round(textShadowIntensity * 100)}%</span>
                                </div>
                                <input
                                  type="range"
                                  min="0.2"
                                  max="1.0"
                                  step="0.05"
                                  value={textShadowIntensity}
                                  onChange={(e) => setTextShadowIntensity(Number(e.target.value))}
                                  style={{ width: '100%', accentColor: '#a855f7' }}
                                  aria-label="Opacidade do sombreamento"
                                />
                              </div>
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                                  <span>Força do Desfoque</span>
                                  <span style={{ color: '#c084fc', fontFamily: 'var(--font-mono)' }}>{textShadowBlur}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max="60"
                                  step="2"
                                  value={textShadowBlur}
                                  onChange={(e) => setTextShadowBlur(Number(e.target.value))}
                                  style={{ width: '100%', accentColor: '#a855f7' }}
                                  aria-label="Força do desfoque do sombreamento"
                                />
                              </div>
                              <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
                                  <span>Aumento de Tamanho</span>
                                  <span style={{ color: '#c084fc', fontFamily: 'var(--font-mono)' }}>{textShadowSpread}px</span>
                                </div>
                                <input
                                  type="range"
                                  min="0"
                                  max="20"
                                  step="1"
                                  value={textShadowSpread}
                                  onChange={(e) => setTextShadowSpread(Number(e.target.value))}
                                  style={{ width: '100%', accentColor: '#a855f7' }}
                                  aria-label="Aumento de tamanho do sombreamento"
                                />
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Animação de Vídeo da Frase (Blocos / Palavras) */}
                        {isQuoteArtMode && (
                          <div style={{ padding: '12px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(129, 140, 248, 0.28)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#c7d2fe' }}>
                                🎬 Animação do Texto no Vídeo MP4
                              </span>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                {[
                                  { id: 'static', label: 'Estático' },
                                  { id: 'blocks', label: 'Em Blocos' },
                                  { id: 'words', label: 'Por Palavras' },
                                ].map((m) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setQuoteAnimMode(m.id)}
                                    style={{
                                      padding: '3px 9px',
                                      borderRadius: '6px',
                                      fontSize: '0.72rem',
                                      fontWeight: 600,
                                      cursor: 'pointer',
                                      border: quoteAnimMode === m.id ? '1px solid #818cf8' : '1px solid rgba(255,255,255,0.14)',
                                      background: quoteAnimMode === m.id ? 'rgba(99, 102, 241, 0.3)' : 'rgba(0,0,0,0.35)',
                                      color: quoteAnimMode === m.id ? '#fff' : '#cbd5e1',
                                    }}
                                  >
                                    {m.label}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {quoteAnimMode !== 'static' && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px' }}>
                                  <div>
                                    <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>Início (s):</label>
                                    <input
                                      type="number"
                                      min="0"
                                      max="5"
                                      step="0.1"
                                      value={quoteAnimStartDelay}
                                      onChange={(e) => setQuoteAnimStartDelay(Number(e.target.value))}
                                      style={{ width: '100%', padding: '4px 6px', borderRadius: '6px', background: 'var(--bg-main)', border: '1px solid var(--border)', color: '#fff', fontSize: '0.76rem' }}
                                    />
                                  </div>
                                  <div>
                                    <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>
                                      {quoteAnimMode === 'words' ? 'Palavras/vez:' : 'Linhas/vez:'}
                                    </label>
                                    <input
                                      type="number"
                                      min="1"
                                      max="8"
                                      step="1"
                                      value={quoteAnimChunkSize}
                                      onChange={(e) => setQuoteAnimChunkSize(Number(e.target.value))}
                                      style={{ width: '100%', padding: '4px 6px', borderRadius: '6px', background: 'var(--bg-main)', border: '1px solid var(--border)', color: '#fff', fontSize: '0.76rem' }}
                                    />
                                  </div>
                                  <div>
                                    <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>Intervalo (s):</label>
                                    <input
                                      type="number"
                                      min="0.15"
                                      max="4"
                                      step="0.05"
                                      value={quoteAnimInterval}
                                      onChange={(e) => setQuoteAnimInterval(Number(e.target.value))}
                                      style={{ width: '100%', padding: '4px 6px', borderRadius: '6px', background: 'var(--bg-main)', border: '1px solid var(--border)', color: '#fff', fontSize: '0.76rem' }}
                                    />
                                  </div>
                                  <div>
                                    <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block' }}>Tempo final (s):</label>
                                    <input
                                      type="number"
                                      min="0.5"
                                      max="10"
                                      step="0.5"
                                      value={quoteAnimHoldEnd}
                                      onChange={(e) => setQuoteAnimHoldEnd(Number(e.target.value))}
                                      style={{ width: '100%', padding: '4px 6px', borderRadius: '6px', background: 'var(--bg-main)', border: '1px solid var(--border)', color: '#fff', fontSize: '0.76rem' }}
                                    />
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', color: '#e2e8f0', cursor: 'pointer' }}>
                                    <input
                                      type="checkbox"
                                      checked={quoteAnimAccumulate}
                                      onChange={(e) => setQuoteAnimAccumulate(e.target.checked)}
                                    />
                                    <span>Acumular texto na tela (desmarque para substituir)</span>
                                  </label>

                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={handlePreviewQuoteAnimation}
                                    disabled={quoteAnimPreviewing}
                                    style={{ padding: '4px 10px', fontSize: '0.74rem' }}
                                  >
                                    {quoteAnimPreviewing ? 'Reproduzindo...' : '▶️ Pré-visualizar Animação'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                          <div>
                            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                              Posição Vertical:
                            </label>
                            <select
                              value={textPosition}
                              onChange={(e) => setTextPosition(e.target.value)}
                              style={{ width: '100%', padding: '6px 8px', borderRadius: '6px', background: 'var(--bg-main)', border: '1px solid var(--border)', color: '#fff', fontSize: '0.78rem' }}
                            >
                              <option value="center">Centralizado</option>
                              <option value="top">Terço Superior</option>
                              <option value="bottom">Terço Inferior</option>
                            </select>
                          </div>

                          <div>
                            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                              Tamanho da Fonte: {titleFontSize}px
                            </label>
                            <input
                              type="range"
                              min="36"
                              max="76"
                              value={titleFontSize}
                              onChange={(e) => setTitleFontSize(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--accent)' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                              Espaço entre Linhas: {lineHeightRatio.toFixed(2)}x
                            </label>
                            <input
                              type="range"
                              min="0.95"
                              max="2.0"
                              step="0.05"
                              value={lineHeightRatio}
                              onChange={(e) => setLineHeightRatio(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--accent)' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                              Margem das Bordas: {edgeMarginPct}%
                            </label>
                            <input
                              type="range"
                              min="4"
                              max="26"
                              step="1"
                              value={edgeMarginPct}
                              onChange={(e) => setEdgeMarginPct(Number(e.target.value))}
                              style={{ width: '100%', accentColor: 'var(--accent)' }}
                            />
                          </div>
                        </div>

                        {/* Font Family Selection */}
                        <div style={{ marginTop: '4px' }}>
                          <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                            <span>Tipografia Autoral:</span>
                          </label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: '6px' }}>
                            {FONT_OPTIONS.map((f) => {
                              const isSelected = fontFamily.includes(f.name);
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => setFontFamily(f.family)}
                                  style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'flex-start',
                                    padding: '6px 8px',
                                    borderRadius: '8px',
                                    background: isSelected ? 'rgba(168, 85, 247, 0.22)' : 'rgba(255, 255, 255, 0.04)',
                                    border: isSelected ? '1.5px solid #a855f7' : '1px solid rgba(255, 255, 255, 0.1)',
                                    color: isSelected ? '#fff' : '#cbd5e1',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    transition: 'all 0.15s'
                                  }}
                                  title={`Fonte ${f.name} (${f.sample})`}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', marginBottom: '2px' }}>
                                    <span style={{ fontFamily: f.family, fontSize: '0.84rem', fontWeight: f.weight, color: isSelected ? '#d8b4fe' : '#fff' }}>
                                      {f.name}
                                    </span>
                                    {f.isDocFont && (
                                      <span style={{ fontSize: '0.6rem', background: 'rgba(99, 102, 241, 0.35)', color: '#a5b4fc', padding: '1px 4px', borderRadius: '4px', fontWeight: 600 }}>
                                        Doc
                                      </span>
                                    )}
                                  </div>
                                  <span style={{ fontFamily: f.family, fontSize: '0.76rem', color: isSelected ? '#e9d5ff' : '#94a3b8' }}>
                                    {f.sample}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Layers & Effects */}
                    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '12px', padding: '16px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Layers size={14} />
                        <span>Camadas e Efeitos de Luz</span>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        {/* Background selection */}
                        <div>
                          <label style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                            {isCarouselMode
                              ? carouselSlides[activeSlideIdx]?.isOutro
                                ? 'Arte Final (Seguir & Compartilhar):'
                                : activeSlideIdx === 0
                                  ? 'Fundo da Capa (Slide 1 — Exclusivo):'
                                  : 'Fundo dos Slides de Conteúdo (2 a N-1):'
                              : isQuoteArtMode
                                ? 'Fundo de Flare (Somente Flares):'
                                : 'Imagem de Fundo:'}
                          </label>
                          {isFlareOnlyMode && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '8px', marginBottom: '10px' }}>
                              {[
                                { key: 'flare_equilibrado', label: 'Equilibrado' },
                                { key: 'flare_low_key', label: 'Low-Key' },
                                { key: 'flare_warm_paper', label: 'Warm Paper' },
                                { key: 'prism_overlay', label: 'Prisma Puro' },
                              ].map((fl) => {
                                const srcUrl = `${API_BASE}/cover-studio/asset/${fl.key}`;
                                const active = bgImageSrc.includes(fl.key);
                                return (
                                  <button
                                    key={fl.key}
                                    type="button"
                                    onClick={() => {
                                      setBgImageSrc(srcUrl);
                                      if (isCarouselMode) {
                                        if (carouselSlides[activeSlideIdx]?.isOutro) setCarouselOutroBgSrc(srcUrl);
                                        else if (activeSlideIdx === 0) setCarouselCoverBgSrc(srcUrl);
                                        else setCarouselContentBgSrc(srcUrl);
                                      }
                                    }}
                                    style={{
                                      padding: '4px',
                                      borderRadius: '8px',
                                      border: active ? '2px solid #34d399' : '1px solid rgba(255,255,255,0.14)',
                                      background: 'rgba(0,0,0,0.5)',
                                      color: '#e2e8f0',
                                      fontSize: '0.7rem',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: '4px',
                                      alignItems: 'center',
                                    }}
                                  >
                                    <img src={srcUrl} alt={fl.label} style={{ width: '100%', height: '64px', objectFit: 'cover', borderRadius: '5px' }} />
                                    <span>{fl.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => fileInputRef.current?.click()}
                              style={{ flex: 1, padding: '7px 10px', fontSize: '0.78rem' }}
                            >
                              <Image size={13} />
                              <span>Fazer Upload de Arte</span>
                            </button>

                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setActiveTab('script_prompt')}
                              style={{ padding: '7px 12px', fontSize: '0.78rem', borderColor: 'rgba(168, 85, 247, 0.4)', color: '#e9d5ff' }}
                              title="Ir para o Gerador de Prompt por Roteiro (custo zero — copie e gere externamente no Midjourney/Flux)"
                            >
                              <Sparkles size={13} color="#c084fc" />
                              <span>Gerar Prompt p/ Externo (Grátis)</span>
                            </button>

                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                if (lastPromptInfo) {
                                  handleGenerateAIArt(
                                    lastPromptInfo.promptText,
                                    lastPromptInfo.assetKey,
                                    lastPromptInfo.groupId,
                                    lastPromptInfo.optionTitle
                                  );
                                } else {
                                  setActiveTab('tarot_silhouettes');
                                  addToast('Selecione uma opção de estilo para gerar com Gemini IA!', 'info');
                                }
                              }}
                              disabled={generatingAI}
                              style={{
                                padding: '7px 14px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                                border: 'none',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                boxShadow: '0 2px 10px rgba(168, 85, 247, 0.4)'
                              }}
                              title={lastPromptInfo ? `Gerar nova variação de "${lastPromptInfo.optionTitle}" com Gemini IA` : "Escolher estilo para gerar com Gemini"}
                            >
                              <Wand2 size={13} color="#fff" />
                              <span>{lastPromptInfo ? '🪄 Gerar Outra (~$0.02)' : '🪄 Gerar com Gemini (~$0.02)'}</span>
                            </button>
                            <input
                              type="file"
                              ref={fileInputRef}
                              onChange={handleCustomImageUpload}
                              accept="image/*"
                              multiple
                              style={{ display: 'none' }}
                            />
                          </div>

                          {/* Galeria de artes salvas com custo zero para reutilizar */}
                          {generatedArtsList && generatedArtsList.length > 0 && (
                            <div style={{ marginTop: '14px', background: 'rgba(168, 85, 247, 0.08)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(168, 85, 247, 0.25)' }}>
                              <div style={{ marginBottom: '8px' }}>
                                <div style={{ fontSize: '0.76rem', color: '#f3e8ff', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <Sparkles size={14} color="#c084fc" />
                                  <span>🎨 Artes 9:16 Salvas no Acervo (Reutilização com Custo Zero):</span>
                                </div>
                                <div style={{ fontSize: '0.70rem', color: '#cbd5e1', marginTop: '2px' }}>
                                  Imagens de fundo criadas pela IA em sessões anteriores. Clique em qualquer uma para usá-la como fundo da sua capa sem gerar novo custo de IA.
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '6px' }}>
                                {generatedArtsList.map((art) => {
                                  const artUrl = art.image_url.startsWith('http') || art.image_url.startsWith('/api')
                                    ? art.image_url
                                    : `${API_BASE}${art.image_url.startsWith('/') ? '' : '/'}${art.image_url}`;
                                  const isSelected = bgImageSrc.includes(art.filename);
                                  return (
                                    <div
                                      key={art.filename}
                                      onClick={() => {
                                        applyBackgroundImage(artUrl);
                                        addToast('Arte local selecionada como fundo (Custo $0.00)', 'info');
                                      }}
                                      style={{
                                        width: '56px',
                                        height: '100px',
                                        borderRadius: '6px',
                                        overflow: 'hidden',
                                        border: isSelected ? '2px solid #a855f7' : '1px solid rgba(255,255,255,0.2)',
                                        boxShadow: isSelected ? '0 0 12px rgba(168, 85, 247, 0.7)' : 'none',
                                        cursor: 'pointer',
                                        flexShrink: 0,
                                        background: '#090a0f',
                                        transition: 'all 0.2s',
                                        position: 'relative'
                                      }}
                                      title={`Arte de fundo gerada em ${art.created_at} (${art.size_kb} KB) - Clique para aplicar`}
                                    >
                                      <img
                                        src={artUrl}
                                        alt={art.filename}
                                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                        onError={(e) => {
                                          e.target.style.display = 'none';
                                        }}
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Desaturação da Imagem Base (Preto e Branco puro, mantendo o flare colorido) */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8rem', color: '#fff' }}>
                              <input
                                type="checkbox"
                                checked={desaturateBaseImage}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setDesaturateBaseImage(checked);
                                  if (checked) setBaseSaturation(0);
                                }}
                              />
                              <span style={{ fontWeight: 600 }}>Tirar toda saturação da imagem base (Preto & Branco)</span>
                            </label>
                            {desaturateBaseImage && (
                              <span style={{ fontSize: '0.74rem', color: '#c084fc', fontFamily: 'var(--font-mono)', fontWeight: 600, background: 'rgba(168, 85, 247, 0.15)', padding: '2px 8px', borderRadius: '4px' }}>
                                {baseSaturation === 0 ? '0% (P&B Puro)' : `${baseSaturation}% saturação`}
                              </span>
                            )}
                          </div>

                          {desaturateBaseImage && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '6px 10px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                                <span>0% (P&B puro)</span>
                                <span style={{ color: '#a855f7' }}>Apenas a imagem de fundo fica P&B • Flare permanece em cores vivas</span>
                                <span>100% (Original)</span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="100"
                                step="5"
                                value={baseSaturation}
                                onChange={(e) => setBaseSaturation(Number(e.target.value))}
                                style={{ width: '100%', accentColor: '#a855f7' }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Prism Toggle, Variant Selector & Slider */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8rem', color: '#fff' }}>
                            <input
                              type="checkbox"
                              checked={enablePrism}
                              onChange={(e) => setEnablePrism(e.target.checked)}
                            />
                            <span>Camada de Reflexo de Prisma</span>
                          </label>
                          {enablePrism && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <select
                                value={prismOverlayKey}
                                onChange={(e) => setPrismOverlayKey(e.target.value)}
                                aria-label="Selecionar imagem de prisma"
                                style={{
                                  background: 'rgba(0,0,0,0.45)',
                                  border: '1px solid rgba(255,255,255,0.16)',
                                  color: '#e2e8f0',
                                  fontSize: '0.74rem',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                }}
                              >
                                <option value="prism_overlay">Prisma Clássico (mov2)</option>
                                <option value="flare_equilibrado">Prisma Equilibrado</option>
                                <option value="flare_low_key">Prisma Low-Key</option>
                                <option value="flare_warm_paper">Prisma Warm Paper</option>
                              </select>
                              <button
                                type="button"
                                className={`btn btn-sm ${flipHorizontal ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setFlipHorizontal((v) => !v)}
                                style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                                title="Inverter Prisma Horizontalmente"
                              >
                                ↔️ Inv. H
                              </button>
                              <button
                                type="button"
                                className={`btn btn-sm ${flipVertical ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setFlipVertical((v) => !v)}
                                style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                                title="Inverter Prisma Verticalmente"
                              >
                                ↕️ Inv. V
                              </button>
                              <span style={{ fontSize: '0.74rem', color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
                                {Math.round(prismOpacity * 100)}%
                              </span>
                            </div>
                          )}
                        </div>

                        {enablePrism && (
                          <input
                            type="range"
                            min="0.1"
                            max="0.8"
                            step="0.05"
                            value={prismOpacity}
                            onChange={(e) => setPrismOpacity(Number(e.target.value))}
                            style={{ width: '100%', accentColor: 'var(--accent)' }}
                          />
                        )}

                        {/* Logo Toggle */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8rem', color: '#fff' }}>
                            <input
                              type="checkbox"
                              checked={enableLogo}
                              onChange={(e) => setEnableLogo(e.target.checked)}
                            />
                            <span>Assinatura Logo DNZZ na Base</span>
                          </label>

                          {enableLogo && (
                            <div style={{ display: 'flex', gap: '4px' }}>
                              <button
                                className={`btn btn-sm ${logoType === 'chromatic' ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setLogoType('chromatic')}
                                style={{ padding: '2px 7px', fontSize: '0.7rem' }}
                              >
                                Cromático
                              </button>
                              <button
                                className={`btn btn-sm ${logoType === 'white' ? 'btn-primary' : 'btn-secondary'}`}
                                onClick={() => setLogoType('white')}
                                style={{ padding: '2px 7px', fontSize: '0.7rem' }}
                              >
                                Branco
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Feed Guides & Actions */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px', flexWrap: 'wrap', gap: '8px' }}>
                      <button
                        className={`btn btn-sm ${showFeedGuides ? 'btn-secondary' : 'btn-secondary'}`}
                        onClick={() => setShowFeedGuides(!showFeedGuides)}
                        style={{
                          padding: '6px 12px',
                          fontSize: '0.78rem',
                          background: showFeedGuides ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
                          borderColor: showFeedGuides ? '#38bdf8' : 'var(--border)',
                          color: showFeedGuides ? '#38bdf8' : 'var(--text-muted)'
                        }}
                      >
                        {showFeedGuides ? <Eye size={13} /> : <EyeOff size={13} />}
                        <span>{showFeedGuides ? 'Ocultar Guias do Feed' : 'Mostrar Guias do Feed (1:1 & 4:5)'}</span>
                      </button>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleLocateInFinder()}
                          style={{
                            padding: '7px 12px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            borderColor: '#38bdf8',
                            color: '#38bdf8',
                            background: 'rgba(56, 189, 248, 0.12)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                          title="Localizar pasta com os arquivos exportados no Finder"
                        >
                          <Folder size={14} color="#38bdf8" />
                          <span>Localizar Pasta</span>
                        </button>

                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleDownloadCover('image/png')}
                          disabled={exporting}
                          style={{ padding: '7px 13px', fontSize: '0.8rem', fontWeight: 600 }}
                        >
                          <Download size={13} />
                          <span>Baixar PNG</span>
                        </button>

                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleDownloadCover('image/jpeg')}
                          disabled={exporting}
                          style={{
                            padding: '7px 15px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            background: 'linear-gradient(135deg, #10b981, #059669)',
                            boxShadow: '0 4px 15px rgba(16, 185, 129, 0.4)'
                          }}
                        >
                          <Download size={13} />
                          <span>Baixar JPG (Reels)</span>
                        </button>

                        {isCarouselMode && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={handleExportAllCarouselSlides}
                            disabled={exportingBatch}
                            style={{ padding: '7px 14px', fontSize: '0.8rem', fontWeight: 700, background: 'linear-gradient(135deg, #0ea5e9, #6366f1)' }}
                          >
                            <Download size={13} />
                            <span>{exportingBatch ? 'Salvando em Downloads...' : `Salvar Carrossel em Downloads (${carouselSlides.length} PNG 4:5)`}</span>
                          </button>
                        )}

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(99, 102, 241, 0.16)', border: '1px solid rgba(129, 140, 248, 0.45)', borderRadius: '8px', padding: '2px 4px' }}>
                          {(!isQuoteArtMode || quoteAnimMode === 'static') && (
                            <select
                              value={staticVideoDuration}
                              onChange={(e) => setStaticVideoDuration(Number(e.target.value))}
                              aria-label="Duração do vídeo estático"
                              style={{ background: 'transparent', border: 'none', color: '#e0e7ff', fontSize: '0.76rem', fontWeight: 600, padding: '4px', cursor: 'pointer' }}
                            >
                              <option value={6} style={{ background: '#0f172a' }}>6s</option>
                              <option value={8} style={{ background: '#0f172a' }}>8s</option>
                              <option value={12} style={{ background: '#0f172a' }}>12s</option>
                              <option value={15} style={{ background: '#0f172a' }}>15s</option>
                            </select>
                          )}
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={handleExportStaticVideo}
                            disabled={exportingVideo}
                            style={{ padding: '5px 11px', fontSize: '0.78rem', fontWeight: 700 }}
                            title="Exportar como vídeo MP4 pronto para música no Meta Planner"
                          >
                            <Download size={13} />
                            <span>
                              {exportingVideo
                                ? 'Gerando MP4...'
                                : isQuoteArtMode && quoteAnimMode !== 'static'
                                  ? 'Baixar Vídeo Animado (MP4)'
                                  : 'Baixar Vídeo MP4'}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Status de Capa Salva */}
                    {savedCoverPath && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '8px 12px',
                          borderRadius: '8px',
                          background: 'rgba(16, 185, 129, 0.12)',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: '#6ee7b7' }}>
                          <Check size={14} color="#10b981" />
                          <span>Capa gravada no disco: <strong>{savedCoverName || 'CAPA_DNZZ.png'}</strong></span>
                        </div>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleLocateInFinder(savedCoverPath)}
                          style={{ padding: '4px 10px', fontSize: '0.75rem', background: '#059669', display: 'flex', alignItems: 'center', gap: '5px' }}
                          title="Localizar pasta com o arquivo exportado no Finder"
                        >
                          <Folder size={12} />
                          <span>Localizar no Finder</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right: Live Canvas Preview */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                    <div
                      style={{
                        width: '280px',
                        height: isCarouselMode ? '350px' : '497px',
                        borderRadius: '14px',
                        overflow: 'hidden',
                        boxShadow: '0 16px 40px rgba(0, 0, 0, 0.9), 0 0 30px rgba(168, 85, 247, 0.25)',
                        border: '2px solid rgba(255, 255, 255, 0.15)',
                        background: '#000',
                        position: 'relative'
                      }}
                    >
                      <canvas
                        ref={canvasRef}
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'block'
                        }}
                      />

                      {/* Non-destructive Feed Guides Overlay (Preview Only - Never saved onto bitmap) */}
                      {showFeedGuides && (
                        <div
                          style={{
                            position: 'absolute',
                            inset: 0,
                            pointerEvents: 'none',
                            zIndex: 10
                          }}
                        >
                          {/* 1:1 Feed Box (Center square: top = (497 - 280)/2 = 108.5px => 21.8%) */}
                          <div
                            style={{
                              position: 'absolute',
                              top: '21.8%',
                              left: 0,
                              right: 0,
                              height: '56.3%',
                              border: '1.5px dashed rgba(56, 189, 248, 0.75)',
                              boxSizing: 'border-box'
                            }}
                          >
                            <span style={{ position: 'absolute', top: '4px', left: '6px', fontSize: '9px', fontWeight: 600, color: 'rgba(56, 189, 248, 0.95)', background: 'rgba(0,0,0,0.6)', padding: '1px 4px', borderRadius: '3px' }}>
                              GRADE 1:1 (QUADRADO)
                            </span>
                          </div>

                          {/* 4:5 Portrait Feed Box: top = 14.8%, height = 70.4% */}
                          <div
                            style={{
                              position: 'absolute',
                              top: '14.8%',
                              left: 0,
                              right: 0,
                              height: '70.4%',
                              border: '1.5px dashed rgba(168, 85, 247, 0.75)',
                              boxSizing: 'border-box'
                            }}
                          >
                            <span style={{ position: 'absolute', top: '4px', right: '6px', fontSize: '9px', fontWeight: 600, color: 'rgba(168, 85, 247, 0.95)', background: 'rgba(0,0,0,0.6)', padding: '1px 4px', borderRadius: '3px' }}>
                              GRADE 4:5 (REELS COMPARTILHADO)
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', textAlign: 'center' }}>
                      Resolução de Saída: <strong>1080 x 1920 px (9:16)</strong>
                      <br />
                      Área segura centralizada para a grade do Instagram.
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
  );

  if (embedded) {
    return innerContent;
  }

  return (
    <div
      className="modal-backdrop cover-studio-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 300,
        backgroundColor: 'rgba(0, 0, 0, 0.88)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
    >
      {innerContent}
    </div>
  );
}
