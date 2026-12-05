import React, { useState, useEffect } from 'react';
import { RefreshCw, Scissors, Sparkles, CheckCircle, Film, Cpu } from 'lucide-react';

export default function OperationProgressBar({
  isActive = false,
  title = 'Processando...',
  badge = 'Processamento Local',
  steps = [
    'Carregando parâmetros e arquivos de mídia...',
    'Executando processamento no Mac...',
    'Finalizando exportação e atualizando catálogo...'
  ],
  estimatedSeconds = 8,
  compact = false
}) {
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [progress, setProgress] = useState(10);

  useEffect(() => {
    if (!isActive) {
      setProgress(0);
      setCurrentStepIdx(0);
      return;
    }

    setProgress(8);
    setCurrentStepIdx(0);

    const stepIntervalMs = Math.max(1200, (estimatedSeconds * 1000) / steps.length);
    const tickIntervalMs = 250;
    const progressIncrement = 82 / ((estimatedSeconds * 1000) / tickIntervalMs);

    const progressTimer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 92) return 92; // Segura em 92% até a conclusão real
        return Math.min(92, prev + progressIncrement);
      });
    }, tickIntervalMs);

    const stepTimer = setInterval(() => {
      setCurrentStepIdx((prev) => {
        if (prev < steps.length - 1) {
          return prev + 1;
        }
        return prev;
      });
    }, stepIntervalMs);

    return () => {
      clearInterval(progressTimer);
      clearInterval(stepTimer);
    };
  }, [isActive, estimatedSeconds, steps.length]);

  if (!isActive) return null;

  const currentStep = steps[currentStepIdx] || steps[0];

  return (
    <div className="operation-progress-card" style={compact ? { padding: '12px 14px' } : {}}>
      <div className="operation-progress-header">
        <div className="operation-progress-title">
          <RefreshCw size={16} className="spin" color="#c084fc" />
          <span>{title}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span className="operation-progress-badge">{badge}</span>
          <span style={{ fontSize: '0.78rem', color: '#a5b4fc', fontWeight: 700 }}>
            {Math.round(progress)}%
          </span>
        </div>
      </div>

      <div className="operation-progress-track">
        <div
          className="operation-progress-bar"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="operation-progress-footer">
        <div className="operation-step-indicator">
          <span style={{
            display: 'inline-block',
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: '#34d399',
            boxShadow: '0 0 8px #34d399'
          }} />
          <span>{currentStep}</span>
        </div>
        <span style={{ fontSize: '0.72rem', color: 'var(--text-dim)' }}>
          {currentStepIdx + 1} de {steps.length} etapas
        </span>
      </div>
    </div>
  );
}
