import React, { useState, useEffect } from 'react';
import {
  Folder,
  RefreshCw,
  Search,
  HardDrive,
  Database,
  ExternalLink,
  AlertCircle,
  CheckCircle,
  Film,
  Image as ImageIcon,
  Copy,
  X,
  FileQuestion,
  ShieldCheck,
  Sparkles,
  Scissors,
  Check,
  Tag,
  AlignLeft,
  Clock,
  Cloud,
  CloudOff,
  Sliders,
  ChevronDown,
  ChevronUp,
  FileText,
  Layers,
  Send,
  Feather,
  RotateCcw,
  Trash2,
  Zap,
  BookOpen,
  Brain
} from 'lucide-react';

import CoverStudioModal from './CoverStudioModal';
import OperationProgressBar from './OperationProgressBar';
import NotionConfigModal from './NotionConfigModal';
import FoldersManagementModal from './FoldersManagementModal';
import ScriptStudioModal from './ScriptStudioModal';
import QuotesStudioModal from './QuotesStudioModal';
import StyleMemoryModal from './StyleMemoryModal';
import UnifiedStudio from './UnifiedStudio';
import BackstagePanel from './BackstagePanel';

const API_BASE = '/api';

export default function App() {
  const [systemInfo, setSystemInfo] = useState(null);
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [totalFiles, setTotalFiles] = useState(0);
  const [loadingFiles, setLoadingFiles] = useState(false);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [selectedFolder, setSelectedFolder] = useState('all');
  const [mediaType, setMediaType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [usageFilter, setUsageFilter] = useState('all'); // 'all' | 'unused' | 'used'

  // New folder input
  const [newFolderPath, setNewFolderPath] = useState('~/Developer/acervo-editorial/test_samples');
  const [includeSubfolders, setIncludeSubfolders] = useState(true);
  const [addingFolder, setAddingFolder] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [evictingFolderId, setEvictingFolderId] = useState(null);
  const [managingFileCloud, setManagingFileCloud] = useState(false);

  // Scan state
  const [scanStatus, setScanStatus] = useState({ is_running: false });
  const [cancellingScan, setCancellingScan] = useState(false);

  // Modal / File detail & AI State
  const [selectedFileId, setSelectedFileId] = useState(null);
  const [fileDetail, setFileDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState('editorial'); // 'editorial' | 'metadata'

  // AI Analysis & Cuts state
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [analyzingAI, setAnalyzingAI] = useState(false);
  const [cuttingIndex, setCuttingIndex] = useState(null);
  const [cutsGenerated, setCutsGenerated] = useState({}); // { [cut_title]: cut_path }
  const [copiedCaptionIndex, setCopiedCaptionIndex] = useState(null);

  // Editorial Direction & Parameters State
  const [durationTarget, setDurationTarget] = useState('medium_30_60');
  const [editorialFocus, setEditorialFocus] = useState('reflexivo');
  const [creativityLevel, setCreativityLevel] = useState(0.7);
  const [customInstructions, setCustomInstructions] = useState('');
  const [showDirectionPanel, setShowDirectionPanel] = useState(true);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetClearDerived, setResetClearDerived] = useState(false);
  const [resetReindexSpeech, setResetReindexSpeech] = useState(false);
  const [resettingEditorial, setResettingEditorial] = useState(false);

  // Multi-stage Editorial Pipeline states
  const [speechIndex, setSpeechIndex] = useState(null);
  const [loadingSpeechIndex, setLoadingSpeechIndex] = useState(false);
  const [thematicProposals, setThematicProposals] = useState(null);
  const [loadingThemes, setLoadingThemes] = useState(false);
  const [selectedThemeIds, setSelectedThemeIds] = useState([]);
  const [assemblingCut, setAssemblingCut] = useState(false);
  const [assemblingBatch, setAssemblingBatch] = useState(false);
  const [assembledResult, setAssembledResult] = useState(null);
  const [assembledBatchResults, setAssembledBatchResults] = useState(null);
  const [activeEditorialSubTab, setActiveEditorialSubTab] = useState('temas'); // 'temas' | 'dev_auditoria'
  const [generatingPhotoClip, setGeneratingPhotoClip] = useState(false);
  const [photoClipResult, setPhotoClipResult] = useState(null);
  const [selectedPhotoCaptionIndex, setSelectedPhotoCaptionIndex] = useState(0);
  const [includeSubtitles, setIncludeSubtitles] = useState(true);
  const [cutPadding, setCutPadding] = useState(0.28); // Respiro pós-fala (vírgula) em segundos
  const [showManifestoModal, setShowManifestoModal] = useState(false);
  const [showAssembleSuccessModal, setShowAssembleSuccessModal] = useState(false);
  const [showCoverStudioModal, setShowCoverStudioModal] = useState(false);
  const [coverStudioInitialTitle, setCoverStudioInitialTitle] = useState('');
  const [coverStudioContext, setCoverStudioContext] = useState(null);
  const [showNotionModal, setShowNotionModal] = useState(false);
  const [showFoldersModal, setShowFoldersModal] = useState(false);
  const [publishingNotionId, setPublishingNotionId] = useState(null);
  const [showScriptStudioModal, setShowScriptStudioModal] = useState(false);
  const [showQuotesModal, setShowQuotesModal] = useState(false);
  const [showStyleMemoryModal, setShowStyleMemoryModal] = useState(false);
  const [styleMemoryPrefill, setStyleMemoryPrefill] = useState(null);
  const [scriptInitialPauta, setScriptInitialPauta] = useState('');
  const [selectedGlobalAiProvider, setSelectedGlobalAiProvider] = useState('gemini');
  const [notionConfigData, setNotionConfigData] = useState(null);
  const [activeMainTab, setActiveMainTab] = useState('studio'); // 'studio' | 'gallery' | 'backstage'
  const [studioPreselectedPhoto, setStudioPreselectedPhoto] = useState(null);
  const [studioExportedCover, setStudioExportedCover] = useState(null);
  const [studioNotionDraft, setStudioNotionDraft] = useState(null);

  // Toast
  const [toasts, setToasts] = useState([]);

  const addToast = (message, type = 'info') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const playNotificationSound = (type = 'success') => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      if (type === 'theme_ready') {
        // Tom lírico/contemplativo (acorde de 2 notas: Mi 659Hz e Si 987Hz)
        const now = ctx.currentTime;
        [659.25, 987.77].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + i * 0.12);
          gain.gain.setValueAtTime(0.001, now + i * 0.12);
          gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.12 + 0.04);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.12);
          osc.stop(now + i * 0.12 + 0.5);
        });
      } else {
        // Tom de confirmação harmônico para montagem e cortes (Dó 523Hz -> Sol 784Hz -> Dó 1046Hz)
        const now = ctx.currentTime;
        [523.25, 783.99, 1046.5].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + i * 0.09);
          gain.gain.setValueAtTime(0.001, now + i * 0.09);
          gain.gain.exponentialRampToValueAtTime(0.15, now + i * 0.09 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.38);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.09);
          osc.stop(now + i * 0.09 + 0.45);
        });
      }
    } catch (err) {
      console.debug('Notificação sonora ignorada pelo navegador:', err);
    }
  };

  useEffect(() => {
    fetchSystemInfo();
    fetchFolders();
    fetchAiAndNotionConfig();
  }, []);

  const fetchAiAndNotionConfig = async () => {
    try {
      const resNotion = await fetch(`${API_BASE}/notion/config`);
      if (resNotion.ok) {
        const data = await resNotion.json();
        setNotionConfigData(data);
      }
      const resAi = await fetch(`${API_BASE}/ai/providers`);
      if (resAi.ok) {
        const dataAi = await resAi.json();
        if (dataAi.active_default) setSelectedGlobalAiProvider(dataAi.active_default);
      }
    } catch (e) {}
  };

  useEffect(() => {
    let interval = null;
    if (scanStatus.is_running) {
      interval = setInterval(() => {
        checkScanStatus();
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [scanStatus.is_running]);

  useEffect(() => {
    fetchFiles();
  }, [search, selectedFolder, mediaType, statusFilter, usageFilter]);

  const fetchSystemInfo = async () => {
    try {
      const res = await fetch(`${API_BASE}/system/info`);
      if (res.ok) {
        const data = await res.json();
        setSystemInfo(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchFolders = async () => {
    try {
      const res = await fetch(`${API_BASE}/folders`);
      if (res.ok) {
        const data = await res.json();
        setFolders(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchFiles = async () => {
    setLoadingFiles(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (selectedFolder !== 'all') params.set('folder_id', selectedFolder);
      if (mediaType !== 'all') params.set('media_type', mediaType);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (usageFilter !== 'all') params.set('usage_status', usageFilter);
      params.set('limit', '200');

      const res = await fetch(`${API_BASE}/files?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setFiles(data.items);
        setTotalFiles(data.total);
      }
    } catch (e) {
      console.error(e);
      addToast('Erro ao carregar arquivos da galeria', 'danger');
    } finally {
      setLoadingFiles(false);
    }
  };

  const checkScanStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/scan/status`);
      if (res.ok) {
        const data = await res.json();
        setScanStatus(data);
        if (!data.is_running && scanStatus.is_running) {
          addToast('Varredura concluída com sucesso!', 'success');
          fetchFolders();
          fetchFiles();
          fetchSystemInfo();
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleRegisterFolder = async (e) => {
    e.preventDefault();
    if (!newFolderPath.trim()) return;
    setAddingFolder(true);
    try {
      const res = await fetch(`${API_BASE}/folders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder_path: newFolderPath.trim(),
          include_subfolders: includeSubfolders,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        addToast(`Pasta cadastrada: ${data.folder_path}`, 'success');
        fetchFolders();
        handleTriggerScan(data.id, false);
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao cadastrar pasta', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com o servidor local', 'danger');
    } finally {
      setAddingFolder(false);
    }
  };

  const handlePickFolder = async () => {
    setPickingFolder(true);
    addToast('Abrindo seletor nativo de pastas do macOS (Finder)...', 'info');
    try {
      const res = await fetch(`${API_BASE}/folders/pick`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && data.folder_path) {
          setNewFolderPath(data.folder_path);
          addToast(`Pasta selecionada: ${data.folder_path}`, 'success');
        } else {
          addToast('Seleção de pasta cancelada.', 'info');
        }
      }
    } catch (e) {
      addToast('Erro ao abrir seletor do Mac', 'danger');
    } finally {
      setPickingFolder(false);
    }
  };

  const handleOpenFolderInFinder = async (folderPathOrId) => {
    setOpeningFolder(true);
    try {
      const body = typeof folderPathOrId === 'number'
        ? { folder_id: folderPathOrId }
        : { folder_path: folderPathOrId };

      const res = await fetch(`${API_BASE}/folders/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        addToast('Pasta aberta no Finder do seu iMac!', 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao abrir pasta no Finder', 'danger');
      }
    } catch (e) {
      addToast('Falha ao comunicar com o servidor', 'danger');
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleEvictFolder = async (folderId) => {
    setEvictingFolderId(folderId);
    addToast('Removendo downloads locais do iCloud (liberando espaço no HD)...', 'info');
    try {
      const res = await fetch(`${API_BASE}/folders/${folderId}/evict_all`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        addToast(`${data.evicted_count} mídias foram enviadas de volta! Downloads locais removidos e espaço no HD liberado.`, 'success');
        fetchFiles();
      } else {
        addToast('Erro ao liberar espaço da pasta', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com o servidor', 'danger');
    } finally {
      setEvictingFolderId(null);
    }
  };

  const handleEvictFile = async (fileId) => {
    setManagingFileCloud(true);
    try {
      const res = await fetch(`${API_BASE}/files/${fileId}/evict`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setFileDetail((prev) => ({ ...prev, icloud_status: data.icloud_status }));
        addToast('Download local removido! O arquivo permanece seguro no iCloud e 0 bytes no HD.', 'success');
      } else {
        addToast('Erro ao remover download do arquivo', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação', 'danger');
    } finally {
      setManagingFileCloud(false);
    }
  };

  const handleDownloadFile = async (fileId) => {
    setManagingFileCloud(true);
    addToast('Baixando arquivo temporariamente do iCloud...', 'info');
    try {
      const res = await fetch(`${API_BASE}/files/${fileId}/download`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setFileDetail((prev) => ({ ...prev, icloud_status: data.icloud_status }));
        addToast('Arquivo baixado no HD!', 'success');
      } else {
        addToast('Erro ao baixar arquivo do iCloud', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação', 'danger');
    } finally {
      setManagingFileCloud(false);
    }
  };

  const handleTriggerScan = async (folderId, forceFull = false) => {
    try {
      const res = await fetch(`${API_BASE}/folders/${folderId}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force_full: forceFull }),
      });
      if (res.ok) {
        addToast(forceFull ? 'Varredura completa iniciada...' : 'Varredura incremental iniciada...', 'info');
        setScanStatus({ is_running: true, folder_id: folderId, total_found: 0, processed: 0 });
      } else {
        const err = await res.json();
        addToast(err.detail || 'Não foi possível iniciar a varredura', 'danger');
      }
    } catch (e) {
      addToast('Erro ao iniciar varredura', 'danger');
    }
  };

  const handleCancelScan = async () => {
    setCancellingScan(true);
    try {
      const res = await fetch(`${API_BASE}/scan/cancel`, { method: 'POST' });
      if (res.ok) {
        addToast('Solicitação de cancelamento enviada.', 'warning');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCancellingScan(false);
    }
  };

  const handleCreateBackup = async () => {
    try {
      addToast('Gerando backup transacional com SQLite Backup API...', 'info');
      const res = await fetch(`${API_BASE}/backup`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        addToast(`Backup íntegro salvo: ${data.backup_path.split('/').pop()}`, 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao gerar backup', 'danger');
      }
    } catch (e) {
      addToast('Falha ao acionar backup', 'danger');
    }
  };

  const handleOpenFileDetail = async (fileId) => {
    setSelectedFileId(fileId);
    setLoadingDetail(true);
    setActiveModalTab('editorial');
    setAiAnalysis(null);
    setCutsGenerated({});
    setThematicProposals(null);
    setSelectedThemeIds([]);
    setAssembledResult(null);
    setAssembledBatchResults(null);
    setSpeechIndex(null);
    setPhotoClipResult(null);
    setActiveEditorialSubTab('temas');

    try {
      const res = await fetch(`${API_BASE}/files/${fileId}`);
      if (res.ok) {
        const data = await res.json();
        setFileDetail(data);

        // If video, fetch speech index in background
        if (['.mp4', '.mov'].includes((data.extension || '').toLowerCase())) {
          fetchSpeechIndex(fileId);
        }

        // Fetch cached AI analysis if available
        try {
          const aiRes = await fetch(`${API_BASE}/files/${fileId}/analysis`);
          if (aiRes.ok) {
            const aiData = await aiRes.json();
            setAiAnalysis(aiData.analysis);
          }
        } catch (_) {}
      }
    } catch (e) {
      addToast('Erro ao obter detalhes do arquivo', 'danger');
    } finally {
      setLoadingDetail(false);
    }
  };

  const fetchFileDetail = async (fileId) => {
    if (!fileId) return;
    try {
      const res = await fetch(`${API_BASE}/files/${fileId}`);
      if (res.ok) {
        const data = await res.json();
        setFileDetail(data);
      }
    } catch (e) {
      console.error('Erro ao atualizar detalhes do arquivo:', e);
    }
  };

  const fetchSpeechIndex = async (fileId, force = false) => {
    setLoadingSpeechIndex(true);
    try {
      const url = `${API_BASE}/files/${fileId}/speech-index`;
      const res = await fetch(url, { method: force ? 'POST' : 'GET' });
      if (res.ok) {
        const data = await res.json();
        setSpeechIndex(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingSpeechIndex(false);
    }
  };

  const handleFetchThematicProposals = async () => {
    if (!selectedFileId) return;
    setLoadingThemes(true);
    addToast('O Gemini está agrupando os temas semânticos com base no Ground Truth temporal...', 'info');
    try {
      const res = await fetch(`${API_BASE}/files/${selectedFileId}/thematic-proposals`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          custom_instructions: customInstructions.trim() || null,
          editorial_focus: editorialFocus,
          creativity_level: creativityLevel,
          duration_target: durationTarget,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setThematicProposals(data);
        if (data.themes && data.themes.length > 0) {
          setSelectedThemeIds([data.themes[0].theme_id]);
        }
        addToast(`${data.themes?.length || 0} temas editoriais identificados com sucesso!`, 'success');
        playNotificationSound('theme_ready');
        fetchSpeechIndex(selectedFileId);
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao gerar propostas temáticas', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com a API de temas', 'danger');
    } finally {
      setLoadingThemes(false);
    }
  };

  const handleResetEditorial = async () => {
    if (!selectedFileId) return;
    setResettingEditorial(true);
    try {
      const res = await fetch(`${API_BASE}/files/${selectedFileId}/reset-editorial`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clear_derived: resetClearDerived,
          reindex_speech: resetReindexSpeech,
        }),
      });
      if (res.ok) {
        setThematicProposals(null);
        setSelectedThemeIds([]);
        setShowResetModal(false);
        addToast('Reset local realizado com sucesso! O cache foi limpo para gerar uma versão totalmente nova.', 'success');
        if (resetClearDerived) {
          fetchDerivedMaterials(selectedFileId);
        }
        if (resetReindexSpeech) {
          fetchSpeechIndex(selectedFileId);
        }
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao resetar dados editoriais locais', 'danger');
      }
    } catch (e) {
      addToast('Falha de conexão ao resetar dados editoriais', 'danger');
    } finally {
      setResettingEditorial(false);
    }
  };

  const handleToggleThemeSelection = (themeId) => {
    setSelectedThemeIds((prev) =>
      prev.includes(themeId) ? prev.filter((id) => id !== themeId) : [...prev, themeId]
    );
  };

  const handleAssembleThemeCut = async (themeIdsToAssemble = null) => {
    if (!selectedFileId) return;
    const targets = themeIdsToAssemble || selectedThemeIds;
    if (!targets || targets.length === 0) {
      addToast('Selecione pelo menos um tema para montagem.', 'warning');
      return;
    }

    const currentFileId = selectedFileId;
    const targetThemes = targets.map((id) => thematicProposals?.themes?.find((t) => t.theme_id === id)).filter(Boolean);
    const resolvedTitle = targetThemes.length > 0 ? targetThemes.map((t) => t.title).join(' + ') : `tema_${targets[0]}`;

    // Fecha o modal de configuração imediatamente após o pedido de geração
    setSelectedFileId(null);
    setAssemblingCut(true);
    setAssembledResult(null);
    setAssembledBatchResults(null);
    const count = targets.length;
    addToast(
      count > 1
        ? `Montando e concatenando ${count} temas em 1 vídeo com micro-fades de áudio e legendas...`
        : `Montando vídeo com precisão cirúrgica de áudio e legendas sincronizadas...`,
      'info'
    );

    try {
      const res = await fetch(`${API_BASE}/files/${currentFileId}/assemble`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme_ids: targets,
          clip_title: resolvedTitle,
          include_subtitles: includeSubtitles,
          cut_padding_sec: cutPadding,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setAssembledResult(data);
        setShowAssembleSuccessModal(true); // Abre o novo popup ao final do processo
        addToast(`Vídeo montado com sucesso! Salvo em ${data.folder_path || '~/.acervo-editorial/cortes'}`, 'success');
        playNotificationSound('cut_ready');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao montar vídeo', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com o montador', 'danger');
    } finally {
      setAssemblingCut(false);
    }
  };

  const handleAssembleBatchCuts = async () => {
    if (!selectedFileId || selectedThemeIds.length === 0) return;
    const currentFileId = selectedFileId;
    // Fecha o modal de configuração imediatamente após o pedido de geração
    setSelectedFileId(null);
    setAssemblingBatch(true);
    setAssembledResult(null);
    setAssembledBatchResults(null);
    const count = selectedThemeIds.length;
    addToast(`Iniciando montagem em lote de ${count} vídeos separados com cadência preservada...`, 'info');

    try {
      const res = await fetch(`${API_BASE}/files/${currentFileId}/assemble-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme_ids: selectedThemeIds,
          include_subtitles: includeSubtitles,
          cut_padding_sec: cutPadding,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setAssembledBatchResults(data.results || []);
        if (data.results && data.results.length > 0) {
          setAssembledResult(data.results[0]);
        }
        setShowAssembleSuccessModal(true); // Abre o novo popup ao final do processo
        addToast(`🎉 ${data.total_assembled} vídeos montados com sucesso na pasta de cortes!`, 'success');
        playNotificationSound('cut_ready');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao montar vídeos em lote', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com o servidor para montagem em lote', 'danger');
    } finally {
      setAssemblingBatch(false);
    }
  };


  const handleGeneratePhotoClip = async () => {
    if (!selectedFileId) return;
    setGeneratingPhotoClip(true);
    addToast('Montando clipe vertical 9:16 com cortes cinematográficos e gerando legendas sob o Manifesto DNZZ...', 'info');
    try {
      const res = await fetch(`${API_BASE}/files/${selectedFileId}/photo-clip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          duration_sec: 6,
          zoom_ratio: 1.08,
          clip_title: 'reels_foto',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setPhotoClipResult(data);
        addToast(`Clipe 9:16 e opções de legendas DNZZ gerados com sucesso!`, 'success');
        playNotificationSound('cut_ready');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao gerar clipe de foto', 'danger');
      }
    } catch (e) {
      addToast('Falha ao processar clipe da foto', 'danger');
    } finally {
      setGeneratingPhotoClip(false);
    }
  };

  const openStyleMemoryWithPrefill = (category, originalText, customNote = '') => {
    setStyleMemoryPrefill({
      category,
      original_text: originalText || '',
      custom_note: customNote || '',
    });
    setShowStyleMemoryModal(true);
  };

  const handleGeneratePhotoOnly = async () => {
    if (!selectedFileId) return;
    setGeneratingPhotoClip(true);
    addToast('Gerando novas legendas DNZZ nos 4 Steps para esta foto...', 'info');
    try {
      const res = await fetch(`${API_BASE}/files/${selectedFileId}/photo-only?force_reanalyze=true`, {
        method: 'POST',
      });
      if (res.ok) {
        const data = await res.json();
        setPhotoClipResult(data);
        addToast('Foto preparada e opções de legendas DNZZ geradas com sucesso!', 'success');
        playNotificationSound('cut_ready');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao preparar foto editorial', 'danger');
      }
    } catch (e) {
      addToast('Falha ao processar foto editorial', 'danger');
    } finally {
      setGeneratingPhotoClip(false);
    }
  };

  const handleDownloadCutFile = (filename) => {
    window.open(`${API_BASE}/cuts/download?filename=${encodeURIComponent(filename)}`, '_blank');
  };

  const handlePublishPhotoToNotion = (captionIndex = selectedPhotoCaptionIndex) => {
    if (!photoClipResult) return;
    const opc = photoClipResult.opcoes_legendas?.[captionIndex];
    if (!opc) {
      addToast('Selecione uma opção de legenda válida para publicar.', 'warning');
      return;
    }

    const captionBody = `${opc.gancho ? opc.gancho + '\n\n' : ''}${opc.texto || ''}`.trim();
    const formattedTags = (opc.hashtags || []).map((h) => (h.startsWith('#') ? h : `#${h}`));

    setStudioNotionDraft({
      formatType: 'foto_autoral',
      selectedPhoto: fileDetail || { id: selectedFileId },
      title: photoClipResult.titulo_editorial || fileDetail?.filename || 'Foto Editorial DNZZ',
      captionText: captionBody,
      hashtags: formattedTags,
      videoPath: photoClipResult.video_path || null,
    });
    setSelectedFileId(null);
    setActiveMainTab('studio');
    addToast('Configure as informações do Notion e clique em "Salvar Tudo no Notion".', 'info');
  };


  const handleAnalyzeAI = async () => {
    if (!selectedFileId) return;
    setAnalyzingAI(true);
    addToast('Aplicando diretrizes e consultando Gemini 2.5 Flash no GCP media-eng...', 'info');
    try {
      const res = await fetch(`${API_BASE}/files/${selectedFileId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          duration_target: durationTarget,
          editorial_focus: editorialFocus,
          custom_instructions: customInstructions.trim() || null,
          force_reanalyze: true
        })
      });
      if (res.ok) {
        const data = await res.json();
        setAiAnalysis(data.analysis);
        addToast('Curadoria concluída com sucesso com base nas suas diretrizes!', 'success');
        playNotificationSound('theme_ready');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao processar análise no Gemini', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação com a API de IA', 'danger');
    } finally {
      setAnalyzingAI(false);
    }
  };

  const handleCutVideo = async (corte, index) => {
    if (!selectedFileId) return;
    setCuttingIndex(index);
    try {
      addToast(`Cortando trecho ${corte.timestamp_inicio} a ${corte.timestamp_fim} com FFmpeg no seu iMac...`, 'info');
      const res = await fetch(`${API_BASE}/files/${selectedFileId}/cut`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          start_time: corte.timestamp_inicio,
          end_time: corte.timestamp_fim,
          clip_title: corte.titulo_corte || `corte_${index + 1}`
        })
      });
      if (res.ok) {
        const data = await res.json();
        setCutsGenerated((prev) => ({ ...prev, [index]: data.cut_path }));
        addToast(`Corte salvo com sucesso em ~/.acervo-editorial/cortes/${data.filename}`, 'success');
        playNotificationSound('cut_ready');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao gerar corte', 'danger');
      }
    } catch (e) {
      addToast('Falha ao acionar corte com FFmpeg', 'danger');
    } finally {
      setCuttingIndex(null);
    }
  };

  const handleRevealCut = async (cutPath) => {
    try {
      const res = await fetch(`${API_BASE}/cuts/reveal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cut_path: cutPath || '' })
      });
      if (res.ok) {
        addToast('Pasta com o arquivo exportado aberta no Finder do macOS!', 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao localizar pasta no Finder', 'danger');
      }
    } catch (e) {
      addToast('Erro ao acionar comando do Finder no macOS', 'danger');
    }
  };

  const handlePublishToNotion = async (materialId) => {
    setPublishingNotionId(materialId);
    try {
      addToast('Sincronizando arquivos no Google Drive e publicando no Notion...', 'info');
      const res = await fetch(`${API_BASE}/cuts/${materialId}/publish-notion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        addToast(errData.detail || `Erro do servidor (${res.status}) ao publicar no Notion`, 'danger');
        return;
      }
      const data = await res.json();
      if (data.success) {
        addToast(`Publicado no Notion e sincronizado no Drive com sucesso! (${data.title})`, 'success');
        if (fileDetail?.id) fetchFileDetail(fileDetail.id);
        setAssembledResult(prev => (prev ? {
          ...prev,
          notion_url: data.notion_url,
          notion_page_id: data.notion_page_id,
          gdrive_folder: data.gdrive_folder,
          gdrive_web_url: data.gdrive_web_url
        } : null));
        setAssembledBatchResults(prev => (prev ? prev.map(item => (item.material_id === materialId ? {
          ...item,
          notion_url: data.notion_url,
          notion_page_id: data.notion_page_id,
          gdrive_folder: data.gdrive_folder,
          gdrive_web_url: data.gdrive_web_url
        } : item)) : null));
      } else {
        if (data.detail && data.detail.includes('não configurado')) {
          setShowNotionModal(true);
        }
        addToast(data.detail || 'Erro ao publicar no Notion', 'danger');
      }
    } catch (e) {
      addToast(`Falha na comunicação ao publicar: ${e.message || e}`, 'danger');
    } finally {
      setPublishingNotionId(null);
    }
  };

  const handleCopyCaption = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedCaptionIndex(index);
    addToast('Legenda copiada para a área de transferência!', 'success');
    setTimeout(() => setCopiedCaptionIndex(null), 3000);
  };

  const handleRevealInFinder = async (fileId) => {
    setRevealing(true);
    try {
      const res = await fetch(`${API_BASE}/files/${fileId}/reveal`, { method: 'POST' });
      if (res.ok) {
        addToast('Arquivo aberto e selecionado no Finder do macOS!', 'success');
      } else {
        const err = await res.json();
        addToast(err.detail || 'Não foi possível localizar o arquivo no Finder', 'danger');
      }
    } catch (e) {
      addToast('Erro ao acionar Finder', 'danger');
    } finally {
      setRevealing(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return '-';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDuration = (seconds) => {
    if (!seconds) return null;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const progressPercent =
    scanStatus.total_found > 0
      ? Math.min(100, Math.round((scanStatus.processed / scanStatus.total_found) * 100))
      : 0;

  const isGlobalProcessing =
    loadingFiles ||
    scanStatus?.is_running ||
    assemblingCut ||
    assemblingBatch ||
    loadingThemes ||
    loadingSpeechIndex ||
    generatingPhotoClip ||
    cuttingIndex !== null;

  return (
    <>
      {/* Top Global Animated Progress Bar */}
      {isGlobalProcessing && <div className="global-top-progress" />}

      {/* Top Header */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Sparkles size={22} />
          </div>
          <div>
            <h1 className="brand-title">Acervo Editorial</h1>
            <p className="brand-subtitle">Estúdio Local com Inteligência Multimodal (Gemini + GCP media-eng)</p>
          </div>
        </div>

        <nav className="topbar-nav-pills" aria-label="Navegação Principal">
          <button
            type="button"
            className={`topbar-nav-pill ${activeMainTab === 'studio' ? 'active' : ''}`}
            onClick={() => setActiveMainTab('studio')}
            aria-current={activeMainTab === 'studio' ? 'page' : undefined}
          >
            <Sparkles size={16} />
            <span>Criar Conteúdo</span>
          </button>
          <button
            type="button"
            className={`topbar-nav-pill ${activeMainTab === 'gallery' ? 'active' : ''}`}
            onClick={() => setActiveMainTab('gallery')}
            aria-current={activeMainTab === 'gallery' ? 'page' : undefined}
          >
            <ImageIcon size={16} />
            <span>Galeria ({systemInfo?.total_files ?? 0})</span>
          </button>
          <button
            type="button"
            className={`topbar-nav-pill ${activeMainTab === 'backstage' ? 'active' : ''}`}
            onClick={() => setActiveMainTab('backstage')}
            aria-current={activeMainTab === 'backstage' ? 'page' : undefined}
          >
            <Sliders size={16} />
            <span>Bastidor & Index</span>
          </button>
        </nav>
      </header>

      {/* Main Container */}
      <main className="main-container">
        {activeMainTab === 'studio' && (
          <UnifiedStudio
            addToast={addToast}
            selectedGlobalAiProvider={selectedGlobalAiProvider}
            preselectedPhoto={studioPreselectedPhoto}
            exportedCover={studioExportedCover}
            notionDraft={studioNotionDraft}
            onClearNotionDraft={() => setStudioNotionDraft(null)}
            onPickPhotoFromGallery={() => {
              setMediaType('image');
              setActiveMainTab('gallery');
              addToast('Clique em qualquer foto da Galeria e depois em "Usar no Estúdio".', 'info');
            }}
            onOpenCoverStudio={(title, ctx) => {
              setCoverStudioInitialTitle(title || '');
              setCoverStudioContext(ctx || null);
              setShowCoverStudioModal(true);
            }}
            onOpenStyleMemory={() => {
              setStyleMemoryPrefill(null);
              setShowStyleMemoryModal(true);
            }}
          />
        )}

        {activeMainTab === 'backstage' && (
          <BackstagePanel
            addToast={addToast}
            foldersCount={folders.length}
            selectedGlobalAiProvider={selectedGlobalAiProvider}
            onChangeAiProvider={(val) => {
              setSelectedGlobalAiProvider(val);
              fetch(`${API_BASE}/ai/config`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ default_text_provider: val })
              }).then(() => addToast(`Modelo de texto definido para ${val.toUpperCase()}!`, 'success'));
            }}
            onOpenManifesto={() => setShowManifestoModal(true)}
            onOpenQuotes={() => setShowQuotesModal(true)}
            onOpenStyleMemory={() => {
              setStyleMemoryPrefill(null);
              setShowStyleMemoryModal(true);
            }}
            onOpenFolders={() => setShowFoldersModal(true)}
            onOpenNotion={() => setShowNotionModal(true)}
            onOpenCutsFolder={() => handleOpenFolderInFinder('~/.acervo-editorial/cortes')}
            onBackup={handleCreateBackup}
          />
        )}

        {activeMainTab === 'gallery' && (
          <>
        {/* System & Storage Strip */}
        <section className="stats-strip">
          <div
            className="stat-item"
            onClick={() => setShowFoldersModal(true)}
            style={{ cursor: 'pointer', transition: 'all 0.2s' }}
            title="Clique para gerenciar as pastas monitoradas"
          >
            <div className="stat-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Pastas Monitoradas</span>
              <span style={{ fontSize: '0.72rem', color: '#a5b4fc', textDecoration: 'underline' }}>Gerenciar ↗</span>
            </div>
            <div className="stat-value">{systemInfo?.total_folders ?? folders.length}</div>
          </div>
          <div className="stat-item">
            <div className="stat-label">Arquivos no Catálogo</div>
            <div className="stat-value">{systemInfo?.total_files ?? 0}</div>
          </div>
          <div className="stat-item">
            <div className="stat-label">Disponíveis no Disco</div>
            <div className="stat-value available">{systemInfo?.available_files ?? 0}</div>
          </div>
          <div className="stat-item">
            <div className="stat-label">Arquivos Ausentes</div>
            <div className="stat-value missing">{systemInfo?.missing_files ?? 0}</div>
          </div>
        </section>

        {/* Banner de Boas-Vindas se não houver pastas cadastradas */}
        {folders.length === 0 && (
          <div
            className="section-card"
            style={{
              padding: '28px',
              textAlign: 'center',
              background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.7), rgba(15, 23, 42, 0.9))',
              border: '1px dashed rgba(99, 102, 241, 0.4)',
              borderRadius: '16px',
              marginBottom: '20px'
            }}
          >
            <Folder size={40} color="#818cf8" style={{ marginBottom: '12px' }} />
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#f8fafc', marginBottom: '8px' }}>
              Nenhuma pasta monitorada vinculada
            </h3>
            <p style={{ color: '#94a3b8', fontSize: '0.9rem', maxWidth: '520px', margin: '0 auto 18px', lineHeight: 1.5 }}>
              Vincule suas pastas do iCloud Drive ou do Mac em modo Leitura Segura para começar a catalogar, transcrever e gerar cortes automaticamente.
            </p>
            <button
              className="btn btn-primary"
              onClick={() => setShowFoldersModal(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 22px',
                fontWeight: 600,
                fontSize: '0.92rem',
                boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
              }}
            >
              <Folder size={18} />
              <span>Adicionar Primeira Pasta</span>
            </button>
          </div>
        )}

        {/* Banner de Varredura em Andamento (Discreto e Elegante no Topo) */}
        {scanStatus?.is_running && (
          <div
            className="section-card"
            style={{
              padding: '14px 20px',
              background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.12), rgba(99, 102, 241, 0.12))',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              borderRadius: '12px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              flexWrap: 'wrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <RefreshCw size={20} className="spin" color="#38bdf8" />
              <div>
                <div style={{ fontWeight: 600, color: '#e0f2fe', fontSize: '0.92rem' }}>
                  Varredura de Arquivos em Andamento
                </div>
                <div style={{ fontSize: '0.8rem', color: '#7dd3fc' }}>
                  Processados: {scanStatus.processed} de {scanStatus.total_found} mídias encontradas
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowFoldersModal(true)}
                style={{ fontSize: '0.8rem' }}
              >
                Ver Detalhes
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleCancelScan}
                style={{ color: '#fca5a5', borderColor: 'rgba(239, 68, 68, 0.4)', fontSize: '0.8rem' }}
              >
                Cancelar Varredura
              </button>
            </div>
          </div>
        )}

        {/* Section: Galeria de Mídias */}
        <section className="section-card">
          <div className="section-header">
            <h2 className="section-title">
              <ImageIcon size={18} />
              <span>Galeria de Conteúdos ({totalFiles} mídias catalogadas)</span>
            </h2>
          </div>

          {/* Controls Bar */}
          <div className="gallery-controls">
            <div className="search-input-wrapper">
              <Search size={16} className="search-icon" />
              <input
                type="text"
                className="search-input"
                placeholder="Buscar por nome do arquivo ou pasta..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="filter-group">
              <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Tipo:</span>
              {['all', 'image', 'video', 'unsupported'].map((t) => (
                <button
                  key={t}
                  className={`filter-pill ${mediaType === t ? 'active' : ''}`}
                  onClick={() => setMediaType(t)}
                >
                  {t === 'all' && 'Todos'}
                  {t === 'image' && 'Fotos'}
                  {t === 'video' && 'Vídeos'}
                  {t === 'unsupported' && 'RAW'}
                </button>
              ))}
            </div>

            <div className="filter-group">
              <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Status:</span>
              {['all', 'available', 'missing'].map((s) => (
                <button
                  key={s}
                  className={`filter-pill ${statusFilter === s ? 'active' : ''}`}
                  onClick={() => setStatusFilter(s)}
                >
                  {s === 'all' && 'Todos'}
                  {s === 'available' && 'Disponíveis'}
                  {s === 'missing' && 'Ausentes'}
                </button>
              ))}
            </div>

            <div className="filter-group">
              <span style={{ fontSize: '0.8rem', color: 'var(--text-dim)' }}>Linhagem:</span>
              {[
                { id: 'all', label: 'Todos' },
                { id: 'unused', label: '✨ Apenas Inéditos' },
                { id: 'used', label: '🎬 Já Utilizados' },
              ].map((u) => (
                <button
                  key={u.id}
                  className={`filter-pill ${usageFilter === u.id ? 'active' : ''}`}
                  onClick={() => setUsageFilter(u.id)}
                  style={
                    usageFilter === u.id && u.id === 'unused'
                      ? { background: 'rgba(99, 102, 241, 0.25)', borderColor: '#818cf8', color: '#c7d2fe' }
                      : usageFilter === u.id && u.id === 'used'
                      ? { background: 'rgba(16, 185, 129, 0.25)', borderColor: '#34d399', color: '#a7f3d0' }
                      : {}
                  }
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>

          {/* Media Grid */}
          <div style={{ marginTop: '20px' }}>
            {loadingFiles ? (
              <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dim)' }}>
                Carregando mídias...
              </div>
            ) : files.length === 0 ? (
              <div style={{ padding: '60px', textAlign: 'center', color: 'var(--text-dim)' }}>
                Nenhum arquivo encontrado com os filtros selecionados.
              </div>
            ) : (
              <div className="gallery-grid">
                {files.map((file) => {
                  const isVideo = ['.mp4', '.mov'].includes(file.extension);
                  const isRaw = file.status === 'unsupported';
                  const isMissing = file.status === 'missing';
                  const isDup = file.duplicate_count > 1;

                  return (
                    <div
                      key={file.id}
                      className="media-card"
                      onClick={() => handleOpenFileDetail(file.id)}
                    >
                      <div className="media-thumb-wrapper">
                        {file.thumbnail_url ? (
                          <img
                            src={file.thumbnail_url}
                            alt={file.filename}
                            className="media-thumb"
                            loading="lazy"
                          />
                        ) : (
                          <div style={{ color: 'var(--text-dim)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                            {isVideo ? <Film size={32} /> : isRaw ? <FileQuestion size={32} /> : <ImageIcon size={32} />}
                            <span style={{ fontSize: '0.7rem' }}>{isRaw ? 'RAW' : 'Sem prévia'}</span>
                          </div>
                        )}

                        {/* Badges */}
                        <span className="badge badge-type">
                          {isRaw ? 'RAW' : isVideo ? 'VÍDEO' : file.extension.replace('.', '').toUpperCase()}
                        </span>

                        {isVideo && file.duration_seconds && (
                          <span className="badge badge-duration">
                            {formatDuration(file.duration_seconds)}
                          </span>
                        )}

                        {isMissing && (
                          <span className="badge badge-missing">Ausente</span>
                        )}

                        {isDup && (
                          <span className="badge badge-duplicate">
                            Cópia ({file.duplicate_count})
                          </span>
                        )}

                        {/* Linhagem editorial: Inédito vs Materiais Gerados */}
                        {file.derived_count > 0 ? (
                          <span
                            className="badge badge-derived"
                            style={{
                              position: 'absolute',
                              bottom: '8px',
                              left: '8px',
                              background: 'rgba(16, 185, 129, 0.9)',
                              color: '#fff',
                              fontWeight: 700,
                              fontSize: '0.68rem',
                              padding: '3px 7px',
                              borderRadius: '4px',
                              backdropFilter: 'blur(4px)',
                              border: '1px solid rgba(255, 255, 255, 0.25)',
                              boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            <Scissors size={10} />
                            <span>{file.derived_count} {file.derived_count === 1 ? 'Corte' : 'Cortes'}</span>
                          </span>
                        ) : isVideo ? (
                          <span
                            className="badge badge-inedito"
                            style={{
                              position: 'absolute',
                              bottom: '8px',
                              left: '8px',
                              background: 'rgba(99, 102, 241, 0.5)',
                              color: '#e0e7ff',
                              fontWeight: 600,
                              fontSize: '0.66rem',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              backdropFilter: 'blur(4px)',
                              border: '1px solid rgba(165, 180, 252, 0.4)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px'
                            }}
                          >
                            <Sparkles size={9} color="#c7d2fe" />
                            <span>Inédito</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="media-info">
                        <div className="media-filename" title={file.filename}>
                          {file.filename}
                        </div>
                        <div className="media-subtext">
                          <span>{formatFileSize(file.file_size)}</span>
                          {file.width && file.height && (
                            <span>{file.width} × {file.height}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
          </>
        )}
      </main>

      {/* File Detail Modal Drawer with AI Hub */}
      {selectedFileId && (
        <div className="modal-backdrop" onClick={() => setSelectedFileId(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '960px', maxHeight: '90vh' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Sparkles size={18} color="var(--accent)" />
                  <span>Estúdio de Conteúdo</span>
                </h3>
                {/* Tabs */}
                <div style={{ display: 'flex', gap: '6px', background: 'var(--bg-input)', padding: '3px', borderRadius: '8px' }}>
                  <button
                    className={`btn btn-sm ${activeModalTab === 'editorial' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ border: 'none' }}
                    onClick={() => setActiveModalTab('editorial')}
                  >
                    <Sparkles size={13} />
                    <span>Inteligência Editorial (Gemini)</span>
                  </button>
                  <button
                    className={`btn btn-sm ${activeModalTab === 'metadata' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ border: 'none' }}
                    onClick={() => setActiveModalTab('metadata')}
                  >
                    <HardDrive size={13} />
                    <span>Metadados do Arquivo</span>
                  </button>
                  <button
                    className={`btn btn-sm ${activeModalTab === 'lineage' ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      border: 'none',
                      background: activeModalTab === 'lineage' ? 'linear-gradient(135deg, #10b981, #059669)' : 'transparent',
                      color: activeModalTab === 'lineage' ? '#fff' : 'var(--text-muted)'
                    }}
                    onClick={() => setActiveModalTab('lineage')}
                  >
                    <Scissors size={13} />
                    <span>Materiais Gerados ({fileDetail?.derived_count || 0})</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {fileDetail?.mime_type?.startsWith('image/') && (
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setStudioPreselectedPhoto({
                        id: fileDetail.id,
                        filename: fileDetail.filename,
                        thumbnail_url: fileDetail.thumbnail_url,
                      });
                      setSelectedFileId(null);
                      setActiveMainTab('studio');
                      addToast(`Foto "${fileDetail.filename}" selecionada para o Estúdio!`, 'success');
                    }}
                    style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  >
                    <Sparkles size={13} />
                    <span>Usar no Estúdio</span>
                  </button>
                )}
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const fallback = fileDetail?.topics?.[0] || fileDetail?.filename?.replace(/\.[^/.]+$/, '') || '';
                    setCoverStudioInitialTitle(fallback);
                    setCoverStudioContext({
                      title: fallback,
                      topics: fileDetail?.topics,
                      summary: fileDetail?.transcription ? fileDetail.transcription.slice(0, 300) : null
                    });
                    setShowCoverStudioModal(true);
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    borderColor: 'rgba(168, 85, 247, 0.45)',
                    background: 'rgba(168, 85, 247, 0.15)',
                    color: '#d8b4fe',
                    padding: '4px 10px',
                    fontSize: '0.78rem'
                  }}
                  title="Abrir Estúdio de Arte & Capas 9:16"
                >
                  <Sparkles size={13} color="#c084fc" />
                  <span>Estúdio de Capa</span>
                </button>

                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSelectedFileId(null)}
                  style={{ padding: '6px' }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '18px', padding: '18px 22px' }}>
              {/* Top Section: Media Preview (Left) + Directives & Top Controls (Right) */}
              <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: '20px', alignItems: 'start' }}>
                {/* Left Column: Media Preview */}
                <div>
                <div className="modal-preview-box" style={{ minHeight: '260px', maxHeight: '340px' }}>
                  {fileDetail?.preview_url ? (
                    <img
                      src={fileDetail.preview_url}
                      alt={fileDetail.filename}
                      className="modal-preview-img"
                    />
                  ) : fileDetail?.thumbnail_url ? (
                    <img
                      src={fileDetail.thumbnail_url}
                      alt={fileDetail.filename}
                      className="modal-preview-img"
                    />
                  ) : (
                    <div style={{ color: 'var(--text-dim)', textAlign: 'center' }}>
                      <FileQuestion size={48} style={{ margin: '0 auto 8px' }} />
                      <p>Prévia não disponível</p>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fff', wordBreak: 'break-all' }}>
                    {fileDetail?.filename}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                    {formatFileSize(fileDetail?.file_size)} • {fileDetail?.width ? `${fileDetail.width} × ${fileDetail.height}` : ''} {fileDetail?.duration_seconds ? `• ${formatDuration(fileDetail.duration_seconds)}` : ''}
                  </div>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleRevealInFinder(fileDetail?.id)}
                    disabled={revealing || fileDetail?.status === 'missing'}
                    style={{ marginTop: '4px' }}
                  >
                    <ExternalLink size={14} />
                    <span>Localizar original no Finder</span>
                  </button>

                  {fileDetail?.icloud_status && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginTop: '6px', padding: '6px 10px', background: 'var(--bg-input)', borderRadius: '6px' }}>
                      <span style={{ fontSize: '0.75rem', color: fileDetail.icloud_status === 'dataless' ? '#38bdf8' : '#4ade80', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {fileDetail.icloud_status === 'dataless' ? '☁️ Apenas na Nuvem (0B no HD)' : '💾 Baixado no HD'}
                      </span>
                      {fileDetail.icloud_status === 'downloaded' ? (
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                          onClick={() => handleEvictFile(fileDetail.id)}
                          disabled={managingFileCloud}
                          title="Remover download local do arquivo para liberar espaço no HD"
                        >
                          <CloudOff size={12} />
                          <span>Remover Download</span>
                        </button>
                      ) : (
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                          onClick={() => handleDownloadFile(fileDetail.id)}
                          disabled={managingFileCloud}
                          title="Baixar arquivo temporariamente do iCloud"
                        >
                          <Cloud size={12} />
                          <span>Baixar</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Tab Content */}
              <div>
                {activeModalTab === 'editorial' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                    {/* Active Operation Progress Bar Banner */}
                    {assemblingBatch ? (
                      <OperationProgressBar
                        isActive={true}
                        title={`Montando ${selectedThemeIds.length} Vídeos em Lote no FFmpeg...`}
                        badge="FFmpeg 7.1 Multi-Cut"
                        steps={[
                          "Identificando timestamps dos trechos selecionados...",
                          "Processando cortes no FFmpeg sem reencodificação destrutiva...",
                          "Gerando arquivos de legendas sincronizadas (.SRT)...",
                          "Registrando materiais derivados no banco de dados do acervo..."
                        ]}
                        estimatedSeconds={10}
                      />
                    ) : assemblingCut ? (
                      <OperationProgressBar
                        isActive={true}
                        title="Montando Vídeo Editorial no FFmpeg..."
                        badge="FFmpeg & SRT"
                        steps={[
                          "Identificando segmentos e respiros de pontuação...",
                          "Concatenando trechos com precisão temporal de milissegundos...",
                          "Sincronizando e gerando arquivo de legendas .SRT...",
                          "Registrando corte derivado no catálogo do acervo..."
                        ]}
                        estimatedSeconds={6}
                      />
                    ) : loadingThemes ? (
                      <OperationProgressBar
                        isActive={true}
                        title="Curadoria Editorial com Gemini AI..."
                        badge="Manifesto DNZZ"
                        steps={[
                          "Lendo índice temporal e diretrizes do criador...",
                          "Aplicando diretrizes reflexivas do Manifesto DNZZ...",
                          "Identificando ganchos fortes e gerando opções de posts...",
                          "Finalizando calibração temática dos cortes..."
                        ]}
                        estimatedSeconds={12}
                      />
                    ) : loadingSpeechIndex ? (
                      <OperationProgressBar
                        isActive={true}
                        title="Whisper: Transcrevendo e Indexando Falas..."
                        badge="Índice Temporal"
                        steps={[
                          "Extraindo faixa de áudio da gravação...",
                          "Detectando palavras e pausas temporais naturais...",
                          "Mapeando sentenças no banco SQLite..."
                        ]}
                        estimatedSeconds={14}
                      />
                    ) : null}

                    {['.mp4', '.mov'].includes((fileDetail?.extension || '').toLowerCase()) ? (
                      /* VIDEO EDITORIAL WORKFLOW */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                        {/* Sub-tab Navigation: Temas vs Dev Mode */}
                        <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <button
                              className={`btn btn-sm ${activeEditorialSubTab === 'temas' ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => setActiveEditorialSubTab('temas')}
                              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                              <Film size={14} />
                              <span>🎯 Temas Editoriais & Montagem</span>
                              {thematicProposals?.themes && (
                                <span style={{ background: 'rgba(255, 255, 255, 0.2)', padding: '1px 6px', borderRadius: '10px', fontSize: '0.7rem' }}>
                                  {thematicProposals.themes.length}
                                </span>
                              )}
                            </button>

                            <button
                              className={`btn btn-sm ${activeEditorialSubTab === 'dev_auditoria' ? 'btn-primary' : 'btn-secondary'}`}
                              onClick={() => {
                                setActiveEditorialSubTab('dev_auditoria');
                                if (!speechIndex) fetchSpeechIndex(selectedFileId);
                              }}
                              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                            >
                              <Database size={14} />
                              <span>🔍 Modo Dev / Auditoria (Eficácia da IA)</span>
                              {speechIndex?.total_segments && (
                                <span style={{ background: 'rgba(99, 102, 241, 0.3)', color: '#c7d2fe', padding: '1px 6px', borderRadius: '10px', fontSize: '0.7rem' }}>
                                  {speechIndex.total_segments} sentenças
                                </span>
                              )}
                            </button>
                          </div>

                          <div style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                            Pipeline Multi-Etapas com Ground Truth Temporal
                          </div>
                        </div>

                        {/* SUB-TAB 1: TEMAS EDITORIAIS & MONTAGEM */}
                        {activeEditorialSubTab === 'temas' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                            {/* Creator's Direction & Prompt Panel */}
                            <div style={{
                              background: 'linear-gradient(180deg, rgba(30, 41, 59, 0.7), rgba(15, 23, 42, 0.8))',
                              border: '1px solid rgba(99, 102, 241, 0.3)',
                              borderRadius: '12px',
                              padding: '16px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '12px'
                            }}>
                              <div
                                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                                onClick={() => setShowDirectionPanel(!showDirectionPanel)}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <Sliders size={18} color="var(--accent)" />
                                  <span style={{ fontWeight: 600, color: '#fff', fontSize: '0.92rem' }}>
                                    Diretrizes Editoriais do Criador
                                  </span>
                                  <span style={{ fontSize: '0.72rem', background: 'rgba(99, 102, 241, 0.2)', color: '#a5b4fc', padding: '2px 8px', borderRadius: '12px', fontWeight: 600 }}>
                                    Controle da IA
                                  </span>
                                </div>
                                <button className="btn btn-secondary btn-sm" style={{ padding: '4px 8px', fontSize: '0.75rem' }}>
                                  {showDirectionPanel ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                  <span>{showDirectionPanel ? 'Ocultar' : 'Ajustar'}</span>
                                </button>
                              </div>

                              {showDirectionPanel && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.08)' }}>
                                  {/* ÂNGULO EDITORIAL */}
                                  <div>
                                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
                                      🎯 Ângulo Editorial & Enfoque Narrativo:
                                    </label>
                                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                      {[
                                        { id: 'reflexivo', label: 'Reflexivo & Essência', icon: '✦', desc: 'Voz poética, profunda e contemplativa do Manifesto DNZZ' },
                                        { id: 'provocativo', label: 'Provocativo & Ruptura', icon: '🔥', desc: 'Confronta crenças e quebra a zona de conforto imediatamente' },
                                        { id: 'storytelling', label: 'Storytelling & Processo', icon: '📖', desc: 'Narrativa pessoal envolvente com início, jornada e clímax' },
                                        { id: 'didatico', label: 'Didático & Prático', icon: '💡', desc: 'Clareza cristalina e síntese de aprendizado direto' },
                                        { id: 'disruptivo', label: 'Disruptivo / Inédito', icon: '🌪️', desc: 'Fuja de clichês habituais, ângulos alternativos e cortes rápidos' },
                                      ].map((focus) => (
                                        <button
                                          key={focus.id}
                                          type="button"
                                          onClick={() => setEditorialFocus(focus.id)}
                                          className={`btn btn-sm ${editorialFocus === focus.id ? 'btn-primary' : 'btn-secondary'}`}
                                          title={focus.desc}
                                          style={{
                                            padding: '5px 10px',
                                            fontSize: '0.76rem',
                                            fontWeight: editorialFocus === focus.id ? 700 : 500,
                                            borderRadius: '6px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '5px',
                                          }}
                                        >
                                          <span>{focus.icon}</span>
                                          <span>{focus.label}</span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>

                                  {/* NÍVEL DE CRIATIVIDADE / ANTI-VÍCIO */}
                                  <div style={{ background: 'rgba(0,0,0,0.25)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <Zap size={14} color="#f59e0b" />
                                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                                          Criatividade & Variabilidade (Anti-Vício da IA):
                                        </span>
                                      </div>
                                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: creativityLevel >= 0.8 ? '#34d399' : creativityLevel >= 0.5 ? '#60a5fa' : '#fbbf24', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: '10px' }}>
                                        {creativityLevel >= 0.8 ? '🚀 Inovador / Versão Inédita' : creativityLevel >= 0.5 ? '⚖️ Equilibrado' : '🛡️ Conservador'} ({(creativityLevel * 100).toFixed(0)}%)
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                      <input
                                        type="range"
                                        min="0.2"
                                        max="1.0"
                                        step="0.05"
                                        value={creativityLevel}
                                        onChange={(e) => setCreativityLevel(parseFloat(e.target.value))}
                                        style={{ flex: 1, accentColor: 'var(--accent)', cursor: 'pointer' }}
                                      />
                                      <div style={{ display: 'flex', gap: '6px' }}>
                                        <button
                                          type="button"
                                          className={`btn btn-sm ${creativityLevel === 0.3 ? 'btn-primary' : 'btn-secondary'}`}
                                          onClick={() => setCreativityLevel(0.3)}
                                          style={{ padding: '2px 8px', fontSize: '0.7rem' }}
                                          title="Fiel e contido à ordem cronológica literal"
                                        >
                                          0.3
                                        </button>
                                        <button
                                          type="button"
                                          className={`btn btn-sm ${creativityLevel === 0.65 ? 'btn-primary' : 'btn-secondary'}`}
                                          onClick={() => setCreativityLevel(0.65)}
                                          style={{ padding: '2px 8px', fontSize: '0.7rem' }}
                                          title="Padrão inteligente equilibrado"
                                        >
                                          0.65
                                        </button>
                                        <button
                                          type="button"
                                          className={`btn btn-sm ${creativityLevel === 0.85 ? 'btn-primary' : 'btn-secondary'}`}
                                          onClick={() => setCreativityLevel(0.85)}
                                          style={{ padding: '2px 8px', fontSize: '0.7rem', color: creativityLevel === 0.85 ? '#fff' : '#34d399' }}
                                          title="Explora conexões inéditas e evita repetições anteriores"
                                        >
                                          0.85 (Inédito)
                                        </button>
                                      </div>
                                    </div>
                                  </div>

                                  {/* INSTRUÇÃO LIVRE DO CRIADOR */}
                                  <div>
                                    <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                                      <span>✍️ Instrução Específica para Esta Versão:</span>
                                      <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>Tem prioridade absoluta</span>
                                    </label>
                                    <textarea
                                      value={customInstructions}
                                      onChange={(e) => setCustomInstructions(e.target.value)}
                                      placeholder="Ex: Não use o gancho do 'penhasco seguro'. Foque no segundo take sobre o medo de recomeçar e faça um corte de alto impacto com no máximo 45 segundos..."
                                      rows={2}
                                      style={{
                                        width: '100%',
                                        padding: '10px 12px',
                                        borderRadius: '8px',
                                        border: '1px solid var(--border)',
                                        background: 'var(--bg-main)',
                                        color: '#fff',
                                        fontSize: '0.82rem',
                                        lineHeight: 1.4,
                                        resize: 'vertical',
                                        fontFamily: 'inherit',
                                      }}
                                    />
                                  </div>
                                </div>
                              )}

                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap', gap: '8px' }}>
                                <div style={{ fontSize: '0.76rem', color: 'var(--text-dim)', flex: 1, minWidth: '220px' }}>
                                  Altere o ângulo ou a criatividade para que a IA explore novos trechos e evite repetições.
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => setShowResetModal(true)}
                                    title="Limpar histórico e análises locais deste vídeo para começar uma nova versão do zero"
                                    style={{
                                      borderColor: 'rgba(239, 68, 68, 0.4)',
                                      color: '#f87171',
                                      background: 'rgba(239, 68, 68, 0.08)',
                                      fontSize: '0.82rem',
                                      padding: '8px 12px',
                                      fontWeight: 600,
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                    }}
                                  >
                                    <RotateCcw size={14} />
                                    <span>Resetar do Zero</span>
                                  </button>

                                  <button
                                    className="btn btn-primary"
                                    onClick={handleFetchThematicProposals}
                                    disabled={loadingThemes || fileDetail?.status === 'missing'}
                                    style={{ background: 'linear-gradient(135deg, #6366f1, #a855f7)', padding: '8px 16px', fontWeight: 600 }}
                                  >
                                    {loadingThemes ? <RefreshCw size={15} className="spin" /> : <Sparkles size={15} />}
                                    <span>{loadingThemes ? 'Mapeando Temas no Gemini...' : thematicProposals ? '🔄 Gerar Nova Versão de Temas' : '✨ Analisar Vídeo & Propor Temas'}</span>
                                  </button>
                                </div>
                              </div>
                            </div>

                            {/* DELIVERABLE PANEL: Show when single video was assembled */}
                            {assembledResult && (
                              <div className="deliverable-panel">
                                <div className="deliverable-header">
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <CheckCircle size={20} color="var(--success)" />
                                    <div>
                                      <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.98rem' }}>
                                        Vídeo Montado com Precisão Cirúrgica!
                                      </div>
                                      <div style={{ color: 'var(--text-dim)', fontSize: '0.76rem' }}>
                                        {assembledResult.video_filename} • {assembledResult.duration_sec}s • {assembledResult.segment_count} trechos unidos com micro-fades de áudio
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => setAssembledResult(null)}
                                    style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                  >
                                    <X size={13} />
                                  </button>
                                </div>

                                <div className="deliverable-actions">
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => handleRevealCut(assembledResult.video_path)}
                                    style={{ background: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}
                                    title="Abrir o Finder do macOS iluminando o arquivo de vídeo exportado"
                                  >
                                    <Folder size={14} />
                                    <span>Localizar Pasta com o Arquivo Exportado</span>
                                  </button>

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => handleDownloadCutFile(assembledResult.video_filename)}
                                  >
                                    <Film size={14} />
                                    <span>Baixar Vídeo (.mp4)</span>
                                  </button>

                                  {assembledResult.srt_filename && (
                                    <button
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => handleDownloadCutFile(assembledResult.srt_filename)}
                                    >
                                      <FileText size={14} />
                                      <span>Baixar Legendas Sincronizadas (.srt)</span>
                                    </button>
                                  )}

                                  {assembledResult.caption_copy && (
                                    <button
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => {
                                        handleCopyCaption(assembledResult.caption_copy, 'assembled_res');
                                        addToast('Texto do post copiado!', 'success');
                                      }}
                                    >
                                      {copiedCaptionIndex === 'assembled_res' ? <Check size={14} color="var(--success)" /> : <Copy size={14} />}
                                      <span>{copiedCaptionIndex === 'assembled_res' ? 'Legenda Copiada!' : 'Copiar Texto para Post'}</span>
                                    </button>
                                  )}

                                  <button
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => {
                                      setCoverStudioInitialTitle(
                                        assembledResult.caption_copy?.split('\n')[0]?.replace(/^[#*"\s]+/, '').replace(/["\s]+$/, '') ||
                                        assembledResult.video_filename
                                      );
                                      setShowCoverStudioModal(true);
                                    }}
                                    style={{ background: 'rgba(168, 85, 247, 0.2)', borderColor: '#a855f7', color: '#d8b4fe' }}
                                  >
                                    <Sparkles size={14} color="#d8b4fe" />
                                    <span>Criar Capa 9:16</span>
                                  </button>

                                  {/* Direct Notion & Google Drive Sync Button */}
                                  {(() => {
                                    const effectiveMatId = assembledResult.material_id ||
                                      fileDetail?.derived_materials?.find(m => m.video_filename === assembledResult.video_filename)?.id ||
                                      fileDetail?.derived_materials?.[0]?.id;

                                    if (!effectiveMatId) return null;

                                    return (
                                      <>
                                        <button
                                          className="btn btn-primary btn-sm"
                                          onClick={() => handlePublishToNotion(effectiveMatId)}
                                          disabled={publishingNotionId === effectiveMatId}
                                          style={{
                                            background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                                            borderColor: '#0284c7',
                                            color: '#fff',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px',
                                            fontWeight: 600
                                          }}
                                          title="Copiar para a pasta do tema no Google Drive e criar página com copy no Notion"
                                        >
                                          {publishingNotionId === effectiveMatId ? (
                                            <RefreshCw size={13} className="spin" />
                                          ) : assembledResult.notion_url ? (
                                            <Check size={13} color="#6ee7b7" />
                                          ) : (
                                            <Send size={13} />
                                          )}
                                          <span>
                                            {publishingNotionId === effectiveMatId
                                              ? 'Sincronizando...'
                                              : assembledResult.notion_url
                                              ? 'Atualizar no Notion & Drive'
                                              : '🚀 Publicar no Notion & Drive'}
                                          </span>
                                        </button>

                                        {assembledResult.notion_url && (
                                          <a
                                            href={assembledResult.notion_url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="btn btn-secondary btn-sm"
                                            style={{
                                              padding: '4px 10px',
                                              fontSize: '0.74rem',
                                              textDecoration: 'none',
                                              color: '#38bdf8',
                                              borderColor: 'rgba(56, 189, 248, 0.4)',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: '5px'
                                            }}
                                            title="Abrir página deste conteúdo no Notion"
                                          >
                                            <ExternalLink size={12} />
                                            <span>Abrir no Notion</span>
                                          </a>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>
                            )}

                            {/* DELIVERABLE PANEL: Show when batch videos were assembled */}
                            {assembledBatchResults && assembledBatchResults.length > 0 && (
                              <div className="deliverable-panel" style={{ borderLeft: '3px solid #0284c7' }}>
                                <div className="deliverable-header">
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <CheckCircle size={20} color="#38bdf8" />
                                    <div>
                                      <div style={{ color: '#fff', fontWeight: 700, fontSize: '0.98rem' }}>
                                        🎉 {assembledBatchResults.length} Vídeos Independentes Montados com Sucesso!
                                      </div>
                                      <div style={{ color: 'var(--text-dim)', fontSize: '0.76rem' }}>
                                        Todos os vídeos e legendas (.srt) foram gerados e organizados na pasta do arquivo no Finder.
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <button
                                      className="btn btn-primary btn-sm"
                                      onClick={() => handleRevealCut(assembledBatchResults[0].video_path)}
                                      style={{ background: '#0284c7', fontSize: '0.78rem', padding: '5px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                                      title="Localizar pasta com os arquivos exportados no Finder"
                                    >
                                      <Folder size={14} />
                                      <span>Localizar Pasta dos Vídeos Exportados</span>
                                    </button>
                                    <button
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => setAssembledBatchResults(null)}
                                      style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                </div>

                                <div className="compact-scroll-box" style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px', maxHeight: '200px', paddingRight: '4px' }}>
                                  {assembledBatchResults.map((item, idx) => (
                                    <div
                                      key={item.video_filename || idx}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        background: 'rgba(255, 255, 255, 0.04)',
                                        border: '1px solid rgba(255, 255, 255, 0.08)',
                                        borderRadius: '8px',
                                        padding: '8px 12px',
                                        gap: '12px'
                                      }}
                                    >
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ fontWeight: 600, color: '#fff', fontSize: '0.84rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                          {item.theme_title || item.video_filename}
                                        </div>
                                        <div style={{ color: 'var(--text-dim)', fontSize: '0.72rem' }}>
                                          {item.video_filename} • {item.duration_sec}s • {item.segment_count} falas
                                        </div>
                                      </div>

                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                        <button
                                          className="btn btn-secondary btn-sm"
                                          onClick={() => handleDownloadCutFile(item.video_filename)}
                                          style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                                          title="Baixar MP4"
                                        >
                                          <Film size={12} />
                                          <span>Vídeo</span>
                                        </button>
                                        {item.srt_filename && (
                                          <button
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => handleDownloadCutFile(item.srt_filename)}
                                            style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                                            title="Baixar Legenda .SRT"
                                          >
                                            <FileText size={12} />
                                            <span>Legenda</span>
                                          </button>
                                        )}
                                        {item.caption_copy && (
                                          <button
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => {
                                              handleCopyCaption(item.caption_copy, `batch_${idx}`);
                                              addToast('Texto da legenda copiado!', 'success');
                                            }}
                                            style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                                            title="Copiar Legenda do Post"
                                          >
                                            {copiedCaptionIndex === `batch_${idx}` ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                                            <span>{copiedCaptionIndex === `batch_${idx}` ? 'Copiada!' : 'Copiar Post'}</span>
                                          </button>
                                        )}

                                        <button
                                          className="btn btn-secondary btn-sm"
                                          onClick={() => handleRevealCut(item.video_path)}
                                          style={{ padding: '3px 8px', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                                          title="Localizar pasta com este arquivo exportado no Finder"
                                        >
                                          <Folder size={12} />
                                          <span>Localizar</span>
                                        </button>

                                        <button
                                          className="btn btn-secondary btn-sm"
                                          onClick={() => {
                                            setCoverStudioInitialTitle(item.theme_title || item.video_filename);
                                            setShowCoverStudioModal(true);
                                          }}
                                          style={{ padding: '3px 8px', fontSize: '0.72rem', borderColor: 'rgba(168, 85, 247, 0.4)', color: '#d8b4fe' }}
                                          title="Criar Capa 9:16 para este vídeo"
                                        >
                                          <Sparkles size={11} color="#c084fc" />
                                          <span>Capa</span>
                                        </button>

                                        {(() => {
                                          const batchMatId = item.material_id ||
                                            fileDetail?.derived_materials?.find(m => m.video_filename === item.video_filename)?.id;
                                          if (!batchMatId) return null;

                                          return (
                                            <button
                                              className="btn btn-primary btn-sm"
                                              onClick={() => handlePublishToNotion(batchMatId)}
                                              disabled={publishingNotionId === batchMatId}
                                              style={{ padding: '3px 8px', fontSize: '0.72rem', background: '#0284c7', borderColor: '#0284c7' }}
                                              title="Enviar para o Notion com copy e sincronizar no Google Drive"
                                            >
                                              {publishingNotionId === batchMatId ? <RefreshCw size={11} className="spin" /> : <Send size={11} />}
                                              <span>{item.notion_url ? 'Notion ✓' : 'Notion & Drive'}</span>
                                            </button>
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Empty State when themes not generated yet */}
                            {!thematicProposals && (
                              <div style={{ padding: '36px 20px', textAlign: 'center', background: 'var(--bg-input)', borderRadius: '12px', border: '1px dashed var(--border)' }}>
                                <Sparkles size={36} color="var(--accent)" style={{ margin: '0 auto 12px' }} />
                                <h4 style={{ color: '#fff', fontSize: '1rem', fontWeight: 600, marginBottom: '6px' }}>
                                  Pronto para Analisar e Dividir em Temas
                                </h4>
                                <p style={{ color: 'var(--text-dim)', fontSize: '0.85rem', maxWidth: '440px', margin: '0 auto 16px' }}>
                                  A IA ouve o áudio do início ao fim com precisão temporal. Ela sugere temas coerentes com Começo, Meio e Fim, agrupando partes mesmo distantes no vídeo.
                                </p>
                                <button
                                  className="btn btn-primary"
                                  onClick={handleFetchThematicProposals}
                                  disabled={loadingThemes}
                                  style={{ background: 'linear-gradient(135deg, #6366f1, #a855f7)', padding: '9px 20px', fontWeight: 600 }}
                                >
                                  {loadingThemes ? <RefreshCw size={16} className="spin" /> : <Sparkles size={16} />}
                                  <span>{loadingThemes ? 'Processando áudio...' : '✨ Analisar Vídeo & Gerar Temas'}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* SUB-TAB 2: MODO DEV / AUDITORIA */}
                        {activeEditorialSubTab === 'dev_auditoria' && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.2)', padding: '12px 16px', borderRadius: '8px' }}>
                              <div>
                                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#fff' }}>
                                  Ground Truth Temporal: Sentenças Indexadas no SQLite WAL
                                </div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  Audite aqui se a IA está alucinando ou cortando no ponto exato das frases e pausas.
                                </div>
                              </div>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => fetchSpeechIndex(selectedFileId, true)}
                                disabled={loadingSpeechIndex}
                              >
                                <RefreshCw size={13} className={loadingSpeechIndex ? 'spin' : ''} />
                                <span>{loadingSpeechIndex ? 'Reindexando...' : 'Forçar Reindexação'}</span>
                              </button>
                            </div>

                            {speechIndex?.segments && speechIndex.segments.length > 0 ? (
                              <div className="dev-table-container">
                                <table className="dev-table">
                                  <thead>
                                    <tr>
                                      <th className="col-idx">#</th>
                                      <th className="col-time">Timecode</th>
                                      <th className="col-dur">Duração</th>
                                      <th className="col-pause">Pausa Após</th>
                                      <th className="col-text">Fala Transcrita (Ground Truth)</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {speechIndex.segments.map((seg) => (
                                      <tr key={seg.segment_index}>
                                        <td className="col-idx">#{seg.segment_index}</td>
                                        <td className="col-time">{seg.start_time} - {seg.end_time}</td>
                                        <td className="col-dur">{(seg.end_sec - seg.start_sec).toFixed(1)}s</td>
                                        <td className="col-pause">
                                          {seg.pause_after_sec ? (
                                            <span style={{ color: seg.pause_after_sec > 1.0 ? '#4ade80' : '#f59e0b' }}>
                                              {seg.pause_after_sec.toFixed(1)}s {seg.pause_after_sec > 1.0 ? '⏸️' : ''}
                                            </span>
                                          ) : (
                                            <span style={{ color: 'var(--text-dim)' }}>0.0s</span>
                                          )}
                                        </td>
                                        <td className="col-text">"{seg.text}"</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div style={{ padding: '30px', textAlign: 'center', color: 'var(--text-dim)' }}>
                                {loadingSpeechIndex ? 'Lendo índice temporal...' : 'Nenhum índice de fala encontrado. Clique em Forçar Reindexação.'}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      /* PHOTO STUDIO WORKFLOW (ESTÚDIO DE FOTOS: CORTES 9:16 + LEGENDAS DNZZ) */
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        {generatingPhotoClip && (
                          <OperationProgressBar
                            isActive={true}
                            title="Criando Clipe Dinâmico 9:16 & Legendas DNZZ..."
                            badge="FFmpeg & Gemini"
                            steps={[
                              "Calculando enquadramentos 9:16 (Plano Geral, Detalhe 1.6x e Médio)...",
                              "Animando sequência de cortes verticais no FFmpeg...",
                              "Gerando análise estética e legendas pelo Manifesto DNZZ...",
                              "Registrando material derivado no catálogo do acervo..."
                            ]}
                            estimatedSeconds={8}
                          />
                        )}

                        <div style={{
                          background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.8), rgba(15, 23, 42, 0.9))',
                          border: '1px solid rgba(168, 85, 247, 0.35)',
                          borderRadius: '12px',
                          padding: '20px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '14px',
                          boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <Film size={22} color="#c084fc" />
                            <div>
                              <h4 style={{ color: '#fff', fontSize: '1.05rem', fontWeight: 700 }}>
                                Estúdio de Foto: Reels 9:16 com Cortes Cinematográficos & Legendas DNZZ
                              </h4>
                              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                                Montagem vertical 1080x1920 (9:16) com 3 cortes de planos encadeados (Plano Geral, Detalhe 1.6x e Médio Dinâmico) sem tremedeiras, e geração automática de 3 opções de legendas autorais sob as diretrizes do Manifesto DNZZ.
                              </p>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap' }}>
                            <button
                              className="btn btn-primary"
                              onClick={handleGeneratePhotoClip}
                              disabled={generatingPhotoClip}
                              style={{ background: 'linear-gradient(135deg, #a855f7, #6366f1)', padding: '10px 20px', fontWeight: 600 }}
                            >
                              {generatingPhotoClip ? <RefreshCw size={16} className="spin" /> : <Film size={16} />}
                              <span>{generatingPhotoClip ? 'Processando...' : '🎬 Criar Clipe com Cortes & Legendas DNZZ'}</span>
                            </button>

                            <button
                              className="btn btn-secondary"
                              onClick={handleGeneratePhotoOnly}
                              disabled={generatingPhotoClip}
                              style={{
                                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22), rgba(5, 150, 105, 0.3))',
                                border: '1px solid rgba(52, 211, 153, 0.5)',
                                color: '#a7f3d0',
                                padding: '10px 18px',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '7px'
                              }}
                              title="Usa a foto exatamente como está (sem gerar arquivo de vídeo) e cria as 3 opções de legendas DNZZ"
                            >
                              {generatingPhotoClip ? <RefreshCw size={16} className="spin" /> : <ImageIcon size={16} />}
                              <span>📸 Somente Foto (Sem Vídeo) + Legendas DNZZ</span>
                            </button>
                          </div>
                        </div>

                        {/* Photo Deliverable Result */}
                        {photoClipResult && (() => {
                          const isPhotoOnly = photoClipResult.mode === 'photo_only' || !photoClipResult.video_path;
                          return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div className="deliverable-panel" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                              <div className="deliverable-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <CheckCircle size={22} color="var(--success)" />
                                  <div>
                                    <div style={{ color: '#fff', fontWeight: 700, fontSize: '1rem' }}>
                                      {isPhotoOnly
                                        ? 'Foto Preparada com Sucesso! (Somente Foto — Sem Vídeo)'
                                        : 'Clipe Montado com Sucesso! (3 Cortes de Planos 9:16)'}
                                    </div>
                                    <div style={{ color: 'var(--text-dim)', fontSize: '0.78rem' }}>
                                      {isPhotoOnly
                                        ? `${fileDetail?.filename || 'Foto original'} • Imagem preservada • 3 opções de legendas DNZZ`
                                        : `${photoClipResult.video_filename} • ${photoClipResult.duration_sec}s • 1080x1920 vertical`}
                                    </div>
                                  </div>
                                </div>

                                <div className="deliverable-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => handlePublishPhotoToNotion(selectedPhotoCaptionIndex)}
                                    disabled={publishingNotionId !== null}
                                    style={{
                                      background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      boxShadow: '0 2px 10px rgba(168, 85, 247, 0.4)',
                                      fontWeight: 600
                                    }}
                                    title={isPhotoOnly
                                      ? 'Salvar no Notion e Google Drive somente a foto e a legenda selecionada'
                                      : 'Salvar no Notion e Google Drive: texto da legenda selecionada, foto formatada para feed do Instagram e vídeo Reels 9:16 separados'}
                                  >
                                    {publishingNotionId?.startsWith('photo_clip') ? (
                                      <RefreshCw size={14} className="spin" />
                                    ) : (
                                      <Send size={14} />
                                    )}
                                    <span>
                                      {publishingNotionId?.startsWith('photo_clip')
                                        ? 'Publicando no Notion...'
                                        : photoClipResult.notion_page_id
                                        ? 'Atualizar Notion'
                                        : isPhotoOnly
                                        ? '🚀 Salvar no Notion (Somente Foto)'
                                        : '🚀 Salvar no Notion (Foto + Vídeo)'}
                                    </span>
                                  </button>

                                  {photoClipResult.notion_url && (
                                    <a
                                      href={photoClipResult.notion_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn btn-secondary btn-sm"
                                      style={{
                                        borderColor: '#a855f7',
                                        color: '#c084fc',
                                        background: 'rgba(168, 85, 247, 0.1)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        textDecoration: 'none',
                                        fontWeight: 600
                                      }}
                                      title="Abrir página criada no Notion"
                                    >
                                      <ExternalLink size={14} />
                                      <span>Abrir no Notion</span>
                                    </a>
                                  )}

                                  {!isPhotoOnly && photoClipResult.video_path && (
                                    <button
                                      className="btn btn-primary btn-sm"
                                      onClick={() => handleRevealCut(photoClipResult.video_path)}
                                      style={{ background: '#059669', display: 'flex', alignItems: 'center', gap: '6px' }}
                                      title="Abrir o Finder do macOS iluminando o clipe exportado"
                                    >
                                      <Folder size={14} />
                                      <span>Localizar Pasta com o Arquivo Exportado</span>
                                    </button>
                                  )}

                                  {!isPhotoOnly && photoClipResult.video_filename && (
                                    <button
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => handleDownloadCutFile(photoClipResult.video_filename)}
                                    >
                                      <Film size={14} />
                                      <span>Baixar Clipe (.mp4)</span>
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Notion & Drive Success Banner */}
                              {photoClipResult.notion_url && (
                                <div style={{
                                  background: 'linear-gradient(135deg, rgba(88, 28, 135, 0.55), rgba(30, 41, 59, 0.95))',
                                  border: '1px solid #c084fc',
                                  borderRadius: '10px',
                                  padding: '12px 16px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  flexWrap: 'wrap',
                                  gap: '12px',
                                  boxShadow: '0 4px 18px rgba(168, 85, 247, 0.3)'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                    <CheckCircle size={22} color="#4ade80" />
                                    <div>
                                      <div style={{ color: '#fff', fontSize: '0.92rem', fontWeight: 700 }}>
                                        Publicado com Sucesso no Notion & Google Drive!
                                      </div>
                                      <div style={{ color: '#cbd5e1', fontSize: '0.78rem' }}>
                                        {isPhotoOnly
                                          ? <>Status: <strong>Programado</strong> • Somente Foto (1080px) + Legenda salvos</>
                                          : <>Status: <strong>Programado</strong> • Foto para Feed (1080px) e Vídeo Reels salvos separadamente</>}
                                      </div>
                                    </div>
                                  </div>
                                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                    <a
                                      href={photoClipResult.notion_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="btn btn-primary btn-sm"
                                      style={{
                                        background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        textDecoration: 'none',
                                        padding: '7px 14px',
                                        fontWeight: 700,
                                        fontSize: '0.82rem'
                                      }}
                                    >
                                      <ExternalLink size={14} />
                                      <span>Abrir Página no Notion ↗</span>
                                    </a>
                                    {photoClipResult.gdrive_web_url && (
                                      <a
                                        href={photoClipResult.gdrive_web_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="btn btn-secondary btn-sm"
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: '6px',
                                          textDecoration: 'none',
                                          padding: '7px 12px',
                                          fontSize: '0.82rem'
                                        }}
                                      >
                                        <Folder size={14} />
                                        <span>Pasta no Drive ↗</span>
                                      </a>
                                    )}
                                  </div>
                                </div>
                              )}

                              {/* Side-by-side: Preview + Editorial Analysis on the left, Caption Options on the right */}
                              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 340px) minmax(0, 1fr)', gap: '16px', alignItems: 'start' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                  {/* Preview Player: Photo Only OR Video Clip */}
                                  <div style={{ display: 'flex', justifyContent: 'center', background: '#090d16', borderRadius: '10px', padding: '14px', border: '1px solid rgba(255,255,255,0.08)' }}>
                                    {isPhotoOnly ? (
                                      <img
                                        src={photoClipResult.image_preview_url || `${API_BASE}/files/${selectedFileId}/preview`}
                                        alt={photoClipResult.titulo_editorial || 'Foto selecionada'}
                                        style={{ maxHeight: '420px', maxWidth: '100%', borderRadius: '8px', objectFit: 'contain', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}
                                      />
                                    ) : (
                                      <video
                                        src={`${API_BASE}/cuts/download?filename=${encodeURIComponent(photoClipResult.video_filename)}`}
                                        controls
                                        autoPlay
                                        loop
                                        muted
                                        playsInline
                                        style={{ maxHeight: '420px', maxWidth: '100%', borderRadius: '8px', aspectRatio: '9/16', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }}
                                      />
                                    )}
                                  </div>

                                  {/* Editorial Analysis / Description */}
                                  {(photoClipResult.titulo_editorial || photoClipResult.analise_estetica || photoClipResult.resumo_conteudo) && (
                                    <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.07)', borderRadius: '8px', padding: '10px 12px' }}>
                                      {photoClipResult.titulo_editorial && (
                                        <div style={{ color: '#c084fc', fontWeight: 600, fontSize: '0.88rem', marginBottom: '4px' }}>
                                          ✦ {photoClipResult.titulo_editorial}
                                        </div>
                                      )}
                                      <div className="compact-scroll-box" style={{ color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: '1.4', maxHeight: '90px', paddingRight: '4px' }}>
                                        {photoClipResult.analise_estetica || photoClipResult.resumo_conteudo}
                                      </div>
                                    </div>
                                  )}
                                </div>

                                {/* Caption Options from DNZZ Manifesto */}
                                {photoClipResult.opcoes_legendas && photoClipResult.opcoes_legendas.length > 0 && (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <Sparkles size={16} color="#c084fc" />
                                        <h4 style={{ color: '#fff', fontSize: '0.94rem', fontWeight: 700, margin: 0 }}>
                                          Opções de Legenda para Redes Sociais (Manifesto DNZZ)
                                        </h4>
                                      </div>
                                      <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                                        {photoClipResult.opcoes_legendas.length} abordagens editoriais
                                      </span>
                                    </div>

                                    <div className="compact-scroll-box" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '540px', paddingRight: '6px' }}>
                                  {photoClipResult.opcoes_legendas.map((opc, idx) => {
                                    const fullCaption = `${opc.gancho ? opc.gancho + '\n\n' : ''}${opc.texto}${opc.hashtags?.length ? '\n\n' + opc.hashtags.map(h => h.startsWith('#') ? h : `#${h}`).join(' ') : ''}`;
                                    const isCopied = copiedCaptionIndex === `photo_caption_${idx}`;
                                    const isSelected = selectedPhotoCaptionIndex === idx;
                                    const isPublishingThis = publishingNotionId === `photo_clip_${idx}`;
                                    const isPublishedThis = photoClipResult.published_caption_index === idx;

                                    return (
                                      <div
                                        key={idx}
                                        onClick={() => setSelectedPhotoCaptionIndex(idx)}
                                        style={{
                                          background: isSelected ? 'rgba(88, 28, 135, 0.35)' : 'rgba(30, 41, 59, 0.65)',
                                          border: isSelected ? '2px solid #a855f7' : '1px solid rgba(168, 85, 247, 0.28)',
                                          borderRadius: '8px',
                                          padding: '12px',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '8px',
                                          boxShadow: isSelected ? '0 4px 16px rgba(168, 85, 247, 0.25)' : '0 2px 10px rgba(0,0,0,0.2)',
                                          cursor: 'pointer',
                                          transition: 'all 0.2s ease'
                                        }}
                                      >
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <span style={{
                                              background: isSelected ? 'rgba(168, 85, 247, 0.35)' : 'rgba(168, 85, 247, 0.2)',
                                              color: isSelected ? '#f5d0fe' : '#c084fc',
                                              fontSize: '0.72rem',
                                              fontWeight: 700,
                                              padding: '2px 7px',
                                              borderRadius: '4px',
                                              textTransform: 'uppercase',
                                              letterSpacing: '0.5px'
                                            }}>
                                              {opc.estilo || `Opção ${idx + 1}`}
                                            </span>
                                            {opc.tom && (
                                              <span style={{ fontSize: '0.75rem', color: 'var(--text-dim)' }}>
                                                • Tom: {opc.tom}
                                              </span>
                                            )}
                                            {isSelected && (
                                              <span style={{
                                                fontSize: '0.72rem',
                                                color: '#c084fc',
                                                fontWeight: 600,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '3px'
                                              }}>
                                                <Check size={13} color="#c084fc" />
                                                Selecionada para Publicar
                                              </span>
                                            )}
                                          </div>

                                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <button
                                              className="btn btn-primary btn-sm"
                                              style={{
                                                padding: '3px 10px',
                                                fontSize: '0.72rem',
                                                background: isPublishedThis ? '#059669' : 'linear-gradient(135deg, #a855f7, #6366f1)',
                                                border: 'none',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '5px'
                                              }}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedPhotoCaptionIndex(idx);
                                                handlePublishPhotoToNotion(idx);
                                              }}
                                              disabled={publishingNotionId !== null}
                                              title="Salvar esta legenda selecionada, a foto para feed e o clipe Reels 9:16 no Notion e Drive"
                                            >
                                              {isPublishingThis ? (
                                                <RefreshCw size={12} className="spin" />
                                              ) : (
                                                <Send size={12} />
                                              )}
                                              <span>
                                                {isPublishingThis
                                                  ? 'Salvando...'
                                                  : isPublishedThis
                                                  ? 'Salvo no Notion ✓'
                                                  : '🚀 Salvar no Notion'}
                                              </span>
                                            </button>

                                              <button
                                                className="btn btn-secondary btn-sm"
                                                style={{
                                                  padding: '3px 8px',
                                                  fontSize: '0.72rem',
                                                  background: 'rgba(232, 121, 249, 0.12)',
                                                  borderColor: 'rgba(232, 121, 249, 0.35)',
                                                  color: '#f5d0fe',
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: '4px'
                                                }}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  openStyleMemoryWithPrefill('descricao', fullCaption, `Foto: ${photoClipResult.titulo_editorial || ''}`);
                                                }}
                                                title="Corrigir esta legenda e ensinar seu estilo para futuras descrições"
                                              >
                                                <Brain size={12} color="#e879f9" />
                                                <span>Ensinar IA</span>
                                              </button>

                                              <button
                                                className="btn btn-secondary btn-sm"
                                                style={{
                                                  padding: '3px 8px',
                                                  fontSize: '0.72rem',
                                                  background: isCopied ? '#059669' : 'rgba(255,255,255,0.06)',
                                                  borderColor: isCopied ? '#059669' : 'rgba(255,255,255,0.12)'
                                                }}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  handleCopyCaption(fullCaption, `photo_caption_${idx}`);
                                                }}
                                              >
                                                {isCopied ? <Check size={12} color="#fff" /> : <Copy size={12} />}
                                                <span style={{ color: isCopied ? '#fff' : 'inherit' }}>
                                                  {isCopied ? 'Legenda Copiada!' : 'Copiar Legenda'}
                                                </span>
                                              </button>
                                          </div>
                                        </div>

                                        {opc.gancho && (
                                          <div style={{ color: '#f8fafc', fontSize: '0.84rem', fontWeight: 600, borderLeft: '3px solid #a855f7', paddingLeft: '8px' }}>
                                            "{opc.gancho}"
                                          </div>
                                        )}

                                        <div className="compact-scroll-box" style={{
                                          color: '#cbd5e1',
                                          fontSize: '0.8rem',
                                          lineHeight: '1.45',
                                          whiteSpace: 'pre-wrap',
                                          background: 'rgba(0,0,0,0.25)',
                                          padding: '8px 10px',
                                          borderRadius: '6px',
                                          maxHeight: '160px',
                                          paddingRight: '4px'
                                        }}>
                                          {opc.texto}
                                        </div>

                                        {opc.hashtags && opc.hashtags.length > 0 && (
                                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                            {opc.hashtags.map((tag, tIdx) => (
                                              <span
                                                key={tIdx}
                                                style={{
                                                  fontSize: '0.7rem',
                                                  color: '#a855f7',
                                                  background: 'rgba(168, 85, 247, 0.1)',
                                                  padding: '1px 5px',
                                                  borderRadius: '4px'
                                                }}
                                              >
                                                {tag.startsWith('#') ? tag : `#${tag}`}
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ); })()}
                      </div>
                    )}
                  </div>
                ) : activeModalTab === 'lineage' ? (
                  /* Lineage Tab: Materiais Derivados */
                  <div className="lineage-container" style={{ display: 'flex', flexDirection: 'column', gap: '16px', overflowY: 'auto', maxHeight: '72vh', paddingRight: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
                      <div>
                        <h4 style={{ margin: 0, fontSize: '0.98rem', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Scissors size={16} color="#34d399" />
                          <span>Materiais Derivados Deste Arquivo Bruto</span>
                        </h4>
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-dim)' }}>
                          Histórico de cortes, vídeos montados e clipes gerados no acervo
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            const firstMat = fileDetail?.derived_materials?.[0]?.video_path;
                            handleRevealCut(firstMat || '');
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            borderColor: '#38bdf8',
                            color: '#38bdf8',
                            background: 'rgba(56, 189, 248, 0.12)',
                            padding: '4px 10px',
                            fontSize: '0.76rem'
                          }}
                          title="Localizar pasta com os arquivos exportados no Finder do macOS"
                        >
                          <Folder size={13} color="#38bdf8" />
                          <span>Localizar Pasta de Exportações</span>
                        </button>

                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            const fallback = fileDetail?.topics?.[0] || fileDetail?.filename?.replace(/\.[^/.]+$/, '') || '';
                            setCoverStudioInitialTitle(fallback);
                            setShowCoverStudioModal(true);
                          }}
                          style={{ borderColor: 'rgba(168, 85, 247, 0.4)', color: '#d8b4fe' }}
                        >
                          <Sparkles size={12} color="#c084fc" />
                          <span>Criar Capa 9:16</span>
                        </button>
                      </div>
                    </div>

                    {!fileDetail?.derived_materials || fileDetail.derived_materials.length === 0 ? (
                      <div style={{ padding: '40px 20px', textAlign: 'center', background: 'rgba(255, 255, 255, 0.02)', borderRadius: '12px', border: '1px dashed rgba(255, 255, 255, 0.1)' }}>
                        <Sparkles size={36} color="var(--accent)" style={{ margin: '0 auto 12px', opacity: 0.8 }} />
                        <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#fff', marginBottom: '6px' }}>
                          Material Bruto Inédito
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', maxWidth: '420px', margin: '0 auto 16px', lineHeight: 1.5 }}>
                          Nenhum corte ou material derivado foi gerado a partir deste arquivo ainda. Você pode usar a aba <strong>Inteligência Editorial</strong> para estruturar cortes com legendas automáticas ou o <strong>Estúdio de Capa</strong> para desenhar a arte 9:16.
                        </div>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => setActiveModalTab('editorial')}
                        >
                          <Sparkles size={13} />
                          <span>Explorar Temas na Inteligência Editorial</span>
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        {fileDetail.derived_materials.map((mat) => (
                          <div
                            key={mat.id}
                            style={{
                              background: 'rgba(255, 255, 255, 0.03)',
                              border: '1px solid rgba(255, 255, 255, 0.08)',
                              borderRadius: '10px',
                              padding: '14px 16px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '10px'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                                  <span
                                    style={{
                                      background: 'rgba(16, 185, 129, 0.2)',
                                      color: '#6ee7b7',
                                      border: '1px solid rgba(16, 185, 129, 0.4)',
                                      padding: '2px 6px',
                                      borderRadius: '4px',
                                      fontSize: '0.68rem',
                                      fontWeight: 700,
                                      textTransform: 'uppercase'
                                    }}
                                  >
                                    {mat.material_type === 'corte_video' ? '🎬 Corte Vídeo' : mat.material_type === 'clipe_foto' ? '🖼️ Clipe Foto' : '📦 Derivado'}
                                  </span>
                                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#fff' }}>
                                    {mat.title}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.74rem', color: 'var(--text-dim)', wordBreak: 'break-all' }}>
                                  {mat.video_filename} {mat.created_at ? `• Criado em ${mat.created_at}` : ''}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <a
                                  href={`${API_BASE}/cuts/download?filename=${encodeURIComponent(mat.video_filename || '')}`}
                                  download={mat.video_filename}
                                  className="btn btn-secondary btn-sm"
                                  style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                                  title="Baixar vídeo gerado em MP4"
                                >
                                  <Download size={12} />
                                  <span>Vídeo</span>
                                </a>

                                {mat.has_srt && (
                                  <a
                                    href={`${API_BASE}/cuts/download?filename=${encodeURIComponent(mat.video_filename?.replace(/\.mp4$/i, '.srt') || '')}`}
                                    download={`${mat.video_filename?.replace(/\.mp4$/i, '')}.srt`}
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: '4px 8px', fontSize: '0.74rem' }}
                                    title="Baixar legenda sincronizada em .SRT"
                                  >
                                    <Download size={12} />
                                    <span>SRT</span>
                                  </a>
                                )}

                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleRevealCut(mat.video_path)}
                                  style={{ padding: '4px 8px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '4px' }}
                                  title="Localizar pasta com este arquivo exportado no Finder"
                                >
                                  <Folder size={12} />
                                  <span>Localizar Pasta</span>
                                </button>

                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => {
                                    setCoverStudioInitialTitle(mat.title || mat.video_filename);
                                    setCoverStudioContext({
                                      title: mat.title,
                                      caption_copy: mat.caption_copy
                                    });
                                    setShowCoverStudioModal(true);
                                  }}
                                  style={{ padding: '4px 8px', fontSize: '0.74rem', borderColor: 'rgba(168, 85, 247, 0.4)', color: '#d8b4fe' }}
                                  title="Criar Capa 9:16 para este corte"
                                >
                                  <Sparkles size={11} color="#c084fc" />
                                  <span>Capa 9:16</span>
                                </button>

                                <button
                                  className="btn btn-primary btn-sm"
                                  onClick={() => handlePublishToNotion(mat.id)}
                                  disabled={publishingNotionId === mat.id}
                                  style={{
                                    padding: '4px 10px',
                                    fontSize: '0.74rem',
                                    fontWeight: 600,
                                    background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                                    boxShadow: '0 2px 8px rgba(2, 132, 199, 0.35)',
                                    border: 'none',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '5px'
                                  }}
                                  title="Enviar para o Notion com copy e sincronizar no Google Drive"
                                >
                                  {publishingNotionId === mat.id ? (
                                    <RefreshCw size={12} className="spin" color="#fff" />
                                  ) : mat.notion_page_id ? (
                                    <Check size={12} color="#6ee7b7" />
                                  ) : (
                                    <Send size={12} color="#fff" />
                                  )}
                                  <span>{publishingNotionId === mat.id ? 'Publicando...' : mat.notion_page_id ? 'Atualizar Notion' : '🚀 Notion & Drive'}</span>
                                </button>

                                {mat.notion_url && (
                                  <a
                                    href={mat.notion_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: '4px 8px', fontSize: '0.74rem', textDecoration: 'none', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.4)' }}
                                    title="Abrir página deste conteúdo no Notion"
                                  >
                                    <ExternalLink size={12} />
                                    <span>Ver no Notion</span>
                                  </a>
                                )}
                              </div>
                            </div>

                            {mat.caption_copy && (
                              <div style={{ background: 'rgba(0, 0, 0, 0.3)', borderLeft: '3px solid #10b981', padding: '8px 12px', borderRadius: '0 6px 6px 0' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#6ee7b7' }}>📝 Texto para o Post:</span>
                                  <button
                                    className="btn btn-secondary btn-sm"
                                    style={{ padding: '2px 6px', fontSize: '0.68rem', border: 'none', background: 'transparent' }}
                                    onClick={() => {
                                      handleCopyCaption(mat.caption_copy, `mat_${mat.id}`);
                                      addToast('Texto do post copiado!', 'success');
                                    }}
                                  >
                                    {copiedCaptionIndex === `mat_${mat.id}` ? <Check size={11} color="var(--success)" /> : <Copy size={11} />}
                                    <span>{copiedCaptionIndex === `mat_${mat.id}` ? 'Copiado!' : 'Copiar'}</span>
                                  </button>
                                </div>
                                <div style={{ fontSize: '0.78rem', color: '#e2e8f0', whiteSpace: 'pre-wrap', maxHeight: '70px', overflowY: 'auto', lineHeight: 1.4 }}>
                                  {mat.caption_copy}
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  /* Metadata Tab */
                  <div className="modal-details">
                    <div className="detail-row">
                      <span className="detail-label">Nome do Arquivo</span>
                      <span className="detail-val" style={{ fontWeight: 600 }}>{fileDetail?.filename}</span>
                    </div>

                    <div className="detail-row">
                      <span className="detail-label">Caminho Físico no iMac</span>
                      <span className="detail-val mono">{fileDetail?.file_path}</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div className="detail-row">
                        <span className="detail-label">Formato / Tipo</span>
                        <span className="detail-val">{fileDetail?.mime_type} ({fileDetail?.extension})</span>
                      </div>
                      <div className="detail-row">
                        <span className="detail-label">Tamanho</span>
                        <span className="detail-val">{formatFileSize(fileDetail?.file_size)}</span>
                      </div>
                    </div>

                    <div className="detail-row">
                      <span className="detail-label">Hash SHA-256</span>
                      <span className="detail-val mono" style={{ fontSize: '0.72rem' }}>{fileDetail?.file_hash}</span>
                    </div>

                    <div className="detail-row">
                      <span className="detail-label">Situação no Catálogo</span>
                      <div>
                        {fileDetail?.status === 'available' && (
                          <span style={{ color: 'var(--success)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <CheckCircle size={15} /> Disponível no disco
                          </span>
                        )}
                        {fileDetail?.status === 'missing' && (
                          <span style={{ color: 'var(--danger)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <AlertCircle size={15} /> Arquivo Ausente no Disco
                          </span>
                        )}
                      </div>
                    </div>

                    {fileDetail?.duplicates && fileDetail.duplicates.length > 0 && (
                      <div className="detail-row" style={{ background: 'rgba(245, 158, 11, 0.08)', padding: '10px 14px', borderRadius: '6px', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
                        <span className="detail-label" style={{ color: 'var(--warning)' }}>
                          Cópias Exatas Encontradas ({fileDetail.duplicates.length})
                        </span>
                        <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {fileDetail.duplicates.map((dup) => (
                            <div key={dup.id} className="mono" style={{ fontSize: '0.75rem', color: '#fff' }}>
                              {dup.file_path}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* FULL-WIDTH EDITORIAL SECTION: Spans 100% underneath the thumbnail occupying the whole modal width */}
            {activeModalTab === 'editorial' && activeEditorialSubTab === 'temas' && thematicProposals && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', marginTop: '4px' }}>
                {/* Global Video Summary - EXPANDIDO */}
                <div style={{ background: 'var(--bg-input)', border: '1px solid var(--border)', borderRadius: '8px', padding: '14px 18px' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)', marginBottom: '6px', letterSpacing: '0.5px' }}>
                    Resumo Geral Gravado pelo Criador:
                  </div>
                  <div className="compact-scroll-box" style={{ fontSize: '0.86rem', color: '#e2e8f0', lineHeight: 1.6, maxHeight: '160px', overflowY: 'auto', paddingRight: '6px', wordBreak: 'break-word' }}>
                    {thematicProposals.summary}
                  </div>
                </div>

                {/* Dynamic Assembly & Grouping Command Bar with Cut Breathing Adjustment */}
                <div style={{
                  background: 'linear-gradient(135deg, #18193a, #111827)',
                  border: '1px solid rgba(99, 102, 241, 0.4)',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  {/* Row 1: Selection status & subtitle checkbox */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#fff' }}>
                      {selectedThemeIds.length === 0
                        ? 'Nenhum tema selecionado'
                        : selectedThemeIds.length === 1
                        ? '1 tema selecionado para corte'
                        : `${selectedThemeIds.length} temas selecionados para agrupar em 1 vídeo`}
                    </span>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={includeSubtitles}
                        onChange={(e) => setIncludeSubtitles(e.target.checked)}
                        className="theme-checkbox"
                      />
                      <span>Gerar legendas sincronizadas (.srt)</span>
                    </label>
                  </div>

                  {/* Row 2: Ajuste de Corte / Respiro da Vírgula (Cadência) */}
                  <div style={{
                    background: 'rgba(0, 0, 0, 0.3)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderRadius: '6px',
                    padding: '8px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Sliders size={13} color="var(--accent)" />
                        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#c7d2fe' }}>
                          Ajuste de Corte (Respiro da Vírgula / Cadência):
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)' }}>Presets:</span>
                        {[
                          { label: 'Ágil (150ms)', val: 0.15 },
                          { label: 'Natural DNZZ (280ms)', val: 0.28 },
                          { label: 'Pausado (500ms)', val: 0.50 }
                        ].map((p) => (
                          <button
                            key={p.val}
                            type="button"
                            onClick={() => setCutPadding(p.val)}
                            style={{
                              fontSize: '0.7rem',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              border: cutPadding === p.val ? '1px solid var(--accent)' : '1px solid rgba(255,255,255,0.1)',
                              background: cutPadding === p.val ? 'rgba(99, 102, 241, 0.25)' : 'rgba(255,255,255,0.04)',
                              color: cutPadding === p.val ? '#fff' : 'var(--text-muted)',
                              cursor: 'pointer',
                              fontWeight: cutPadding === p.val ? 600 : 400
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
                        Evita cortes colados demais ao final das frases, preservando o ar e a cadência humana.
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="range"
                          min="0.08"
                          max="0.70"
                          step="0.02"
                          value={cutPadding}
                          onChange={(e) => setCutPadding(parseFloat(e.target.value))}
                          style={{ width: '110px', accentColor: 'var(--accent)', cursor: 'pointer' }}
                          title="Ajuste fino do respiro em milissegundos"
                        />
                        <span style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          color: '#a5b4fc',
                          background: 'rgba(99, 102, 241, 0.15)',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          minWidth: '50px',
                          textAlign: 'center'
                        }}>
                          {Math.round(cutPadding * 1000)}ms
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Row 3: Action buttons */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', marginTop: '2px', flexWrap: 'wrap' }}>
                    {selectedThemeIds.length > 1 && (
                      <button
                        className="btn btn-secondary"
                        onClick={() => handleAssembleBatchCuts()}
                        disabled={assemblingCut || assemblingBatch || selectedThemeIds.length === 0}
                        style={{
                          background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                          color: '#fff',
                          border: 'none',
                          padding: '8px 18px',
                          fontSize: '0.84rem',
                          fontWeight: 600,
                          boxShadow: '0 4px 15px rgba(0, 0, 0, 0.3)'
                        }}
                      >
                        {assemblingBatch ? (
                          <>
                            <RefreshCw size={14} className="spin" />
                            <span>Montando {selectedThemeIds.length} Vídeos Separados...</span>
                          </>
                        ) : (
                          <>
                            <Scissors size={14} />
                            <span>⚡ Montar os {selectedThemeIds.length} em Vídeos Separados</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      className="btn btn-primary"
                      onClick={() => handleAssembleThemeCut()}
                      disabled={assemblingCut || assemblingBatch || selectedThemeIds.length === 0}
                      style={{
                        background: selectedThemeIds.length > 1
                          ? 'linear-gradient(135deg, #10b981, #059669)'
                          : 'linear-gradient(135deg, #6366f1, #4f46e5)',
                        padding: '8px 18px',
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        boxShadow: '0 4px 15px rgba(0, 0, 0, 0.3)'
                      }}
                    >
                      {assemblingCut ? (
                        <>
                          <RefreshCw size={14} className="spin" />
                          <span>Montando Vídeo com FFmpeg...</span>
                        </>
                      ) : selectedThemeIds.length > 1 ? (
                        <>
                          <Scissors size={14} />
                          <span>🔗 Agrupar e Montar {selectedThemeIds.length} Temas em 1 Vídeo Único</span>
                        </>
                      ) : (
                        <>
                          <Scissors size={14} />
                          <span>🎬 Montar Tema Selecionado (.mp4 + .srt)</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Thematic Cards List with dedicated vertical scroll */}
                <div className="compact-scroll-box" style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '520px', paddingRight: '6px' }}>
                  {thematicProposals.themes?.map((tema, tIdx) => {
                    const isSelected = selectedThemeIds.includes(tema.theme_id);

                    return (
                      <div
                        key={tema.theme_id || tIdx}
                        className={`thematic-card ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleToggleThemeSelection(tema.theme_id)}
                        style={{ cursor: 'pointer' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}} // handled by parent card onClick
                              className="theme-checkbox"
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontWeight: 700, color: '#fff', fontSize: '0.94rem' }}>
                                {tema.title}
                              </div>
                              <div className="compact-scroll-box" style={{ fontSize: '0.76rem', color: 'var(--text-dim)', marginTop: '2px', maxHeight: '40px', lineHeight: 1.35, paddingRight: '4px' }}>
                                {tema.description}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--accent)', padding: '2px 7px', borderRadius: '4px', fontWeight: 600 }}>
                              ⏱️ ~{tema.duration_estimated_sec}s
                            </span>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAssembleThemeCut([tema.theme_id]);
                              }}
                              disabled={assemblingCut}
                              style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                            >
                              <Scissors size={11} />
                              <span>Montar só este</span>
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setScriptInitialPauta(tema.title);
                                setShowScriptStudioModal(true);
                              }}
                              style={{ padding: '3px 8px', fontSize: '0.72rem', borderColor: 'rgba(212, 175, 55, 0.4)', color: '#fef08a' }}
                              title="Gerar Roteiro Cinematográfico completo com base neste tema"
                            >
                              <Feather size={11} color="#d4af37" />
                              <span>Roteiro</span>
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setCoverStudioInitialTitle(tema.title);
                                setCoverStudioContext({
                                  title: tema.title,
                                  hook: tema.hook,
                                  quote: tema.quote,
                                  angle: tema.angle
                                });
                                setShowCoverStudioModal(true);
                              }}
                              style={{ padding: '3px 8px', fontSize: '0.72rem', borderColor: 'rgba(168, 85, 247, 0.4)', color: '#d8b4fe' }}
                              title="Criar Capa 9:16 inspirada neste tema"
                            >
                              <Sparkles size={11} color="#c084fc" />
                              <span>Capa</span>
                            </button>
                          </div>
                        </div>

                        {/* Hook */}
                        {tema.hook && (
                          <div style={{ background: 'rgba(0, 0, 0, 0.25)', borderLeft: '3px solid var(--accent)', padding: '8px 12px', borderRadius: '0 6px 6px 0' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#a5b4fc', display: 'block', marginBottom: '2px' }}>🎯 Gancho de Abertura:</span>
                            <div className="compact-scroll-box" style={{ color: '#f1f5f9', fontStyle: 'italic', fontSize: '0.8rem', maxHeight: '90px', overflowY: 'auto', lineHeight: 1.45, paddingRight: '4px', wordBreak: 'break-word' }}>
                              "{tema.hook}"
                            </div>
                          </div>
                        )}

                        {/* Editorial Rationale & Grouped Segments */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(255, 255, 255, 0.02)', padding: '8px 12px', borderRadius: '6px', border: '1px solid rgba(255, 255, 255, 0.05)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-dim)' }}>💡 Lógica Editorial:</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', textTransform: 'uppercase', fontWeight: 600 }}>Blocos:</span>
                              {tema.segment_indices?.map((sIdx) => (
                                <span key={sIdx} className="seg-badge" style={{ fontSize: '0.7rem', padding: '1px 5px' }}>
                                  #{sIdx}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="compact-scroll-box" style={{ maxHeight: '90px', overflowY: 'auto', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.45, paddingRight: '4px', wordBreak: 'break-word' }}>
                            {tema.rationale}
                          </div>
                        </div>

                        {/* Caption Copy Preview */}
                        {tema.caption_text && (
                          <div style={{ background: 'rgba(0, 0, 0, 0.3)', border: '1px solid rgba(255, 255, 255, 0.08)', padding: '10px 12px', borderRadius: '6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' }}>
                                📝 Legenda DNZZ da Publicação:
                              </span>
                              <button
                                className="btn btn-secondary btn-sm"
                                style={{ padding: '2px 8px', fontSize: '0.72rem', height: '22px' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyCaption(tema.caption_text, tema.theme_id);
                                }}
                              >
                                {copiedCaptionIndex === tema.theme_id ? <Check size={11} color="var(--success)" /> : <Copy size={11} />}
                                <span>{copiedCaptionIndex === tema.theme_id ? 'Copiada!' : 'Copiar Legenda'}</span>
                              </button>
                            </div>
                            <div className="compact-scroll-box" style={{ maxHeight: '160px', overflowY: 'auto', fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5, whiteSpace: 'pre-wrap', paddingRight: '4px', wordBreak: 'break-word' }}>
                              {tema.caption_text}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL DO MANIFESTO E CONCEITO DNZZ */}
      {showManifestoModal && (
        <div className="modal-backdrop" onClick={() => setShowManifestoModal(false)}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '840px',
              border: '1px solid rgba(212, 175, 55, 0.4)',
              background: 'linear-gradient(145deg, #090e17, #0d1b2a)',
              boxShadow: '0 10px 40px rgba(0,0,0,0.8), 0 0 30px rgba(15, 76, 92, 0.3)'
            }}
          >
            <div className="modal-header" style={{ borderBottom: '1px solid rgba(212, 175, 55, 0.25)', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  background: 'linear-gradient(135deg, #0f4c5c, #d4af37)',
                  borderRadius: '8px',
                  padding: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Sparkles size={20} color="#fff" />
                </div>
                <div>
                  <h3 style={{ color: '#fff', fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>
                    Conceito & Manifesto DNZZ
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: '#fef08a', margin: '2px 0 0' }}>
                    Diretrizes Editoriais, Estéticas e Filosóficas de Felipe Denuzzo (Arte, Terapias & Psicologia)
                  </p>
                </div>
              </div>

              <button
                className="btn-icon"
                onClick={() => setShowManifestoModal(false)}
                style={{ color: '#94a3b8' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '22px', maxHeight: '72vh', overflowY: 'auto' }}>
              {/* Banner de Status da IA */}
              <div style={{
                background: 'rgba(15, 76, 92, 0.35)',
                border: '1px solid rgba(212, 175, 55, 0.35)',
                borderRadius: '8px',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: '12px'
              }}>
                <ShieldCheck size={22} color="#eab308" />
                <div style={{ fontSize: '0.84rem', color: '#e2e8f0', lineHeight: 1.45 }}>
                  <strong style={{ color: '#fef08a' }}>Diretrizes Ativas no Sistema: </strong>
                  Todos os prompts de IA (curadoria de cortes, ganchos reflexivos, montagem temática de fala e redação de legendas sociais) operam estritamente sob estes princípios.
                </div>
              </div>

              {/* Grid 2 Colunas: Visão & Missão */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '16px' }}>
                  <h4 style={{ color: '#c084fc', fontSize: '0.95rem', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>✦ VISÃO</span>
                  </h4>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', lineHeight: 1.5, margin: 0 }}>
                    Através da arte, das terapias e da psicologia, promover experiências de consciência, inspirando as pessoas a se reconectarem com sua essência.
                  </p>
                </div>

                <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '16px' }}>
                  <h4 style={{ color: '#eab308', fontSize: '0.95rem', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>✦ MISSÃO</span>
                  </h4>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', lineHeight: 1.5, margin: 0 }}>
                    Ajudar pessoas a reconectarem-se com sua autenticidade, unindo sensibilidade, técnica e significado como referência em desenvolvimento humano integrativo.
                  </p>
                </div>
              </div>

              {/* Conceito Visual */}
              <div style={{ background: 'rgba(15, 23, 42, 0.7)', border: '1px solid rgba(14, 116, 144, 0.4)', borderRadius: '10px', padding: '18px' }}>
                <h4 style={{ color: '#38bdf8', fontSize: '0.98rem', fontWeight: 700, marginBottom: '10px' }}>
                  🎨 CONCEITO VISUAL
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px', fontSize: '0.82rem', color: '#cbd5e1' }}>
                  <div>• Composições limpas e equilibradas</div>
                  <div>• Uso intencional do vazio e do silêncio visual</div>
                  <div>• Contrastes sutis entre luz e sombra</div>
                  <div>• Tons: <span style={{ color: '#2dd4bf', fontWeight: 600 }}>verde petróleo</span>, <span style={{ color: '#facc15', fontWeight: 600 }}>dourado</span> e <span style={{ color: '#94a3b8', fontWeight: 600 }}>cinza-azulado</span></div>
                  <div>• Texturas naturais e superfícies orgânicas</div>
                  <div>• Fotografias centradas no olhar e na presença</div>
                  <div>• Formas circulares e simétricas (símbolo de totalidade)</div>
                  <div>• Luz difusa que sugere consciência e calma</div>
                  <div>• Tipografia elegante, sem excessos</div>
                  <div>• Estética minimalista, sofisticada e contemplativa</div>
                </div>
              </div>

              {/* Valores Centrais */}
              <div>
                <h4 style={{ color: '#f8fafc', fontSize: '0.98rem', fontWeight: 700, marginBottom: '12px' }}>
                  ⚖️ VALORES CENTRAIS
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                  {[
                    { val: 'Autenticidade', desc: 'Verdade pessoal sem artifícios.' },
                    { val: 'Integração', desc: 'Mente, emoção e estética em harmonia.' },
                    { val: 'Sofisticação', desc: 'Excelência em forma e acabamento.' },
                    { val: 'Simbolismo', desc: 'Traduzir o invisível em linguagem visual.' },
                    { val: 'Inspiração', desc: 'Reflexão, coragem e despertar.' },
                    { val: 'Essência', desc: 'O ser humano no centro da criação.' },
                    { val: 'Consciência', desc: 'Arte e processo como despertar.' },
                    { val: 'Ética', desc: 'Respeito aos limites e responsabilidade.' }
                  ].map((v, i) => (
                    <div key={i} style={{ background: 'rgba(255, 255, 255, 0.025)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '6px', padding: '10px' }}>
                      <div style={{ color: '#fef08a', fontWeight: 700, fontSize: '0.84rem' }}>{v.val}</div>
                      <div style={{ color: 'var(--text-dim)', fontSize: '0.76rem', marginTop: '3px' }}>{v.desc}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Biografia / Voz de Felipe Denuzzo */}
              <div style={{ background: 'rgba(0,0,0,0.3)', borderLeft: '3px solid #d4af37', padding: '16px', borderRadius: '0 8px 8px 0' }}>
                <h4 style={{ color: '#fef08a', fontSize: '0.92rem', fontWeight: 700, marginBottom: '8px' }}>
                  🎙️ A VOZ AUTORAL (Felipe Denuzzo)
                </h4>
                <p style={{ color: '#e2e8f0', fontSize: '0.84rem', lineHeight: 1.6, fontStyle: 'italic', margin: 0 }}>
                  "A arte sempre foi o meu meio de traduzir o invisível. Enquanto crio, sinto que vou limpando o excesso, deixando só o que é verdadeiro: a ideia, o sentimento, a essência.
                  São quase 30 anos nesse ato solitário: transformando movimento em memória, confusão em essência, tempo em emoção, barulho em silêncio.
                  Com o Tarô é parecido: quando viro a carta, é ela que fala comigo primeiro. Eu não só vejo, eu escuto. Atravessa camadas, mistura histórias, conecta essências. O caos sempre foi o começo de tudo."
                </p>
              </div>
            </div>

            <div className="modal-footer" style={{ borderTop: '1px solid rgba(255,255,255,0.08)', padding: '14px 24px', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowManifestoModal(false)}>
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cover Studio Modal */}
      <CoverStudioModal
        isOpen={showCoverStudioModal}
        onClose={() => {
          setShowCoverStudioModal(false);
          setCoverStudioContext(null);
        }}
        initialTitle={coverStudioInitialTitle}
        initialContext={coverStudioContext}
        fileId={fileDetail?.id}
        folderPath={assembledResult?.folder_path || null}
        videoPath={assembledResult?.video_path || null}
        themeTitle={assembledResult?.theme_title || coverStudioInitialTitle}
        onCoverSaved={(savedData) => {
          if (savedData) {
            setStudioExportedCover(savedData);
          }
          if (fileDetail?.id) fetchFileDetail(fileDetail.id);
        }}
        addToast={addToast}
      />

      {/* Notion Config Modal */}
      <NotionConfigModal
        isOpen={showNotionModal}
        onClose={() => {
          setShowNotionModal(false);
          fetchAiAndNotionConfig();
        }}
        addToast={addToast}
      />

      {/* Script Studio Modal */}
      <ScriptStudioModal
        isOpen={showScriptStudioModal}
        onClose={() => setShowScriptStudioModal(false)}
        initialPauta={scriptInitialPauta}
        notionDatabaseId={notionConfigData?.database_id || ''}
        addToast={addToast}
        onOpenStyleMemory={openStyleMemoryWithPrefill}
      />

      {/* Quotes Studio Modal */}
      <QuotesStudioModal
        isOpen={showQuotesModal}
        onClose={() => setShowQuotesModal(false)}
        addToast={addToast}
        onOpenStyleMemory={openStyleMemoryWithPrefill}
      />

      {/* Style Memory Modal */}
      <StyleMemoryModal
        isOpen={showStyleMemoryModal}
        onClose={() => {
          setShowStyleMemoryModal(false);
          setStyleMemoryPrefill(null);
        }}
        addToast={addToast}
        initialPrefill={styleMemoryPrefill}
      />

      {/* Folders Management Modal */}
      <FoldersManagementModal
        isOpen={showFoldersModal}
        onClose={() => setShowFoldersModal(false)}
        folders={folders}
        onFolderChange={() => {
          fetchFolders();
          fetchFiles();
          fetchSystemInfo();
        }}
        scanStatus={scanStatus}
        onTriggerScan={handleTriggerScan}
        onCancelScan={handleCancelScan}
        onEvictFolder={handleEvictFolder}
        evictingFolderId={evictingFolderId}
        addToast={addToast}
      />

      {/* ASSEMBLE SUCCESS MODAL: Popup dedicado com as opções de entrega final */}
      {showAssembleSuccessModal && (assembledResult || (assembledBatchResults && assembledBatchResults.length > 0)) && (
        <div className="modal-backdrop" onClick={() => setShowAssembleSuccessModal(false)} style={{ zIndex: 1050 }}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '740px',
              width: '95%',
              background: 'linear-gradient(135deg, #090e1a, #0b1528)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              borderRadius: '14px',
              boxShadow: '0 25px 60px rgba(0, 0, 0, 0.85)',
              padding: '24px',
              position: 'relative'
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px', borderBottom: '1px solid rgba(255,255,255,0.08)', paddingBottom: '16px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', border: '1px solid rgba(16, 185, 129, 0.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <CheckCircle size={26} color="#10b981" />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fff', margin: 0, letterSpacing: '-0.3px' }}>
                    {assembledBatchResults && assembledBatchResults.length > 0
                      ? `${assembledBatchResults.length} Vídeos Montados com Precisão Cirúrgica!`
                      : 'Vídeo Montado com Precisão Cirúrgica!'}
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
                    {assembledResult
                      ? `${assembledResult.video_filename} • ${assembledResult.duration_sec}s • ${assembledResult.segment_count} trechos unidos com micro-fades de áudio`
                      : `${assembledBatchResults?.length} cortes temáticos finalizados e organizados no disco`}
                  </div>
                </div>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAssembleSuccessModal(false)}
                style={{ padding: '6px', borderRadius: '6px' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Sync Status Badge */}
            {(assembledResult?.gdrive_synced || assembledResult?.folder_path) && (
              <div style={{ background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', padding: '12px 14px', marginBottom: '18px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {assembledResult.gdrive_synced && (
                  <div style={{ fontSize: '0.80rem', color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                    <Cloud size={15} />
                    <span>☁️ Arquivos sincronizados automaticamente no Google Drive (Conteudo final):</span>
                  </div>
                )}
                {assembledResult.gdrive_folder && (
                  <div className="mono" style={{ fontSize: '0.74rem', color: '#cbd5e1', wordBreak: 'break-all' }}>
                    {assembledResult.gdrive_folder}
                  </div>
                )}
                {assembledResult.folder_path && (
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '2px' }}>
                    📁 Pasta local no Mac: <span className="mono" style={{ color: '#fff' }}>{assembledResult.folder_path}</span>
                  </div>
                )}
              </div>
            )}

            {/* Action Buttons Grid (from user request screenshot) */}
            {assembledResult && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
                <button
                  className="btn btn-primary"
                  onClick={() => handleRevealCut(assembledResult.video_path)}
                  style={{ background: '#059669', color: '#fff', border: 'none', padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontSize: '0.85rem', borderRadius: '8px' }}
                  title="Abrir o Finder do macOS iluminando o arquivo de vídeo exportado"
                >
                  <Folder size={16} />
                  <span>Localizar Pasta Exportada</span>
                </button>

                <button
                  className="btn btn-secondary"
                  onClick={() => handleDownloadCutFile(assembledResult.video_filename)}
                  style={{ padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontSize: '0.85rem', borderRadius: '8px' }}
                >
                  <Film size={16} />
                  <span>Baixar Vídeo (.mp4)</span>
                </button>

                {assembledResult.srt_filename && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => handleDownloadCutFile(assembledResult.srt_filename)}
                    style={{ padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontSize: '0.85rem', borderRadius: '8px' }}
                  >
                    <FileText size={16} />
                    <span>Baixar Legendas (.srt)</span>
                  </button>
                )}

                {assembledResult.caption_copy && (
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      handleCopyCaption(assembledResult.caption_copy, 'success_modal');
                      addToast('Texto do post copiado!', 'success');
                    }}
                    style={{ padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontSize: '0.85rem', borderRadius: '8px' }}
                  >
                    {copiedCaptionIndex === 'success_modal' ? <Check size={16} color="var(--success)" /> : <Copy size={16} />}
                    <span>{copiedCaptionIndex === 'success_modal' ? 'Legenda Copiada!' : 'Copiar Texto para Post'}</span>
                  </button>
                )}

                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setCoverStudioInitialTitle(
                      assembledResult.theme_title ||
                      assembledResult.caption_copy?.split('\n')[0]?.replace(/^[#*"\s]+/, '').replace(/["\s]+$/, '') ||
                      assembledResult.video_filename
                    );
                    setShowAssembleSuccessModal(false);
                    setShowCoverStudioModal(true);
                  }}
                  style={{ background: 'rgba(168, 85, 247, 0.15)', borderColor: '#a855f7', color: '#d8b4fe', padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontSize: '0.85rem', borderRadius: '8px' }}
                >
                  <Sparkles size={16} color="#c084fc" />
                  <span>Criar Capa 9:16</span>
                </button>

                <button
                  className="btn btn-secondary"
                  onClick={() => handlePublishNotion(assembledResult.material_id)}
                  disabled={publishingNotionId === assembledResult.material_id}
                  style={{ background: 'rgba(2, 132, 199, 0.2)', borderColor: '#0284c7', color: '#38bdf8', padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontWeight: 600, fontSize: '0.85rem', borderRadius: '8px' }}
                >
                  {publishingNotionId === assembledResult.material_id ? (
                    <>
                      <RefreshCw size={16} className="spin" />
                      <span>Publicando...</span>
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      <span>Publicar no Notion & Drive</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Batch Results List */}
            {assembledBatchResults && assembledBatchResults.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '340px', overflowY: 'auto', marginTop: '14px' }}>
                {assembledBatchResults.map((res, bIdx) => (
                  <div key={bIdx} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '8px', padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div>
                      <div style={{ fontWeight: 700, color: '#fff', fontSize: '0.88rem' }}>{res.theme_title || res.video_filename}</div>
                      <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '2px' }}>{res.video_filename} • {res.duration_sec}s</div>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleRevealCut(res.video_path)} title="Localizar no Finder">
                        <Folder size={14} />
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => handleDownloadCutFile(res.video_filename)} title="Baixar Vídeo">
                        <Film size={14} />
                      </button>
                      <button className="btn btn-secondary btn-sm" onClick={() => handlePublishNotion(res.material_id)} style={{ color: '#38bdf8', borderColor: '#0284c7' }} title="Publicar no Notion">
                        <Send size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Footer */}
            <div style={{ marginTop: '22px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                className="btn btn-secondary"
                onClick={() => setShowAssembleSuccessModal(false)}
                style={{ padding: '8px 22px', fontWeight: 600, fontSize: '0.85rem' }}
              >
                Concluir e Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET EDITORIAL LOCAL MODAL */}
      {showResetModal && (
        <div className="modal-backdrop" onClick={() => !resettingEditorial && setShowResetModal(false)} style={{ zIndex: 1100 }}>
          <div
            className="modal-container"
            style={{ maxWidth: '520px', padding: '24px', background: '#12131a', border: '1px solid rgba(239, 68, 68, 0.35)', borderRadius: '14px', boxShadow: '0 20px 40px rgba(0,0,0,0.8)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <RotateCcw size={18} color="#ef4444" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#fff', fontWeight: 700 }}>
                    Resetar Editor & Cortador Local
                  </h3>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Banco de dados SQLite local deste computador • Não afeta o Notion
                  </span>
                </div>
              </div>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => setShowResetModal(false)}
                disabled={resettingEditorial}
                style={{ padding: '4px 8px' }}
              >
                <X size={14} />
              </button>
            </div>

            <div style={{ color: '#cbd5e1', fontSize: '0.84rem', lineHeight: 1.5, marginBottom: '18px' }}>
              Esta ação limpa o <strong>cache de temas e análises</strong> associado a este vídeo bruto no banco local. Assim, a IA desfaz qualquer vício de repetição e gera uma proposta totalmente nova e fresca.
            </div>

            <div style={{ background: 'rgba(255, 255, 255, 0.03)', borderRadius: '8px', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px', border: '1px solid rgba(255, 255, 255, 0.06)' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '0.82rem', color: '#f1f5f9' }}>
                <input
                  type="checkbox"
                  checked={resetClearDerived}
                  onChange={(e) => setResetClearDerived(e.target.checked)}
                  style={{ marginTop: '3px', accentColor: '#ef4444' }}
                />
                <div>
                  <strong style={{ color: '#fff' }}>Limpar histórico de cortes anteriores deste vídeo</strong>
                  <div style={{ color: '#94a3b8', fontSize: '0.74rem', marginTop: '2px' }}>
                    Remove os registros de cortes deste arquivo na tabela local de materiais derivados.
                  </div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer', fontSize: '0.82rem', color: '#f1f5f9' }}>
                <input
                  type="checkbox"
                  checked={resetReindexSpeech}
                  onChange={(e) => setResetReindexSpeech(e.target.checked)}
                  style={{ marginTop: '3px', accentColor: '#ef4444' }}
                />
                <div>
                  <strong style={{ color: '#fff' }}>Forçar nova transcrição acústica da fala (Ground Truth)</strong>
                  <div style={{ color: '#94a3b8', fontSize: '0.74rem', marginTop: '2px' }}>
                    Reanalisa o áudio com Whisper/IA e recalcula as pausas e blocos de fala do zero.
                  </div>
                </div>
              </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowResetModal(false)}
                disabled={resettingEditorial}
                style={{ fontSize: '0.82rem', padding: '8px 14px' }}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleResetEditorial}
                disabled={resettingEditorial}
                style={{
                  background: '#dc2626',
                  color: '#fff',
                  border: 'none',
                  fontSize: '0.82rem',
                  padding: '8px 16px',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: '6px'
                }}
              >
                {resettingEditorial ? <RefreshCw size={14} className="spin" /> : <RotateCcw size={14} />}
                <span>{resettingEditorial ? 'Resetando...' : 'Confirmar Reset Local'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Processing Dock */}
      {isGlobalProcessing && (
        <div
          className="floating-processing-dock"
          onClick={() => {
            if (fileDetail?.id && !selectedFileId) setSelectedFileId(fileDetail.id);
          }}
          style={{ cursor: fileDetail?.id && !selectedFileId ? 'pointer' : 'default' }}
        >
          <RefreshCw size={20} className="spin" color="#c084fc" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {scanStatus?.is_running
                ? `Varrendo acervo: ${scanStatus.processed}/${scanStatus.total_found}`
                : assemblingBatch
                ? `Montando ${selectedThemeIds.length} vídeos em lote no FFmpeg...`
                : assemblingCut
                ? 'Montando corte no FFmpeg...'
                : loadingThemes
                ? 'Curadoria com Gemini AI...'
                : generatingPhotoClip
                ? 'Gerando clipe de foto 9:16...'
                : 'Processando mídia no acervo...'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#a5b4fc', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#34d399', display: 'inline-block', boxShadow: '0 0 6px #34d399' }} />
              <span>{selectedFileId ? 'Operação em andamento...' : 'Clique para abrir o modal de acompanhamento'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Toasts */}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className="toast" style={{ borderColor: t.type === 'danger' ? 'var(--danger)' : t.type === 'success' ? 'var(--success)' : 'var(--border)' }}>
            {t.type === 'success' && <CheckCircle size={16} color="var(--success)" />}
            {t.type === 'danger' && <AlertCircle size={16} color="var(--danger)" />}
            {t.type === 'warning' && <AlertCircle size={16} color="var(--warning)" />}
            {t.type === 'info' && <Sparkles size={16} color="var(--accent)" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </>
  );
}
