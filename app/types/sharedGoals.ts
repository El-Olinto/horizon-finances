export type SharedGoalsSyncMode = 'supabase' | 'local';

export interface SharedGoalMember {
  id: string;
  goal_id: string;
  user_id: string;
  display_name: string;
  avatar_url?: string | null;
  role: 'owner' | 'member';
  color: string;
  contributed_amount: number;
  joined_at: string;
}

export interface SharedGoalContribution {
  id: string;
  goal_id: string;
  user_id: string;
  member_name: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  note?: string | null;
  created_at: string;
}

export interface SharedGoal {
  id: string;
  title: string;
  emoji: string;
  category: string;
  target_amount: number;
  current_amount: number;
  deadline?: string | null;
  invite_code: string;
  created_by: string;
  created_at: string;
  members: SharedGoalMember[];
  contributions: SharedGoalContribution[];
}

export interface SharedGoalUser {
  id: string;
  name: string;
  avatar_url?: string | null;
}
