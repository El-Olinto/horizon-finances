'use client';

import { useState, useMemo } from 'react';
import {
  FileUp,
  Copy,
  Check,
  Sparkles,
  X,
  AlertCircle,
  CheckCircle2,
  Trash2,
  PiggyBank,
  Wallet,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { CATEGORY_NAMES } from '../lib/categories';
import {
  AI_STATEMENT_PROMPT,
  ParsedTransaction,
  parseStatementFile,
} from '../lib/importSpreadsheet';
import { AccountItem } from './ManageAccountsModal';

export interface ImportGoalItem {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
}

interface ImportStatementModalProps {
  userId: string;
  accounts: AccountItem[];
  goals: ImportGoalItem[];
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

export default function ImportStatementModal({
  userId,
  accounts,
  goals,
  isOpen,
  onClose,
  onSuccess,
}: ImportStatementModalProps) {
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(true);
  const [accountId, setAccountId] = useState('');
  const [initialBalance, setInitialBalance] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [rows, setRows] = useState<ParsedTransaction[]>([]);
  const [fileName, setFileName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);

  const parsedInitialBalance = useMemo(() => {
    const clean = initialBalance.replace(',', '.').trim();
    const num = parseFloat(clean);
    return !isNaN(num) && num > 0 ? num : 0;
  }, [initialBalance]);

  const totalIncome =
    selectedRows
      .filter((r) => r.type === 'income')
      .reduce((acc, r) => acc + r.amount, 0) + parsedInitialBalance;

  const totalExpense = selectedRows
    .filter((r) => r.type === 'expense')
    .reduce((acc, r) => acc + r.amount, 0);

  const netTotal = totalIncome - totalExpense;

  const caixinhasSummary = useMemo(() => {
    const map = new Map<string, number>();
    selectedRows.forEach((r) => {
      const name = r.caixinhaName.trim();
      if (!name) return;
      // Despesa (saída da conta para a caixinha) soma na caixinha; Receita (resgate) subtrai
      const delta = r.type === 'expense' ? r.amount : -r.amount;
      map.set(name, (map.get(name) || 0) + delta);
    });
    return Array.from(map.entries());
  }, [selectedRows]);

  if (!isOpen) return null;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_STATEMENT_PROMPT);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setErrorMsg('Não foi possível copiar automaticamente. Selecione o texto manualmente.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg('');
    setParsing(true);
    setFileName(file.name);

    try {
      const result = await parseStatementFile(file);
      if (result.transactions.length === 0 && result.detectedInitialBalance <= 0) {
        setErrorMsg(
          'Nenhum lançamento válido encontrado. Verifique se a planilha segue as colunas: Data, Descrição, Categoria, Tipo, Valor.'
        );
        setRows([]);
      } else {
        setRows(result.transactions);
        if (result.detectedInitialBalance > 0) {
          setInitialBalance(result.detectedInitialBalance.toFixed(2));
        }
        setShowPrompt(false);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao ler o arquivo. Envie um .xlsx ou .csv válido.');
      setRows([]);
    } finally {
      setParsing(false);
    }
  };

  const toggleRow = (tempId: string) => {
    setRows((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, selected: !r.selected } : r))
    );
  };

  const updateRowField = <K extends keyof ParsedTransaction>(
    tempId: string,
    field: K,
    value: ParsedTransaction[K]
  ) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.tempId !== tempId) return r;
        const updated = { ...r, [field]: value };
        if (field === 'caixinhaName' && String(value).trim() !== '') {
          updated.category = 'Caixinhas';
        }
        return updated;
      })
    );
  };

  const handleImport = async () => {
    if (selectedRows.length === 0 && parsedInitialBalance <= 0) {
      setErrorMsg('Selecione ao menos um lançamento ou informe um saldo inicial.');
      return;
    }

    setImporting(true);
    setErrorMsg('');

    try {
      if (replaceExisting) {
        const { error: delError } = await supabase
          .from('transactions')
          .delete()
          .eq('user_id', userId);
        if (delError) throw delError;
      }

      const payload: Array<{
        user_id: string;
        title: string;
        amount: number;
        type: 'income' | 'expense';
        category: string;
        account_id: string | null;
        date: string;
      }> = [];

      // 1. Saldo Inicial da Conta (para não começar zerado!)
      if (parsedInitialBalance > 0) {
        const earliestDate =
          selectedRows.length > 0
            ? [...selectedRows].sort((a, b) => a.date.localeCompare(b.date))[0].date
            : new Date().toISOString().split('T')[0];

        payload.push({
          user_id: userId,
          title: 'Saldo Inicial da Conta',
          amount: parsedInitialBalance,
          type: 'income',
          category: 'Geral',
          account_id: accountId || null,
          date: earliestDate,
        });
      }

      // 2. Lançamentos do Extrato
      selectedRows.forEach((r) => {
        const hasCaixinha = r.caixinhaName.trim().length > 0;
        payload.push({
          user_id: userId,
          title: r.title,
          amount: r.amount,
          type: r.type,
          category: hasCaixinha ? 'Caixinhas' : r.category,
          account_id: accountId || null,
          date: r.date,
        });
      });

      for (let i = 0; i < payload.length; i += 100) {
        const batch = payload.slice(i, i + 100);
        const { error } = await supabase.from('transactions').insert(batch);
        if (error) throw error;
      }

      // 3. Organizar e atualizar Caixinhas (goals) detectadas/editadas
      for (const [caixinhaTitle, delta] of caixinhasSummary) {
        const existingGoal = goals.find(
          (g) => g.title.trim().toLowerCase() === caixinhaTitle.toLowerCase()
        );

        if (existingGoal) {
          const nextAmount = Math.max(0, Number(existingGoal.current_amount || 0) + delta);
          const { error: gErr } = await supabase
            .from('goals')
            .update({ current_amount: nextAmount })
            .eq('id', existingGoal.id);
          if (gErr) throw gErr;
        } else {
          const initialGoalAmount = Math.max(0, delta);
          const { error: gErr } = await supabase.from('goals').insert([
            {
              user_id: userId,
              title: caixinhaTitle,
              target_amount: Math.max(initialGoalAmount * 2, 1000),
              current_amount: initialGoalAmount,
              deadline: null,
              category: 'Poupança',
            },
          ]);
          if (gErr) throw gErr;
        }
      }

      setRows([]);
      setFileName('');
      setInitialBalance('');
      setReplaceExisting(false);
      await onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erro ao salvar os lançamentos no banco.');
    } finally {
      setImporting(false);
    }
  };

  const handleReset = () => {
    setRows([]);
    setFileName('');
    setInitialBalance('');
    setErrorMsg('');
    setShowPrompt(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
      style={{ backgroundColor: 'var(--modal-overlay)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col p-5 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl space-y-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)] flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
              <FileUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[var(--text-main)]">
                Importar Extrato, Saldo Inicial e Caixinhas
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Converta seu extrato com o prompt de IA, defina o saldo inicial da conta e organize suas caixinhas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] bg-[var(--bg-card)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Corpo com rolagem */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">
          {/* Passo 1: Prompt para IA */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-black text-[var(--text-main)]">
                  Passo 1: Copie o Prompt e envie junto com seu Extrato (PDF ou Planilha) na IA
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPrompt((v) => !v)}
                  className="text-[11px] font-bold text-[var(--text-muted)] hover:text-[var(--text-main)]"
                >
                  {showPrompt ? 'Ocultar prompt' : 'Mostrar prompt'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--accent)] text-white text-xs font-bold shadow-sm hover:opacity-90 transition-opacity"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Prompt Copiado!' : 'Copiar Prompt'}</span>
                </button>
              </div>
            </div>

            {showPrompt && (
              <pre className="p-3 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] whitespace-pre-wrap font-mono max-h-44 overflow-y-auto select-text leading-relaxed">
                {AI_STATEMENT_PROMPT}
              </pre>
            )}
          </div>

          {/* Passo 2: Upload + Saldo Inicial + Carteira */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/60 p-4 space-y-3">
            <span className="text-xs font-black text-[var(--text-main)] block">
              Passo 2: Envie a planilha (.xlsx ou .csv) e informe o Saldo Inicial em conta
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-[var(--border-subtle)] hover:border-[var(--accent)] bg-[var(--bg-page)] cursor-pointer transition-colors text-center">
                <FileUp className="w-6 h-6 text-[var(--accent)] mb-1.5" />
                <span className="text-xs font-bold text-[var(--text-main)]">
                  {parsing
                    ? 'Lendo planilha...'
                    : fileName
                    ? fileName
                    : 'Clique para selecionar .xlsx ou .csv'}
                </span>
                <span className="text-[10px] text-[var(--text-muted)] mt-0.5">
                  Detecta automaticamente Saldo Inicial e Caixinhas
                </span>
                <input
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <div className="space-y-2.5 flex flex-col justify-center">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-[var(--text-muted)] mb-1">
                      <Wallet className="w-3 h-3 text-emerald-500" />
                      <span>Saldo Inicial (R$)</span>
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ex: 1500,00"
                      value={initialBalance}
                      onChange={(e) => setInitialBalance(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
                      Carteira / Conta
                    </label>
                    <select
                      value={accountId}
                      onChange={(e) => setAccountId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                    >
                      <option value="">Sem conta</option>
                      {accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.icon} {acc.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2 cursor-pointer p-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="mt-0.5 accent-rose-500"
                  />
                  <span className="text-[11px] text-[var(--text-muted)] leading-tight">
                    <strong className="text-[var(--text-main)]">Substituir lançamentos atuais</strong>
                    <br />
                    Apaga os lançamentos antigos para o site refletir apenas este extrato + saldo inicial.
                  </span>
                </label>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Passo 3: Pré-visualização, Caixinhas e Adaptação */}
          {(rows.length > 0 || parsedInitialBalance > 0) && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  <span className="text-xs font-black text-[var(--text-main)]">
                    Passo 3: Confira e organize ({selectedRows.length} lançamentos
                    {parsedInitialBalance > 0 ? ' + Saldo Inicial' : ''})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-[11px] font-bold text-rose-400 hover:underline flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Limpar</span>
                </button>
              </div>

              {/* Resumo de Impacto no Site */}
              <div className="grid grid-cols-3 gap-2">
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <span className="text-[10px] font-bold text-emerald-500 block">
                    Entradas + Saldo Inicial
                  </span>
                  <span className="text-xs font-black text-emerald-400 tabular-nums">
                    {totalIncome.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20">
                  <span className="text-[10px] font-bold text-rose-500 block">Despesas / Saídas</span>
                  <span className="text-xs font-black text-rose-400 tabular-nums">
                    {totalExpense.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)]">
                  <span className="text-[10px] font-bold text-[var(--text-muted)] block">
                    Saldo Final em Conta
                  </span>
                  <span
                    className={`text-xs font-black tabular-nums ${
                      netTotal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {netTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </span>
                </div>
              </div>

              {/* Resumo de Caixinhas Detectadas/Organizadas */}
              {caixinhasSummary.length > 0 && (
                <div className="p-3 rounded-xl bg-pink-500/10 border border-pink-500/20 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-black text-pink-400">
                    <PiggyBank className="w-3.5 h-3.5" />
                    <span>Caixinhas que serão criadas/atualizadas automaticamente:</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {caixinhasSummary.map(([name, delta]) => (
                      <span
                        key={name}
                        className="px-2.5 py-1 rounded-full bg-[var(--bg-page)] border border-pink-500/30 text-[11px] font-bold text-[var(--text-main)]"
                      >
                        🐷 {name}:{' '}
                        <span className={delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                          {delta >= 0 ? '+' : ''}
                          {delta.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Tabela Editável com coluna Caixinha */}
              {rows.length > 0 && (
                <div className="max-h-64 overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
                  <datalist id="horizon-caixinhas-list">
                    {goals.map((g) => (
                      <option key={g.id} value={g.title} />
                    ))}
                  </datalist>
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead className="bg-[var(--bg-page)] sticky top-0 z-10 text-[var(--text-muted)]">
                      <tr>
                        <th className="p-2 w-8 text-center">✓</th>
                        <th className="p-2">Data</th>
                        <th className="p-2">Descrição</th>
                        <th className="p-2">Categoria</th>
                        <th className="p-2">Caixinha (opcional)</th>
                        <th className="p-2">Tipo</th>
                        <th className="p-2 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {rows.map((r) => (
                        <tr
                          key={r.tempId}
                          className={r.selected ? 'bg-transparent' : 'opacity-45'}
                        >
                          <td className="p-2 text-center">
                            <input
                              type="checkbox"
                              checked={r.selected}
                              onChange={() => toggleRow(r.tempId)}
                            />
                          </td>
                          <td className="p-2 whitespace-nowrap text-[var(--text-muted)]">
                            {r.date}
                          </td>
                          <td className="p-2 font-semibold text-[var(--text-main)] max-w-[160px] truncate">
                            {r.title}
                          </td>
                          <td className="p-2">
                            <select
                              value={r.category}
                              onChange={(e) =>
                                updateRowField(r.tempId, 'category', e.target.value)
                              }
                              className="px-2 py-1 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-main)]"
                            >
                              {CATEGORY_NAMES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              list="horizon-caixinhas-list"
                              placeholder="Ex: Reserva"
                              value={r.caixinhaName}
                              onChange={(e) =>
                                updateRowField(r.tempId, 'caixinhaName', e.target.value)
                              }
                              className="w-28 px-2 py-1 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-main)] focus:outline-none focus:border-pink-400"
                            />
                          </td>
                          <td className="p-2">
                            <select
                              value={r.type}
                              onChange={(e) =>
                                updateRowField(
                                  r.tempId,
                                  'type',
                                  e.target.value as 'income' | 'expense'
                                )
                              }
                              className={`px-2 py-1 rounded-lg bg-[var(--bg-page)] border border-[var(--border-subtle)] text-[11px] font-bold ${
                                r.type === 'income' ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            >
                              <option value="income">Receita</option>
                              <option value="expense">Despesa</option>
                            </select>
                          </td>
                          <td className="p-2 text-right font-bold tabular-nums text-[var(--text-main)] whitespace-nowrap">
                            {r.amount.toLocaleString('pt-BR', {
                              style: 'currency',
                              currency: 'BRL',
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)] flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full text-xs font-bold text-[var(--text-muted)] hover:text-[var(--text-main)] bg-[var(--bg-card)]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={importing || (selectedRows.length === 0 && parsedInitialBalance <= 0)}
            onClick={handleImport}
            className="px-5 py-2 rounded-full text-xs font-black bg-[var(--accent)] text-white shadow-sm hover:opacity-90 transition-opacity disabled:opacity-40"
          >
            {importing
              ? 'Importando...'
              : `Confirmar Importação (${selectedRows.length + (parsedInitialBalance > 0 ? 1 : 0)})`}
          </button>
        </div>
      </div>
    </div>
  );
}
