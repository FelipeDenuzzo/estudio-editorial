import React, { useState, useEffect } from 'react';
import {
  FileText,
  Check,
  AlertCircle,
  Folder,
  ExternalLink,
  RefreshCw,
  X,
  Key,
  Database,
  Send,
  Cloud
} from 'lucide-react';

const API_BASE = '/api';

export default function NotionConfigModal({
  isOpen,
  onClose,
  addToast = () => {}
}) {
  const [token, setToken] = useState('');
  const [databaseId, setDatabaseId] = useState('');
  const [gdrivePath, setGdrivePath] = useState('');
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [configStatus, setConfigStatus] = useState(null);

  useEffect(() => {
    if (isOpen) {
      fetchConfig();
    }
  }, [isOpen]);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/notion/config`);
      if (res.ok) {
        const data = await res.json();
        setConfigStatus(data);
        if (data.database_id) setDatabaseId(data.database_id);
        if (data.gdrive_path) setGdrivePath(data.gdrive_path);
      }
    } catch (e) {
      addToast('Erro ao carregar configurações do Notion', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    const cleanTok = token.trim();
    const cleanDbId = databaseId.trim();

    if (!cleanTok && !configStatus?.has_token) {
      addToast('Informe o Token de Integração do Notion', 'danger');
      return;
    }
    if (!cleanDbId) {
      addToast('Informe o Database ID ou link do Notion', 'danger');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/notion/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cleanTok || 'KEEP_EXISTING',
          database_id: cleanDbId,
          gdrive_path: gdrivePath ? gdrivePath.trim() : null,
          auto_sync_gdrive: true
        })
      });

      if (res.ok) {
        const data = await res.json();
        setConfigStatus(data);
        addToast('Configurações do Notion e Google Drive salvas!', 'success');
        handleTestConnection();
      } else {
        const err = await res.json();
        addToast(err.detail || 'Erro ao salvar configurações', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação ao salvar', 'danger');
    } finally {
      setLoading(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(`${API_BASE}/notion/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token.trim() || null,
          database_id: databaseId.trim() || null
        })
      });
      const data = await res.json();
      setTestResult(data);
      if (data.success) {
        if (data.database_id && data.database_id !== databaseId) {
          setDatabaseId(data.database_id);
        }
        addToast(data.note || `Conectado ao Notion com sucesso! (${data.database_name})`, 'success');
      } else {
        addToast(data.detail || 'Não foi possível conectar ao Notion', 'danger');
      }
    } catch (e) {
      addToast('Falha ao testar conexão', 'danger');
    } finally {
      setTesting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 350,
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
    >
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '680px',
          background: 'var(--bg-panel)',
          border: '1px solid var(--border)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0,0,0,0.7)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid var(--border)',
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
                background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 15px rgba(2, 132, 199, 0.4)'
              }}
            >
              <Send size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#fff' }}>
                Integração Notion & Google Drive
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                Envie cortes, copies, legendas e capas para o seu calendário editorial em 1 clique
              </div>
            </div>
          </div>

          <button
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            style={{ padding: '6px 10px', borderRadius: '8px' }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px', maxHeight: '75vh', overflowY: 'auto' }}>
          {/* Status Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px'
            }}
          >
            {/* Notion Status */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: configStatus?.is_configured ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                border: configStatus?.is_configured ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(239, 68, 68, 0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}
            >
              {configStatus?.is_configured ? <Check size={18} color="#10b981" /> : <AlertCircle size={18} color="#ef4444" />}
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fff' }}>Notion Database</div>
                <div style={{ fontSize: '0.72rem', color: configStatus?.is_configured ? '#6ee7b7' : '#fca5a5' }}>
                  {configStatus?.is_configured ? 'Configurado & Pronto' : 'Aguardando Credenciais'}
                </div>
              </div>
            </div>

            {/* Google Drive Status */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: configStatus?.gdrive_detected ? 'rgba(56, 189, 248, 0.1)' : 'rgba(234, 179, 8, 0.1)',
                border: configStatus?.gdrive_detected ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(234, 179, 8, 0.3)',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}
            >
              <Cloud size={18} color={configStatus?.gdrive_detected ? '#38bdf8' : '#eab308'} />
              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#fff' }}>Google Drive Desktop</div>
                <div style={{ fontSize: '0.72rem', color: configStatus?.gdrive_detected ? '#7dd3fc' : '#fde047' }}>
                  {configStatus?.gdrive_detected ? 'Detectado (CONTEÚDOS - DNZZ)' : 'Não Detectado'}
                </div>
              </div>
            </div>
          </div>

          {/* Form Fields */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Notion Token */}
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <Key size={14} color="#38bdf8" />
                <span>Token de Integração do Notion (Internal Integration Secret):</span>
              </label>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={configStatus?.has_token ? '•••••••••••••••••••••••••••••••• (Já Configurado)' : 'Ex: secret_... ou ntn_...'}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--border)',
                  color: '#fff',
                  fontSize: '0.85rem',
                  fontFamily: 'var(--font-mono)'
                }}
              />
              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', display: 'block', marginTop: '4px' }}>
                Crie em <a href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>notion.so/my-integrations</a>
              </span>
            </div>

            {/* Notion Database ID */}
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <Database size={14} color="#a855f7" />
                <span>ID do Banco de Dados do Notion (ou URL completa):</span>
              </label>
              <input
                type="text"
                value={databaseId}
                onChange={(e) => setDatabaseId(e.target.value)}
                placeholder="Ex: 1a2b3c4d... ou cole o link da página do banco no Notion"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--border)',
                  color: '#fff',
                  fontSize: '0.85rem',
                  fontFamily: 'var(--font-mono)'
                }}
              />
              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', display: 'block', marginTop: '4px' }}>
                Abra seu banco no Notion como página completa e copie o link (ou os 32 caracteres da URL).
              </span>
            </div>

            {/* Google Drive Path */}
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <Folder size={14} color="#10b981" />
                <span>Pasta de Destino no Google Drive (Sincronização Automática):</span>
              </label>
              <input
                type="text"
                value={gdrivePath}
                onChange={(e) => setGdrivePath(e.target.value)}
                placeholder="/caminho/para/GoogleDrive/CONTEÚDOS - DNZZ/Conteudo final"
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--bg-main)',
                  border: '1px solid var(--border)',
                  color: '#fff',
                  fontSize: '0.82rem',
                  fontFamily: 'var(--font-mono)'
                }}
              />
              <span style={{ fontSize: '0.7rem', color: 'var(--text-dim)', display: 'block', marginTop: '4px' }}>
                Os arquivos `.mp4`, `.srt` e a capa `.png` serão copiados para esta pasta sincronizada.
              </span>
            </div>
          </div>

          {/* Test Connection Result Box */}
          {testResult && (
            <div
              style={{
                padding: '12px 16px',
                borderRadius: '8px',
                background: testResult.success ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                border: testResult.success ? '1px solid #10b981' : '1px solid #ef4444',
                fontSize: '0.8rem',
                color: '#fff'
              }}
            >
              {testResult.success ? (
                <div>
                  <div style={{ fontWeight: 700, color: '#6ee7b7', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Check size={14} />
                    <span>Conexão verificada: "{testResult.database_name}"</span>
                  </div>
                  {testResult.properties_detected && (
                    <div style={{ fontSize: '0.74rem', color: '#cbd5e1', marginTop: '4px' }}>
                      Propriedades mapeadas: {testResult.properties_detected.join(', ')}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                  <AlertCircle size={14} color="#f87171" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <span style={{ fontWeight: 700, color: '#f87171' }}>Falha no teste: </span>
                    <span>{testResult.detail}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Guia Rápido de 2 Passos */}
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '10px',
              padding: '14px',
              fontSize: '0.76rem',
              color: 'var(--text-muted)',
              lineHeight: 1.5
            }}
          >
            <div style={{ fontWeight: 700, color: '#fff', marginBottom: '6px' }}>💡 Passo a passo para conectar o Notion:</div>
            <ol style={{ paddingLeft: '18px', margin: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <li>Acesse <a href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>notion.so/my-integrations</a> e crie uma nova integração interna (ex: <em>"Acervo DNZZ"</em>). Copie o token gerado.</li>
              <li>No Notion, abra o seu banco de dados de conteúdo, clique nos <strong>3 pontinhos (...)</strong> no canto superior direito &rarr; <strong>Connections</strong> (Conexões) &rarr; Conecte a integração criada.</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(255, 255, 255, 0.02)'
          }}
        >
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleTestConnection}
            disabled={testing || (!token && !configStatus?.has_token)}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            {testing ? <RefreshCw size={13} className="spin" /> : <RefreshCw size={13} />}
            <span>Testar Conexão</span>
          </button>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button
              className="btn btn-primary"
              onClick={handleSave}
              disabled={loading}
              style={{
                background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                boxShadow: '0 2px 10px rgba(2, 132, 199, 0.4)',
                border: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              {loading ? <RefreshCw size={14} className="spin" /> : <Check size={14} />}
              <span>Salvar Integração</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
