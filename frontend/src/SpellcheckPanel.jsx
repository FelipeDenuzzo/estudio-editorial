import React from 'react';
import { Check, X, AlertCircle } from 'lucide-react';

const API_BASE = '/api';

/**
 * Executa verificação ortográfica sob demanda apenas nos campos editáveis informados.
 */
export async function runSpellcheck(fields, provider = 'gemini') {
  const nonEmpty = (fields || []).filter((f) => (f.text || '').trim().length > 0);
  if (nonEmpty.length === 0) {
    return { results: [], total_issues: 0 };
  }
  const res = await fetch(`${API_BASE}/ai/spellcheck`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: nonEmpty, provider }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || 'Erro ao verificar ortografia.');
  }
  return data;
}

/**
 * Painel inline exibido somente após o acionamento manual do corretor ortográfico.
 */
export default function SpellcheckPanel({ report, onApplyField, onApplyAll, onClose }) {
  if (!report) return null;
  const issueFields = (report.results || []).filter((r) => r.has_issues && (r.issues || []).length > 0);

  return (
    <div
      style={{
        marginTop: '10px',
        padding: '12px 14px',
        borderRadius: '10px',
        border: issueFields.length > 0
          ? '1px solid rgba(245, 158, 11, 0.45)'
          : '1px solid rgba(16, 185, 129, 0.45)',
        background: issueFields.length > 0
          ? 'rgba(245, 158, 11, 0.08)'
          : 'rgba(16, 185, 129, 0.08)',
        fontSize: '0.8rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: issueFields.length > 0 ? '10px' : 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: issueFields.length > 0 ? '#fcd34d' : '#6ee7b7' }}>
          {issueFields.length > 0 ? <AlertCircle size={15} /> : <Check size={15} />}
          <span>
            {issueFields.length > 0
              ? `Corretor Ortográfico: ${report.total_issues} ajuste(s) encontrado(s)`
              : 'Corretor Ortográfico: nenhum erro encontrado nos campos editáveis!'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {issueFields.length > 0 && onApplyAll && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => onApplyAll(issueFields)}
              style={{ padding: '4px 10px', fontSize: '0.74rem' }}
            >
              <Check size={13} />
              <span>Aplicar Todas</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            style={{ padding: '4px 8px', fontSize: '0.74rem' }}
            title="Fechar revisão"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {issueFields.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {issueFields.map((field) => (
            <div
              key={field.id}
              style={{
                padding: '8px 10px',
                borderRadius: '8px',
                background: 'rgba(0, 0, 0, 0.28)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <strong style={{ color: '#e2e8f0', fontSize: '0.78rem' }}>{field.label}</strong>
                {onApplyField && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onApplyField(field)}
                    style={{ padding: '3px 8px', fontSize: '0.72rem', color: '#6ee7b7', borderColor: 'rgba(16, 185, 129, 0.35)' }}
                  >
                    Aplicar neste campo
                  </button>
                )}
              </div>
              <ul style={{ margin: 0, paddingLeft: '16px', display: 'flex', flexDirection: 'column', gap: '4px', color: '#cbd5e1' }}>
                {(field.issues || []).map((iss, idx) => (
                  <li key={idx}>
                    <span style={{ color: '#fca5a5', textDecoration: 'line-through' }}>{iss.original}</span>
                    {' → '}
                    <span style={{ color: '#6ee7b7', fontWeight: 600 }}>{iss.suggestion}</span>
                    {iss.reason ? <span style={{ color: '#94a3b8' }}> ({iss.reason})</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
