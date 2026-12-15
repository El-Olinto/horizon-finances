import { supabase } from './supabase';

const STORAGE_KEY = 'horizon_goal_banks_v1';

function readMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignora falha de quota
  }
}

export function getGoalAccountId(goal: { id: string; account_id?: string | null }): string | null {
  if (goal.account_id) return goal.account_id;
  const map = readMap();
  return map[goal.id] || null;
}

export function setGoalAccountId(goalId: string, accountId: string | null): void {
  const map = readMap();
  if (accountId) {
    map[goalId] = accountId;
  } else {
    delete map[goalId];
  }
  writeMap(map);
}

function isMissingAccountColumnError(error: any): boolean {
  if (!error) return false;
  const code = String(error?.code || '');
  const msg = String(error?.message || error?.details || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('account_id') ||
    msg.includes('schema cache')
  );
}

export async function saveGoalWithBank(payload: {
  user_id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  deadline: string | null;
  category: string;
  account_id?: string | null;
}): Promise<void> {
  const { account_id, ...basePayload } = payload;
  const withBank = account_id ? { ...basePayload, account_id } : basePayload;

  const { data, error } = await supabase.from('goals').insert([withBank]).select('id').single();

  if (error) {
    if (account_id && isMissingAccountColumnError(error)) {
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('goals')
        .insert([basePayload])
        .select('id')
        .single();

      if (fallbackError) throw fallbackError;
      if (fallbackData?.id) {
        setGoalAccountId(fallbackData.id, account_id);
      }
      return;
    }
    throw error;
  }

  if (data?.id) {
    setGoalAccountId(data.id, account_id || null);
  }
}

export async function updateGoalWithBank(
  goalId: string,
  payload: {
    title: string;
    target_amount: number;
    deadline: string | null;
    category: string;
    account_id?: string | null;
  }
): Promise<void> {
  const { account_id, ...basePayload } = payload;
  const withBank = { ...basePayload, account_id: account_id || null };

  const { error } = await supabase.from('goals').update(withBank).eq('id', goalId);

  if (error) {
    if (isMissingAccountColumnError(error)) {
      const { error: fallbackError } = await supabase
        .from('goals')
        .update(basePayload)
        .eq('id', goalId);

      if (fallbackError) throw fallbackError;
      setGoalAccountId(goalId, account_id || null);
      return;
    }
    throw error;
  }

  setGoalAccountId(goalId, account_id || null);
}
