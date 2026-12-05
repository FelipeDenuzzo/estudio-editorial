import React, { useState } from 'react';
import {
  Folder,
  X,
  ExternalLink,
  Cloud,
  RefreshCw,
  Trash2,
  AlertTriangle,
  Check,
  HardDrive,
  Plus
} from 'lucide-react';

export default function FoldersManagementModal({
  isOpen,
  onClose,
  folders = [],
  onFolderChange = () => {},
  scanStatus = {},
  onTriggerScan = () => {},
  onCancelScan = () => {},
  onEvictFolder = () => {},
  evictingFolderId = null,
  addToast = () => {}
}) {
  const [newFolderPath, setNewFolderPath] = useState('');
  const [includeSubfolders, setIncludeSubfolders] = useState(true);
  const [addingFolder, setAddingFolder] = useState(false);
  const [pickingFolder, setPickingFolder] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [deletingFolderId, setDeletingFolderId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  if (!isOpen) return null;

  const handlePickFolder = async () => {
    setPickingFolder(true);
    try {
      const res = await fetch('/api/folders/pick', { method: 'POST' });
      const data = await res.json();
      if (data.status === 'success' && data.folder_path) {
        setNewFolderPath(data.folder_path);
        addToast(`Pasta selecionada: ${data.folder_path}`, 'info');
      } else if (data.status === 'cancelled') {
        // Usuário cancelou no Finder
      } else {
        addToast(data.detail || 'Não foi possível selecionar a pasta', 'warning');
      }
    } catch (e) {
      addToast('Erro ao abrir o seletor do Mac', 'danger');
    } finally {
      setPickingFolder(false);
    }
  };

  const handleOpenFolderInFinder = async (pathOrId) => {
    setOpeningFolder(true);
    try {
      const body = typeof pathOrId === 'number' ? { folder_id: pathOrId } : { path: pathOrId };
      const res = await fetch('/api/folders/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (data.status === 'success') {
        addToast('Pasta aberta no Finder', 'info');
      } else {
        addToast(data.detail || 'Não foi possível abrir no Finder', 'warning');
      }
    } catch (e) {
      addToast('Erro ao abrir pasta no Finder', 'danger');
    } finally {
      setOpeningFolder(false);
    }
  };

  const handleRegisterFolder = async (e) => {
    if (e) e.preventDefault();
    if (!newFolderPath.trim()) {
      addToast('Informe o caminho da pasta a monitorar', 'warning');
      return;
    }

    setAddingFolder(true);
    try {
      const res = await fetch('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder_path: newFolderPath.trim(),
          include_subfolders: includeSubfolders
        })
      });
      const data = await res.json();
      if (res.ok) {
        addToast(`Pasta cadastrada: ${data.folder_path}`, 'success');
        setNewFolderPath('');
        onFolderChange();
      } else {
        addToast(data.detail || 'Erro ao cadastrar pasta', 'danger');
      }
    } catch (e) {
      addToast('Falha na comunicação ao cadastrar pasta', 'danger');
    } finally {
      setAddingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId) => {
    setDeletingFolderId(folderId);
    try {
      const res = await fetch(`/api/folders/${folderId}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (res.ok) {
        addToast(data.message || 'Pasta desvinculada com sucesso!', 'success');
        setConfirmDeleteId(null);
        onFolderChange();
      } else {
        addToast(data.detail || 'Erro ao desvincular pasta', 'danger');
      }
    } catch (e) {
      addToast('Falha ao desvincular pasta', 'danger');
    } finally {
      setDeletingFolderId(null);
    }
  };

  // Helper para extrair nome amigável e tipo da pasta
  const getFolderMeta = (folderPath) => {
    const isICloud = folderPath.includes('Mobile Documents/com~apple~CloudDocs') || folderPath.includes('CloudStorage');
    const parts = folderPath.split('/').filter(Boolean);
    const folderName = parts[parts.length - 1] || folderPath;
    return { folderName, isICloud };
  };

  const progressPercent = scanStatus?.total_found > 0
    ? Math.round((scanStatus.processed / scanStatus.total_found) * 100)
    : 0;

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
          maxWidth: '840px',
          maxHeight: '88vh',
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
                background: 'linear-gradient(135deg, #0284c7, #0ea5e9)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 15px rgba(2, 132, 199, 0.4)'
              }}
            >
              <Folder size={20} color="#fff" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#fff' }}>
                Pastas Monitoradas (Leitura Segura)
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
                Seus arquivos originais são lidos sem alteração. Desvincular não apaga arquivos do Mac.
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
        <div style={{ padding: '22px 24px', display: 'flex', flexDirection: 'column', gap: '18px', overflowY: 'auto' }}>
          {/* Barra de Cadastro de Pasta */}
          <div
            style={{
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Plus size={14} color="#38bdf8" />
              <span>Adicionar Nova Pasta ao Catálogo:</span>
            </div>

            <form onSubmit={handleRegisterFolder} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePickFolder}
                disabled={pickingFolder}
                title="Abrir o seletor nativo do Finder para escolher a pasta com o mouse"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Folder size={15} />
                <span>{pickingFolder ? 'Escolhendo no Mac...' : '📂 Escolher Pasta no Mac...'}</span>
              </button>

              <div style={{ flex: '1', minWidth: '220px' }}>
                <input
                  type="text"
                  className="search-input"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', background: 'var(--bg-main)', border: '1px solid var(--border)', color: '#fff', fontSize: '0.82rem' }}
                  placeholder="Ou digite o caminho da pasta..."
                  value={newFolderPath}
                  onChange={(e) => setNewFolderPath(e.target.value)}
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeSubfolders}
                  onChange={(e) => setIncludeSubfolders(e.target.checked)}
                />
                Incluir subpastas
              </label>

              <button type="submit" className="btn btn-secondary btn-sm" disabled={addingFolder || !newFolderPath.trim()}>
                {addingFolder ? 'Cadastrando...' : 'Cadastrar'}
              </button>
            </form>
          </div>

          {/* Progresso de Varredura Ativa */}
          {scanStatus?.is_running && (
            <div
              style={{
                background: 'rgba(2, 132, 199, 0.1)',
                border: '1px solid rgba(2, 132, 199, 0.3)',
                borderRadius: '12px',
                padding: '14px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: 600, color: '#38bdf8' }}>
                  <RefreshCw size={14} className="spin" />
                  Varrendo arquivos: {scanStatus.processed} de {scanStatus.total_found} ({progressPercent}%)
                </span>
                <button
                  className="btn btn-danger btn-sm"
                  onClick={onCancelScan}
                  style={{ padding: '4px 10px', fontSize: '0.75rem' }}
                >
                  Cancelar Varredura
                </button>
              </div>
              <div style={{ width: '100%', height: '6px', borderRadius: '4px', background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${progressPercent}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                    transition: 'width 0.2s ease'
                  }}
                />
              </div>
              {scanStatus.current_file && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-dim)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Processando: {scanStatus.current_file}
                </div>
              )}
            </div>
          )}

          {/* Lista de Pastas Cadastradas */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span>Pastas Cadastradas ({folders.length})</span>
              <span style={{ fontSize: '0.72rem', fontWeight: 400, color: 'var(--text-dim)' }}>
                Clique em desvincular para limpar pastas de teste que você não usa
              </span>
            </div>

            {folders.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--text-dim)', fontSize: '0.85rem' }}>
                Nenhuma pasta monitorada ainda. Escolha uma pasta no Mac acima para começar.
              </div>
            ) : (
              folders.map((f) => {
                const { folderName, isICloud } = getFolderMeta(f.folder_path);
                const isConfirmingDelete = confirmDeleteId === f.id;
                const isDeleting = deletingFolderId === f.id;

                return (
                  <div
                    key={f.id}
                    style={{
                      background: 'rgba(255, 255, 255, 0.02)',
                      border: '1px solid var(--border)',
                      borderRadius: '12px',
                      padding: '14px 18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '14px', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1', minWidth: '260px' }}>
                        {/* Nome Amigável & Badge */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.95rem', color: '#fff' }}>
                            {folderName}
                          </span>
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: isICloud ? 'rgba(56, 189, 248, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                              color: isICloud ? '#38bdf8' : '#10b981',
                              border: isICloud ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(16, 185, 129, 0.3)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                          >
                            {isICloud ? <Cloud size={11} /> : <HardDrive size={11} />}
                            <span>{isICloud ? 'iCloud Drive' : 'Armazenamento Local'}</span>
                          </span>
                        </div>

                        {/* Caminho Completo Atenuado */}
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--text-dim)',
                            fontFamily: 'var(--font-mono)',
                            wordBreak: 'break-all',
                            marginBottom: '6px'
                          }}
                        >
                          {f.folder_path}
                        </div>

                        {/* Metadados */}
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, color: '#e2e8f0' }}>{f.file_count} arquivos catalogados</span>
                          <span>•</span>
                          <span>Subpastas: {f.include_subfolders ? 'Sim' : 'Não'}</span>
                          <span>•</span>
                          <span>Última varredura: {f.last_scanned_at ? new Date(f.last_scanned_at).toLocaleString('pt-BR') : 'Nunca'}</span>
                        </div>
                      </div>

                      {/* Botões de Ação */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleOpenFolderInFinder(f.id)}
                          disabled={openingFolder}
                          title="Abrir esta pasta no Finder do macOS"
                          style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                        >
                          <Folder size={13} />
                          <span>Finder</span>
                        </button>

                        {isICloud && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => onEvictFolder(f.id)}
                            disabled={evictingFolderId === f.id}
                            title="Remover downloads locais do iCloud (liberar espaço no HD mantendo tudo na nuvem)"
                            style={{ padding: '6px 10px', fontSize: '0.76rem', color: '#38bdf8' }}
                          >
                            <Cloud size={13} />
                            <span>{evictingFolderId === f.id ? 'Liberando...' : 'Liberar HD'}</span>
                          </button>
                        )}

                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => onTriggerScan(f.id, false)}
                          disabled={scanStatus?.is_running}
                          title="Varredura rápida: pula arquivos inalterados"
                          style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                        >
                          <RefreshCw size={13} />
                          <span>Revarrer</span>
                        </button>

                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => onTriggerScan(f.id, true)}
                          disabled={scanStatus?.is_running}
                          title="Verificação completa: recalcula todos os hashes SHA-256"
                          style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                        >
                          <span>Completa</span>
                        </button>

                        {/* Botão Desvincular com Confirmação Segura */}
                        {isConfirmingDelete ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(239, 68, 68, 0.15)', padding: '3px 6px', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                            <span style={{ fontSize: '0.7rem', color: '#fca5a5', fontWeight: 600 }}>Desvincular?</span>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => handleDeleteFolder(f.id)}
                              disabled={isDeleting}
                              style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                            >
                              {isDeleting ? 'Removendo...' : 'Sim, Remover'}
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => setConfirmDeleteId(null)}
                              style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setConfirmDeleteId(f.id)}
                            title="Desvincular pasta do catálogo (não apaga os arquivos do Mac)"
                            style={{ padding: '6px 10px', fontSize: '0.76rem', color: '#f87171' }}
                          >
                            <Trash2 size={13} />
                            <span>Desvincular</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '14px 24px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(255, 255, 255, 0.02)'
          }}
        >
          <div style={{ fontSize: '0.78rem', color: 'var(--text-dim)' }}>
            Total: <strong style={{ color: '#fff' }}>{folders.length}</strong> pastas monitoradas
          </div>
          <button
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            style={{ padding: '7px 18px', borderRadius: '8px', fontWeight: 600 }}
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
