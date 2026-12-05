import React, { useState, useEffect } from 'react';
import {
  Database,
  RefreshCw,
  Folder,
  Cloud,
  Brain,
  BookOpen,
  Sparkles,
  Scissors,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ExternalLink,
} from 'lucide-react';

const API_BASE = '/api';

export default function BackstagePanel({
  addToast,
  foldersCount,
  selectedGlobalAiProvider,
  onChangeAiProvider,
  onOpenManifesto,
  onOpenQuotes,
  onOpenStyleMemory,
  onOpenFolders,
  onOpenNotion,
  onOpenCutsFolder,
  onBackup,
}) {
  const [themeName, setThemeName] = useState('');
  const [rawQuestions, setRawQuestions] = useState('');
  const [indexStatus, setIndexStatus] = useState({ is_running: false, step: 'idle', progress: 0, message: '' });
  const [startingIndex, setStartingIndex] = useState(false);
  const [usageLogs, setUsageLogs] = useState([]);
  const [usageFilter, setUsageFilter] = useState('all');

  const fetchUsageLogs = async (filterType = usageFilter) => {
    try {
      const q = filterType && filterType !== 'all' ? `?item_type=${filterType}` : '';
      const res = await fetch(`${API_BASE}/usage-log${q}`);
      if (res.ok) {
        const data = await res.json();
        setUsageLogs(data.items || []);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteUsageLog = async (id) => {
    try {
      const res = await fetch(`${API_BASE}/usage-log/${id}`, { method: 'DELETE' });
      if (res.ok) {
        addToast('Registro removido do log.', 'info');
        fetchUsageLogs();
      }
    } catch (e) {
      addToast(e.message, 'danger');
    }
  };

  const fetchIndexStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/index/status`);
      if (res.ok) {
        const data = await res.json();
        setIndexStatus(data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    fetchIndexStatus();
    fetchUsageLogs();
  }, []);

  useEffect(() => {
    if (!indexStatus.is_running) return;
    const id = setInterval(fetchIndexStatus, 2000);
    return () => clearInterval(id);
  }, [indexStatus.is_running]);

  const handleRunBackgroundIndex = async (e) => {
    e.preventDefault();
    if (!themeName.trim() || !rawQuestions.trim()) {
      addToast('Informe o nome do tema e cole as perguntas do público (ou CSV).', 'warning');
      return;
    }
    setStartingIndex(true);
    try {
      const res = await fetch(`${API_BASE}/index/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          theme_name: themeName.trim(),
          raw_questions_text: rawQuestions,
          provider: selectedGlobalAiProvider,
          background: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Erro ao iniciar indexação.');
      addToast(`Indexação de "${themeName}" iniciada em segundo plano!`, 'success');
      fetchIndexStatus();
    } catch (err) {
      addToast(err.message, 'danger');
    } finally {
      setStartingIndex(false);
    }
  };

  const handleCsvUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      setRawQuestions(String(ev.target?.result || ''));
      if (!themeName.trim()) {
        setThemeName(file.name.replace(/\.[^/.]+$/, '').replace(/\s*-\s*perguntas.*/i, ''));
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <section className="backstage-grid" aria-label="Bastidor e Indexação em Background">
      {/* Indexador em Background */}
      <div className="studio-card">
        <div className="studio-section-header">
          <div>
            <h3>Indexador de Perguntas (Background)</h3>
            <p className="muted-hint">
              Use apenas quando entrar uma nova lista de perguntas do público. Ele cruza com Readwise e Conteúdos Já Feitos e alimenta o Estúdio.
            </p>
          </div>
        </div>

        <form onSubmit={handleRunBackgroundIndex}>
          <div className="studio-row-2col">
            <div className="studio-field">
              <label htmlFor="idx-theme-name">Nome do Macro-Tema (ex: ANSIEDADE, PROPOSITO):</label>
              <input
                id="idx-theme-name"
                type="text"
                value={themeName}
                onChange={(e) => setThemeName(e.target.value)}
                placeholder="Ex: PROPOSITO_DE_VIDA"
                required
              />
            </div>
            <div className="studio-field">
              <label htmlFor="idx-csv-file">Ou importar arquivo CSV / TXT:</label>
              <input id="idx-csv-file" type="file" accept=".csv,.txt" onChange={handleCsvUpload} />
            </div>
          </div>

          <div className="studio-field">
            <label htmlFor="idx-questions-text">Perguntas do Público (uma por linha ou conteúdo do CSV):</label>
            <textarea
              id="idx-questions-text"
              rows={7}
              value={rawQuestions}
              onChange={(e) => setRawQuestions(e.target.value)}
              placeholder="Cole aqui as perguntas coletadas no AlsoAsk / AnswerThePublic..."
              required
            />
          </div>

          {indexStatus.step !== 'idle' && (
            <div className="index-status-box" role="status" aria-live="polite">
              {indexStatus.is_running ? <RefreshCw size={15} className="spin" /> : indexStatus.error ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
              <span>
                <strong>{indexStatus.theme_name}:</strong> {indexStatus.message || indexStatus.step} ({indexStatus.progress}%)
              </span>
            </div>
          )}

          <div className="studio-footer-actions">
            <button type="submit" className="btn btn-primary" disabled={startingIndex || indexStatus.is_running}>
              <RefreshCw size={15} className={indexStatus.is_running ? 'spin' : ''} />
              <span>{indexStatus.is_running ? 'Indexando em Background...' : 'Rodar Indexação em Background'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Ferramentas de Bastidor & Acervo */}
      <div className="studio-card">
        <h3>Acervo, Memória & Configurações</h3>
        <p className="muted-hint" style={{ marginBottom: '16px' }}>
          Ferramentas de manutenção do acervo e diretrizes que não precisam poluir sua tela diária de criação.
        </p>

        <div className="studio-field" style={{ marginBottom: '16px' }}>
          <label htmlFor="backstage-ai-provider">Modelo de IA padrão para geração de textos:</label>
          <select
            id="backstage-ai-provider"
            value={selectedGlobalAiProvider}
            onChange={(e) => onChangeAiProvider(e.target.value)}
          >
            <option value="gemini">Gemini 2.5 Flash</option>
            <option value="claude">Claude 3.5 Sonnet</option>
            <option value="perplexity">Perplexity Sonar</option>
          </select>
        </div>

        <div className="backstage-actions-grid">
          <button type="button" className="btn btn-secondary" onClick={onOpenManifesto}>
            <Sparkles size={15} />
            <span>Conceito & Diretrizes DNZZ</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onOpenStyleMemory}>
            <Brain size={15} />
            <span>Memória de Estilo</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onOpenQuotes}>
            <BookOpen size={15} />
            <span>Acervo Readwise (Completo)</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onOpenFolders}>
            <Folder size={15} />
            <span>Fontes & Pastas ({foldersCount})</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onOpenNotion}>
            <Cloud size={15} />
            <span>Notion & Google Drive</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onOpenCutsFolder}>
            <Scissors size={15} />
            <span>Pasta de Cortes no Finder</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={onBackup}>
            <Database size={15} />
            <span>Backup do Catálogo</span>
          </button>
        </div>
      </div>

      {/* Log de Conteúdos Já Feitos */}
      <div className="studio-card" style={{ gridColumn: '1 / -1' }}>
        <div className="studio-section-header">
          <div>
            <h3>Log de Fotos, Frases & Conteúdos Já Feitos ({usageLogs.length})</h3>
            <p className="muted-hint">
              Fotos são rastreadas pelo <strong>nome do arquivo</strong> (permanecem marcadas mesmo se mudarem de pasta). Frases e temas são rastreados por ID/caminho.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={usageFilter}
              onChange={(e) => {
                setUsageFilter(e.target.value);
                fetchUsageLogs(e.target.value);
              }}
              aria-label="Filtrar log por tipo"
            >
              <option value="all">Todos</option>
              <option value="foto">Fotos (por nome)</option>
              <option value="frase">Frases Readwise</option>
              <option value="tema">Temas / Conteúdos</option>
            </select>
            <button type="button" className="btn btn-secondary" onClick={() => fetchUsageLogs()}>
              <RefreshCw size={14} />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {usageLogs.length === 0 ? (
          <p className="muted-hint">Nenhum conteúdo marcado no log ainda.</p>
        ) : (
          <div style={{ display: 'grid', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
            {usageLogs.map((log) => (
              <div
                key={log.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'rgba(6, 10, 18, 0.7)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <span className="topic-badge" style={{ marginRight: '8px', textTransform: 'uppercase' }}>
                    {log.item_type}
                  </span>
                  <strong style={{ color: '#f8fafc', fontSize: '0.9rem' }}>{log.title || log.identifier}</strong>
                  <div className="muted-hint" style={{ fontSize: '0.76rem' }}>
                    Chave: <code>{log.identifier}</code> • {log.created_at}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {log.notion_url && (
                    <a href={log.notion_url} target="_blank" rel="noreferrer" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.76rem' }}>
                      Notion <ExternalLink size={12} />
                    </a>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                    onClick={() => handleDeleteUsageLog(log.id)}
                    title="Remover marcação do log"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
