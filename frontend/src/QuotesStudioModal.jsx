import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  BookOpen,
  Search,
  RefreshCw,
  Copy,
  Check,
  Sparkles,
  ExternalLink,
  Send,
  Shuffle,
  Bookmark,
  CheckCircle2,
  Clock,
  ChevronLeft,
  ChevronRight,
  Filter,
  Layers,
  Quote as QuoteIcon,
  Tag,
  Brain
} from 'lucide-react';

const API_BASE = '/api';

const THEMES = [
  { id: 'all', label: 'Todos os Temas', icon: '✨', color: '#94a3b8' },
  { id: 'Psicologia & Psicanálise', label: 'Psicologia & Psicanálise', icon: '🧠', color: '#60a5fa' },
  { id: 'Consciência & Espiritualidade', label: 'Consciência & Unidade', icon: '🌿', color: '#34d399' },
  { id: 'Arquétipos, Mitologia & Tarot', label: 'Arquétipos & Tarot', icon: '🃏', color: '#c084fc' },
  { id: 'A Sombra, Vulnerabilidade & Cura', label: 'Sombra & Vulnerabilidade', icon: '⚔️', color: '#f87171' },
  { id: 'Propósito, Disciplina & Ação', label: 'Propósito & Ação', icon: '👑', color: '#fbbf24' },
  { id: 'Arte, Criação & Olhar Poético', label: 'Arte & Olhar Poético', icon: '🎨', color: '#f472b6' },
  { id: 'Comunicação & Vínculos', label: 'Comunicação & Vínculos', icon: '🤝', color: '#38bdf8' }
];

export default function QuotesStudioModal({
  isOpen,
  onClose,
  addToast,
  onSelectQuoteForCover,
  onOpenStyleMemory
}) {
  const [stats, setStats] = useState(null);
  const [quotes, setQuotes] = useState([]);
  const [totalQuotes, setTotalQuotes] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [selectedTheme, setSelectedTheme] = useState('all');
  const [statusFilter, setStatusFilter] = useState('disponivel'); // 'disponivel' | 'postado' | 'all'
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [generatingCaptionId, setGeneratingCaptionId] = useState(null);
  const [publishingNotionId, setPublishingNotionId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [expandedCaptionId, setExpandedCaptionId] = useState(null);

  // Carrega estatísticas do acervo
  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/quotes/stats`);
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      console.error('Erro ao buscar estatísticas de citações:', e);
    }
  };

  // Carrega a lista paginada com filtros
  const fetchQuotes = useCallback(async (isRandom = false) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedTheme !== 'all') params.append('theme', selectedTheme);
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());
      params.append('page', String(page));
      params.append('page_size', String(pageSize));
      if (isRandom) params.append('random', 'true');

      const res = await fetch(`${API_BASE}/quotes?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuotes(data.quotes || []);
        setTotalQuotes(data.total || 0);
        setTotalPages(data.total_pages || 1);
      } else {
        addToast('Erro ao carregar citações.', 'danger');
      }
    } catch (e) {
      addToast(`Falha de comunicação: ${e.message}`, 'danger');
    } finally {
      setLoading(false);
    }
  }, [selectedTheme, statusFilter, search, page, pageSize, addToast]);

  useEffect(() => {
    if (isOpen) {
      fetchStats();
      fetchQuotes();
    }
  }, [isOpen, fetchQuotes]);

  // Sincroniza arquivos do Readwise
  const handleSyncReadwise = async () => {
    setSyncing(true);
    try {
      const res = await fetch(`${API_BASE}/quotes/sync`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        const r = data.result || {};
        addToast(
          `Sincronização concluída! ${r.new_quotes_added || 0} novas frases adicionadas (${r.total_quotes_in_database || 0} no banco).`,
          'success'
        );
        fetchStats();
        fetchQuotes();
      } else {
        addToast(data.detail || 'Erro ao sincronizar Readwise.', 'danger');
      }
    } catch (e) {
      addToast(`Erro ao sincronizar: ${e.message}`, 'danger');
    } finally {
      setSyncing(false);
    }
  };

  // Atualiza status de postagem
  const handleToggleStatus = async (quote) => {
    const nextStatus = quote.status === 'postado' ? 'disponivel' : 'postado';
    try {
      const res = await fetch(`${API_BASE}/quotes/${quote.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus })
      });
      if (res.ok) {
        const updated = (await res.json()).quote;
        setQuotes((prev) => prev.map((q) => (q.id === quote.id ? updated : q)));
        fetchStats();
        addToast(
          nextStatus === 'postado' ? 'Frase marcada como POSTADA!' : 'Frase retornada para DISPONÍVEL!',
          'success'
        );
      }
    } catch (e) {
      addToast(`Erro ao atualizar status: ${e.message}`, 'danger');
    }
  };

  // Gera legenda autoral DNZZ via IA
  const handleGenerateCaption = async (quoteId) => {
    setGeneratingCaptionId(quoteId);
    try {
      const res = await fetch(`${API_BASE}/quotes/${quoteId}/generate-caption`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'gemini' })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        const updated = data.quote;
        setQuotes((prev) => prev.map((q) => (q.id === quoteId ? updated : q)));
        setExpandedCaptionId(quoteId);
        addToast('Legenda oficial DNZZ gerada com sucesso!', 'success');
      } else {
        addToast(data.detail || 'Erro ao gerar legenda.', 'danger');
      }
    } catch (e) {
      addToast(`Erro na IA: ${e.message}`, 'danger');
    } finally {
      setGeneratingCaptionId(null);
    }
  };

  // Publica citação + legenda no Notion
  const handlePublishNotion = async (quoteId) => {
    setPublishingNotionId(quoteId);
    try {
      const res = await fetch(`${API_BASE}/quotes/${quoteId}/publish-notion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        addToast('Frase e legenda salvas com sucesso no Notion!', 'success');
        if (data.notion_url) {
          window.open(data.notion_url, '_blank');
        }
      } else {
        addToast(data.detail || 'Não foi possível salvar no Notion.', 'danger');
      }
    } catch (e) {
      addToast(`Erro no Notion: ${e.message}`, 'danger');
    } finally {
      setPublishingNotionId(null);
    }
  };

  // Copia texto para o clipboard
  const copyToClipboard = (text, idKey) => {
    navigator.clipboard.writeText(text);
    setCopiedId(idKey);
    addToast('Copiado para a área de transferência!', 'info');
    setTimeout(() => setCopiedId(null), 2500);
  };

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-container quotes-studio-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '1240px',
          width: '95vw',
          height: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(145deg, #0b0f17 0%, #111827 100%)',
          border: '1px solid rgba(212, 175, 55, 0.35)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.75)'
        }}
      >
        {/* TOP HEADER */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(15, 23, 42, 0.65)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(212, 175, 55, 0.25), rgba(15, 76, 92, 0.5))',
                border: '1px solid rgba(212, 175, 55, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fef08a'
              }}
            >
              <BookOpen size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#f8fafc', letterSpacing: '-0.01em' }}>
                  Acervo de Citações & Readwise
                </h2>
                <span
                  style={{
                    padding: '2px 8px',
                    borderRadius: '12px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    background: 'rgba(212, 175, 55, 0.15)',
                    color: '#fef08a',
                    border: '1px solid rgba(212, 175, 55, 0.3)'
                  }}
                >
                  DNZZ Editorial
                </span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
                Indexação Temática e Curadoria de Frases para Lâminas & Posts no Feed
              </p>
            </div>
          </div>

          {/* STATS & SYNC ACTION */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {stats && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '12px',
                  padding: '6px 14px',
                  borderRadius: '8px',
                  background: 'rgba(0, 0, 0, 0.35)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  fontSize: '0.78rem'
                }}
              >
                <span style={{ color: '#94a3b8' }}>
                  <strong style={{ color: '#f8fafc' }}>{stats.total_quotes}</strong> frases
                </span>
                <span style={{ color: 'rgba(255, 255, 255, 0.2)' }}>•</span>
                <span style={{ color: '#4ade80' }}>
                  <strong>{stats.total_available}</strong> disponíveis
                </span>
                <span style={{ color: 'rgba(255, 255, 255, 0.2)' }}>•</span>
                <span style={{ color: '#c084fc' }}>
                  <strong>{stats.total_posted}</strong> postadas
                </span>
                <span style={{ color: 'rgba(255, 255, 255, 0.2)' }}>•</span>
                <span style={{ color: '#fef08a' }}>
                  <strong>{stats.total_books}</strong> obras
                </span>
              </div>
            )}

            <button
              onClick={handleSyncReadwise}
              disabled={syncing}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                border: '1px solid rgba(212, 175, 55, 0.35)',
                color: '#fef08a',
                background: 'rgba(212, 175, 55, 0.1)'
              }}
              title="Varre a pasta local do Readwise e atualiza a biblioteca"
            >
              <RefreshCw size={14} className={syncing ? 'spinning' : ''} />
              <span>{syncing ? 'Sincronizando...' : 'Sincronizar Readwise'}</span>
            </button>

            <button
              onClick={onClose}
              className="btn-close"
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '6px',
                borderRadius: '8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* CONTROLS BAR: SEARCH, STATUS & SORT */}
        <div
          style={{
            padding: '14px 24px 8px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.05)'
          }}
        >
          {/* SEARCH INPUT */}
          <div style={{ flex: '1 1 360px', position: 'relative' }}>
            <Search
              size={16}
              style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
            />
            <input
              type="text"
              placeholder="Buscar por palavra, citação, autor, obra ou conceito..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: '8px',
                background: 'rgba(15, 23, 42, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
                color: '#f8fafc',
                fontSize: '0.86rem',
                outline: 'none'
              }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  padding: '2px'
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* STATUS FILTERS & RANDOM BUTTON */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                display: 'inline-flex',
                background: 'rgba(15, 23, 42, 0.8)',
                padding: '3px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.08)'
              }}
            >
              <button
                onClick={() => {
                  setStatusFilter('disponivel');
                  setPage(1);
                }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: statusFilter === 'disponivel' ? 'rgba(34, 197, 94, 0.2)' : 'transparent',
                  color: statusFilter === 'disponivel' ? '#4ade80' : '#94a3b8',
                  transition: 'all 0.15s ease'
                }}
              >
                🟢 Disponíveis
              </button>
              <button
                onClick={() => {
                  setStatusFilter('postado');
                  setPage(1);
                }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: statusFilter === 'postado' ? 'rgba(168, 85, 247, 0.2)' : 'transparent',
                  color: statusFilter === 'postado' ? '#c084fc' : '#94a3b8',
                  transition: 'all 0.15s ease'
                }}
              >
                🟣 Postadas
              </button>
              <button
                onClick={() => {
                  setStatusFilter('all');
                  setPage(1);
                }}
                style={{
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: statusFilter === 'all' ? 'rgba(255, 255, 255, 0.1)' : 'transparent',
                  color: statusFilter === 'all' ? '#f8fafc' : '#94a3b8',
                  transition: 'all 0.15s ease'
                }}
              >
                Todas
              </button>
            </div>

            <button
              onClick={() => fetchQuotes(true)}
              className="btn btn-secondary btn-sm"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                fontSize: '0.78rem',
                color: '#38bdf8',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                background: 'rgba(56, 189, 248, 0.08)'
              }}
              title="Sortear frases aleatórias para inspiração"
            >
              <Shuffle size={14} />
              <span>Sortear</span>
            </button>
          </div>
        </div>

        {/* THEMATIC CHIPS ROW */}
        <div
          style={{
            padding: '10px 24px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            overflowX: 'auto',
            borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
            scrollbarWidth: 'thin'
          }}
        >
          {THEMES.map((t) => {
            const isSelected = selectedTheme === t.id;
            const count = stats?.theme_counts?.[t.id];
            return (
              <button
                key={t.id}
                onClick={() => {
                  setSelectedTheme(t.id);
                  setPage(1);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 13px',
                  borderRadius: '20px',
                  border: isSelected ? `1.5px solid ${t.color}` : '1px solid rgba(255, 255, 255, 0.08)',
                  background: isSelected ? `rgba(255, 255, 255, 0.09)` : 'rgba(15, 23, 42, 0.6)',
                  color: isSelected ? '#ffffff' : '#94a3b8',
                  fontSize: '0.78rem',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{t.icon}</span>
                <span>{t.label}</span>
                {count !== undefined && (
                  <span
                    style={{
                      padding: '1px 6px',
                      borderRadius: '10px',
                      fontSize: '0.68rem',
                      background: isSelected ? t.color : 'rgba(255, 255, 255, 0.08)',
                      color: isSelected ? '#0f172a' : '#94a3b8',
                      fontWeight: 700
                    }}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* MAIN BODY / QUOTES LIST */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          {loading ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#94a3b8' }}>
              <RefreshCw size={28} className="spinning" style={{ margin: '0 auto 12px', display: 'block', color: '#d4af37' }} />
              <p style={{ fontSize: '0.9rem' }}>Carregando acervo de citações...</p>
            </div>
          ) : quotes.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0', color: '#64748b' }}>
              <BookOpen size={40} style={{ margin: '0 auto 14px', display: 'block', opacity: 0.4 }} />
              <p style={{ fontSize: '1rem', color: '#94a3b8', fontWeight: 600 }}>Nenhuma citação encontrada</p>
              <p style={{ fontSize: '0.84rem' }}>
                Tente ajustar os filtros de tema, busca ou verificar se o status selecionado possui frases.
              </p>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                gap: '16px'
              }}
            >
              {quotes.map((quote) => {
                const isPosted = quote.status === 'postado';
                const hasCaption = Boolean(quote.generated_caption);
                const isExpanded = expandedCaptionId === quote.id;
                const isGenerating = generatingCaptionId === quote.id;
                const isPublishing = publishingNotionId === quote.id;

                const themeObj = THEMES.find((t) => t.id === quote.theme) || {
                  color: '#94a3b8',
                  icon: '📖'
                };

                return (
                  <div
                    key={quote.id}
                    style={{
                      background: 'rgba(15, 23, 42, 0.7)',
                      border: isPosted
                        ? '1px solid rgba(168, 85, 247, 0.35)'
                        : hasCaption
                        ? '1px solid rgba(212, 175, 55, 0.35)'
                        : '1px solid rgba(255, 255, 255, 0.08)',
                      borderRadius: '12px',
                      padding: '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '14px',
                      transition: 'all 0.2s ease',
                      position: 'relative'
                    }}
                  >
                    {/* CARD HEADER: THEME & STATUS BADGES */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 9px',
                            borderRadius: '12px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            background: 'rgba(255, 255, 255, 0.06)',
                            color: themeObj.color,
                            border: `1px solid ${themeObj.color}33`
                          }}
                        >
                          <span>{themeObj.icon}</span>
                          <span>{quote.theme}</span>
                        </span>

                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 8px',
                            borderRadius: '12px',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            background: isPosted ? 'rgba(168, 85, 247, 0.15)' : 'rgba(34, 197, 94, 0.15)',
                            color: isPosted ? '#c084fc' : '#4ade80',
                            border: isPosted ? '1px solid rgba(168, 85, 247, 0.3)' : '1px solid rgba(34, 197, 94, 0.3)'
                          }}
                        >
                          {isPosted ? '🟣 Postado' : '🟢 Disponível'}
                        </span>
                      </div>

                      {/* QUOTE TEXT */}
                      <blockquote
                        style={{
                          margin: '0 0 10px',
                          fontSize: '0.94rem',
                          lineHeight: 1.55,
                          color: '#f8fafc',
                          fontStyle: 'italic',
                          fontFamily: 'serif',
                          letterSpacing: '0.01em'
                        }}
                      >
                        “{quote.quote_text}”
                      </blockquote>

                      {/* USER NOTES (SE HOUVER) */}
                      {quote.user_notes && (
                        <div
                          style={{
                            padding: '6px 10px',
                            borderRadius: '6px',
                            background: 'rgba(212, 175, 55, 0.1)',
                            borderLeft: '3px solid #d4af37',
                            marginBottom: '10px',
                            fontSize: '0.76rem',
                            color: '#fef08a'
                          }}
                        >
                          <strong>💡 Nota pessoal:</strong> {quote.user_notes}
                        </div>
                      )}

                      {/* METADATA: AUTHOR & BOOK */}
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.4 }}>
                        <div style={{ fontWeight: 600, color: '#e2e8f0' }}>— {quote.author || 'Autor desconhecido'}</div>
                        <div style={{ color: '#64748b', fontSize: '0.74rem' }}>
                          <em>{quote.book_title}</em>
                          {quote.source_location && <span> • {quote.source_location}</span>}
                        </div>
                      </div>
                    </div>

                    {/* GENERATED CAPTION ACCORDION */}
                    {hasCaption && (
                      <div
                        style={{
                          background: 'rgba(0, 0, 0, 0.4)',
                          borderRadius: '8px',
                          border: '1px solid rgba(212, 175, 55, 0.25)',
                          padding: '10px 12px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '8px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fef08a', textTransform: 'uppercase' }}>
                            ✒️ Legenda DNZZ ({quote.generated_caption.split(/\s+/).length} palavras)
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {onOpenStyleMemory && (
                              <button
                                type="button"
                                onClick={() => onOpenStyleMemory('descricao', quote.generated_caption, `Citação: ${quote.author || ''}`)}
                                className="btn btn-secondary btn-sm"
                                style={{
                                  padding: '2px 8px',
                                  fontSize: '0.7rem',
                                  height: '22px',
                                  border: '1px solid rgba(168, 85, 247, 0.4)',
                                  color: '#e9d5ff',
                                  background: 'rgba(168, 85, 247, 0.14)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Corrigir esta legenda e ensinar a IA"
                              >
                                <Brain size={11} color="#c084fc" />
                                <span>Ensinar IA</span>
                              </button>
                            )}
                            <button
                              onClick={() => copyToClipboard(quote.generated_caption, `caption-${quote.id}`)}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '2px 8px', fontSize: '0.7rem', height: '22px' }}
                            >
                              {copiedId === `caption-${quote.id}` ? (
                                <Check size={11} color="var(--success)" />
                              ) : (
                                <Copy size={11} />
                              )}
                              <span>{copiedId === `caption-${quote.id}` ? 'Copiada!' : 'Copiar Legenda'}</span>
                            </button>
                          </div>
                        </div>

                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: '#cbd5e1',
                            lineHeight: 1.48,
                            whiteSpace: 'pre-wrap',
                            maxHeight: isExpanded ? 'none' : '110px',
                            overflowY: 'auto'
                          }}
                        >
                          {quote.generated_caption}
                        </div>

                        {quote.generated_caption.length > 250 && (
                          <button
                            onClick={() => setExpandedCaptionId(isExpanded ? null : quote.id)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#38bdf8',
                              fontSize: '0.7rem',
                              cursor: 'pointer',
                              padding: 0,
                              textAlign: 'left'
                            }}
                          >
                            {isExpanded ? 'Recolher legenda ▲' : 'Ver legenda completa ▼'}
                          </button>
                        )}
                      </div>
                    )}

                    {/* CARD FOOTER ACTIONS */}
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        paddingTop: '10px',
                        borderTop: '1px solid rgba(255, 255, 255, 0.05)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {/* COPIAR CITAÇÃO */}
                        <button
                          onClick={() => {
                            const full = `“${quote.quote_text}”\n— ${quote.author} (${quote.book_title})`;
                            copyToClipboard(full, `quote-${quote.id}`);
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 9px', fontSize: '0.74rem' }}
                          title="Copiar texto da citação e autor"
                        >
                          {copiedId === `quote-${quote.id}` ? <Check size={13} color="var(--success)" /> : <Copy size={13} />}
                          <span>{copiedId === `quote-${quote.id}` ? 'Copiado' : 'Copiar Frase'}</span>
                        </button>

                        {/* GERAR LEGENDA DNZZ */}
                        <button
                          onClick={() => handleGenerateCaption(quote.id)}
                          disabled={isGenerating}
                          className="btn btn-secondary btn-sm"
                          style={{
                            padding: '5px 9px',
                            fontSize: '0.74rem',
                            border: '1px solid rgba(212, 175, 55, 0.4)',
                            color: '#fef08a',
                            background: 'rgba(212, 175, 55, 0.12)'
                          }}
                          title="Gera a legenda contraintuitiva com diretrizes do Manifesto DNZZ"
                        >
                          <Sparkles size={13} className={isGenerating ? 'spinning' : ''} color="#eab308" />
                          <span>{isGenerating ? 'Gerando...' : hasCaption ? 'Regerar Legenda' : 'Gerar Legenda DNZZ'}</span>
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {/* SALVAR NO NOTION (SE TIVER LEGENDA) */}
                        {hasCaption && (
                          <button
                            onClick={() => handlePublishNotion(quote.id)}
                            disabled={isPublishing}
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '5px 9px',
                              fontSize: '0.74rem',
                              border: '1px solid rgba(56, 189, 248, 0.4)',
                              color: '#38bdf8',
                              background: 'rgba(56, 189, 248, 0.1)'
                            }}
                            title="Salva como página estruturada no seu Notion"
                          >
                            <Send size={12} className={isPublishing ? 'spinning' : ''} />
                            <span>{isPublishing ? 'Enviando...' : 'Notion'}</span>
                          </button>
                        )}

                        {/* TOGGLE STATUS (POSTADO / DISPONIVEL) */}
                        <button
                          onClick={() => handleToggleStatus(quote)}
                          className="btn btn-secondary btn-sm"
                          style={{
                            padding: '5px 9px',
                            fontSize: '0.74rem',
                            border: isPosted ? '1px solid rgba(168, 85, 247, 0.4)' : '1px solid rgba(34, 197, 94, 0.4)',
                            color: isPosted ? '#c084fc' : '#4ade80',
                            background: isPosted ? 'rgba(168, 85, 247, 0.1)' : 'rgba(34, 197, 94, 0.1)'
                          }}
                          title={isPosted ? 'Retornar para disponíveis' : 'Marcar que já foi publicado no feed'}
                        >
                          <CheckCircle2 size={13} />
                          <span>{isPosted ? 'Já Postado' : 'Marcar Postado'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* PAGINATION FOOTER */}
        <div
          style={{
            padding: '12px 24px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(15, 23, 42, 0.75)',
            fontSize: '0.82rem',
            color: '#94a3b8'
          }}
        >
          <div>
            Mostrando <strong>{quotes.length}</strong> de <strong>{totalQuotes}</strong> citações
            {selectedTheme !== 'all' && <span> no tema <em>{selectedTheme}</em></span>}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <ChevronLeft size={14} />
              <span>Anterior</span>
            </button>

            <span>
              Página <strong>{page}</strong> de <strong>{totalPages || 1}</strong>
            </span>

            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || loading}
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <span>Próxima</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

