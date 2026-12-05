import React, { useState, useEffect, useCallback } from 'react';
import {
  Brain,
  X,
  Sparkles,
  Check,
  Power,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  Feather,
  FileText,
  RefreshCw,
  Save,
  RotateCcw,
} from 'lucide-react';

const API_BASE = 'http://localhost:8000/api';

export default function StyleMemoryModal({
  isOpen,
  onClose,
  addToast,
  initialPrefill = null,
}) {
  const [activeCategory, setActiveCategory] = useState('roteiro');
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({
    roteiro: 0,
    roteiro_active: 0,
    descricao: 0,
    descricao_active: 0,
  });
  const [loading, setLoading] = useState(false);

  // Diff Form state
  const [originalText, setOriginalText] = useState('');
  const [correctedText, setCorrectedText] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [learning, setLearning] = useState(false);

  // Inline Edit & Diff Expand state
  const [editingId, setEditingId] = useState(null);
  const [editRuleValue, setEditRuleValue] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [expandedDiffId, setExpandedDiffId] = useState(null);
  const [showManualForm, setShowManualForm] = useState(Boolean(initialPrefill));
  const [justLearnedRule, setJustLearnedRule] = useState('');

  const fetchLearnings = useCallback(async (cat = activeCategory) => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/style-memory?category=${cat}`);
      if (!res.ok) throw new Error('Falha ao carregar memória de estilo');
      const data = await res.json();
      setItems(data.items || []);
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      addToast?.(err.message || 'Erro ao buscar regras de estilo', 'danger');
    } finally {
      setLoading(false);
    }
  }, [activeCategory, addToast]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialPrefill && initialPrefill.category) {
      const cat = initialPrefill.category === 'roteiro' ? 'roteiro' : 'descricao';
      setActiveCategory(cat);
      setOriginalText(initialPrefill.original_text || '');
      setCorrectedText(initialPrefill.original_text || '');
      setCustomNote(initialPrefill.custom_note || '');
      fetchLearnings(cat);
    } else {
      fetchLearnings(activeCategory);
    }
  }, [isOpen, initialPrefill]);

  useEffect(() => {
    if (isOpen) {
      fetchLearnings(activeCategory);
    }
  }, [activeCategory, isOpen, fetchLearnings]);

  if (!isOpen) return null;

  const handleLearnSubmit = async (e) => {
    e.preventDefault();
    if (!originalText.trim() || !correctedText.trim()) {
      addToast?.('Cole tanto o texto original da IA quanto o texto corrigido por você.', 'warning');
      return;
    }
    if (originalText.trim() === correctedText.trim() && !customNote.trim()) {
      addToast?.('Edite o texto à direita para que a IA identifique o que você mudou.', 'warning');
      return;
    }

    setLearning(true);
    try {
      const res = await fetch(`${API_BASE}/style-memory/learn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: activeCategory,
          original_text: originalText,
          corrected_text: correctedText,
          custom_note: customNote || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Erro ao analisar diferença');
      }
      const newRule = data?.item?.learned_rule || '';
      setJustLearnedRule(newRule);
      addToast?.(`Nova regra aprendida para ${activeCategory === 'roteiro' ? 'Roteiros' : 'Descrições'}!`, 'success');
      setOriginalText('');
      setCorrectedText('');
      setCustomNote('');
      setShowManualForm(false);
      await fetchLearnings(activeCategory);
    } catch (err) {
      addToast?.(err.message || 'Falha ao aprender regra de estilo', 'danger');
    } finally {
      setLearning(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      const res = await fetch(`${API_BASE}/style-memory/${item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !item.is_active }),
      });
      if (!res.ok) throw new Error('Falha ao atualizar status da regra');
      addToast?.(
        !item.is_active ? 'Regra ativada nos prompts futuros.' : 'Regra pausada temporariamente.',
        'info'
      );
      await fetchLearnings(activeCategory);
    } catch (err) {
      addToast?.(err.message, 'danger');
    }
  };

  const handleSaveRuleEdit = async (id) => {
    if (!editRuleValue.trim()) {
      addToast?.('A regra não pode ficar vazia.', 'warning');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await fetch(`${API_BASE}/style-memory/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ learned_rule: editRuleValue.trim() }),
      });
      if (!res.ok) throw new Error('Erro ao salvar regra editada');
      addToast?.('Regra atualizada!', 'success');
      setEditingId(null);
      setEditRuleValue('');
      await fetchLearnings(activeCategory);
    } catch (err) {
      addToast?.(err.message, 'danger');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/style-memory/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Erro ao remover regra');
      addToast?.('Regra removida da memória.', 'info');
      await fetchLearnings(activeCategory);
    } catch (err) {
      addToast?.(err.message, 'danger');
    }
  };

  const isRoteiro = activeCategory === 'roteiro';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(2, 6, 23, 0.85)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '1080px',
          maxHeight: '92vh',
          background: 'linear-gradient(160deg, #0f172a 0%, #020617 100%)',
          border: '1px solid rgba(168, 85, 247, 0.35)',
          borderRadius: '16px',
          boxShadow: '0 25px 60px rgba(0,0,0,0.75)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f8fafc',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(15, 23, 42, 0.9)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(168,85,247,0.28), rgba(56,189,248,0.22))',
                border: '1px solid rgba(168,85,247,0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Brain size={22} color="#e879f9" />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 700, color: '#fff' }}>
                Memória de Estilo DNZZ — Aprendizado por Correção (Antes × Depois)
              </h2>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                Compare textos da IA com suas revisões reais. As regras aprovadas moldam automaticamente futuros Roteiros e Descrições.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.12)',
              color: '#cbd5e1',
              borderRadius: '8px',
              padding: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
            }}
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Category Tabs */}
        <div
          style={{
            padding: '12px 24px',
            display: 'flex',
            gap: '10px',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            background: 'rgba(2, 6, 23, 0.55)',
            flexWrap: 'wrap',
          }}
        >
          <button
            onClick={() => setActiveCategory('roteiro')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.86rem',
              border: isRoteiro ? '1px solid #d4af37' : '1px solid rgba(255,255,255,0.1)',
              background: isRoteiro
                ? 'linear-gradient(135deg, rgba(212,175,55,0.22), rgba(180,83,9,0.22))'
                : 'rgba(255,255,255,0.03)',
              color: isRoteiro ? '#fef08a' : '#94a3b8',
            }}
          >
            <Feather size={16} color={isRoteiro ? '#facc15' : '#64748b'} />
            <span>🎙️ Roteiros de Vídeo</span>
            <span
              style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(0,0,0,0.4)',
                color: isRoteiro ? '#fde047' : '#cbd5e1',
              }}
            >
              {counts.roteiro_active} ativas / {counts.roteiro}
            </span>
          </button>

          <button
            onClick={() => setActiveCategory('descricao')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              borderRadius: '10px',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.86rem',
              border: !isRoteiro ? '1px solid #a855f7' : '1px solid rgba(255,255,255,0.1)',
              background: !isRoteiro
                ? 'linear-gradient(135deg, rgba(168,85,247,0.25), rgba(99,102,241,0.25))'
                : 'rgba(255,255,255,0.03)',
              color: !isRoteiro ? '#f3e8ff' : '#94a3b8',
            }}
          >
            <FileText size={16} color={!isRoteiro ? '#c084fc' : '#64748b'} />
            <span>✒️ Descrições & Legendas de Post</span>
            <span
              style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '999px',
                background: 'rgba(0,0,0,0.4)',
                color: !isRoteiro ? '#e879f9' : '#cbd5e1',
              }}
            >
              {counts.descricao_active} ativas / {counts.descricao}
            </span>
          </button>
        </div>

        {/* Body Scrollable */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px 24px',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
          }}
        >
          {justLearnedRule && (
            <div
              role="status"
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: 'rgba(16, 185, 129, 0.14)',
                border: '1px solid rgba(52, 211, 153, 0.45)',
                color: '#a7f3d0',
                fontSize: '0.84rem',
              }}
            >
              <strong>✅ Regra salva e ativada:</strong> {justLearnedRule}
            </div>
          )}

          {/* Toggle Manual Diff Form (collapsed by default so main flow stays in Step 3) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
              Dica: no <strong>Estúdio (Passo 3)</strong>, basta editar o texto e clicar em <em>Aprender com minha correção</em>.
            </span>
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              style={{
                padding: '7px 12px',
                borderRadius: '8px',
                border: '1px solid rgba(168,85,247,0.45)',
                background: showManualForm ? 'rgba(168,85,247,0.22)' : 'rgba(255,255,255,0.04)',
                color: '#e9d5ff',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {showManualForm ? 'Fechar formulário manual' : '+ Ensinar regra manualmente (Antes × Depois)'}
            </button>
          </div>

          {/* Diff Form (collapsible) */}
          {showManualForm && (
          <form
            onSubmit={handleLearnSubmit}
            style={{
              background: 'rgba(15, 23, 42, 0.72)',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '12px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={16} color={isRoteiro ? '#facc15' : '#c084fc'} />
                <span>
                  Ensinar IA em: {isRoteiro ? 'Roteiros (Fala e Estrutura)' : 'Descrições & Legendas'}
                </span>
              </div>
              {(originalText || correctedText) && (
                <button
                  type="button"
                  onClick={() => {
                    setOriginalText('');
                    setCorrectedText('');
                    setCustomNote('');
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#94a3b8',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <RotateCcw size={12} />
                  Limpar campos
                </button>
              )}
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: '#fca5a5' }}>
                  1. Texto Original da IA (Antes)
                </label>
                <textarea
                  rows={6}
                  value={originalText}
                  onChange={(e) => setOriginalText(e.target.value)}
                  placeholder={
                    isRoteiro
                      ? 'Cole aqui o roteiro/fala que a IA gerou...'
                      : 'Cole aqui a legenda/descrição que a IA gerou...'
                  }
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(2, 6, 23, 0.85)',
                    border: '1px solid rgba(248, 113, 113, 0.35)',
                    color: '#f1f5f9',
                    fontSize: '0.84rem',
                    lineHeight: 1.5,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.76rem', fontWeight: 600, color: '#86efac' }}>
                  2. Seu Texto Corrigido (Depois — como você quer que fique)
                </label>
                <textarea
                  rows={6}
                  value={correctedText}
                  onChange={(e) => setCorrectedText(e.target.value)}
                  placeholder={
                    isRoteiro
                      ? 'Cole ou edite aqui exatamente como você falou/corrigiu o roteiro...'
                      : 'Cole ou edite aqui exatamente como você publicou a legenda...'
                  }
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    background: 'rgba(2, 6, 23, 0.85)',
                    border: '1px solid rgba(74, 222, 128, 0.35)',
                    color: '#f1f5f9',
                    fontSize: '0.84rem',
                    lineHeight: 1.5,
                    resize: 'vertical',
                    fontFamily: 'inherit',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Observação opcional (ex: 'Evitar palavras corporativas', 'Abrir sempre com frase curta')"
                style={{
                  flex: '1 1 280px',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  background: 'rgba(2, 6, 23, 0.85)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  color: '#f8fafc',
                  fontSize: '0.82rem',
                }}
              />
              <button
                type="submit"
                disabled={learning}
                className="btn btn-primary"
                style={{
                  background: isRoteiro
                    ? 'linear-gradient(135deg, #d97706, #b45309)'
                    : 'linear-gradient(135deg, #a855f7, #6366f1)',
                  padding: '10px 18px',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  border: 'none',
                  borderRadius: '8px',
                  color: '#fff',
                  cursor: learning ? 'wait' : 'pointer',
                }}
              >
                {learning ? <RefreshCw size={15} className="spin" /> : <Sparkles size={15} />}
                <span>
                  {learning ? 'Analisando Diferença...' : '✨ Analisar Diferença e Aprender Regra'}
                </span>
              </button>
            </div>
          </form>
          )}

          {/* Learned Rules List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 700, color: '#e2e8f0' }}>
                Regras Aprendidas para {isRoteiro ? 'Roteiros' : 'Descrições & Legendas'} ({items.length})
              </h3>
              <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                Apenas regras marcadas como Ativas são injetadas nos prompts da IA.
              </span>
            </div>

            {loading ? (
              <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8', fontSize: '0.86rem' }}>
                Carregando memória de estilo...
              </div>
            ) : items.length === 0 ? (
              <div
                style={{
                  padding: '28px',
                  textAlign: 'center',
                  borderRadius: '10px',
                  border: '1px dashed rgba(255,255,255,0.14)',
                  color: '#94a3b8',
                  fontSize: '0.85rem',
                }}
              >
                Nenhuma regra aprendida nesta categoria ainda. Cole um exemplo Antes × Depois acima para começar!
              </div>
            ) : (
              items.map((item) => {
                const isEditing = editingId === item.id;
                const isDiffOpen = expandedDiffId === item.id;

                return (
                  <div
                    key={item.id}
                    style={{
                      background: item.is_active
                        ? 'rgba(30, 41, 59, 0.72)'
                        : 'rgba(15, 23, 42, 0.45)',
                      border: item.is_active
                        ? `1px solid ${isRoteiro ? 'rgba(212,175,55,0.4)' : 'rgba(168,85,247,0.4)'}`
                        : '1px solid rgba(255,255,255,0.08)',
                      borderRadius: '10px',
                      padding: '14px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      opacity: item.is_active ? 1 : 0.68,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: '260px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '999px',
                              background: item.is_active
                                ? 'rgba(34, 197, 94, 0.16)'
                                : 'rgba(148, 163, 184, 0.14)',
                              color: item.is_active ? '#4ade80' : '#94a3b8',
                              border: item.is_active
                                ? '1px solid rgba(34, 197, 94, 0.35)'
                                : '1px solid rgba(148, 163, 184, 0.25)',
                            }}
                          >
                            {item.is_active ? '● ATIVA NOS PROMPTS' : '○ PAUSADA'}
                          </span>
                          <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            #{item.id}
                          </span>
                        </div>

                        {isEditing ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <textarea
                              rows={3}
                              value={editRuleValue}
                              onChange={(e) => setEditRuleValue(e.target.value)}
                              style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: '6px',
                                background: '#020617',
                                border: '1px solid rgba(168,85,247,0.5)',
                                color: '#fff',
                                fontSize: '0.85rem',
                                fontFamily: 'inherit',
                              }}
                            />
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                onClick={() => handleSaveRuleEdit(item.id)}
                                disabled={savingEdit}
                                className="btn btn-primary btn-sm"
                                style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem' }}
                              >
                                <Save size={13} />
                                <span>{savingEdit ? 'Salvando...' : 'Salvar Regra'}</span>
                              </button>
                              <button
                                onClick={() => {
                                  setEditingId(null);
                                  setEditRuleValue('');
                                }}
                                className="btn btn-secondary btn-sm"
                                style={{ fontSize: '0.76rem' }}
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#f8fafc', lineHeight: 1.45 }}>
                              {item.learned_rule}
                            </div>
                            {item.rationale && (
                              <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '4px' }}>
                                💡 Diagnóstico: {item.rationale}
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => handleToggleActive(item)}
                          className="btn btn-secondary btn-sm"
                          style={{
                            padding: '5px 9px',
                            fontSize: '0.74rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            color: item.is_active ? '#fbbf24' : '#4ade80',
                          }}
                          title={item.is_active ? 'Pausar aplicação desta regra' : 'Ativar regra nos prompts'}
                        >
                          <Power size={13} />
                          <span>{item.is_active ? 'Pausar' : 'Ativar'}</span>
                        </button>

                        <button
                          onClick={() => setExpandedDiffId(isDiffOpen ? null : item.id)}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 9px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                          title="Visualizar exemplo Antes × Depois"
                        >
                          {isDiffOpen ? <EyeOff size={13} /> : <Eye size={13} />}
                          <span>{isDiffOpen ? 'Ocultar Diff' : 'Ver Diff'}</span>
                        </button>

                        <button
                          onClick={() => {
                            setEditingId(item.id);
                            setEditRuleValue(item.learned_rule);
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 9px', fontSize: '0.74rem', display: 'flex', alignItems: 'center', gap: '5px' }}
                          title="Editar texto da regra manualmente"
                        >
                          <Edit3 size={13} />
                        </button>

                        <button
                          onClick={() => handleDelete(item.id)}
                          className="btn btn-secondary btn-sm"
                          style={{
                            padding: '5px 9px',
                            fontSize: '0.74rem',
                            color: '#f87171',
                            borderColor: 'rgba(248, 113, 113, 0.3)',
                          }}
                          title="Excluir aprendizado"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    {isDiffOpen && (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                          gap: '10px',
                          paddingTop: '10px',
                          borderTop: '1px solid rgba(255,255,255,0.08)',
                        }}
                      >
                        <div
                          style={{
                            background: 'rgba(127, 29, 29, 0.22)',
                            border: '1px solid rgba(248, 113, 113, 0.25)',
                            borderRadius: '8px',
                            padding: '10px',
                          }}
                        >
                          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#fca5a5', marginBottom: '4px' }}>
                            ANTES (IA)
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#cbd5e1', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                            {item.original_text}
                          </div>
                        </div>

                        <div
                          style={{
                            background: 'rgba(20, 83, 45, 0.22)',
                            border: '1px solid rgba(74, 222, 128, 0.25)',
                            borderRadius: '8px',
                            padding: '10px',
                          }}
                        >
                          <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#86efac', marginBottom: '4px' }}>
                            DEPOIS (CORRIGIDO POR VOCÊ)
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#f1f5f9', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                            {item.corrected_text}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

