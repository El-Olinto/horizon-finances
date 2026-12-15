import { supabase } from './supabase';

export interface FixedIncomeItem {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  expected_day: number;
  account_id?: string | null;
  created_at?: string;
}

export interface PredefinedExpenseItem {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  category: string;
  account_id?: string | null;
  created_at?: string;
}

export interface BillToPayItem {
  id: string;
  user_id: string;
  title: string;
  amount: number;
  due_date: string;
  category: string;
  account_id?: string | null;
  status: 'pending' | 'paid';
  paid_at?: string | null;
  created_at?: string;
}

export interface AssistantData {
  fixedIncomes: FixedIncomeItem[];
  predefinedExpenses: PredefinedExpenseItem[];
  billsToPay: BillToPayItem[];
}

export type AssistantSource = 'supabase' | 'local';

const EMPTY_DATA: AssistantData = {
  fixedIncomes: [],
  predefinedExpenses: [],
  billsToPay: [],
};

function getStorageKey(userId: string): string {
  return `horizon_assistant_v1_${userId}`;
}

function readLocalData(userId: string): AssistantData {
  if (typeof window === 'undefined') return { ...EMPTY_DATA };
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return { ...EMPTY_DATA };
    const parsed = JSON.parse(raw);
    return {
      fixedIncomes: Array.isArray(parsed?.fixedIncomes) ? parsed.fixedIncomes : [],
      predefinedExpenses: Array.isArray(parsed?.predefinedExpenses) ? parsed.predefinedExpenses : [],
      billsToPay: Array.isArray(parsed?.billsToPay) ? parsed.billsToPay : [],
    };
  } catch {
    return { ...EMPTY_DATA };
  }
}

function writeLocalData(userId: string, data: AssistantData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(userId), JSON.stringify(data));
  } catch {
    // Ignora falha de quota do localStorage
  }
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `local_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function isFallbackError(error: any): boolean {
  if (!error) return false;
  const code = String(error?.code || '');
  const msg = String(error?.message || error?.details || '').toLowerCase();
  return (
    code === '42P01' ||
    code === '42703' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('schema cache') ||
    msg.includes('relation') ||
    msg.includes('fetch') ||
    msg.includes('network')
  );
}

export async function loadAssistantData(
  userId: string
): Promise<{ data: AssistantData; source: AssistantSource }> {
  try {
    const [fixedRes, expRes, billsRes] = await Promise.all([
      supabase
        .from('fixed_incomes')
        .select('*')
        .eq('user_id', userId)
        .order('expected_day', { ascending: true }),
      supabase
        .from('predefined_expenses')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('bills_to_pay')
        .select('*')
        .eq('user_id', userId)
        .order('due_date', { ascending: true }),
    ]);

    if (fixedRes.error || expRes.error || billsRes.error) {
      const err = fixedRes.error || expRes.error || billsRes.error;
      if (isFallbackError(err)) {
        return { data: readLocalData(userId), source: 'local' };
      }
      throw err;
    }

    const data: AssistantData = {
      fixedIncomes: (fixedRes.data || []) as FixedIncomeItem[],
      predefinedExpenses: (expRes.data || []) as PredefinedExpenseItem[],
      billsToPay: (billsRes.data || []) as BillToPayItem[],
    };
    writeLocalData(userId, data);
    return { data, source: 'supabase' };
  } catch (err) {
    if (isFallbackError(err)) {
      return { data: readLocalData(userId), source: 'local' };
    }
    return { data: readLocalData(userId), source: 'local' };
  }
}

export async function addFixedIncome(
  userId: string,
  input: { title: string; amount: number; expected_day: number; account_id?: string | null }
): Promise<{ item: FixedIncomeItem; source: AssistantSource }> {
  const payload = {
    user_id: userId,
    title: input.title.trim(),
    amount: Number(input.amount),
    expected_day: Math.min(31, Math.max(1, Math.round(Number(input.expected_day) || 1))),
    account_id: input.account_id || null,
  };

  try {
    const { data, error } = await supabase
      .from('fixed_incomes')
      .insert([payload])
      .select()
      .single();

    if (error) throw error;

    const item = data as FixedIncomeItem;
    const local = readLocalData(userId);
    writeLocalData(userId, { ...local, fixedIncomes: [...local.fixedIncomes, item] });
    return { item, source: 'supabase' };
  } catch {
    const item: FixedIncomeItem = {
      id: generateId(),
      ...payload,
      created_at: new Date().toISOString(),
    };
    const local = readLocalData(userId);
    writeLocalData(userId, { ...local, fixedIncomes: [...local.fixedIncomes, item] });
    return { item, source: 'local' };
  }
}

export async function deleteFixedIncome(
  userId: string,
  id: string
): Promise<{ source: AssistantSource }> {
  const local = readLocalData(userId);
  writeLocalData(userId, {
    ...local,
    fixedIncomes: local.fixedIncomes.filter((i) => i.id !== id),
  });

  try {
    const { error } = await supabase
      .from('fixed_incomes')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
    return { source: 'supabase' };
  } catch {
    return { source: 'local' };
  }
}

export async function addPredefinedExpense(
  userId: string,
  input: { title: string; amount: number; category: string; account_id?: string | null }
): Promise<{ item: PredefinedExpenseItem; source: AssistantSource }> {
  const payload = {
    user_id: userId,
    title: input.title.trim(),
    amount: Number(input.amount),
    category: input.category,
    account_id: input.account_id || null,
  };

  try {
    const { data, error } = await supabase
      .from('predefined_expenses')
      .insert([payload])
      .select()
      .single();

    if (error) throw error;

    const item = data as PredefinedExpenseItem;
    const local = readLocalData(userId);
    writeLocalData(userId, {
      ...local,
      predefinedExpenses: [item, ...local.predefinedExpenses],
    });
    return { item, source: 'supabase' };
  } catch {
    const item: PredefinedExpenseItem = {
      id: generateId(),
      ...payload,
      created_at: new Date().toISOString(),
    };
    const local = readLocalData(userId);
    writeLocalData(userId, {
      ...local,
      predefinedExpenses: [item, ...local.predefinedExpenses],
    });
    return { item, source: 'local' };
  }
}

export async function deletePredefinedExpense(
  userId: string,
  id: string
): Promise<{ source: AssistantSource }> {
  const local = readLocalData(userId);
  writeLocalData(userId, {
    ...local,
    predefinedExpenses: local.predefinedExpenses.filter((i) => i.id !== id),
  });

  try {
    const { error } = await supabase
      .from('predefined_expenses')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
    return { source: 'supabase' };
  } catch {
    return { source: 'local' };
  }
}

export async function addBillToPay(
  userId: string,
  input: {
    title: string;
    amount: number;
    due_date: string;
    category: string;
    account_id?: string | null;
  }
): Promise<{ item: BillToPayItem; source: AssistantSource }> {
  const payload = {
    user_id: userId,
    title: input.title.trim(),
    amount: Number(input.amount),
    due_date: input.due_date,
    category: input.category,
    account_id: input.account_id || null,
    status: 'pending' as const,
  };

  try {
    const { data, error } = await supabase
      .from('bills_to_pay')
      .insert([payload])
      .select()
      .single();

    if (error) throw error;

    const item = data as BillToPayItem;
    const local = readLocalData(userId);
    writeLocalData(userId, {
      ...local,
      billsToPay: [...local.billsToPay, item],
    });
    return { item, source: 'supabase' };
  } catch {
    const item: BillToPayItem = {
      id: generateId(),
      ...payload,
      paid_at: null,
      created_at: new Date().toISOString(),
    };
    const local = readLocalData(userId);
    writeLocalData(userId, {
      ...local,
      billsToPay: [...local.billsToPay, item],
    });
    return { item, source: 'local' };
  }
}

export async function markBillPaid(
  userId: string,
  id: string
): Promise<{ source: AssistantSource }> {
  const paidAt = new Date().toISOString();
  const local = readLocalData(userId);
  writeLocalData(userId, {
    ...local,
    billsToPay: local.billsToPay.map((b) =>
      b.id === id ? { ...b, status: 'paid', paid_at: paidAt } : b
    ),
  });

  try {
    const { error } = await supabase
      .from('bills_to_pay')
      .update({ status: 'paid', paid_at: paidAt })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
    return { source: 'supabase' };
  } catch {
    return { source: 'local' };
  }
}

export async function deleteBillToPay(
  userId: string,
  id: string
): Promise<{ source: AssistantSource }> {
  const local = readLocalData(userId);
  writeLocalData(userId, {
    ...local,
    billsToPay: local.billsToPay.filter((b) => b.id !== id),
  });

  try {
    const { error } = await supabase
      .from('bills_to_pay')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;
    return { source: 'supabase' };
  } catch {
    return { source: 'local' };
  }
}
