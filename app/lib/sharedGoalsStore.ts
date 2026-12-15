import { supabase } from './supabase';
import {
  SharedGoal,
  SharedGoalContribution,
  SharedGoalMember,
  SharedGoalsSyncMode,
  SharedGoalUser,
} from '../types/sharedGoals';

const STORAGE_KEY = 'horizon_shared_goals_v1';
const CHANNEL_NAME = 'horizon_shared_goals_sync';

const MEMBER_COLORS = [
  '#38bdf8',
  '#fb7185',
  '#34d399',
  '#a78bfa',
  '#fbbf24',
  '#f472b6',
];

function createId(prefix = 'sg'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `HRZ-${suffix}`;
}

function isSupabaseFallbackError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; status?: number; message?: string };
  const code = String(err.code || '');
  const status = Number(err.status || 0);
  const msg = String(err.message || '').toLowerCase();

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === '42501' ||
    status === 404 ||
    status === 401 ||
    status === 403
  ) {
    return true;
  }

  return (
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('failed to fetch')
  );
}

function readLocalGoals(): SharedGoal[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalGoals(goals: SharedGoal[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
  broadcastLocalSync();
}

function broadcastLocalSync(): void {
  if (typeof window === 'undefined') return;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage({ type: 'SHARED_GOALS_UPDATED', ts: Date.now() });
      channel.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

function buildDemoGoal(
  code: 'HRZ-DEMO' | 'HRZ-CASA',
  user: SharedGoalUser
): SharedGoal {
  const now = Date.now();
  const goalId = createId('demo_goal');

  if (code === 'HRZ-CASA') {
    const partnerId = 'demo_partner_lucas';
    const members: SharedGoalMember[] = [
      {
        id: createId('mem'),
        goal_id: goalId,
        user_id: user.id,
        display_name: user.name,
        avatar_url: user.avatar_url || null,
        role: 'owner',
        color: MEMBER_COLORS[0],
        contributed_amount: 5200,
        joined_at: new Date(now - 1000 * 60 * 60 * 24 * 14).toISOString(),
      },
      {
        id: createId('mem'),
        goal_id: goalId,
        user_id: partnerId,
        display_name: 'Lucas Mendes',
        avatar_url: null,
        role: 'member',
        color: MEMBER_COLORS[1],
        contributed_amount: 4600,
        joined_at: new Date(now - 1000 * 60 * 60 * 24 * 13).toISOString(),
      },
    ];

    const contributions: SharedGoalContribution[] = [
      {
        id: createId('tx'),
        goal_id: goalId,
        user_id: partnerId,
        member_name: 'Lucas Mendes',
        type: 'deposit',
        amount: 1600,
        note: 'Bônus trimestral',
        created_at: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
      },
      {
        id: createId('tx'),
        goal_id: goalId,
        user_id: user.id,
        member_name: user.name,
        type: 'deposit',
        amount: 2200,
        note: 'Aporte mensal combinado',
        created_at: new Date(now - 1000 * 60 * 60 * 24 * 3).toISOString(),
      },
      {
        id: createId('tx'),
        goal_id: goalId,
        user_id: user.id,
        member_name: user.name,
        type: 'deposit',
        amount: 3000,
        note: 'Reserva inicial do apê',
        created_at: new Date(now - 1000 * 60 * 60 * 24 * 14).toISOString(),
      },
      {
        id: createId('tx'),
        goal_id: goalId,
        user_id: partnerId,
        member_name: 'Lucas Mendes',
        type: 'deposit',
        amount: 3000,
        note: 'Entrada inicial',
        created_at: new Date(now - 1000 * 60 * 60 * 24 * 13).toISOString(),
      },
    ];

    return {
      id: goalId,
      title: 'Reserva do Apê',
      emoji: '🏠',
      category: 'Moradia',
      target_amount: 25000,
      current_amount: 9800,
      deadline: '2027-06-30',
      invite_code: 'HRZ-CASA',
      created_by: user.id,
      created_at: new Date(now - 1000 * 60 * 60 * 24 * 14).toISOString(),
      members,
      contributions,
    };
  }

  const partnerId = 'demo_partner_marina';
  const members: SharedGoalMember[] = [
    {
      id: createId('mem'),
      goal_id: goalId,
      user_id: user.id,
      display_name: user.name,
      avatar_url: user.avatar_url || null,
      role: 'owner',
      color: MEMBER_COLORS[0],
      contributed_amount: 1450,
      joined_at: new Date(now - 1000 * 60 * 60 * 24 * 7).toISOString(),
    },
    {
      id: createId('mem'),
      goal_id: goalId,
      user_id: partnerId,
      display_name: 'Marina Silva',
      avatar_url: null,
      role: 'member',
      color: MEMBER_COLORS[1],
      contributed_amount: 1000,
      joined_at: new Date(now - 1000 * 60 * 60 * 24 * 6).toISOString(),
    },
  ];

  const contributions: SharedGoalContribution[] = [
    {
      id: createId('tx'),
      goal_id: goalId,
      user_id: partnerId,
      member_name: 'Marina Silva',
      type: 'deposit',
      amount: 1000,
      note: 'Parte das passagens',
      created_at: new Date(now - 1000 * 60 * 60 * 4).toISOString(),
    },
    {
      id: createId('tx'),
      goal_id: goalId,
      user_id: user.id,
      member_name: user.name,
      type: 'deposit',
      amount: 650,
      note: 'Economia do mês',
      created_at: new Date(now - 1000 * 60 * 60 * 24 * 2).toISOString(),
    },
    {
      id: createId('tx'),
      goal_id: goalId,
      user_id: user.id,
      member_name: user.name,
      type: 'deposit',
      amount: 800,
      note: 'Aporte inicial da viagem',
      created_at: new Date(now - 1000 * 60 * 60 * 24 * 7).toISOString(),
    },
  ];

  return {
    id: goalId,
    title: 'Viagem a Gramado',
    emoji: '✈️',
    category: 'Viagem',
    target_amount: 6000,
    current_amount: 2450,
    deadline: '2026-12-20',
    invite_code: 'HRZ-DEMO',
    created_by: user.id,
    created_at: new Date(now - 1000 * 60 * 60 * 24 * 7).toISOString(),
    members,
    contributions,
  };
}

export async function fetchSharedGoals(
  userId: string
): Promise<{ goals: SharedGoal[]; mode: SharedGoalsSyncMode }> {
  try {
    if (userId === 'guest-preview') {
      throw Object.assign(new Error('guest-preview'), { code: '42501' });
    }
    const { data: memberships, error: memErr } = await supabase
      .from('shared_goal_members')
      .select('goal_id')
      .eq('user_id', userId);

    if (memErr) throw memErr;

    const goalIds = Array.from(
      new Set((memberships || []).map((m: { goal_id: string }) => m.goal_id))
    );

    if (goalIds.length === 0) {
      return { goals: [], mode: 'supabase' };
    }

    const [goalsRes, membersRes, contribRes] = await Promise.all([
      supabase
        .from('shared_goals')
        .select('*')
        .in('id', goalIds)
        .order('created_at', { ascending: false }),
      supabase
        .from('shared_goal_members')
        .select('*')
        .in('goal_id', goalIds)
        .order('joined_at', { ascending: true }),
      supabase
        .from('shared_goal_contributions')
        .select('*')
        .in('goal_id', goalIds)
        .order('created_at', { ascending: false }),
    ]);

    if (goalsRes.error) throw goalsRes.error;
    if (membersRes.error) throw membersRes.error;
    if (contribRes.error) throw contribRes.error;

    const membersByGoal = new Map<string, SharedGoalMember[]>();
    for (const m of (membersRes.data || []) as SharedGoalMember[]) {
      const list = membersByGoal.get(m.goal_id) || [];
      list.push({ ...m, contributed_amount: Number(m.contributed_amount || 0) });
      membersByGoal.set(m.goal_id, list);
    }

    const contribByGoal = new Map<string, SharedGoalContribution[]>();
    for (const c of (contribRes.data || []) as SharedGoalContribution[]) {
      const list = contribByGoal.get(c.goal_id) || [];
      list.push({ ...c, amount: Number(c.amount || 0) });
      contribByGoal.set(c.goal_id, list);
    }

    const goals: SharedGoal[] = (goalsRes.data || []).map((g: any) => ({
      ...g,
      target_amount: Number(g.target_amount || 0),
      current_amount: Number(g.current_amount || 0),
      members: membersByGoal.get(g.id) || [],
      contributions: contribByGoal.get(g.id) || [],
    }));

    return { goals, mode: 'supabase' };
  } catch (err) {
    if (!isSupabaseFallbackError(err)) {
      console.warn('SharedGoals Supabase fallback:', err);
    }
    const allLocal = readLocalGoals();
    const userGoals = allLocal
      .filter(
        (g) =>
          g.created_by === userId ||
          g.members.some((m) => m.user_id === userId)
      )
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
    return { goals: userGoals, mode: 'local' };
  }
}

export interface CreateSharedGoalInput {
  user: SharedGoalUser;
  title: string;
  emoji: string;
  category: string;
  targetAmount: number;
  deadline?: string | null;
  initialDeposit?: number;
  inviteCode?: string;
}

export async function createSharedGoal(
  input: CreateSharedGoalInput
): Promise<{ goal: SharedGoal; mode: SharedGoalsSyncMode }> {
  const inviteCode = (input.inviteCode || generateInviteCode()).toUpperCase();
  const initialDeposit = Math.max(0, Number(input.initialDeposit || 0));
  const nowIso = new Date().toISOString();

  try {
    if (input.user.id === 'guest-preview') {
      throw Object.assign(new Error('guest-preview'), { code: '42501' });
    }
    const { data: insertedGoal, error: goalErr } = await supabase
      .from('shared_goals')
      .insert([
        {
          title: input.title.trim(),
          emoji: input.emoji,
          category: input.category,
          target_amount: input.targetAmount,
          current_amount: initialDeposit,
          deadline: input.deadline || null,
          invite_code: inviteCode,
          created_by: input.user.id,
        },
      ])
      .select()
      .single();

    if (goalErr) throw goalErr;

    const { data: insertedMember, error: memErr } = await supabase
      .from('shared_goal_members')
      .insert([
        {
          goal_id: insertedGoal.id,
          user_id: input.user.id,
          display_name: input.user.name,
          avatar_url: input.user.avatar_url || null,
          role: 'owner',
          color: MEMBER_COLORS[0],
          contributed_amount: initialDeposit,
        },
      ])
      .select()
      .single();

    if (memErr) throw memErr;

    let contributions: SharedGoalContribution[] = [];
    if (initialDeposit > 0) {
      const { data: insertedContrib, error: contribErr } = await supabase
        .from('shared_goal_contributions')
        .insert([
          {
            goal_id: insertedGoal.id,
            user_id: input.user.id,
            member_name: input.user.name,
            type: 'deposit',
            amount: initialDeposit,
            note: 'Aporte inicial',
          },
        ])
        .select()
        .single();

      if (contribErr) throw contribErr;
      contributions = [
        { ...insertedContrib, amount: Number(insertedContrib.amount) },
      ];
    }

    const goal: SharedGoal = {
      ...insertedGoal,
      target_amount: Number(insertedGoal.target_amount),
      current_amount: Number(insertedGoal.current_amount),
      members: [
        {
          ...insertedMember,
          contributed_amount: Number(insertedMember.contributed_amount),
        },
      ],
      contributions,
    };

    return { goal, mode: 'supabase' };
  } catch (err) {
    if (!isSupabaseFallbackError(err)) {
      console.warn('SharedGoals create fallback:', err);
    }

    const goalId = createId('sg');
    const member: SharedGoalMember = {
      id: createId('mem'),
      goal_id: goalId,
      user_id: input.user.id,
      display_name: input.user.name,
      avatar_url: input.user.avatar_url || null,
      role: 'owner',
      color: MEMBER_COLORS[0],
      contributed_amount: initialDeposit,
      joined_at: nowIso,
    };

    const contributions: SharedGoalContribution[] =
      initialDeposit > 0
        ? [
            {
              id: createId('tx'),
              goal_id: goalId,
              user_id: input.user.id,
              member_name: input.user.name,
              type: 'deposit',
              amount: initialDeposit,
              note: 'Aporte inicial',
              created_at: nowIso,
            },
          ]
        : [];

    const goal: SharedGoal = {
      id: goalId,
      title: input.title.trim(),
      emoji: input.emoji,
      category: input.category,
      target_amount: input.targetAmount,
      current_amount: initialDeposit,
      deadline: input.deadline || null,
      invite_code: inviteCode,
      created_by: input.user.id,
      created_at: nowIso,
      members: [member],
      contributions,
    };

    const existing = readLocalGoals();
    writeLocalGoals([goal, ...existing]);
    return { goal, mode: 'local' };
  }
}

export async function joinSharedGoalByCode(
  code: string,
  user: SharedGoalUser
): Promise<{ goal: SharedGoal; mode: SharedGoalsSyncMode; alreadyMember?: boolean }> {
  const normalizedCode = code.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error('Informe um código de convite válido.');
  }

  try {
    if (user.id === 'guest-preview') {
      throw Object.assign(new Error('guest-preview'), { code: '42501' });
    }
    const { data: foundGoal, error: findErr } = await supabase
      .from('shared_goals')
      .select('*')
      .eq('invite_code', normalizedCode)
      .maybeSingle();

    if (findErr) throw findErr;
    if (!foundGoal) {
      throw new Error('Código de convite não encontrado.');
    }

    const { data: existingMembers, error: memListErr } = await supabase
      .from('shared_goal_members')
      .select('*')
      .eq('goal_id', foundGoal.id);

    if (memListErr) throw memListErr;

    const already = (existingMembers || []).some(
      (m: SharedGoalMember) => m.user_id === user.id
    );

    if (!already) {
      const nextColor =
        MEMBER_COLORS[(existingMembers?.length || 0) % MEMBER_COLORS.length];
      const { error: joinErr } = await supabase
        .from('shared_goal_members')
        .insert([
          {
            goal_id: foundGoal.id,
            user_id: user.id,
            display_name: user.name,
            avatar_url: user.avatar_url || null,
            role: 'member',
            color: nextColor,
            contributed_amount: 0,
          },
        ]);

      if (joinErr) throw joinErr;
    }

    const { goals } = await fetchSharedGoals(user.id);
    const hydrated = goals.find((g) => g.id === foundGoal.id);
    if (!hydrated) {
      throw new Error('Não foi possível carregar os dados da caixinha.');
    }

    return { goal: hydrated, mode: 'supabase', alreadyMember: already };
  } catch (err) {
    if (!isSupabaseFallbackError(err)) {
      // If it's a business-logic error like "Código não encontrado" in Supabase,
      // still check if it's one of the built-in preview codes in local mode?
      // Only rethrow if we're truly in Supabase mode and it's a real user error.
      const msg = err instanceof Error ? err.message : '';
      if (msg && !msg.includes('não encontrado')) {
        throw err;
      }
    }

    const allLocal = readLocalGoals();
    const index = allLocal.findIndex(
      (g) => g.invite_code.toUpperCase() === normalizedCode
    );

    if (index === -1) {
      if (normalizedCode === 'HRZ-DEMO' || normalizedCode === 'HRZ-CASA') {
        const demoGoal = buildDemoGoal(normalizedCode, user);
        writeLocalGoals([demoGoal, ...allLocal]);
        return { goal: demoGoal, mode: 'local', alreadyMember: false };
      }
      throw new Error(
        'Código de convite não encontrado. Experimente HRZ-DEMO ou HRZ-CASA.'
      );
    }

    const targetGoal = allLocal[index];
    const alreadyMember = targetGoal.members.some((m) => m.user_id === user.id);

    if (alreadyMember) {
      return { goal: targetGoal, mode: 'local', alreadyMember: true };
    }

    const newMember: SharedGoalMember = {
      id: createId('mem'),
      goal_id: targetGoal.id,
      user_id: user.id,
      display_name: user.name,
      avatar_url: user.avatar_url || null,
      role: 'member',
      color: MEMBER_COLORS[targetGoal.members.length % MEMBER_COLORS.length],
      contributed_amount: 0,
      joined_at: new Date().toISOString(),
    };

    const updatedGoal: SharedGoal = {
      ...targetGoal,
      members: [...targetGoal.members, newMember],
    };

    const nextList = [...allLocal];
    nextList[index] = updatedGoal;
    writeLocalGoals(nextList);

    return { goal: updatedGoal, mode: 'local', alreadyMember: false };
  }
}

export interface AddSharedGoalTxInput {
  goalId: string;
  memberUserId: string;
  memberName: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  note?: string;
}

export async function addSharedGoalTransaction(
  input: AddSharedGoalTxInput
): Promise<{ goal: SharedGoal; mode: SharedGoalsSyncMode }> {
  if (input.amount <= 0 || Number.isNaN(input.amount)) {
    throw new Error('Informe um valor válido maior que zero.');
  }

  try {
    if (input.memberUserId === 'guest-preview') {
      throw Object.assign(new Error('guest-preview'), { code: '42501' });
    }
    const { data: currentGoal, error: fetchErr } = await supabase
      .from('shared_goals')
      .select('*')
      .eq('id', input.goalId)
      .single();

    if (fetchErr) throw fetchErr;

    const currentAmount = Number(currentGoal.current_amount || 0);
    if (input.type === 'withdraw' && input.amount > currentAmount) {
      throw new Error('Saldo insuficiente na caixinha para este resgate.');
    }

    const nextGoalAmount =
      input.type === 'deposit'
        ? currentAmount + input.amount
        : Math.max(0, currentAmount - input.amount);

    const { error: updGoalErr } = await supabase
      .from('shared_goals')
      .update({ current_amount: nextGoalAmount })
      .eq('id', input.goalId);

    if (updGoalErr) throw updGoalErr;

    const { data: memberRow, error: memFetchErr } = await supabase
      .from('shared_goal_members')
      .select('*')
      .eq('goal_id', input.goalId)
      .eq('user_id', input.memberUserId)
      .maybeSingle();

    if (memFetchErr) throw memFetchErr;

    if (memberRow) {
      const prevContrib = Number(memberRow.contributed_amount || 0);
      const nextContrib =
        input.type === 'deposit'
          ? prevContrib + input.amount
          : Math.max(0, prevContrib - input.amount);

      const { error: updMemErr } = await supabase
        .from('shared_goal_members')
        .update({ contributed_amount: nextContrib })
        .eq('id', memberRow.id);

      if (updMemErr) throw updMemErr;
    }

    const { error: txErr } = await supabase
      .from('shared_goal_contributions')
      .insert([
        {
          goal_id: input.goalId,
          user_id: input.memberUserId,
          member_name: input.memberName,
          type: input.type,
          amount: input.amount,
          note: input.note?.trim() || null,
        },
      ]);

    if (txErr) throw txErr;

    const { goals } = await fetchSharedGoals(input.memberUserId);
    const updated = goals.find((g) => g.id === input.goalId);
    if (!updated) {
      throw new Error('Caixinha atualizada, mas não encontrada.');
    }

    return { goal: updated, mode: 'supabase' };
  } catch (err) {
    if (!isSupabaseFallbackError(err)) {
      if (err instanceof Error && err.message.includes('Saldo insuficiente')) {
        throw err;
      }
      console.warn('SharedGoals transaction fallback:', err);
    }

    const allLocal = readLocalGoals();
    const index = allLocal.findIndex((g) => g.id === input.goalId);
    if (index === -1) {
      throw new Error('Caixinha partilhada não encontrada.');
    }

    const targetGoal = allLocal[index];
    if (input.type === 'withdraw' && input.amount > targetGoal.current_amount) {
      throw new Error('Saldo insuficiente na caixinha para este resgate.');
    }

    const nextAmount =
      input.type === 'deposit'
        ? targetGoal.current_amount + input.amount
        : Math.max(0, targetGoal.current_amount - input.amount);

    const updatedMembers = targetGoal.members.map((m) => {
      if (m.user_id !== input.memberUserId) return m;
      const nextContrib =
        input.type === 'deposit'
          ? m.contributed_amount + input.amount
          : Math.max(0, m.contributed_amount - input.amount);
      return { ...m, contributed_amount: nextContrib };
    });

    const newContribution: SharedGoalContribution = {
      id: createId('tx'),
      goal_id: targetGoal.id,
      user_id: input.memberUserId,
      member_name: input.memberName,
      type: input.type,
      amount: input.amount,
      note: input.note?.trim() || null,
      created_at: new Date().toISOString(),
    };

    const updatedGoal: SharedGoal = {
      ...targetGoal,
      current_amount: nextAmount,
      members: updatedMembers,
      contributions: [newContribution, ...targetGoal.contributions],
    };

    const nextList = [...allLocal];
    nextList[index] = updatedGoal;
    writeLocalGoals(nextList);

    return { goal: updatedGoal, mode: 'local' };
  }
}

export async function createDemoSharedGoal(
  user: SharedGoalUser
): Promise<{ goal: SharedGoal; mode: SharedGoalsSyncMode }> {
  const existing = readLocalGoals();
  const hasDemo = existing.some((g) => g.invite_code === 'HRZ-DEMO');
  const codeToUse: 'HRZ-DEMO' | 'HRZ-CASA' = hasDemo ? 'HRZ-CASA' : 'HRZ-DEMO';
  const alreadyHasBoth =
    hasDemo && existing.some((g) => g.invite_code === 'HRZ-CASA');

  const demoGoal = buildDemoGoal(codeToUse, user);
  if (alreadyHasBoth) {
    demoGoal.invite_code = generateInviteCode();
    demoGoal.title = 'Fundo de Férias em Grupo';
  }

  writeLocalGoals([demoGoal, ...existing]);
  return { goal: demoGoal, mode: 'local' };
}

export async function deleteSharedGoal(
  goalId: string
): Promise<{ mode: SharedGoalsSyncMode }> {
  try {
    if (readLocalGoals().some((g) => g.id === goalId)) {
      throw Object.assign(new Error('local-goal'), { code: '42501' });
    }
    const { error } = await supabase
      .from('shared_goals')
      .delete()
      .eq('id', goalId);

    if (error) throw error;
    return { mode: 'supabase' };
  } catch (err) {
    if (!isSupabaseFallbackError(err)) {
      console.warn('SharedGoals delete fallback:', err);
    }
    const existing = readLocalGoals();
    writeLocalGoals(existing.filter((g) => g.id !== goalId));
    return { mode: 'local' };
  }
}

export function subscribeSharedGoalsSync(
  onUpdate: () => void,
  mode: SharedGoalsSyncMode = 'local'
): () => void {
  const cleanups: Array<() => void> = [];

  if (typeof window !== 'undefined') {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        onUpdate();
      }
    };
    window.addEventListener('storage', handleStorage);
    cleanups.push(() => window.removeEventListener('storage', handleStorage));

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        const channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === 'SHARED_GOALS_UPDATED') {
            onUpdate();
          }
        };
        cleanups.push(() => channel.close());
      } catch {
        // Ignore BroadcastChannel errors
      }
    }
  }

  if (mode === 'supabase') {
    const rtChannel = supabase
      .channel('shared_goals_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_goals' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_goal_members' },
        () => onUpdate()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shared_goal_contributions' },
        () => onUpdate()
      )
      .subscribe();

    cleanups.push(() => {
      supabase.removeChannel(rtChannel);
    });
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
