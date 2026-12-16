'use client';

import { useMemo, useRef, useState } from 'react';
import { Bot, Check, Loader2, Send, Sparkles, X } from 'lucide-react';
import {
  AiAccount,
  AiGoal,
  AiTransaction,
  AssistantAction,
  buildFinancialSnapshot,
  runLocalFinancialAssistant,
} from '../lib/financialAiEngine';
import {
  addBillToPay,
  addFixedIncome,
  addPredefinedExpense,
  AssistantData,
  markBillPaid,
} from '../lib/financialAssistantStore';
import { saveGoalWithBank } from '../lib/goalBankStore';
import { supabase } from '../lib/supabase';

interface FinancialAiChatCardProps {
  userId: string;
  transactions: AiTransaction[];
  goals: AiGoal[];
  accounts: AiAccount[];
  assistantData: AssistantData;
  isPrivateMode: boolean;
  onDataChanged: () => void | Promise<void>;
  onRefreshAssistant: () => void | Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
  actions?: AssistantAction[];
  actionStates?: Record<number, 'pending' | 'executing' | 'done' | 'dismissed'>;
}

const QUICK_PROMPTS = [
  'Resumo da minha saúde financeira',
  'Onde estou gastando mais este mês?',
  'Monte um plano para minhas caixinhas',
  'Quais contas estão pendentes?',
];

function formatSimpleMarkdown(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-bold text-[var(--text-main)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function FinancialAiChatCard({
  userId,
  transactions,
  goals,
  accounts,
  assistantData,
  isPrivateMode,
  onDataChanged,
  onRefreshAssistant,
  onFeedback,
}: FinancialAiChatCardProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      provider: 'IA Horizon',
      content:
        'Olá! Eu enxergo **todas as suas finanças** (saldo, bancos, gastos, caixinhas e contas). Você pode pedir análises, planejamentos ou até mandar eu **executar ações** como criar caixinhas, lançar gastos ou pagar contas.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const snapshot = useMemo(
    () =>
      buildFinancialSnapshot({
        transactions,
        goals,
        accounts,
        assistantData,
      }),
    [transactions, goals, accounts, assistantData]
  );

  const findAccountIdByName = (name?: string | null): string | null => {
    if (!name) return null;
    const norm = name.toLowerCase().trim();
    const found = accounts.find((a) => a.name.toLowerCase().includes(norm));
    return found ? found.id : null;
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const handleSend = async (customPrompt?: string) => {
    const text = (customPrompt ?? input).trim();
    if (!text || sending) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: text,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!customPrompt) setInput('');
    setSending(true);
    scrollToBottom();

    try {
      // 1. Tenta roteamento inteligente: se o motor local resolver com alta confiança, economiza cota da nuvem
      const localRes = runLocalFinancialAssistant(text, snapshot);
      if (localRes.confident) {
        const actionStates: Record<number, 'pending'> = {};
        localRes.actions.forEach((_, idx) => {
          actionStates[idx] = 'pending';
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: localRes.reply,
            provider: 'Motor Local',
            actions: localRes.actions,
            actionStates,
          },
        ]);
        setSending(false);
        scrollToBottom();
        return;
      }

      // 2. Perguntas abertas/complexas vão para o backend híbrido (Groq -> OpenRouter -> Gemini)
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          message: text,
          history: nextHistory
            .filter((m) => m.id !== 'welcome')
            .slice(-8)
            .map((m) => ({ role: m.role, content: m.content })),
          context: snapshot,
        }),
      });

      const data = await res.json();

      if (data?.fallbackToLocal || !data?.reply) {
        const actionStates: Record<number, 'pending'> = {};
        localRes.actions.forEach((_, idx) => {
          actionStates[idx] = 'pending';
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: localRes.reply,
            provider: 'Motor Local',
            actions: localRes.actions,
            actionStates,
          },
        ]);
      } else {
        const actions: AssistantAction[] = Array.isArray(data.actions) ? data.actions : [];
        const actionStates: Record<number, 'pending'> = {};
        actions.forEach((_, idx) => {
          actionStates[idx] = 'pending';
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            content: data.reply,
            provider: data.provider || 'IA Nuvem',
            actions,
            actionStates,
          },
        ]);
      }
    } catch {
      const localRes = runLocalFinancialAssistant(text, snapshot);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          content: localRes.reply,
          provider: 'Motor Local',
          actions: localRes.actions,
        },
      ]);
    } finally {
      setSending(false);
      scrollToBottom();
    }
  };

  const executeAction = async (msgId: string, actionIdx: number, action: AssistantAction) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, actionStates: { ...(m.actionStates || {}), [actionIdx]: 'executing' } }
          : m
      )
    );

    try {
      if (action.type === 'create_goal') {
        await saveGoalWithBank({
          user_id: userId,
          title: action.title,
          target_amount: Number(action.target_amount),
          current_amount: Number(action.current_amount || 0),
          deadline: action.deadline || null,
          category: action.category || 'Poupança',
          account_id: findAccountIdByName(action.account_name),
        });
        await onDataChanged();
        onFeedback('success', `Caixinha "${action.title}" criada!`);
      } else if (action.type === 'update_goal_amount') {
        const targetGoal =
          goals.find((g) => g.id === action.goal_id) ||
          goals.find((g) => g.title.toLowerCase().includes(action.goal_title.toLowerCase()));
        if (!targetGoal) throw new Error(`Caixinha "${action.goal_title}" não encontrada.`);

        const nextAmount = Math.max(0, Number(targetGoal.current_amount || 0) + Number(action.delta_amount));
        const { error } = await supabase
          .from('goals')
          .update({ current_amount: nextAmount })
          .eq('id', targetGoal.id);
        if (error) throw error;
        await onDataChanged();
        onFeedback('success', `Caixinha "${targetGoal.title}" atualizada!`);
      } else if (action.type === 'create_transaction') {
        const { error } = await supabase.from('transactions').insert([
          {
            user_id: userId,
            title: action.title,
            amount: Number(action.amount),
            type: action.tx_type,
            category: action.category || 'Geral',
            date: action.date || snapshot.todayISO,
            account_id: findAccountIdByName(action.account_name),
          },
        ]);
        if (error) throw error;
        await onDataChanged();
        onFeedback('success', `Lançamento "${action.title}" salvo no extrato!`);
      } else if (action.type === 'update_transaction') {
        const targetTx =
          transactions.find((t) => t.id === action.transaction_id) ||
          transactions.find((t) => t.title.toLowerCase().includes(action.match_title.toLowerCase()));
        if (!targetTx) throw new Error(`Movimentação "${action.match_title}" não encontrada.`);

        const updates: Record<string, any> = {};
        if (action.new_title) updates.title = action.new_title;
        if (typeof action.new_amount === 'number' && action.new_amount > 0) updates.amount = action.new_amount;
        if (action.new_category) updates.category = action.new_category;

        const { error } = await supabase.from('transactions').update(updates).eq('id', targetTx.id);
        if (error) throw error;
        await onDataChanged();
        onFeedback('success', `Movimentação "${targetTx.title}" atualizada!`);
      } else if (action.type === 'delete_transaction') {
        const targetTx =
          transactions.find((t) => t.id === action.transaction_id) ||
          transactions.find((t) => t.title.toLowerCase().includes(action.match_title.toLowerCase()));
        if (!targetTx) throw new Error(`Movimentação "${action.match_title}" não encontrada.`);

        const { error } = await supabase.from('transactions').delete().eq('id', targetTx.id);
        if (error) throw error;
        await onDataChanged();
        onFeedback('success', `Movimentação "${targetTx.title}" removida!`);
      } else if (action.type === 'create_bill') {
        await addBillToPay(userId, {
          title: action.title,
          amount: Number(action.amount),
          due_date: action.due_date || snapshot.todayISO,
          category: action.category || 'Contas',
          account_id: findAccountIdByName(action.account_name),
        });
        await onRefreshAssistant();
        onFeedback('success', `Conta "${action.title}" agendada!`);
      } else if (action.type === 'pay_bill') {
        const targetBill =
          assistantData.billsToPay.find((b) => b.id === action.bill_id && b.status === 'pending') ||
          assistantData.billsToPay.find(
            (b) => b.status === 'pending' && b.title.toLowerCase().includes(action.bill_title.toLowerCase())
          );
        if (!targetBill) throw new Error(`Conta pendente "${action.bill_title}" não encontrada.`);

        await markBillPaid(userId, targetBill.id);
        const { error } = await supabase.from('transactions').insert([
          {
            user_id: userId,
            title: `Conta: ${targetBill.title}`,
            amount: Number(targetBill.amount),
            type: 'expense',
            category: targetBill.category,
            date: snapshot.todayISO,
            account_id: targetBill.account_id || null,
          },
        ]);
        if (error) throw error;
        await Promise.all([onRefreshAssistant(), onDataChanged()]);
        onFeedback('success', `Conta "${targetBill.title}" paga e lançada!`);
      } else if (action.type === 'create_fixed_income') {
        await addFixedIncome(userId, {
          title: action.title,
          amount: Number(action.amount),
          expected_day: Number(action.expected_day || 5),
          account_id: findAccountIdByName(action.account_name),
        });
        await onRefreshAssistant();
        onFeedback('success', `Renda fixa "${action.title}" salva!`);
      } else if (action.type === 'create_predefined_expense') {
        await addPredefinedExpense(userId, {
          title: action.title,
          amount: Number(action.amount),
          category: action.category || 'Alimentação e Moradia',
          account_id: findAccountIdByName(action.account_name),
        });
        await onRefreshAssistant();
        onFeedback('success', `Gasto predefinido "${action.title}" salvo!`);
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, actionStates: { ...(m.actionStates || {}), [actionIdx]: 'done' } }
            : m
        )
      );
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? { ...m, actionStates: { ...(m.actionStates || {}), [actionIdx]: 'pending' } }
            : m
        )
      );
      onFeedback('error', err?.message || 'Não foi possível executar esta ação.');
    }
  };

  const dismissAction = (msgId: string, actionIdx: number) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, actionStates: { ...(m.actionStates || {}), [actionIdx]: 'dismissed' } }
          : m
      )
    );
  };

  return (
    <section className="p-5 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-2xl bg-[var(--accent-light)] text-[var(--accent)] flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-1.5">
              <span>Chat IA Financeira</span>
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Entende todos os seus dados, planeja e executa ações no Horizon
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-muted)]">
          Híbrido (Nuvem + Local)
        </span>
      </div>

      {/* Sugestões rápidas */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => handleSend(q)}
            disabled={sending}
            className="px-3 py-1.5 rounded-full bg-[var(--bg-card)] hover:bg-[var(--accent-light)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-main)] whitespace-nowrap transition-all disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Área de mensagens */}
      <div className="max-h-80 overflow-y-auto space-y-3 pr-1">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[90%] sm:max-w-[82%] px-4 py-3 rounded-2xl text-xs leading-relaxed whitespace-pre-line ${
                msg.role === 'user'
                  ? 'bg-[var(--accent)] text-white rounded-br-sm font-medium'
                  : 'bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-main)] rounded-bl-sm'
              }`}
            >
              {msg.role === 'assistant' && msg.provider && (
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)] mb-1">
                  {msg.provider}
                </div>
              )}
              <div>
                {isPrivateMode && msg.role === 'assistant' && msg.id !== 'welcome'
                  ? 'Modo privado ativado — desative o cadeado/olho no topo para visualizar os valores na resposta.'
                  : formatSimpleMarkdown(msg.content)}
              </div>

              {/* Ações sugeridas pela IA */}
              {msg.actions && msg.actions.length > 0 && (
                <div className="mt-3 space-y-2">
                  {msg.actions.map((act, idx) => {
                    const state = msg.actionStates?.[idx] || 'pending';
                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="text-[11px] font-bold text-[var(--text-main)]">
                          ⚡ {act.summary}
                        </span>

                        {state === 'done' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold">
                            <Check className="w-3 h-3" />
                            <span>Executado</span>
                          </span>
                        ) : state === 'dismissed' ? (
                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                            Cancelado
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => executeAction(msg.id, idx, act)}
                              disabled={state === 'executing'}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[10px] font-bold transition-all disabled:opacity-50"
                            >
                              {state === 'executing' ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Check className="w-3 h-3" />
                              )}
                              <span>Confirmar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => dismissAction(msg.id, idx)}
                              disabled={state === 'executing'}
                              className="p-1 rounded-full bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-rose-500 border border-[var(--border-subtle)]"
                              title="Cancelar ação"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] px-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
            <span>Analisando suas finanças...</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Campo de entrada */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 pt-1"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pergunte algo ou peça uma ação (ex: criar caixinha Viagem de 3000)..."
          className="flex-1 px-4 py-2.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] select-text"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="w-10 h-10 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center justify-center transition-all shadow-md active:scale-95 disabled:opacity-50"
          title="Enviar mensagem"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
    </section>
  );
}
