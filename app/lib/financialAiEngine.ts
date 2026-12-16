import { EXPENSE_PILLARS } from './categories';
import { AssistantData } from './financialAssistantStore';

export interface AiTransaction {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  account_id?: string;
}

export interface AiGoal {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  deadline?: string | null;
  category: string;
  account_id?: string | null;
}

export interface AiAccount {
  id: string;
  name: string;
  icon?: string;
}

export type AssistantAction =
  | {
      type: 'create_goal';
      title: string;
      target_amount: number;
      current_amount?: number;
      category?: string;
      deadline?: string | null;
      account_name?: string | null;
      summary: string;
    }
  | {
      type: 'update_goal_amount';
      goal_id?: string;
      goal_title: string;
      delta_amount: number;
      summary: string;
    }
  | {
      type: 'create_transaction';
      title: string;
      amount: number;
      tx_type: 'income' | 'expense';
      category: string;
      date?: string;
      account_name?: string | null;
      summary: string;
    }
  | {
      type: 'update_transaction';
      transaction_id?: string;
      match_title: string;
      new_title?: string;
      new_amount?: number;
      new_category?: string;
      summary: string;
    }
  | {
      type: 'delete_transaction';
      transaction_id?: string;
      match_title: string;
      summary: string;
    }
  | {
      type: 'create_bill';
      title: string;
      amount: number;
      due_date: string;
      category: string;
      account_name?: string | null;
      summary: string;
    }
  | {
      type: 'pay_bill';
      bill_id?: string;
      bill_title: string;
      summary: string;
    }
  | {
      type: 'create_fixed_income';
      title: string;
      amount: number;
      expected_day: number;
      account_name?: string | null;
      summary: string;
    }
  | {
      type: 'create_predefined_expense';
      title: string;
      amount: number;
      category: string;
      account_name?: string | null;
      summary: string;
    };

export interface FinancialContextSnapshot {
  todayISO: string;
  totals: {
    totalBalance: number;
    totalIncomeAllTime: number;
    totalExpenseAllTime: number;
    monthIncome: number;
    monthExpense: number;
    weekIncome: number;
    weekExpense: number;
    todayIncome: number;
    todayExpense: number;
    totalInGoals: number;
  };
  planning: {
    totalFixedIncome: number;
    totalPredefinedExpenses: number;
    totalPendingBills: number;
    overdueBillsCount: number;
    projectedFreeBalance: number;
    commitmentPct: number;
  };
  accounts: Array<{ id: string; name: string; balance: number }>;
  topMonthCategories: Array<{ category: string; amount: number }>;
  goals: Array<{
    id: string;
    title: string;
    current_amount: number;
    target_amount: number;
    remaining: number;
    deadline?: string | null;
    category: string;
  }>;
  pendingBills: Array<{
    id: string;
    title: string;
    amount: number;
    due_date: string;
    category: string;
    isOverdue: boolean;
  }>;
  fixedIncomes: Array<{ id: string; title: string; amount: number; expected_day: number }>;
  predefinedExpenses: Array<{ id: string; title: string; amount: number; category: string }>;
  recentTransactions: Array<{
    id: string;
    title: string;
    amount: number;
    type: 'income' | 'expense';
    category: string;
    date: string;
  }>;
}

export interface LocalAiResult {
  reply: string;
  actions: AssistantAction[];
  confident: boolean;
}

function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function brl(val: number): string {
  return `R$ ${Number(val || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function buildFinancialSnapshot(params: {
  transactions: AiTransaction[];
  goals: AiGoal[];
  accounts: AiAccount[];
  assistantData: AssistantData;
}): FinancialContextSnapshot {
  const { transactions, goals, accounts, assistantData } = params;
  const now = new Date();
  const todayISO = getTodayISO();

  const startOfWeek = new Date(now);
  startOfWeek.setDate(now.getDate() - now.getDay());
  startOfWeek.setHours(0, 0, 0, 0);

  const endOfWeek = new Date(startOfWeek);
  endOfWeek.setDate(startOfWeek.getDate() + 6);
  endOfWeek.setHours(23, 59, 59, 999);

  let totalIncomeAllTime = 0;
  let totalExpenseAllTime = 0;
  let monthIncome = 0;
  let monthExpense = 0;
  let weekIncome = 0;
  let weekExpense = 0;
  let todayIncome = 0;
  let todayExpense = 0;

  const monthCatMap: Record<string, number> = {};
  const accountBalances: Record<string, number> = {};

  transactions.forEach((t) => {
    const amt = Number(t.amount || 0);
    const isInc = t.type === 'income';
    if (isInc) totalIncomeAllTime += amt;
    else totalExpenseAllTime += amt;

    if (t.account_id) {
      accountBalances[t.account_id] = (accountBalances[t.account_id] || 0) + (isInc ? amt : -amt);
    }

    const dateOnly = t.date?.split('T')[0];
    if (!dateOnly) return;
    const d = new Date(dateOnly + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return;

    const isSameMonth = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    const isSameDay = isSameMonth && d.getDate() === now.getDate();
    const isInWeek = d >= startOfWeek && d <= endOfWeek;

    if (isSameMonth) {
      if (isInc) monthIncome += amt;
      else {
        monthExpense += amt;
        const cat = t.category || 'Geral';
        monthCatMap[cat] = (monthCatMap[cat] || 0) + amt;
      }
    }
    if (isInWeek) {
      if (isInc) weekIncome += amt;
      else weekExpense += amt;
    }
    if (isSameDay) {
      if (isInc) todayIncome += amt;
      else todayExpense += amt;
    }
  });

  const totalInGoals = goals.reduce((acc, g) => acc + Number(g.current_amount || 0), 0);
  const totalFixedIncome = assistantData.fixedIncomes.reduce((acc, i) => acc + Number(i.amount || 0), 0);
  const totalPredefinedExpenses = assistantData.predefinedExpenses.reduce(
    (acc, i) => acc + Number(i.amount || 0),
    0
  );
  const pendingBillsList = assistantData.billsToPay.filter((b) => b.status === 'pending');
  const totalPendingBills = pendingBillsList.reduce((acc, b) => acc + Number(b.amount || 0), 0);
  const overdueBillsCount = pendingBillsList.filter((b) => b.due_date < todayISO).length;
  const projectedFreeBalance = totalFixedIncome - totalPredefinedExpenses - totalPendingBills;
  const totalCommitted = totalPredefinedExpenses + totalPendingBills;
  const commitmentPct =
    totalFixedIncome > 0
      ? Math.round((totalCommitted / totalFixedIncome) * 100)
      : totalCommitted > 0
      ? 100
      : 0;

  const topMonthCategories = Object.entries(monthCatMap)
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 6);

  const recentTransactions = [...transactions]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, 20)
    .map((t) => ({
      id: t.id,
      title: t.title,
      amount: Number(t.amount),
      type: t.type,
      category: t.category,
      date: t.date,
    }));

  return {
    todayISO,
    totals: {
      totalBalance: totalIncomeAllTime - totalExpenseAllTime,
      totalIncomeAllTime,
      totalExpenseAllTime,
      monthIncome,
      monthExpense,
      weekIncome,
      weekExpense,
      todayIncome,
      todayExpense,
      totalInGoals,
    },
    planning: {
      totalFixedIncome,
      totalPredefinedExpenses,
      totalPendingBills,
      overdueBillsCount,
      projectedFreeBalance,
      commitmentPct,
    },
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      balance: accountBalances[a.id] || 0,
    })),
    topMonthCategories,
    goals: goals.map((g) => ({
      id: g.id,
      title: g.title,
      current_amount: Number(g.current_amount || 0),
      target_amount: Number(g.target_amount || 0),
      remaining: Math.max(0, Number(g.target_amount || 0) - Number(g.current_amount || 0)),
      deadline: g.deadline || null,
      category: g.category,
    })),
    pendingBills: pendingBillsList.map((b) => ({
      id: b.id,
      title: b.title,
      amount: Number(b.amount || 0),
      due_date: b.due_date,
      category: b.category,
      isOverdue: b.due_date < todayISO,
    })),
    fixedIncomes: assistantData.fixedIncomes.map((f) => ({
      id: f.id,
      title: f.title,
      amount: Number(f.amount || 0),
      expected_day: f.expected_day,
    })),
    predefinedExpenses: assistantData.predefinedExpenses.map((p) => ({
      id: p.id,
      title: p.title,
      amount: Number(p.amount || 0),
      category: p.category,
    })),
    recentTransactions,
  };
}

function extractMoney(text: string): number | null {
  const match = text.match(/(?:r\$\s*)?(\d+(?:[.,]\d{1,2})?)/i);
  if (!match) return null;
  const val = parseFloat(match[1].replace(',', '.'));
  return Number.isFinite(val) && val > 0 ? val : null;
}

function inferCategory(text: string, fallback: string = 'Geral'): string {
  const norm = normalizeText(text);
  if (/(mercado|supermercado|comida|almoco|jantar|lanche|pizza|ifood|agua|luz|energia|aluguel|internet|casa|moradia)/.test(norm)) {
    return 'Alimentação e Moradia';
  }
  if (/(escola|faculdade|curso|livro|caderno|material|mensalidade|educacao|enem|aula)/.test(norm)) {
    return 'Educação';
  }
  if (/(remedio|farmacia|medico|consulta|dentista|saude|plano|higiene|exame)/.test(norm)) {
    return 'Saúde e Higiene';
  }
  if (/(roupa|tenis|calcado|camisa|calca|vestuario|sapato)/.test(norm)) {
    return 'Vestuário e Calçados';
  }
  if (/(cinema|jogo|futebol|lazer|viagem|passeio|streaming|spotify|netflix)/.test(norm)) {
    return 'Lazer e Desenvolvimento';
  }
  if (/(uber|onibus|gasolina|combustivel|transporte|passagem)/.test(norm)) {
    return 'Transporte';
  }
  if (/(salario|freela|trabalho|bonus|pagamento)/.test(norm)) {
    return 'Trabalho';
  }
  return EXPENSE_PILLARS.find((p) => normalizeText(p.name) === norm)?.name || fallback;
}

function extractDueDate(text: string, todayISO: string): string {
  const norm = normalizeText(text);
  const fullMatch = norm.match(/(\d{2})\/(\d{2})(?:\/(\d{4}))?/);
  if (fullMatch) {
    const year = fullMatch[3] || todayISO.slice(0, 4);
    return `${year}-${fullMatch[2]}-${fullMatch[1]}`;
  }
  const dayMatch = norm.match(/dia\s+(\d{1,2})/);
  if (dayMatch) {
    const day = Math.min(31, Math.max(1, parseInt(dayMatch[1], 10)));
    return `${todayISO.slice(0, 7)}-${String(day).padStart(2, '0')}`;
  }
  return todayISO;
}

export function runLocalFinancialAssistant(
  rawMessage: string,
  snapshot: FinancialContextSnapshot
): LocalAiResult {
  const msg = rawMessage.trim();
  const norm = normalizeText(msg);

  // 1. Ação: Criar caixinha / meta
  if (/(criar|nova|adicionar|abrir)\s+(caixinha|meta|objetivo)/.test(norm)) {
    const amount = extractMoney(msg);
    const cleanedTitle = msg
      .replace(/.*?(?:caixinha|meta|objetivo)\s*(?:chamada|de|para|:)?\s*/i, '')
      .replace(/(?:com\s+)?(?:meta|valor|alvo|de)?\s*(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, '')
      .trim();

    if (amount) {
      const title = cleanedTitle || 'Nova Caixinha';
      return {
        reply: `Preparei a criação da caixinha **${title}** com meta de **${brl(amount)}**. Confirme abaixo para salvar no seu painel:`,
        actions: [
          {
            type: 'create_goal',
            title,
            target_amount: amount,
            current_amount: 0,
            category: 'Poupança',
            summary: `Criar caixinha "${title}" com meta de ${brl(amount)}`,
          },
        ],
        confident: true,
      };
    }
  }

  // 2. Ação: Pagar conta
  if (/(pagar|quitar|marcar como paga|baixar)\s+(?:a\s+)?conta/.test(norm)) {
    const matchedBill = snapshot.pendingBills.find((b) =>
      norm.includes(normalizeText(b.title))
    );
    if (matchedBill) {
      return {
        reply: `Encontrei a conta pendente **${matchedBill.title}** (${brl(matchedBill.amount)}). Confirme abaixo para marcá-la como paga e lançar a saída automaticamente:`,
        actions: [
          {
            type: 'pay_bill',
            bill_id: matchedBill.id,
            bill_title: matchedBill.title,
            summary: `Pagar conta "${matchedBill.title}" (${brl(matchedBill.amount)})`,
          },
        ],
        confident: true,
      };
    }
    if (snapshot.pendingBills.length > 0) {
      const list = snapshot.pendingBills
        .map((b) => `• **${b.title}**: ${brl(b.amount)} (vence em ${b.due_date})`)
        .join('\n');
      return {
        reply: `Qual conta você deseja pagar? Estas estão pendentes:\n${list}`,
        actions: [],
        confident: true,
      };
    }
  }

  // 3. Ação: Cadastrar conta a pagar
  if (/(criar|nova|adicionar|agendar|cadastrar)\s+(?:uma\s+)?conta(?:\s+a\s+pagar)?/.test(norm)) {
    const amount = extractMoney(msg);
    if (amount) {
      const dueDate = extractDueDate(msg, snapshot.todayISO);
      const title =
        msg
          .replace(/.*?(?:conta(?:\s+a\s+pagar)?)\s*(?:de|:)?\s*/i, '')
          .replace(/(?:no\s+valor\s+de|de)?\s*(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, '')
          .replace(/(?:para\s+)?(?:o\s+)?dia\s+\d{1,2}/gi, '')
          .replace(/\d{2}\/\d{2}(?:\/\d{4})?/g, '')
          .trim() || 'Conta a Pagar';

      const category = inferCategory(msg, 'Contas');
      return {
        reply: `Preparei o agendamento da conta **${title}** no valor de **${brl(amount)}** com vencimento em **${dueDate}**. Confirme abaixo:`,
        actions: [
          {
            type: 'create_bill',
            title,
            amount,
            due_date: dueDate,
            category,
            summary: `Agendar conta "${title}" de ${brl(amount)} para ${dueDate}`,
          },
        ],
        confident: true,
      };
    }
  }

  // 4. Ação: Registrar gasto ou entrada
  const isAddExpense = /(adicionar|lancar|registrar|gastei|paguei|comprei)\s+/.test(norm) && !/conta/.test(norm);
  const isAddIncome = /(adicionar|lancar|registrar|recebi|ganhei)\s+/.test(norm);
  if (isAddExpense || isAddIncome) {
    const amount = extractMoney(msg);
    if (amount) {
      const txType: 'income' | 'expense' = isAddIncome && !/gastei|paguei|comprei|gasto|saida|despesa/.test(norm)
        ? 'income'
        : 'expense';
      const title =
        msg
          .replace(/^(?:adicionar|lancar|registrar|gastei|paguei|comprei|recebi|ganhei)\s+(?:um|uma|o|a)?\s*(?:gasto|despesa|saida|entrada|receita)?\s*(?:de)?\s*/i, '')
          .replace(/(?:r\$\s*)?\d+(?:[.,]\d{1,2})?/gi, '')
          .replace(/^(?:em|no|na|com|de)\s+/i, '')
          .trim() || (txType === 'income' ? 'Entrada' : 'Gasto');

      const category = inferCategory(msg, txType === 'income' ? 'Trabalho' : 'Geral');
      return {
        reply: `Preparei o lançamento de ${txType === 'income' ? 'entrada' : 'saída'}: **${title}** no valor de **${brl(amount)}** (${category}). Confirme abaixo:`,
        actions: [
          {
            type: 'create_transaction',
            title,
            amount,
            tx_type: txType,
            category,
            date: snapshot.todayISO,
            summary: `Lançar ${txType === 'income' ? 'entrada' : 'saída'} "${title}" (${brl(amount)})`,
          },
        ],
        confident: true,
      };
    }
  }

  // 5. Planejamento financeiro completo
  if (/(planej|plano|estrategia|como economizar|quanto guardar|organizar|sobrar|50.?30.?20)/.test(norm)) {
    const { totals, planning, topMonthCategories, goals, pendingBills } = snapshot;
    const monthNet = totals.monthIncome - totals.monthExpense;
    const lines: string[] = [
      `📊 **Plano Financeiro Personalizado (Baseado nos seus dados atuais)**`,
      ``,
      `• **Situação do mês:** Entradas de ${brl(totals.monthIncome)} e saídas de ${brl(totals.monthExpense)} (saldo do mês: **${brl(monthNet)}**).`,
      `• **Previsão fixa:** Renda fixa de ${brl(planning.totalFixedIncome)}, gastos predefinidos de ${brl(planning.totalPredefinedExpenses)} e contas pendentes de ${brl(planning.totalPendingBills)} → **Sobra projetada: ${brl(planning.projectedFreeBalance)}** (${planning.commitmentPct}% comprometido).`,
    ];

    if (pendingBills.length > 0) {
      const overdue = pendingBills.filter((b) => b.isOverdue);
      lines.push(
        overdue.length > 0
          ? `• **Prioridade 1 (Urgente):** Você tem **${overdue.length} conta(s) vencida(s)**. Quite primeiro para evitar juros.`
          : `• **Contas a pagar:** ${pendingBills.length} conta(s) pendente(s) somando ${brl(planning.totalPendingBills)}.`
      );
    }

    if (topMonthCategories.length > 0) {
      const top = topMonthCategories[0];
      lines.push(
        `• **Onde cortar primeiro:** Sua maior categoria de gasto no mês é **${top.category}** (${brl(top.amount)}). Reduzir 15% nela já libera **${brl(top.amount * 0.15)}/mês**.`
      );
    }

    if (goals.length > 0) {
      const targetCapacity = Math.max(0, planning.projectedFreeBalance * 0.5);
      const nextGoal = goals.find((g) => g.remaining > 0);
      if (nextGoal) {
        const monthsNeeded =
          targetCapacity > 0 ? Math.ceil(nextGoal.remaining / targetCapacity) : null;
        lines.push(
          monthsNeeded
            ? `• **Meta das Caixinhas:** Direcionando 50% da sua sobra projetada (${brl(targetCapacity)}/mês) para **${nextGoal.title}**, você completa os ${brl(nextGoal.remaining)} restantes em cerca de **${monthsNeeded} mês(es)**.`
            : `• **Caixinhas:** Faltam ${brl(nextGoal.remaining)} para completar **${nextGoal.title}**.`
        );
      }
    } else {
      lines.push(`• **Dica:** Você ainda não tem caixinhas ativas. Que tal criar uma reserva de emergência? Posso criar para você se pedir!`);
    }

    return { reply: lines.join('\n'), actions: [], confident: true };
  }

  // 6. Consultas sobre saldo / resumo
  if (/(saldo|resumo|visao geral|como estou|situacao|saude financeira)/.test(norm)) {
    const { totals, planning } = snapshot;
    const reply = [
      `💰 **Resumo Atual do Horizon:**`,
      `• **Saldo Total:** ${brl(totals.totalBalance)}`,
      `• **Em Caixinhas:** ${brl(totals.totalInGoals)}`,
      `• **Neste Mês:** +${brl(totals.monthIncome)} (entradas) | -${brl(totals.monthExpense)} (saídas)`,
      `• **Hoje:** +${brl(totals.todayIncome)} | -${brl(totals.todayExpense)}`,
      `• **Sobra Projetada do Planejamento:** ${brl(planning.projectedFreeBalance)} (${planning.commitmentPct}% comprometido)`,
    ].join('\n');
    return { reply, actions: [], confident: true };
  }

  // 7. Consultas sobre gastos / categorias
  if (/(gast|saida|despesa|categoria|onde.*gast|maior gasto)/.test(norm)) {
    const { totals, topMonthCategories } = snapshot;
    const cats =
      topMonthCategories.length > 0
        ? topMonthCategories.map((c, i) => `${i + 1}. **${c.category}**: ${brl(c.amount)}`).join('\n')
        : 'Ainda não há gastos registrados neste mês.';
    const reply = [
      `📉 **Seus Gastos:**`,
      `• **Hoje:** ${brl(totals.todayExpense)} | **Semana:** ${brl(totals.weekExpense)} | **Mês:** ${brl(totals.monthExpense)}`,
      ``,
      `**Principais categorias no mês:**`,
      cats,
    ].join('\n');
    return { reply, actions: [], confident: true };
  }

  // 8. Consultas sobre caixinhas
  if (/(caixinha|meta|objetivo)/.test(norm)) {
    if (snapshot.goals.length === 0) {
      return {
        reply: 'Você ainda não tem caixinhas criadas. Se quiser, pode me pedir: *"Criar caixinha Reserva de Emergência com meta de 2000"*.',
        actions: [],
        confident: true,
      };
    }
    const list = snapshot.goals
      .map((g) => {
        const pct = g.target_amount > 0 ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100)) : 0;
        return `• **${g.title}**: ${brl(g.current_amount)} / ${brl(g.target_amount)} (${pct}% — falta ${brl(g.remaining)})`;
      })
      .join('\n');
    return {
      reply: `📦 **Suas Caixinhas (${brl(snapshot.totals.totalInGoals)} guardados):**\n${list}`,
      actions: [],
      confident: true,
    };
  }

  // 9. Consultas sobre contas a pagar
  if (/(conta|boleto|venc|atrasad)/.test(norm)) {
    if (snapshot.pendingBills.length === 0) {
      return {
        reply: 'Você não tem nenhuma conta pendente no momento! 🎉',
        actions: [],
        confident: true,
      };
    }
    const list = snapshot.pendingBills
      .map((b) => `• **${b.title}**: ${brl(b.amount)} — vence em ${b.due_date}${b.isOverdue ? ' ⚠️ (ATRASADA)' : ''}`)
      .join('\n');
    return {
      reply: `🧾 **Contas Pendentes (${brl(snapshot.planning.totalPendingBills)}):**\n${list}`,
      actions: [],
      confident: true,
    };
  }

  // 10. Consultas sobre bancos / carteiras
  if (/(banco|carteira|nubank|inter|conta banc)/.test(norm)) {
    if (snapshot.accounts.length === 0) {
      return {
        reply: 'Você ainda não tem carteiras/bancos cadastrados.',
        actions: [],
        confident: true,
      };
    }
    const list = snapshot.accounts.map((a) => `• **${a.name}**: ${brl(a.balance)}`).join('\n');
    return {
      reply: `🏦 **Saldo por Carteira/Banco:**\n${list}`,
      actions: [],
      confident: true,
    };
  }

  // Fallback genérico local (confident: false -> ideal para IA em nuvem responder se disponível)
  return {
    reply: [
      `Entendi sua pergunta, e tenho acesso a todos os seus dados atuais (Saldo Total: **${brl(snapshot.totals.totalBalance)}**, Gastos do Mês: **${brl(snapshot.totals.monthExpense)}**, Em Caixinhas: **${brl(snapshot.totals.totalInGoals)}**).`,
      ``,
      `No **Motor Local**, consigo responder sobre saldo, gastos por categoria, bancos, caixinhas, contas a pagar, montar um **plano financeiro**, ou executar ações como:`,
      `• *"Criar caixinha Viagem com meta de 3000"*`,
      `• *"Gastei 65 no supermercado"*`,
      `• *"Adicionar conta de internet 120 dia 15"*`,
      `• *"Pagar conta de internet"*`,
    ].join('\n'),
    actions: [],
    confident: false,
  };
}
