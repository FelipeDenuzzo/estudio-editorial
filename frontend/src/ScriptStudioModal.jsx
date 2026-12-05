import React, { useState, useEffect } from 'react';
import {
  X,
  Sparkles,
  BookOpen,
  Film,
  Camera,
  Copy,
  Check,
  Send,
  ExternalLink,
  RefreshCw,
  Clock,
  Layers,
  Feather,
  Sliders,
  ChevronRight,
  Brain
} from 'lucide-react';

const API_BASE = '/api';

export default function ScriptStudioModal({
  isOpen,
  onClose,
  initialPauta = '',
  notionDatabaseId = '',
  addToast,
  onOpenStyleMemory
}) {
  const [notionSourceId, setNotionSourceId] = useState(notionDatabaseId || '');
  const [loadingPautas, setLoadingPautas] = useState(false);
  const [pautas, setPautas] = useState([]);
  const [selectedPautaTitle, setSelectedPautaTitle] = useState(initialPauta || '');
  const [customPautaContext, setCustomPautaContext] = useState('');
  const [customInstructions, setCustomInstructions] = useState('');
  const [durationTarget, setDurationTarget] = useState('60s');
  const [selectedProvider, setSelectedProvider] = useState('gemini');
  const [generating, setGenerating] = useState(false);
  const [generatedScript, setGeneratedScript] = useState(null);
  const [savingNotion, setSavingNotion] = useState(false);
  const [savedNotionUrl, setSavedNotionUrl] = useState(null);
  const [copiedSection, setCopiedSection] = useState(null);

  useEffect(() => {
    if (notionDatabaseId && !notionSourceId) {
      setNotionSourceId(notionDatabaseId);
    }
  }, [notionDatabaseId]);

  useEffect(() => {
    if (initialPauta) {
      setSelectedPautaTitle(initialPauta);
    }
  }, [initialPauta]);

  if (!isOpen) return null;

  const handleFetchPautas = async () => {
    if (!notionSourceId.trim()) {
      addToast('Insira o link ou ID da página/banco do Notion com suas pautas.', 'warning');
      return;
    }
    setLoadingPautas(true);
    try {
      const res = await fetch(`${API_BASE}/scripts/pautas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page_or_db_id: notionSourceId.trim() })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setPautas(data.pautas || []);
        addToast(`${data.count} pautas/temas localizados no Notion!`, 'success');
      } else {
        addToast(data.detail || 'Não foi possível ler pautas do Notion. Verifique as permissões da página.', 'danger');
      }
    } catch (e) {
      addToast(`Erro ao carregar pautas: ${e.message}`, 'danger');
    } finally {
      setLoadingPautas(false);
    }
  };

  const handleGenerateScript = async () => {
    if (!selectedPautaTitle.trim()) {
      addToast('Selecione ou digite um tema/pauta para gerar o roteiro.', 'warning');
      return;
    }
    setGenerating(true);
    setGeneratedScript(null);
    setSavedNotionUrl(null);
    try {
      const res = await fetch(`${API_BASE}/scripts/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pauta_title: selectedPautaTitle.trim(),
          pauta_context: customPautaContext.trim() || undefined,
          custom_instructions: customInstructions.trim() || undefined,
          duration_target: durationTarget,
          provider: selectedProvider
        })
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setGeneratedScript(data.script);
        addToast(`Roteiro autoral gerado com sucesso via ${data.script.provider_used || selectedProvider}!`, 'success');
      } else {
        addToast(data.detail || 'Erro ao gerar roteiro cinematográfico.', 'danger');
      }
    } catch (e) {
      addToast(`Falha na comunicação: ${e.message}`, 'danger');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveToNotion = async () => {
    if (!generatedScript) return;
    setSavingNotion(true);
    try {
      const res = await fetch(`${API_BASE}/scripts/save-notion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          script_data: generatedScript,
          target_page_id: notionSourceId || undefined
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSavedNotionUrl(data.notion_url);
        addToast('Roteiro salvo e formatado no Notion com sucesso!', 'success');
      } else {
        addToast(data.detail || 'Erro ao salvar roteiro no Notion.', 'danger');
      }
    } catch (e) {
      addToast(`Erro ao salvar no Notion: ${e.message}`, 'danger');
    } finally {
      setSavingNotion(false);
    }
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedSection(key);
    addToast('Copiado para a área de transferência!', 'success');
    setTimeout(() => setCopiedSection(null), 2500);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1100 }}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '1100px',
          width: '95%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(145deg, #090e17 0%, #0d1527 100%)',
          border: '1px solid rgba(212, 175, 55, 0.35)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.85), 0 0 35px rgba(212, 175, 55, 0.15)',
          padding: 0,
          overflow: 'hidden'
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 24px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(0,0,0,0.4)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #d4af37, #854d0e)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 15px rgba(212, 175, 55, 0.3)'
            }}>
              <Feather size={20} color="#000" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#fff', fontWeight: 700, letterSpacing: '0.3px' }}>
                Roteirizador Autoral DNZZ
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                Conceito de Cinema, Tarô Arquetípico e Cadência Reflexiva a partir de Pautas do Notion
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn btn-secondary"
            style={{ padding: '6px', borderRadius: '50%', width: '32px', height: '32px' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Body (2 columns: Left Inputs, Right Output) */}
        <div style={{ display: 'grid', gridTemplateColumns: '420px 1fr', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          {/* Left Column: Pautas & Parametros */}
          <div style={{
            padding: '20px',
            borderRight: '1px solid rgba(255, 255, 255, 0.08)',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            background: 'rgba(0, 0, 0, 0.2)'
          }}>
            {/* Notion Source Card */}
            <div style={{ background: 'rgba(255, 255, 255, 0.03)', border: '1px solid rgba(255, 255, 255, 0.06)', borderRadius: '8px', padding: '12px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#d4af37', textTransform: 'uppercase', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <BookOpen size={13} />
                <span>Página ou Banco de Pautas do Notion</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                <input
                  type="text"
                  placeholder="ID ou Link da Página/Base de Pautas"
                  value={notionSourceId}
                  onChange={(e) => setNotionSourceId(e.target.value)}
                  style={{
                    flex: 1,
                    background: 'rgba(0,0,0,0.5)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '6px',
                    padding: '7px 10px',
                    color: '#fff',
                    fontSize: '0.8rem'
                  }}
                />
                <button
                  onClick={handleFetchPautas}
                  disabled={loadingPautas}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                >
                  {loadingPautas ? <RefreshCw size={12} className="spin" /> : <RefreshCw size={12} />}
                  <span>Ler</span>
                </button>
              </div>

              {/* Pautas detectadas */}
              {pautas.length > 0 && (
                <div style={{ marginTop: '10px' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginBottom: '5px' }}>
                    Selecione uma pauta encontrada ({pautas.length}):
                  </div>
                  <div style={{ maxHeight: '130px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {pautas.map((p, idx) => (
                      <div
                        key={p.id || idx}
                        onClick={() => setSelectedPautaTitle(p.title)}
                        style={{
                          padding: '6px 8px',
                          borderRadius: '5px',
                          background: selectedPautaTitle === p.title ? 'rgba(212, 175, 55, 0.2)' : 'rgba(255,255,255,0.02)',
                          border: selectedPautaTitle === p.title ? '1px solid #d4af37' : '1px solid rgba(255,255,255,0.04)',
                          cursor: 'pointer',
                          fontSize: '0.76rem',
                          color: selectedPautaTitle === p.title ? '#fff' : '#cbd5e1',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
                        {p.tags?.length > 0 && (
                          <span style={{ fontSize: '0.66rem', color: '#d4af37', background: 'rgba(212,175,55,0.1)', padding: '1px 5px', borderRadius: '4px' }}>
                            {p.tags[0]}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Tema ou Pauta Escolhida */}
            <div>
              <label style={{ fontSize: '0.76rem', fontWeight: 600, color: '#e2e8f0', display: 'block', marginBottom: '5px' }}>
                Tema / Pauta Central:
              </label>
              <textarea
                rows={2}
                placeholder="Ex: A mentira da fuga o que a dor esconde de você"
                value={selectedPautaTitle}
                onChange={(e) => setSelectedPautaTitle(e.target.value)}
                style={{
                  width: '100%',
                  background: 'rgba(0,0,0,0.5)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '6px',
                  padding: '8px 10px',
                  color: '#fff',
                  fontSize: '0.82rem',
                  lineHeight: 1.4,
                  resize: 'none'
                }}
              />
            </div>

            {/* Modelo de IA & Duração */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: '4px' }}>
                  🧠 Modelo de IA:
                </label>
                <select
                  value={selectedProvider}
                  onChange={(e) => setSelectedProvider(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(0,0,0,0.6)',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '6px',
                    padding: '7px 8px',
                    color: '#fff',
                    fontSize: '0.78rem'
                  }}
                >
                  <option value="gemini">Gemini 2.5 Flash</option>
                  <option value="claude">Claude 3.5 Sonnet</option>
                  <option value="perplexity">Perplexity Sonar Pro</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: '4px' }}>
                  ⏱️ Tempo Alvo:
                </label>
                <select
                  value={durationTarget}
                  onChange={(e) => setDurationTarget(e.target.value)}
                  style={{
                    width: '100%',
                    background: 'rgba(0,0,0,0.6)',
                    border: '1px solid rgba(255,255,255,0.15)',
                    borderRadius: '6px',
                    padding: '7px 8px',
                    color: '#fff',
                    fontSize: '0.78rem'
                  }}
                >
                  <option value="30s">30 segundos</option>
                  <option value="60s">60 segundos (Padrão)</option>
                  <option value="90s">90 segundos</option>
                </select>
              </div>
            </div>

            {/* Diretrizes Específicas */}
            <div>
              <label style={{ fontSize: '0.74rem', fontWeight: 600, color: '#94a3b8', display: 'block', marginBottom: '4px' }}>
                Diretrizes Específicas / Tom Desejado:
              </label>
              <input
                type="text"
                placeholder="Ex: Focar no silêncio entre as frases, arquétipo do Eremita"
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
                style={{
                  width: '100%',
                  background: 'rgba(0,0,0,0.5)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '6px',
                  padding: '7px 10px',
                  color: '#fff',
                  fontSize: '0.78rem'
                }}
              />
            </div>

            {/* Action Generate Button */}
            <button
              onClick={handleGenerateScript}
              disabled={generating}
              className="btn btn-primary"
              style={{
                marginTop: 'auto',
                background: 'linear-gradient(135deg, #d4af37 0%, #b45309 100%)',
                borderColor: '#d4af37',
                color: '#000',
                fontWeight: 700,
                padding: '11px 16px',
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 15px rgba(212, 175, 55, 0.35)'
              }}
            >
              {generating ? <RefreshCw size={15} className="spin" color="#000" /> : <Sparkles size={15} color="#000" />}
              <span>{generating ? 'Escrevendo Roteiro DNZZ...' : '✨ Gerar Roteiro Cinematográfico'}</span>
            </button>
          </div>

          {/* Right Column: Visualização do Roteiro */}
          <div style={{
            padding: '24px',
            overflowY: 'auto',
            background: 'rgba(0,0,0,0.4)',
            display: 'flex',
            flexDirection: 'column',
            gap: '18px'
          }}>
            {!generatedScript && !generating && (
              <div style={{
                margin: 'auto',
                textAlign: 'center',
                padding: '40px 20px',
                maxWidth: '460px',
                color: '#64748b'
              }}>
                <Film size={44} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
                <h4 style={{ color: '#cbd5e1', fontSize: '1.05rem', marginBottom: '8px' }}>
                  Pronto para Roteirizar
                </h4>
                <p style={{ fontSize: '0.82rem', lineHeight: 1.5 }}>
                  Selecione uma pauta do Notion ou digite um tema. A IA formulará o roteiro completo com direção cênica, tom de voz, quebras de respiração e copy para publicação alinhadas ao Manifesto DNZZ.
                </p>
              </div>
            )}

            {generating && (
              <div style={{ margin: 'auto', textAlign: 'center', padding: '60px 20px' }}>
                <RefreshCw size={36} className="spin" color="#d4af37" style={{ margin: '0 auto 16px' }} />
                <h4 style={{ color: '#fff', fontSize: '1.1rem', marginBottom: '6px' }}>
                  Construindo Roteiro de Gravação...
                </h4>
                <p style={{ color: '#94a3b8', fontSize: '0.84rem' }}>
                  Alinhando arquétipos, iluminação, cadência de pausas e redação com {selectedProvider.toUpperCase()}.
                </p>
              </div>
            )}

            {generatedScript && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Title & Action Bar */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                  paddingBottom: '14px'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        color: '#d4af37',
                        background: 'rgba(212,175,55,0.15)',
                        padding: '2px 8px',
                        borderRadius: '4px'
                      }}>
                        {generatedScript.arquetipo_ou_simbolo || 'Arquétipo DNZZ'}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        via {generatedScript.provider_used || selectedProvider}
                      </span>
                    </div>
                    <h2 style={{ margin: 0, fontSize: '1.35rem', color: '#fff', fontWeight: 700 }}>
                      {generatedScript.titulo_roteiro}
                    </h2>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      onClick={handleSaveToNotion}
                      disabled={savingNotion}
                      className="btn btn-primary btn-sm"
                      style={{
                        background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                        borderColor: '#0284c7',
                        color: '#fff',
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      {savingNotion ? <RefreshCw size={13} className="spin" /> : <Send size={13} />}
                      <span>{savingNotion ? 'Salvando...' : 'Salvar no Notion'}</span>
                    </button>

                    {savedNotionUrl && (
                      <a
                        href={savedNotionUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-secondary btn-sm"
                        style={{ color: '#38bdf8', borderColor: 'rgba(56,189,248,0.4)', textDecoration: 'none' }}
                      >
                        <ExternalLink size={12} />
                        <span>Abrir no Notion</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Narrative Concept */}
                {generatedScript.conceito_narrativo && (
                  <div style={{
                    background: 'rgba(212, 175, 55, 0.06)',
                    borderLeft: '3px solid #d4af37',
                    padding: '10px 14px',
                    borderRadius: '0 8px 8px 0',
                    fontSize: '0.84rem',
                    color: '#fef08a',
                    fontStyle: 'italic'
                  }}>
                    "{generatedScript.conceito_narrativo}"
                  </div>
                )}

                {/* Photography & Camera Direction */}
                {generatedScript.direcao_de_arte_e_camera && (
                  <div style={{
                    background: 'rgba(255,255,255,0.02)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    borderRadius: '8px',
                    padding: '12px 16px'
                  }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Camera size={13} />
                      <span>Direção de Fotografia, Luz e Postura</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', fontSize: '0.78rem' }}>
                      <div>
                        <span style={{ color: '#94a3b8', fontWeight: 600 }}>Enquadramento: </span>
                        <span style={{ color: '#e2e8f0' }}>{generatedScript.direcao_de_arte_e_camera.enquadramento}</span>
                      </div>
                      <div>
                        <span style={{ color: '#94a3b8', fontWeight: 600 }}>Luz & Clima: </span>
                        <span style={{ color: '#e2e8f0' }}>{generatedScript.direcao_de_arte_e_camera.ambiente_e_luz}</span>
                      </div>
                      <div>
                        <span style={{ color: '#94a3b8', fontWeight: 600 }}>Tom & Postura: </span>
                        <span style={{ color: '#e2e8f0' }}>{generatedScript.direcao_de_arte_e_camera.tom_de_voz_e_atitude}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Scenes Breakdown */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#d4af37', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Film size={14} />
                      <span>Cenas & Roteiro Falado ({generatedScript.roteiro_cenas?.length || 0} takes)</span>
                    </div>
                    {onOpenStyleMemory && (
                      <button
                        type="button"
                        onClick={() => {
                          const scriptSpeech = (generatedScript.roteiro_cenas || [])
                            .map((c) => `[${c.etapa}] ${c.fala}`)
                            .join('\n\n');
                          onOpenStyleMemory('roteiro', scriptSpeech, `Roteiro: ${generatedScript.titulo_roteiro || ''}`);
                        }}
                        className="btn btn-secondary btn-sm"
                        style={{
                          padding: '3px 9px',
                          fontSize: '0.72rem',
                          border: '1px solid rgba(212, 175, 55, 0.4)',
                          color: '#fef08a',
                          background: 'rgba(212, 175, 55, 0.12)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px'
                        }}
                        title="Corrigir este roteiro e ensinar seu estilo para futuros roteiros"
                      >
                        <Brain size={12} color="#facc15" />
                        <span>Corrigir & Ensinar Roteiro</span>
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {generatedScript.roteiro_cenas?.map((cena, cIdx) => (
                      <div
                        key={cIdx}
                        style={{
                          background: 'rgba(0,0,0,0.5)',
                          border: '1px solid rgba(255,255,255,0.07)',
                          borderRadius: '8px',
                          padding: '12px 16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '6px'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#d4af37', background: 'rgba(212,175,55,0.1)', padding: '2px 6px', borderRadius: '4px' }}>
                              {cena.tempo}
                            </span>
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#fff' }}>
                              {cena.etapa}
                            </span>
                          </div>
                          {cena.enquadramento && (
                            <span style={{ fontSize: '0.7rem', color: '#94a3b8', fontStyle: 'italic' }}>
                              {cena.enquadramento}
                            </span>
                          )}
                        </div>

                        {/* Speech text */}
                        <div style={{ fontSize: '0.86rem', color: '#f1f5f9', lineHeight: 1.5, margin: '4px 0' }}>
                          "{cena.fala}"
                        </div>

                        {/* Scenic and breathing direction */}
                        {cena.indicacao_cenica && (
                          <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontStyle: 'italic', background: 'rgba(255,255,255,0.02)', padding: '4px 8px', borderRadius: '4px' }}>
                            🎬 Direção: {cena.indicacao_cenica}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ready-to-post Copy */}
                {generatedScript.copy_publicacao?.texto_legenda && (
                  <div style={{
                    background: 'rgba(0,0,0,0.4)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '8px',
                    padding: '14px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase' }}>
                        📝 Descrição Curta / Legenda do Post
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {onOpenStyleMemory && (
                          <button
                            type="button"
                            onClick={() => {
                              const tags = generatedScript.copy_publicacao?.hashtags || [];
                              let fullText = generatedScript.copy_publicacao.texto_legenda || '';
                              if (tags.length > 0 && !tags.some(t => fullText.includes(t))) {
                                fullText = `${fullText}\n\n${tags.join(' ')}`;
                              }
                              onOpenStyleMemory('descricao', fullText, `Legenda do roteiro: ${generatedScript.titulo_roteiro || ''}`);
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '2px 8px',
                              fontSize: '0.72rem',
                              height: '24px',
                              border: '1px solid rgba(168, 85, 247, 0.4)',
                              color: '#e9d5ff',
                              background: 'rgba(168, 85, 247, 0.14)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title="Corrigir esta descrição e ensinar a IA"
                          >
                            <Brain size={12} color="#c084fc" />
                            <span>Ensinar Descrição</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            const tags = generatedScript.copy_publicacao?.hashtags || [];
                            let fullText = generatedScript.copy_publicacao.texto_legenda || '';
                            if (tags.length > 0 && !tags.some(t => fullText.includes(t))) {
                              fullText = `${fullText}\n\n${tags.join(' ')}`;
                            }
                            copyToClipboard(fullText, 'copy');
                          }}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 8px', fontSize: '0.72rem', height: '24px' }}
                        >
                          {copiedSection === 'copy' ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
                          <span>{copiedSection === 'copy' ? 'Copiado!' : 'Copiar Descrição & #'}</span>
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.5, whiteSpace: 'pre-wrap', maxHeight: '150px', overflowY: 'auto' }}>
                      {generatedScript.copy_publicacao.texto_legenda}
                      {generatedScript.copy_publicacao.hashtags?.length > 0 && !generatedScript.copy_publicacao.hashtags.some(t => generatedScript.copy_publicacao.texto_legenda?.includes(t)) && (
                        <div style={{ marginTop: '8px', color: '#38bdf8', fontSize: '0.76rem' }}>
                          {generatedScript.copy_publicacao.hashtags.join(' ')}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
