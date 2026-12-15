'use client';

import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Users, X } from 'lucide-react';
import AppleEmoji from './AppleEmoji';
import { addSharedGoalTransaction } from '../lib/sharedGoalsStore';
import { SharedGoal } from '../types/sharedGoals';

interface SharedGoalMoneyModalProps {
  goal: SharedGoal | null;
  currentUserId: string;
  isOpen: boolean;
  isPrivateMode: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function SharedGoalMoneyModal({
  goal,
  currentUserId,
  isOpen,
  isPrivateMode,
  onClose,
  onSuccess,
}: SharedGoalMoneyModalProps) {
  const [type, setType] = useState<'deposit' | 'withdraw'>('deposit');
  const [selectedMemberId, setSelectedMemberId] = useState<string>(currentUserId);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (goal && isOpen) {
      const hasCurrent = goal.members.some((m) => m.user_id === currentUserId);
      setSelectedMemberId(
        hasCurrent ? currentUserId : goal.members[0]?.user_id || currentUserId
      );
      setType('deposit');
      setAmount('');
      setNote('');
      setErrorMsg('');
    }
  }, [goal, isOpen, currentUserId]);

  if (!isOpen || !goal) return null;

  const currentGoalAmount = Number(goal.current_amount || 0);
  const selectedMember =
    goal.members.find((m) => m.user_id === selectedMemberId) || goal.members[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount.replace(',', '.'));

    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor válido maior que zero.');
      return;
    }

    if (type === 'withdraw' && parsedAmount > currentGoalAmount) {
      setErrorMsg(
        isPrivateMode
          ? 'O valor de resgate excede o saldo disponível na caixinha.'
          : `Você só pode resgatar até R$ ${currentGoalAmount.toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
            })} desta caixinha.`
      );
      return;
    }

    if (!selectedMember) {
      setErrorMsg('Selecione quem está realizando a movimentação.');
      return;
    }

    setLoading(true);
    setErrorMsg('');

    try {
      await addSharedGoalTransaction({
        goalId: goal.id,
        memberUserId: selectedMember.user_id,
        memberName: selectedMember.display_name,
        type,
        amount: parsedAmount,
        note: note.trim() || undefined,
      });

      setAmount('');
      setNote('');
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Erro ao movimentar caixinha partilhada.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
      style={{ backgroundColor: 'var(--modal-overlay)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[var(--accent-light)] flex items-center justify-center">
              <AppleEmoji emoji={goal.emoji} size={18} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-main)]">
                {type === 'deposit' ? 'Aportar na Caixinha' : 'Resgatar da Caixinha'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {goal.title} • Saldo:{' '}
                <span className="font-bold text-[var(--text-main)]">
                  {isPrivateMode
                    ? 'R$ •••••'
                    : `R$ ${currentGoalAmount.toLocaleString('pt-BR', {
                        minimumFractionDigits: 2,
                      })}`}
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-light)] transition-colors"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => {
              setType('deposit');
              setErrorMsg('');
            }}
            className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              type === 'deposit'
                ? 'bg-[var(--accent)] text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Depositar</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setType('withdraw');
              setErrorMsg('');
            }}
            className={`py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
              type === 'withdraw'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Resgatar</span>
          </button>
        </div>

        {errorMsg && (
          <p className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium text-center">
            {errorMsg}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-muted)] mb-1.5 uppercase tracking-wider">
              <Users className="w-3 h-3" />
              <span>Quem está movimentando?</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {goal.members.map((member) => {
                const isSelected = member.user_id === selectedMember?.user_id;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setSelectedMemberId(member.user_id)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-bold transition-all ${
                      isSelected
                        ? 'bg-[var(--accent-light)] border-[var(--accent)] text-[var(--text-main)] shadow-sm'
                        : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                      style={{ backgroundColor: member.color }}
                    />
                    <span>{member.display_name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
              Valor (R$)
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="ex: 250,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm font-bold text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
              Observação (Opcional)
            </label>
            <input
              type="text"
              placeholder="ex: Aporte do mês, reserva extra..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 rounded-xl text-white text-xs font-bold transition-all shadow-md active:scale-95 disabled:opacity-60 ${
              type === 'deposit'
                ? 'bg-[var(--accent)] hover:bg-[var(--accent-hover)]'
                : 'bg-rose-500 hover:bg-rose-600'
            }`}
          >
            {loading
              ? 'Processando...'
              : type === 'deposit'
              ? 'Confirmar Aporte'
              : 'Confirmar Resgate'}
          </button>
        </form>
      </div>
    </div>
  );
}
