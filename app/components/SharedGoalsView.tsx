'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Copy,
  History,
  KeyRound,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import AppleEmoji from './AppleEmoji';
import ConfirmModal from './ConfirmModal';
import NewSharedGoalModal from './NewSharedGoalModal';
import JoinSharedGoalModal from './JoinSharedGoalModal';
import SharedGoalMoneyModal from './SharedGoalMoneyModal';
import {
  createDemoSharedGoal,
  deleteSharedGoal,
  fetchSharedGoals,
  subscribeSharedGoalsSync,
} from '../lib/sharedGoalsStore';
import {
  SharedGoal,
  SharedGoalsSyncMode,
  SharedGoalUser,
} from '../types/sharedGoals';

interface SharedGoalsViewProps {
  user: SharedGoalUser;
  isPrivateMode: boolean;
  onBackToDashboard: () => void;
  backLabel?: string;
}

function formatBRL(value: number, isPrivateMode: boolean): string {
  if (isPrivateMode) return 'R$ •••••';
  return `R$ ${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return iso;
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function SharedGoalsView({
  user,
  isPrivateMode,
  onBackToDashboard,
  backLabel = 'Voltar ao Painel',
}: SharedGoalsViewProps) {
  const [goals, setGoals] = useState<SharedGoal[]>([]);
  const [mode, setMode] = useState<SharedGoalsSyncMode>('local');
  const [loading, setLoading] = useState(true);
  const [creatingDemo, setCreatingDemo] = useState(false);

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [moneyModalGoal, setMoneyModalGoal] = useState<SharedGoal | null>(null);
  const [historyGoal, setHistoryGoal] = useState<SharedGoal | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<SharedGoal | null>(null);
  const [copiedGoalId, setCopiedGoalId] = useState<string | null>(null);

  const loadGoals = useCallback(async () => {
    const res = await fetchSharedGoals(user.id);
    setGoals(res.goals);
    setMode(res.mode);
    setLoading(false);
  }, [user.id]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  useEffect(() => {
    const unsubscribe = subscribeSharedGoalsSync(() => {
      loadGoals();
    }, mode);
    return unsubscribe;
  }, [loadGoals, mode]);

  const handleCopyInviteCode = async (goal: SharedGoal) => {
    try {
      await navigator.clipboard.writeText(goal.invite_code);
      setCopiedGoalId(goal.id);
      setTimeout(() => {
        setCopiedGoalId((prev) => (prev === goal.id ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  const handleCreateDemo = async () => {
    setCreatingDemo(true);
    try {
      await createDemoSharedGoal(user);
      await loadGoals();
    } finally {
      setCreatingDemo(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingGoal) return;
    await deleteSharedGoal(deletingGoal.id);
    setDeletingGoal(null);
    await loadGoals();
  };

  const totalSaved = goals.reduce((acc, g) => acc + Number(g.current_amount || 0), 0);
  const totalTarget = goals.reduce((acc, g) => acc + Number(g.target_amount || 0), 0);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <section className="p-5 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <AppleEmoji emoji="👥" size={22} />
              <h2 className="text-xl sm:text-2xl font-black text-[var(--text-main)] tracking-tight">
                Metas Partilhadas
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-400/20 text-amber-500 border border-amber-400/30">
                Prévia v1
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                  mode === 'supabase'
                    ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/25'
                    : 'bg-[var(--accent-light)] text-[var(--accent)] border-[var(--border-subtle)]'
                }`}
              >
                {mode === 'supabase' ? 'Sincronizado' : 'Modo Prévia Local'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Crie caixinhas em conjunto com seu parceiro(a), família ou amigos e acompanhe cada aporte em tempo real.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-card)] hover:bg-[var(--accent-light)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] transition-all active:scale-95"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsJoinModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-card)] hover:border-[var(--accent)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] transition-all active:scale-95"
            >
              <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Entrar com Código</span>
            </button>

            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md active:scale-95"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nova Meta Partilhada</span>
            </button>
          </div>
        </div>

        {goals.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5 pt-5 border-t border-[var(--border-subtle)]">
            <div className="p-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Caixinhas Ativas
              </p>
              <p className="text-base sm:text-lg font-black text-[var(--text-main)] mt-0.5">
                {goals.length}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Total Acumulado
              </p>
              <p className="text-base sm:text-lg font-black text-emerald-500 mt-0.5">
                {formatBRL(totalSaved, isPrivateMode)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 p-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Objetivo Combinado
              </p>
              <p className="text-base sm:text-lg font-black text-[var(--text-main)] mt-0.5">
                {formatBRL(totalTarget, isPrivateMode)}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Conteúdo Principal */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center text-center space-y-3">
          <div className="w-10 h-10 rounded-full border-4 border-[var(--accent-light)] border-t-[var(--accent)] animate-spin" />
          <p className="text-xs font-bold text-[var(--text-muted)]">
            Carregando caixinhas partilhadas...
          </p>
        </div>
      ) : goals.length === 0 ? (
        /* Zero-State */
        <section className="py-14 px-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col items-center justify-center text-center space-y-5">
          <div className="w-16 h-16 rounded-3xl bg-[var(--accent-light)] border border-[var(--border-subtle)] flex items-center justify-center shadow-inner">
            <AppleEmoji emoji="🤝" size={32} />
          </div>

          <div className="space-y-2 max-w-md">
            <h3 className="text-lg font-black text-[var(--text-main)]">
              Nenhuma meta partilhada ainda
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
              Comece uma caixinha para viajar, mobiliar a casa ou juntar uma reserva em conjunto — ou teste agora mesmo com uma caixinha de exemplo.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Criar primeira caixinha</span>
            </button>

            <button
              type="button"
              disabled={creatingDemo}
              onClick={handleCreateDemo}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[var(--bg-card)] hover:bg-[var(--accent-light)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] transition-all active:scale-95 disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>
                {creatingDemo ? 'Criando exemplo...' : 'Criar Caixinha de Exemplo'}
              </span>
            </button>
          </div>
        </section>
      ) : (
        /* Grid de Caixinhas Partilhadas */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {goals.map((goal) => {
            const target = Math.max(1, Number(goal.target_amount || 0));
            const current = Math.max(0, Number(goal.current_amount || 0));
            const progressPct = Math.min(100, Math.round((current / target) * 100));
            const totalMemberContrib = goal.members.reduce(
              (sum, m) => sum + Math.max(0, Number(m.contributed_amount || 0)),
              0
            );

            return (
              <section
                key={goal.id}
                className="p-5 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-col justify-between space-y-5 transition-all hover:border-[var(--accent)]/60"
              >
                {/* Topo do Card */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--accent-light)] border border-[var(--border-subtle)] flex items-center justify-center flex-shrink-0">
                      <AppleEmoji emoji={goal.emoji || '🎯'} size={24} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-black text-[var(--text-main)] truncate">
                        {goal.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] mt-0.5">
                        <span className="font-semibold">{goal.category}</span>
                        {goal.deadline && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            <span>{formatShortDate(goal.deadline)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyInviteCode(goal)}
                      title="Copiar código de convite"
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] text-[11px] font-mono font-bold text-[var(--text-main)] transition-all"
                    >
                      {copiedGoalId === goal.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" />
                          <span className="text-emerald-500">Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-[var(--accent)]" />
                          <span>{goal.invite_code}</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingGoal(goal)}
                      title="Excluir caixinha"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progresso */}
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-lg font-black text-[var(--text-main)]">
                        {formatBRL(current, isPrivateMode)}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] ml-1.5">
                        de {formatBRL(target, isPrivateMode)}
                      </span>
                    </div>
                    <span className="text-xs font-black text-[var(--accent)]">
                      {progressPct}%
                    </span>
                  </div>

                  <div className="w-full h-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Participantes & Divisão */}
                <div className="p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>Participantes ({goal.members.length})</span>
                    </span>
                    {totalMemberContrib > 0 && (
                      <div className="flex h-1.5 w-24 rounded-full overflow-hidden bg-[var(--bg-surface)]">
                        {goal.members.map((m) => {
                          const share =
                            (Math.max(0, m.contributed_amount) /
                              totalMemberContrib) *
                            100;
                          return (
                            <div
                              key={m.id}
                              style={{
                                width: `${share}%`,
                                backgroundColor: m.color,
                              }}
                              title={`${m.display_name}: ${Math.round(share)}%`}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {goal.members.map((member) => {
                      const sharePct =
                        totalMemberContrib > 0
                          ? Math.round(
                              (Math.max(0, member.contributed_amount) /
                                totalMemberContrib) *
                                100
                            )
                          : 0;

                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div
                              className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black text-white flex-shrink-0 overflow-hidden"
                              style={{ backgroundColor: member.color }}
                            >
                              {member.avatar_url ? (
                                <img
                                  src={member.avatar_url}
                                  alt={member.display_name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                member.display_name.charAt(0).toUpperCase()
                              )}
                            </div>
                            <span className="font-semibold text-[var(--text-main)] truncate">
                              {member.display_name}
                            </span>
                            {member.user_id === user.id && (
                              <span className="text-[10px] font-bold text-[var(--accent)]">
                                (Você)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="text-[11px] font-bold text-[var(--text-muted)]">
                              {sharePct}%
                            </span>
                            <span className="font-bold text-[var(--text-main)]">
                              {formatBRL(member.contributed_amount, isPrivateMode)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Ações do Card */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMoneyModalGoal(goal)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-sm active:scale-95"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Movimentar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setHistoryGoal(goal)}
                    className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] hover:bg-[var(--accent-light)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] transition-all active:scale-95"
                  >
                    <History className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Histórico ({goal.contributions.length})</span>
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Modal de Histórico de Atividades */}
      {historyGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
          style={{ backgroundColor: 'var(--modal-overlay)' }}
          onClick={() => setHistoryGoal(null)}
        >
          <div
            className="w-full max-w-md p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl space-y-4 max-h-[82vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AppleEmoji emoji={historyGoal.emoji} size={20} />
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-main)]">
                    Histórico de Atividades
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {historyGoal.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryGoal(null)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-light)] transition-colors"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {historyGoal.contributions.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Clock className="w-7 h-7 mx-auto text-[var(--text-muted)] opacity-60" />
                  <p className="text-xs text-[var(--text-muted)]">
                    Nenhuma movimentação registrada ainda.
                  </p>
                </div>
              ) : (
                historyGoal.contributions.map((tx) => {
                  const isDeposit = tx.type === 'deposit';
                  return (
                    <div
                      key={tx.id}
                      className="p-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                            isDeposit
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-rose-500/15 text-rose-500'
                          }`}
                        >
                          {isDeposit ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownLeft className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[var(--text-main)] truncate">
                            {tx.member_name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)] truncate">
                            {tx.note || (isDeposit ? 'Aporte na caixinha' : 'Resgate')}
                          </p>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <p
                          className={`text-xs font-black ${
                            isDeposit ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {isDeposit ? '+' : '-'} {formatBRL(tx.amount, isPrivateMode)}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {formatDateTime(tx.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modais */}
      <NewSharedGoalModal
        isOpen={isNewModalOpen}
        user={user}
        isPrivateMode={isPrivateMode}
        onClose={() => setIsNewModalOpen(false)}
        onSuccess={loadGoals}
      />

      <JoinSharedGoalModal
        isOpen={isJoinModalOpen}
        user={user}
        onClose={() => setIsJoinModalOpen(false)}
        onSuccess={loadGoals}
      />

      <SharedGoalMoneyModal
        goal={moneyModalGoal}
        currentUserId={user.id}
        isOpen={Boolean(moneyModalGoal)}
        isPrivateMode={isPrivateMode}
        onClose={() => setMoneyModalGoal(null)}
        onSuccess={loadGoals}
      />

      <ConfirmModal
        isOpen={Boolean(deletingGoal)}
        title="Excluir Caixinha Partilhada?"
        message={`Tem certeza que deseja excluir "${deletingGoal?.title}"? Esta ação removerá a caixinha e seu histórico.`}
        confirmText="Excluir"
        cancelText="Cancelar"
        isDestructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingGoal(null)}
      />
    </div>
  );
}
