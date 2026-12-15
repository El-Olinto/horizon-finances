'use client';

import { useState } from 'react';
import { KeyRound, Sparkles, X } from 'lucide-react';
import AppleEmoji from './AppleEmoji';
import { joinSharedGoalByCode } from '../lib/sharedGoalsStore';
import { SharedGoalUser } from '../types/sharedGoals';

interface JoinSharedGoalModalProps {
  isOpen: boolean;
  user: SharedGoalUser;
  onClose: () => void;
  onSuccess: () => void;
}

export default function JoinSharedGoalModal({
  isOpen,
  user,
  onClose,
  onSuccess,
}: JoinSharedGoalModalProps) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  if (!isOpen) return null;

  const resetAndClose = () => {
    setCode('');
    setErrorMsg('');
    setInfoMsg('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg('Informe o código de convite (ex: HRZ-DEMO).');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setInfoMsg('');

    try {
      const result = await joinSharedGoalByCode(cleaned, user);
      if (result.alreadyMember) {
        setInfoMsg(`Você já faz parte da caixinha "${result.goal.title}".`);
      } else {
        onSuccess();
        resetAndClose();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Não foi possível entrar com este código.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
      style={{ backgroundColor: 'var(--modal-overlay)' }}
      onClick={resetAndClose}
    >
      <div
        className="w-full max-w-md p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AppleEmoji emoji="🔑" size={20} />
            <h3 className="text-base font-bold text-[var(--text-main)]">
              Entrar com Código
            </h3>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-light)] transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-muted)] leading-relaxed">
          Cole o código <span className="font-mono font-bold text-[var(--text-main)]">HRZ-XXXX</span> partilhado por um amigo ou parceiro(a) para sincronizar a mesma caixinha.
        </p>

        {errorMsg && (
          <p className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium text-center">
            {errorMsg}
          </p>
        )}

        {infoMsg && (
          <p className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs font-medium text-center">
            {infoMsg}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
              Código de Convite
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                maxLength={12}
                placeholder="HRZ-XXXX"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm font-mono font-bold tracking-widest uppercase text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-[var(--accent)]" />
              <span>Códigos de Teste (Prévia)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setCode('HRZ-DEMO');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-mono font-bold text-[var(--text-main)] transition-all flex items-center gap-1.5"
              >
                <AppleEmoji emoji="✈️" size={13} />
                <span>HRZ-DEMO</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCode('HRZ-CASA');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-xs font-mono font-bold text-[var(--text-main)] transition-all flex items-center gap-1.5"
              >
                <AppleEmoji emoji="🏠" size={13} />
                <span>HRZ-CASA</span>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md active:scale-95 disabled:opacity-60"
          >
            {loading ? 'Sincronizando...' : 'Entrar na Caixinha'}
          </button>
        </form>
      </div>
    </div>
  );
}
