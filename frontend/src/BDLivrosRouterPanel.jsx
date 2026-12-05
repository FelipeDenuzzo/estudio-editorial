import React, { useState, useEffect, useCallback } from 'react';
import { Brain, Copy, ExternalLink, Check, RotateCcw, Sparkles, AlertTriangle } from 'lucide-react';

const API_BASE = '/api';
const NOTEBOOKLM_URL = 'https://notebooklm.google.com/';

const QUESTION_TYPES = [
  { id: 'conexao', label: 'Conexão Geral', step: 'Geral', hint: '3 a 5 relações diretas do livro com o tema.' },
  { id: 'historia_metafora', label: 'História / Metáfora', step: 'Step 1', hint: 'Caso, estudo ou metáfora forte para abrir o roteiro.' },
  { id: 'quebra_de_mito', label: 'Quebra de Mito', step: 'Step 2', hint: 'Crenças comuns sobre o tema que o livro contradiz.' },
  { id: 'conceito_virada', label: 'Conceito-Virada', step: 'Step 3', hint: 'Conceito-chave que muda a perspectiva do público.' },
  { id: 'pratica', label: 'Prática Executável', step: 'Step 3', hint: 'Exercício simples e aplicável ainda hoje.' },
  { id: 'citacao', label: 'Citação Marcante', step: 'Geral', hint: 'Trecho forte do autor com capítulo ou página.' },
  { id: 'contraste', label: 'Contraste entre Autores', step: 'Geral', hint: 'Onde 2+ livros concordam ou divergem (exige 2+ livros).' },
  { id: 'desdobramento', label: 'Desdobramento', step: 'Rodada 2', hint: 'Aprofunda um ponto da resposta anterior do NotebookLM.' },
];

const OBJECTIVE_SUGGESTIONS = {
  obj1_espelho: ['historia_metafora', 'conexao'],
  obj2_quebra_crenca: ['quebra_de_mito'],
  obj3_valor_simbolico: ['citacao', 'conceito_virada'],
  obj4_autoridade_viva: ['contraste', 'conceito_virada'],
  obj5_pequeno_compromisso: ['pratica', 'conceito_virada'],
  obj6_compartilhamento: ['historia_metafora', 'conexao'],
};

function formatDateBr(isoDate) {
  if (!isoDate || isoDate.length < 10) return '';
  const [, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}`;
}

function parseNotebookLMBlocks(rawText) {
  let cleaned = (rawText || '').trim();
  if (!cleaned) return { blocks: [], usedFallback: false };

  // Remove sempre o último parágrafo (sugestão de próximos passos do NotebookLM)
  const paragraphs = cleaned.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length > 1) {
    cleaned = paragraphs.slice(0, -1).join('\n\n');
  }

  // Divide por marcador "Livro:" (aceita "- Livro:", "**Livro:**", "Livro:")
  const parts = cleaned.split(/(?=(?:^|\n)\s*(?:[-*]\s*)?(?:\*\*)?Livro\s*:)/i).map((p) => p.trim()).filter(Boolean);
  const matched = parts.filter((p) => /^(?:[-*]\s*)?(?:\*\*)?Livro\s*:/i.test(p));

  if (matched.length > 0) {
    return { blocks: matched, usedFallback: false };
  }
  return { blocks: [cleaned], usedFallback: true };
}

export default function BDLivrosRouterPanel({
  macroThemeKey,
  topicTitle,
  conceitoChave,
  perguntasPublico,
  selectedConteudos,
  selectedReadwise,
  selectedObjective,
  customInstructions,
  livrosLBlocks,
  setLivrosLBlocks,
  selectedLivrosL,
  setSelectedLivrosL,
  addToast,
}) {
  const [sugestoes, setSugestoes] = useState([]);
  const [loadingSugestoes, setLoadingSugestoes] = useState(false);
  const [rankingWithAI, setRankingWithAI] = useState(false);
  const [selectedBookNums, setSelectedBookNums] = useState([]);
  const [selectedTypes, setSelectedTypes] = useState(['historia_metafora', 'conexao']);
  const [generatedPrompt, setGeneratedPrompt] = useState('');
  const [generatingPrompt, setGeneratingPrompt] = useState(false);
  const [rawPaste, setRawPaste] = useState('');
  const [fallbackWarning, setFallbackWarning] = useState(false);
  const [lastUsoIds, setLastUsoIds] = useState([]);

  const macroThemeLabel = (macroThemeKey || '').replace(/_/g, ' ').trim();
  const hasCustomOrientation = Boolean((customInstructions || '').trim());

  const fetchSugestoes = useCallback(async () => {
    if (!macroThemeLabel) {
      setSugestoes([]);
      return;
    }
    setLoadingSugestoes(true);
    try {
      const params = new URLSearchParams({ tema: macroThemeLabel });
      if (topicTitle && topicTitle.trim()) {
        params.set('subtema', topicTitle.trim());
      }
      const r = await fetch(`${API_BASE}/bd-livros/sugestoes?${params.toString()}`);
      if (r.ok) {
        const data = await r.json();
        setSugestoes(Array.isArray(data) ? data : []);
      }
    } catch {
      // silent
    } finally {
      setLoadingSugestoes(false);
    }
  }, [macroThemeLabel, topicTitle]);

  const handleRankWithAI = async () => {
    setRankingWithAI(true);
    try {
      const r = await fetch(`${API_BASE}/bd-livros/rankear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tema: macroThemeLabel,
          subtema: topicTitle || '',
          objetivo: selectedObjective || 'obj1_espelho',
          instrucao_extra: customInstructions || '',
        }),
      });
      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        throw new Error(err.detail || 'Falha ao rankear livros com IA.');
      }
      const data = await r.json();
      setSugestoes(Array.isArray(data) ? data : []);
      addToast?.('Top 6 livros re-rankeados com IA para sua orientação!', 'success');
    } catch (e) {
      addToast?.(e.message || 'Erro ao rankear com IA.', 'error');
    } finally {
      setRankingWithAI(false);
    }
  };

  useEffect(() => {
    fetchSugestoes();
    setSelectedBookNums([]);
  }, [fetchSugestoes]);

  // Atualiza sugestão de tipos quando muda o objetivo
  useEffect(() => {
    const sug = OBJECTIVE_SUGGESTIONS[selectedObjective];
    if (sug) setSelectedTypes(sug);
  }, [selectedObjective]);

  const toggleBook = (num) => {
    setSelectedBookNums((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num]
    );
  };

  const toggleType = (id) => {
    setSelectedTypes((prev) => {
      if (prev.includes(id)) return prev.filter((t) => t !== id);
      if (prev.length >= 3) {
        addToast?.('Máximo de 3 tipos de pergunta por consulta.', 'warning');
        return prev;
      }
      return [...prev, id];
    });
  };

  const handleGeneratePrompt = async () => {
    if (selectedBookNums.length === 0) {
      addToast?.('Selecione pelo menos 1 livro da lista antes de gerar o prompt.', 'warning');
      return;
    }
    if (selectedTypes.includes('contraste') && selectedBookNums.length < 2) {
      addToast?.('O tipo "Contraste entre Autores" exige pelo menos 2 livros marcados.', 'warning');
      return;
    }
    setGeneratingPrompt(true);
    try {
      const r = await fetch(`${API_BASE}/bd-livros/prompt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tema: topicTitle || macroThemeLabel || 'Tema DNZZ',
          conceito_chave: conceitoChave || '',
          perguntas_publico: perguntasPublico || [],
          a_resumo: selectedConteudos || [],
          r_citacoes: selectedReadwise || [],
          objetivo: selectedObjective || 'obj1_espelho',
          livros: selectedBookNums,
          tipos: selectedTypes.length > 0 ? selectedTypes : ['conexao'],
          resposta_anterior: rawPaste || '',
        }),
      });
      if (!r.ok) throw new Error('Falha ao gerar prompt');
      const data = await r.json();
      const promptText = data.prompt || '';
      setGeneratedPrompt(promptText);
      try {
        await navigator.clipboard.writeText(promptText);
        addToast?.('Prompt copiado! Cole com Cmd+V no NotebookLM (marque apenas os livros escolhidos).', 'success');
      } catch {
        addToast?.('Prompt gerado abaixo. Copie manualmente para o NotebookLM.', 'info');
      }
    } catch (err) {
      addToast?.(`Erro ao gerar prompt: ${err.message}`, 'error');
    } finally {
      setGeneratingPrompt(false);
    }
  };

  const handleProcessReturn = async () => {
    const { blocks, usedFallback } = parseNotebookLMBlocks(rawPaste);
    if (blocks.length === 0) {
      addToast?.('Cole a resposta do NotebookLM antes de processar.', 'warning');
      return;
    }
    setFallbackWarning(usedFallback);
    setLivrosLBlocks(blocks);
    setSelectedLivrosL([]);

    // Registra uso se houver livros marcados
    if (selectedBookNums.length > 0) {
      try {
        const r = await fetch(`${API_BASE}/bd-livros/uso`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            livros: selectedBookNums,
            tema: macroThemeLabel || topicTitle || 'Tema livre',
            objetivo: selectedObjective || 'obj1_espelho',
            tipo_pergunta: selectedTypes[0] || 'conexao',
          }),
        });
        if (r.ok) {
          const data = await r.json();
          const ids = (data.registros || []).map((x) => x.id);
          setLastUsoIds(ids);
          fetchSugestoes();
        }
      } catch {
        // silent
      }
    }
    addToast?.(
      usedFallback
        ? 'Resposta fora do formato fixo: importada como bloco único [L1]. Marque-o abaixo se quiser usar.'
        : `${blocks.length} bloco(s) [L] importado(s). Marque abaixo os que deseja incluir no roteiro.`,
      usedFallback ? 'warning' : 'success'
    );
  };

  const handleUndoUso = async () => {
    if (lastUsoIds.length === 0) return;
    let removed = 0;
    for (const id of lastUsoIds) {
      try {
        const r = await fetch(`${API_BASE}/bd-livros/uso/${encodeURIComponent(id)}`, { method: 'DELETE' });
        if (r.ok) removed += 1;
      } catch {
        // silent
      }
    }
    setLastUsoIds([]);
    fetchSugestoes();
    addToast?.(`${removed} registro(s) de uso desfeito(s).`, 'info');
  };

  const handleUseLocalSheet = (book) => {
    const content = book.trecho_ficha
      ? `- Livro: ${book.titulo}\n- Tipo: conceito\n- Trecho ou paráfrase curta: ${book.trecho_ficha}`
      : `- Livro: ${book.titulo}\n- Gancho: ${book.gancho || '(sem gancho)'}`;
    setLivrosLBlocks((prev) => [...prev, content]);
    addToast?.(`Trecho local de "${book.titulo}" adicionado em [L]. Marque-o abaixo para incluir no roteiro.`, 'success');
  };

  const toggleLBlock = (block) => {
    setSelectedLivrosL((prev) =>
      prev.includes(block) ? prev.filter((b) => b !== block) : [...prev, block]
    );
  };

  return (
    <div
      className="studio-section"
      style={{
        marginTop: '14px',
        padding: '14px',
        borderRadius: '10px',
        border: '1px solid rgba(14,165,233,0.32)',
        background: 'rgba(14,165,233,0.05)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <h4 style={{ margin: 0 }}>
            2.2 Roteador BD Livros → NotebookLM → Insumo [L]
          </h4>
          {!loadingSugestoes && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 600,
                padding: '2px 9px',
                borderRadius: '999px',
                background: 'rgba(56,189,248,0.16)',
                color: '#7dd3fc',
                border: '1px solid rgba(56,189,248,0.35)',
              }}
            >
              {sugestoes.length} {sugestoes.length === 1 ? 'fonte relacionada' : 'fontes relacionadas'}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={hasCustomOrientation ? 'btn btn-primary' : 'btn btn-secondary'}
            onClick={handleRankWithAI}
            disabled={rankingWithAI || loadingSugestoes}
            title="Re-rankear os Top 6 livros usando IA considerando sua instrução extra e o Objetivo 2.1"
            style={{
              fontSize: '12px',
              padding: '6px 11px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              ...(hasCustomOrientation
                ? {
                    background: 'linear-gradient(135deg, #8b5cf6, #6366f1)',
                    border: '1px solid #a78bfa',
                    color: '#fff',
                  }
                : {}),
            }}
          >
            <Sparkles size={13} />
            <span>{rankingWithAI ? 'Rankeando...' : hasCustomOrientation ? 'Re-rankear p/ sua orientação (IA)' : 'Re-rankear com IA'}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ fontSize: '12px', padding: '6px 11px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => window.open(NOTEBOOKLM_URL, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink size={13} />
            <span>Abrir NotebookLM ↗</span>
          </button>
        </div>
      </div>

      {/* 1. Lista de livros sugeridos com nota + uso */}
      {loadingSugestoes ? (
        <p className="muted-hint" style={{ fontSize: '12px' }}>Carregando livros para "{macroThemeLabel}"...</p>
      ) : sugestoes.length === 0 ? (
        <div style={{ padding: '10px', borderRadius: '8px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)', fontSize: '12px' }}>
          Nenhum livro com conexão direta/indireta (notas 1 a 3) para <strong>{macroThemeLabel || 'este tema'}</strong>. Você pode trocar de objetivo acima ou seguir sem [L].
        </div>
      ) : (
        <div style={{ maxHeight: '210px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
          {sugestoes.map((b) => {
            const checked = selectedBookNums.includes(b.numero);
            const usoLabel = b.usos_total > 0
              ? `${b.usos_total}× (último: ${b.ultimo_uso?.tema || '?'}, ${formatDateBr(b.ultimo_uso?.data)})`
              : '0×';
            return (
              <div
                key={b.numero}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: checked
                    ? '1px solid #38bdf8'
                    : b.ranking_pos
                      ? '1px solid rgba(168,85,247,0.38)'
                      : '1px solid rgba(255,255,255,0.1)',
                  background: checked
                    ? 'rgba(56,189,248,0.12)'
                    : b.ranking_pos
                      ? 'rgba(168,85,247,0.06)'
                      : 'rgba(255,255,255,0.02)',
                }}
              >
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', flex: 1 }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleBook(b.numero)}
                    style={{ marginTop: '3px' }}
                  />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      {b.ranking_pos ? (
                        <span
                          style={{
                            fontSize: '10px',
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: '999px',
                            background: b.ranking_origem === 'ia_sob_demanda' ? 'rgba(139,92,246,0.28)' : 'rgba(168,85,247,0.22)',
                            color: '#d8b4fe',
                            border: '1px solid rgba(168,85,247,0.45)',
                          }}
                        >
                          ★ Top {b.ranking_pos} · Nota {b.ranking_nota}
                        </span>
                      ) : (
                        <span style={{
                          fontSize: '10px', fontWeight: 700, padding: '1px 6px', borderRadius: '999px',
                          background: b.nota === 1 ? 'rgba(16,185,129,0.22)' : b.nota === 2 ? 'rgba(59,130,246,0.22)' : 'rgba(245,158,11,0.22)',
                          color: b.nota === 1 ? '#6ee7b7' : b.nota === 2 ? '#93c5fd' : '#fcd34d',
                        }}>
                          Nota {b.nota}
                        </span>
                      )}
                      <strong style={{ fontSize: '13px' }}>{b.titulo}</strong>
                      <span style={{ fontSize: '11px', opacity: 0.72 }}>{usoLabel}</span>
                    </div>
                    {b.ranking_motivo && (
                      <div style={{ fontSize: '11.5px', color: '#e9d5ff', marginTop: '3px' }}>
                        {b.ranking_motivo}
                      </div>
                    )}
                    {b.gancho && (
                      <div style={{ fontSize: '11.5px', opacity: 0.75, marginTop: '2px' }}>{b.gancho}</div>
                    )}
                  </div>
                </label>
                <button
                  type="button"
                  className="btn btn-secondary"
                  title="Via expressa: usar trecho da ficha local direto como [L]"
                  style={{ fontSize: '11px', padding: '4px 8px', whiteSpace: 'nowrap' }}
                  onClick={() => handleUseLocalSheet(b)}
                >
                  + Ficha [L]
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. Tipos de pergunta (máx 3) */}
      <div
        style={{
          marginBottom: '14px',
          padding: '12px',
          borderRadius: '10px',
          border: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(255,255,255,0.02)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <div>
            <div style={{ fontSize: '13px', fontWeight: 700 }}>
              O que pedir ao NotebookLM? (Tipos de Pergunta)
            </div>
            <div className="muted-hint" style={{ fontSize: '11.5px', marginTop: '2px' }}>
              Escolha de 1 a 3 ângulos para montar o prompt. Os destacados como <strong>Sugerido</strong> combinam com o Objetivo 2.1.
            </div>
          </div>
          <span
            style={{
              fontSize: '11.5px',
              fontWeight: 600,
              padding: '3px 9px',
              borderRadius: '999px',
              background: 'rgba(56,189,248,0.16)',
              color: '#7dd3fc',
              border: '1px solid rgba(56,189,248,0.35)',
            }}
          >
            {selectedTypes.length}/3 selecionado{selectedTypes.length === 1 ? '' : 's'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '8px' }}>
          {QUESTION_TYPES.map((qt) => {
            const active = selectedTypes.includes(qt.id);
            const isSuggested = (OBJECTIVE_SUGGESTIONS[selectedObjective] || []).includes(qt.id);
            const needsMoreBooks = qt.id === 'contraste' && selectedBookNums.length < 2;
            return (
              <button
                key={qt.id}
                type="button"
                onClick={() => toggleType(qt.id)}
                style={{
                  textAlign: 'left',
                  padding: '10px 11px',
                  borderRadius: '9px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  border: active
                    ? '1.5px solid #38bdf8'
                    : isSuggested
                      ? '1px solid rgba(56,189,248,0.35)'
                      : '1px solid rgba(255,255,255,0.1)',
                  background: active
                    ? 'rgba(56,189,248,0.16)'
                    : 'rgba(255,255,255,0.025)',
                  color: 'inherit',
                  opacity: needsMoreBooks && !active ? 0.6 : 1,
                  boxShadow: active ? '0 0 0 1px rgba(56,189,248,0.25)' : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 700, color: active ? '#e0f2fe' : 'inherit', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    {active && <Check size={13} color="#38bdf8" />}
                    {qt.label}
                  </span>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                    {isSuggested && (
                      <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(16,185,129,0.18)', color: '#6ee7b7', fontWeight: 600 }}>
                        Sugerido
                      </span>
                    )}
                    <span style={{ fontSize: '10px', padding: '1px 6px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', opacity: 0.85 }}>
                      {qt.step}
                    </span>
                  </div>
                </div>
                <span style={{ fontSize: '11.5px', opacity: 0.78, lineHeight: 1.35 }}>
                  {qt.hint}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Botão Gerar & Copiar Prompt */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', marginBottom: '12px' }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleGeneratePrompt}
          disabled={generatingPrompt || selectedBookNums.length === 0}
          style={{
            fontSize: '12.5px',
            padding: '8px 14px',
            background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <Copy size={14} />
          <span>{generatingPrompt ? 'Montando...' : `Gerar e Copiar Prompt (${selectedBookNums.length} livro${selectedBookNums.length === 1 ? '' : 's'})`}</span>
        </button>
        {generatedPrompt && (
          <span style={{ fontSize: '11.5px', color: '#6ee7b7', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Check size={13} /> Prompt pronto na área de transferência
          </span>
        )}
      </div>

      {generatedPrompt && (
        <textarea
          readOnly
          value={generatedPrompt}
          rows={5}
          style={{ width: '100%', fontSize: '11.5px', marginBottom: '10px', opacity: 0.85 }}
        />
      )}

      {/* 4. Campo de colagem do retorno do NotebookLM -> [L1], [L2]... */}
      <div style={{ marginTop: '8px' }}>
        <label style={{ fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
          Cole aqui o retorno do NotebookLM (vira blocos [L1], [L2]… e registra uso):
        </label>
        <textarea
          value={rawPaste}
          onChange={(e) => setRawPaste(e.target.value)}
          rows={4}
          placeholder="Cole a resposta do NotebookLM (formato com 'Livro:' será dividido automaticamente em [L1], [L2]...)"
          style={{ width: '100%', fontSize: '12.5px' }}
        />
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: '10px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleProcessReturn}
            disabled={!rawPaste.trim()}
            style={{
              fontSize: '13px',
              fontWeight: 700,
              padding: '10px 18px',
              borderRadius: '8px',
              background: rawPaste.trim()
                ? 'linear-gradient(135deg, #10b981, #0d9488)'
                : 'rgba(16,185,129,0.22)',
              color: '#ffffff',
              border: rawPaste.trim() ? '1px solid #34d399' : '1px solid rgba(52,211,153,0.3)',
              boxShadow: rawPaste.trim() ? '0 4px 14px rgba(16,185,129,0.35)' : 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              cursor: rawPaste.trim() ? 'pointer' : 'not-allowed',
              transition: 'all 0.15s ease',
            }}
          >
            <Sparkles size={15} />
            <span>Processar Retorno → [L]</span>
          </button>
          {lastUsoIds.length > 0 && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleUndoUso}
              style={{ fontSize: '11.5px', padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#fca5a5' }}
            >
              <RotateCcw size={13} />
              <span>Desfazer registro de uso ({lastUsoIds.length})</span>
            </button>
          )}
        </div>
      </div>

      {fallbackWarning && (
        <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.35)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <AlertTriangle size={14} />
          <span>O texto colado não seguiu o marcador <code>Livro:</code> — foi aceito como bloco único <strong>[L1]</strong>.</span>
        </div>
      )}

      {/* 5. Blocos [L1], [L2]... selecionáveis */}
      {livrosLBlocks.length > 0 && (
        <div style={{ marginTop: '12px' }}>
          <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
            Blocos [L] ativos para Geração e Auditoria ({selectedLivrosL.length}/{livrosLBlocks.length}):
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {livrosLBlocks.map((blk, idx) => {
              const active = selectedLivrosL.includes(blk);
              return (
                <label
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    border: active ? '1px solid #10b981' : '1px solid rgba(255,255,255,0.1)',
                    background: active ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.02)',
                    fontSize: '12px',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleLBlock(blk)}
                    style={{ marginTop: '3px' }}
                  />
                  <div>
                    <strong style={{ color: '#6ee7b7' }}>[L{idx + 1}]</strong> {blk}
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
