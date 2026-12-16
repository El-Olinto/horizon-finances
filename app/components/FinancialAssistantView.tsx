'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Plus,
  Receipt,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import AppleEmoji from './AppleEmoji';
import FinancialAiChatCard from './FinancialAiChatCard';
import { AccountItem } from './ManageAccountsModal';
import { AiGoal, AiTransaction } from '../lib/financialAiEngine';
import { EXPENSE_PILLARS } from '../lib/categories';
import { supabase } from '../lib/supabase';
import {
  addBillToPay,
  addFixedIncome,
  addPredefinedExpense,
  AssistantData,
  AssistantSource,
  BillToPayItem,
  deleteBillToPay,
  deleteFixedIncome,
  deletePredefinedExpense,
  FixedIncomeItem,
  loadAssistantData,
  markBillPaid,
  PredefinedExpenseItem,
} from '../lib/financialAssistantStore';

interface FinancialAssistantViewProps {
  userId: string;
  accounts: AccountItem[];
  transactions?: AiTransaction[];
  goals?: AiGoal[];
  isPrivateMode: boolean;
  onTransactionCreated: () => void | Promise<void>;
  onBackToDashboard: () => void;
}

function formatBRL(value: number, isPrivateMode: boolean): string {
  if (isPrivateMode) return 'R$ •••••';
  return `R$ ${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateBR(iso: string): string {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function parseAmount(raw: string): number {
  const cleaned = raw.replace(/\s/g, '').replace(',', '.');
  return parseFloat(cleaned);
}

export default function FinancialAssistantView({
  userId,
  accounts,
  transactions = [],
  goals = [],
  isPrivateMode,
  onTransactionCreated,
  onBackToDashboard,
}: FinancialAssistantViewProps) {
  const [data, setData] = useState<AssistantData>({
    fixedIncomes: [],
    predefinedExpenses: [],
    billsToPay: [],
  });
  const [source, setSource] = useState<AssistantSource>('supabase');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Módulo A — Cotação do Salário (Renda Fixa)
  const [incomeTitle, setIncomeTitle] = useState('');
  const [incomeAmount, setIncomeAmount] = useState('');
  const [incomeDay, setIncomeDay] = useState('5');
  const [incomeAccountId, setIncomeAccountId] = useState('');

  // Módulo B — Gasto Predefinido
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState(EXPENSE_PILLARS[0]?.name || 'Alimentação e Moradia');
  const [expAccountId, setExpAccountId] = useState('');

  // Módulo C — Contas a Pagar
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDate, setBillDueDate] = useState(getTodayISO());
  const [billCategory, setBillCategory] = useState(EXPENSE_PILLARS[1]?.name || 'Alimentação e Moradia');
  const [billAccountId, setBillAccountId] = useState('');

  const todayISO = useMemo(() => getTodayISO(), []);

  const showFeedback = useCallback((type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const refreshData = useCallback(async () => {
    setLoading(true);
    const res = await loadAssistantData(userId);
    setData(res.data);
    setSource(res.source);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const accountMap = useMemo(() => {
    const map = new Map<string, AccountItem>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const getPillarEmoji = (catName: string): string => {
    return EXPENSE_PILLARS.find((p) => p.name === catName)?.emoji || '💸';
  };

  // Bloco 1 — Raio-X do Mês
  const summary = useMemo(() => {
    const totalFixedIncome = data.fixedIncomes.reduce((acc, i) => acc + Number(i.amount || 0), 0);
    const totalPredefinedExpenses = data.predefinedExpenses.reduce(
      (acc, i) => acc + Number(i.amount || 0),
      0
    );
    const pendingBills = data.billsToPay.filter((b) => b.status === 'pending');
    const totalPendingBills = pendingBills.reduce((acc, b) => acc + Number(b.amount || 0), 0);
    const overdueCount = pendingBills.filter((b) => b.due_date < todayISO).length;

    const projectedFreeBalance =
      totalFixedIncome - totalPredefinedExpenses - totalPendingBills;
    const totalCommitted = totalPredefinedExpenses + totalPendingBills;
    const commitmentPct =
      totalFixedIncome > 0
        ? Math.round((totalCommitted / totalFixedIncome) * 100)
        : totalCommitted > 0
        ? 100
        : 0;

    return {
      totalFixedIncome,
      totalPredefinedExpenses,
      totalPendingBills,
      projectedFreeBalance,
      commitmentPct,
      overdueCount,
    };
  }, [data, todayISO]);

  // Handlers Módulo A
  const handleAddFixedIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAmount(incomeAmount);
    const dayNum = parseInt(incomeDay, 10);
    if (!incomeTitle.trim() || isNaN(parsed) || parsed <= 0) {
      showFeedback('error', 'Informe título e valor válido para a renda fixa.');
      return;
    }
    const res = await addFixedIncome(userId, {
      title: incomeTitle,
      amount: parsed,
      expected_day: isNaN(dayNum) ? 5 : dayNum,
      account_id: incomeAccountId || null,
    });
    setSource(res.source);
    setData((prev) => ({
      ...prev,
      fixedIncomes: [...prev.fixedIncomes, res.item].sort(
        (a, b) => a.expected_day - b.expected_day
      ),
    }));
    setIncomeTitle('');
    setIncomeAmount('');
    showFeedback('success', 'Fonte de renda fixa adicionada!');
  };

  const handleRegisterIncomeTransaction = async (item: FixedIncomeItem) => {
    setBusyId(`inc_${item.id}`);
    try {
      const { error } = await supabase.from('transactions').insert([
        {
          user_id: userId,
          title: item.title,
          amount: Number(item.amount),
          type: 'income',
          category: 'Trabalho',
          date: getTodayISO(),
          account_id: item.account_id || null,
        },
      ]);
      if (error) throw error;
      await onTransactionCreated();
      showFeedback('success', `Entrada "${item.title}" registrada no extrato!`);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao registrar entrada.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFixedIncome = async (id: string) => {
    const res = await deleteFixedIncome(userId, id);
    setSource(res.source);
    setData((prev) => ({
      ...prev,
      fixedIncomes: prev.fixedIncomes.filter((i) => i.id !== id),
    }));
  };

  // Handlers Módulo B
  const handleAddPredefinedExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAmount(expAmount);
    if (!expTitle.trim() || isNaN(parsed) || parsed <= 0) {
      showFeedback('error', 'Informe título e valor válido para o gasto predefinido.');
      return;
    }
    const res = await addPredefinedExpense(userId, {
      title: expTitle,
      amount: parsed,
      category: expCategory,
      account_id: expAccountId || null,
    });
    setSource(res.source);
    setData((prev) => ({
      ...prev,
      predefinedExpenses: [res.item, ...prev.predefinedExpenses],
    }));
    setExpTitle('');
    setExpAmount('');
    showFeedback('success', 'Gasto predefinido salvo!');
  };

  const handleLaunchPredefinedExpense = async (item: PredefinedExpenseItem) => {
    setBusyId(`exp_${item.id}`);
    try {
      const { error } = await supabase.from('transactions').insert([
        {
          user_id: userId,
          title: item.title,
          amount: Number(item.amount),
          type: 'expense',
          category: item.category,
          date: getTodayISO(),
          account_id: item.account_id || null,
        },
      ]);
      if (error) throw error;
      await onTransactionCreated();
      showFeedback('success', `Gasto "${item.title}" lançado no extrato!`);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao lançar gasto.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePredefinedExpense = async (id: string) => {
    const res = await deletePredefinedExpense(userId, id);
    setSource(res.source);
    setData((prev) => ({
      ...prev,
      predefinedExpenses: prev.predefinedExpenses.filter((i) => i.id !== id),
    }));
  };

  // Handlers Módulo C
  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseAmount(billAmount);
    if (!billTitle.trim() || isNaN(parsed) || parsed <= 0 || !billDueDate) {
      showFeedback('error', 'Preencha título, valor e vencimento da conta.');
      return;
    }
    const res = await addBillToPay(userId, {
      title: billTitle,
      amount: parsed,
      due_date: billDueDate,
      category: billCategory,
      account_id: billAccountId || null,
    });
    setSource(res.source);
    setData((prev) => ({
      ...prev,
      billsToPay: [...prev.billsToPay, res.item].sort((a, b) =>
        a.due_date.localeCompare(b.due_date)
      ),
    }));
    setBillTitle('');
    setBillAmount('');
    showFeedback('success', 'Conta a pagar adicionada!');
  };

  const handlePayBillNow = async (bill: BillToPayItem) => {
    setBusyId(`bill_${bill.id}`);
    try {
      const { error } = await supabase.from('transactions').insert([
        {
          user_id: userId,
          title: bill.title,
          amount: Number(bill.amount),
          type: 'expense',
          category: bill.category,
          date: getTodayISO(),
          account_id: bill.account_id || null,
        },
      ]);
      if (error) throw error;

      const res = await markBillPaid(userId, bill.id);
      setSource(res.source);
      setData((prev) => ({
        ...prev,
        billsToPay: prev.billsToPay.map((b) =>
          b.id === bill.id ? { ...b, status: 'paid', paid_at: new Date().toISOString() } : b
        ),
      }));
      await onTransactionCreated();
      showFeedback('success', `Conta "${bill.title}" paga e lançada no extrato!`);
    } catch (err: any) {
      showFeedback('error', err?.message || 'Erro ao pagar conta.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteBill = async (id: string) => {
    const res = await deleteBillToPay(userId, id);
    setSource(res.source);
    setData((prev) => ({
      ...prev,
      billsToPay: prev.billsToPay.filter((b) => b.id !== id),
    }));
  };

  const renderAccountBadge = (accountId?: string | null) => {
    if (!accountId) return null;
    const acc = accountMap.get(accountId);
    if (!acc) return null;
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-muted)]">
        <AppleEmoji emoji={acc.icon || '🏦'} size={11} />
        <span>{acc.name}</span>
      </span>
    );
  };

  const sortedBills = useMemo(() => {
    return [...data.billsToPay].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return a.due_date.localeCompare(b.due_date);
    });
  }, [data.billsToPay]);

  const barWidth = Math.min(Math.max(summary.commitmentPct, 0), 100);
  const barColor =
    summary.commitmentPct > 85
      ? 'bg-rose-500'
      : summary.commitmentPct > 60
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl sm:text-2xl font-black text-[var(--text-main)] tracking-tight flex items-center gap-2">
              <AppleEmoji emoji="🤖" size={24} />
              <span>Assistente Financeiro</span>
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                source === 'supabase'
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
              }`}
            >
              {source === 'supabase' ? 'Nuvem Sincronizada' : 'Modo Local'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Planeje salário, atalhos de gastos recorrentes e contas a pagar com 1 clique.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToDashboard}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] hover:bg-[var(--accent-light)] transition-all shadow-sm"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Voltar ao Painel</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-bold flex items-center gap-2 animate-fade-in ${
            feedback.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500'
              : 'bg-rose-500/10 border-rose-500/20 text-rose-500'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Chat IA Financeira (Híbrido: Nuvem + Local + Ações no Site) */}
      <FinancialAiChatCard
        userId={userId}
        transactions={transactions}
        goals={goals}
        accounts={accounts}
        assistantData={data}
        isPrivateMode={isPrivateMode}
        onDataChanged={onTransactionCreated}
        onRefreshAssistant={refreshData}
        onFeedback={showFeedback}
      />

      {/* Bloco 1 — Raio-X do Mês */}
      <section className="p-5 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <span>Raio-X do Mês</span>
          </h3>
          {summary.overdueCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/20 text-rose-500 text-[11px] font-bold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {summary.overdueCount} {summary.overdueCount === 1 ? 'conta atrasada' : 'contas atrasadas'}
              </span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Renda Fixa Prevista</span>
            </span>
            <p className="text-base sm:text-xl font-black text-[var(--text-main)]">
              {formatBRL(summary.totalFixedIncome, isPrivateMode)}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5" />
              <span>Gastos Predefinidos</span>
            </span>
            <p className="text-base sm:text-xl font-black text-[var(--text-main)]">
              {formatBRL(summary.totalPredefinedExpenses, isPrivateMode)}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Contas Pendentes</span>
            </span>
            <p className="text-base sm:text-xl font-black text-[var(--text-main)]">
              {formatBRL(summary.totalPendingBills, isPrivateMode)}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1">
              <CircleDollarSign className="w-3.5 h-3.5" />
              <span>Saldo Livre Real Projetado</span>
            </span>
            <p
              className={`text-base sm:text-xl font-black ${
                summary.projectedFreeBalance >= 0 ? 'text-emerald-500' : 'text-rose-500'
              }`}
            >
              {formatBRL(summary.projectedFreeBalance, isPrivateMode)}
            </p>
          </div>
        </div>

        {/* Barra de % Comprometimento da Renda */}
        <div className="p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[var(--text-muted)]">Comprometimento da Renda</span>
            <span className="font-black text-[var(--text-main)]">{summary.commitmentPct}%</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden p-0.5">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>
      </section>

      {loading ? (
        <div className="p-8 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
          Carregando assistente financeiro...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Módulo A — Cotação do Salário (Renda Fixa) */}
          <section className="p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                <AppleEmoji emoji="💼" size={16} />
                <span>Cotação do Salário</span>
              </h3>
              <span className="text-[10px] font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                Renda Fixa
              </span>
            </div>

            <form onSubmit={handleAddFixedIncome} className="space-y-2.5 p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <input
                type="text"
                required
                placeholder="Ex: Salário, Mesada, Bolsa..."
                value={incomeTitle}
                onChange={(e) => setIncomeTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Valor (R$)"
                  value={incomeAmount}
                  onChange={(e) => setIncomeAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  required
                  placeholder="Dia (1-31)"
                  value={incomeDay}
                  onChange={(e) => setIncomeDay(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <select
                value={incomeAccountId}
                onChange={(e) => setIncomeAccountId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="">Banco de destino (opcional)</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.icon} {acc.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Adicionar Renda Fixa</span>
              </button>
            </form>

            <div className="space-y-2.5 flex-1">
              {data.fixedIncomes.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  Nenhuma renda fixa cadastrada.
                </p>
              ) : (
                data.fixedIncomes.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-[var(--text-main)]">{item.title}</h4>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                            Todo dia {item.expected_day}
                          </span>
                          {renderAccountBadge(item.account_id)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteFixedIncome(item.id)}
                        title="Excluir"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      <span className="text-xs font-black text-emerald-500">
                        {formatBRL(item.amount, isPrivateMode)}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === `inc_${item.id}`}
                        onClick={() => handleRegisterIncomeTransaction(item)}
                        className="px-3 py-1.5 rounded-full bg-emerald-500/15 hover:bg-emerald-500 hover:text-white text-emerald-500 text-[11px] font-bold transition-all disabled:opacity-50"
                      >
                        {busyId === `inc_${item.id}` ? 'Registrando...' : 'Registrar Entrada'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Módulo B — Gasto Predefinido */}
          <section className="p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                <AppleEmoji emoji="⚡" size={16} />
                <span>Gasto Predefinido</span>
              </h3>
              <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                Atalho 1-Clique
              </span>
            </div>

            <form onSubmit={handleAddPredefinedExpense} className="space-y-2.5 p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <input
                type="text"
                required
                placeholder="Ex: Lanche, Transporte, Academia..."
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Valor (R$)"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                >
                  {EXPENSE_PILLARS.map((cat) => (
                    <option key={cat.name} value={cat.name}>
                      {cat.emoji} {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={expAccountId}
                onChange={(e) => setExpAccountId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="">Banco / Carteira (opcional)</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.icon} {acc.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar Atalho de Gasto</span>
              </button>
            </form>

            <div className="space-y-2.5 flex-1">
              {data.predefinedExpenses.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  Nenhum gasto predefinido salvo.
                </p>
              ) : (
                data.predefinedExpenses.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-[var(--text-main)]">{item.title}</h4>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="text-[10px] font-semibold text-[var(--text-muted)] flex items-center gap-1">
                            <AppleEmoji emoji={getPillarEmoji(item.category)} size={11} />
                            <span>{item.category}</span>
                          </span>
                          {renderAccountBadge(item.account_id)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeletePredefinedExpense(item.id)}
                        title="Excluir"
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                      <span className="text-xs font-black text-rose-500">
                        {formatBRL(item.amount, isPrivateMode)}
                      </span>
                      <button
                        type="button"
                        disabled={busyId === `exp_${item.id}`}
                        onClick={() => handleLaunchPredefinedExpense(item)}
                        className="px-3 py-1.5 rounded-full bg-[var(--accent-light)] hover:bg-[var(--accent)] hover:text-white text-[var(--accent)] text-[11px] font-bold transition-all disabled:opacity-50"
                      >
                        {busyId === `exp_${item.id}` ? 'Lançando...' : 'Lançar Gasto'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Módulo C — Contas a Pagar */}
          <section className="p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-main)] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-rose-500" />
                <span>Contas a Pagar</span>
              </h3>
              <span className="text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full">
                Vencimentos
              </span>
            </div>

            <form onSubmit={handleAddBill} className="space-y-2.5 p-3.5 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)]">
              <input
                type="text"
                required
                placeholder="Ex: Internet, Energia, Curso..."
                value={billTitle}
                onChange={(e) => setBillTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Valor (R$)"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
                <input
                  type="date"
                  required
                  value={billDueDate}
                  onChange={(e) => setBillDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={billCategory}
                  onChange={(e) => setBillCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                >
                  {EXPENSE_PILLARS.map((cat) => (
                    <option key={cat.name} value={cat.name}>
                      {cat.emoji} {cat.name}
                    </option>
                  ))}
                </select>
                <select
                  value={billAccountId}
                  onChange={(e) => setBillAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                >
                  <option value="">Banco (opcional)</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.icon} {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agendar Conta</span>
              </button>
            </form>

            <div className="space-y-2.5 flex-1">
              {sortedBills.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  Nenhuma conta agendada.
                </p>
              ) : (
                sortedBills.map((bill) => {
                  const isOverdue = bill.status === 'pending' && bill.due_date < todayISO;
                  const isPaid = bill.status === 'paid';

                  return (
                    <div
                      key={bill.id}
                      className={`p-3.5 rounded-2xl bg-[var(--bg-card)] border space-y-2.5 ${
                        isOverdue
                          ? 'border-rose-500/40'
                          : isPaid
                          ? 'border-[var(--border-subtle)] opacity-70'
                          : 'border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4
                              className={`text-xs font-bold ${
                                isPaid
                                  ? 'line-through text-[var(--text-muted)]'
                                  : 'text-[var(--text-main)]'
                              }`}
                            >
                              {bill.title}
                            </h4>
                            {isOverdue && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-black uppercase">
                                Atrasada
                              </span>
                            )}
                            {isPaid && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 text-[9px] font-black uppercase">
                                Paga
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] font-semibold text-[var(--text-muted)] flex items-center gap-1">
                              <CalendarClock className="w-3 h-3" />
                              <span>Vence {formatDateBR(bill.due_date)}</span>
                            </span>
                            {renderAccountBadge(bill.account_id)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteBill(bill.id)}
                          title="Excluir"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border-subtle)]">
                        <span className="text-xs font-black text-[var(--text-main)]">
                          {formatBRL(bill.amount, isPrivateMode)}
                        </span>

                        {!isPaid && (
                          <button
                            type="button"
                            disabled={busyId === `bill_${bill.id}`}
                            onClick={() => handlePayBillNow(bill)}
                            className="px-3 py-1.5 rounded-full bg-rose-500/15 hover:bg-rose-500 hover:text-white text-rose-500 text-[11px] font-bold transition-all disabled:opacity-50"
                          >
                            {busyId === `bill_${bill.id}` ? 'Pagando...' : 'Pagar Agora'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
