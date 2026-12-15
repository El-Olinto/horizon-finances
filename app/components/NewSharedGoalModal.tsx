'use client';

import { useState } from 'react';
import { Check, Copy, Sparkles, X } from 'lucide-react';
import AppleEmoji from './AppleEmoji';
import { createSharedGoal, generateInviteCode } from '../lib/sharedGoalsStore';
import { SharedGoal, SharedGoalUser } from '../types/sharedGoals';

const EMOJI_CATEGORIES = [
  { emoji: '✈️', label: 'Viagem' },
  { emoji: '🏠', label: 'Moradia' },
  { emoji: '💍', label: 'Casamento' },
  { emoji: '🚗', label: 'Automóvel' },
  { emoji: '🛡️', label: 'Reserva' },
  { emoji: '🎉', label: 'Celebração' },
];

interface NewSharedGoalModalProps {
  isOpen: boolean;
  user: SharedGoalUser;
  isPrivateMode: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function NewSharedGoalModal({
  isOpen,
  user,
  isPrivateMode,
  onClose,
  onSuccess,
}: NewSharedGoalModalProps) {
  const [title, setTitle] = useState('');
  const [selectedEmoji, setSelectedEmoji] = useState(EMOJI_CATEGORIES[0]);
  const [targetAmount, setTargetAmount] = useState('');
  const [deadline, setDeadline] = useState('');
  const [initialDeposit, setInitialDeposit] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdGoal, setCreatedGoal] = useState<SharedGoal | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setTitle('');
    setSelectedEmoji(EMOJI_CATEGORIES[0]);
    setTargetAmount('');
    setDeadline('');
    setInitialDeposit('');
    setErrorMsg('');
    setCreatedGoal(null);
    setCopied(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTarget = parseFloat(targetAmount.replace(',', '.'));
    const parsedInitial = initialDeposit
      ? parseFloat(initialDeposit.replace(',', '.'))
      : 0;

    if (!title.trim()) {
      setErrorMsg('Informe um nome para a caixinha.');
      return;
    }

    if (isNaN(parsedTarget) || parsedTarget <= 0) {
      setErrorMsg('Informe um valor alvo válido maior que zero.');
      return;
    }

    if (isNaN(parsedInitial) || parsedInitial < 0) {
      setErrorMsg('O aporte inicial não pode ser negativo.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      const inviteCode = generateInviteCode();
      const { goal } = await createSharedGoal({
        user,
        title: title.trim(),
        emoji: selectedEmoji.emoji,
        category: selectedEmoji.label,
        targetAmount: parsedTarget,
        deadline: deadline || null,
        initialDeposit: parsedInitial,
        inviteCode,
      });

      setCreatedGoal(goal);
      onSuccess();
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao criar meta partilhada.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!createdGoal) return;
    try {
      await navigator.clipboard.writeText(createdGoal.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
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
            <AppleEmoji emoji={createdGoal ? createdGoal.emoji : '👥'} size={20} />
            <h3 className="text-base font-bold text-[var(--text-main)]">
              {createdGoal ? 'Caixinha Criada!' : 'Nova Meta Partilhada'}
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

        {createdGoal ? (
          <div className="space-y-4 text-center py-2">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-light)] border border-[var(--border-subtle)] flex items-center justify-center">
              <AppleEmoji emoji={createdGoal.emoji} size={34} />
            </div>

            <div className="space-y-1">
              <p className="text-base font-black text-[var(--text-main)]">
                {createdGoal.title}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Meta:{' '}
                <span className="font-bold text-[var(--text-main)]">
                  {isPrivateMode
                    ? 'R$ •••••'
                    : `R$ ${createdGoal.target_amount.toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                      })}`}
                </span>
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Código de Convite
              </p>
              <p className="text-2xl font-black tracking-widest text-[var(--accent)] font-mono">
                {createdGoal.invite_code}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Partilhe este código com o seu parceiro(a) ou grupo para entrarem juntos nesta caixinha.
              </p>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyCode}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] hover:bg-[var(--accent-light)] transition-all"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Código Copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar Código</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={resetAndClose}
                className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <>
            {errorMsg && (
              <p className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium text-center">
                {errorMsg}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1.5 uppercase tracking-wider">
                  Categoria & Ícone
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {EMOJI_CATEGORIES.map((item) => {
                    const active = selectedEmoji.emoji === item.emoji;
                    return (
                      <button
                        key={item.emoji}
                        type="button"
                        onClick={() => setSelectedEmoji(item)}
                        className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                          active
                            ? 'bg-[var(--accent-light)] border-[var(--accent)] text-[var(--text-main)] shadow-sm'
                            : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                        }`}
                      >
                        <AppleEmoji emoji={item.emoji} size={15} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                  Nome do Objetivo
                </label>
                <input
                  type="text"
                  required
                  placeholder="ex: Viagem a Gramado, Reserva do Apê..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                    Valor Alvo (R$)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="ex: 6000,00"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                    Aporte Inicial (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="0,00"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                  Data Limite (Opcional)
                </label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md active:scale-95 disabled:opacity-60"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loading ? 'Criando Caixinha...' : 'Criar Meta Partilhada'}</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
