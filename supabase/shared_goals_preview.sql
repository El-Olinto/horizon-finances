-- ============================================================================
-- Horizon Finances — Metas Partilhadas (Prévia v1)
-- Execute este script no SQL Editor do Supabase para ativar a sincronização
-- em nuvem entre usuários reais. Enquanto não executado, o app opera
-- automaticamente em "Modo Prévia Local" via localStorage + BroadcastChannel.
-- ============================================================================

-- 1. Tabelas principais
CREATE TABLE IF NOT EXISTS public.shared_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  emoji TEXT NOT NULL DEFAULT '🎯',
  category TEXT NOT NULL DEFAULT 'Geral',
  target_amount NUMERIC(14, 2) NOT NULL CHECK (target_amount > 0),
  current_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (current_amount >= 0),
  deadline DATE,
  invite_code TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.shared_goal_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.shared_goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  color TEXT NOT NULL DEFAULT '#38bdf8',
  contributed_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (goal_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.shared_goal_contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.shared_goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('deposit', 'withdraw')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Índices úteis
CREATE INDEX IF NOT EXISTS idx_shared_goals_invite_code ON public.shared_goals (invite_code);
CREATE INDEX IF NOT EXISTS idx_shared_goal_members_user_id ON public.shared_goal_members (user_id);
CREATE INDEX IF NOT EXISTS idx_shared_goal_members_goal_id ON public.shared_goal_members (goal_id);
CREATE INDEX IF NOT EXISTS idx_shared_goal_contributions_goal_id ON public.shared_goal_contributions (goal_id);

-- 2. Função auxiliar sem recursão para verificar participação
CREATE OR REPLACE FUNCTION public.is_shared_goal_member(p_goal_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.shared_goal_members
    WHERE goal_id = p_goal_id
      AND user_id = auth.uid()
  );
$$;

-- 3. Ativar Row Level Security (RLS)
ALTER TABLE public.shared_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_goal_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shared_goal_contributions ENABLE ROW LEVEL SECURITY;

-- Políticas para shared_goals
DROP POLICY IF EXISTS "shared_goals_select_authenticated" ON public.shared_goals;
CREATE POLICY "shared_goals_select_authenticated"
  ON public.shared_goals FOR SELECT
  TO authenticated
  USING (
    auth.uid() = created_by
    OR public.is_shared_goal_member(id)
    OR invite_code IS NOT NULL
  );

DROP POLICY IF EXISTS "shared_goals_insert_own" ON public.shared_goals;
CREATE POLICY "shared_goals_insert_own"
  ON public.shared_goals FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "shared_goals_update_members" ON public.shared_goals;
CREATE POLICY "shared_goals_update_members"
  ON public.shared_goals FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by OR public.is_shared_goal_member(id))
  WITH CHECK (auth.uid() = created_by OR public.is_shared_goal_member(id));

DROP POLICY IF EXISTS "shared_goals_delete_owner" ON public.shared_goals;
CREATE POLICY "shared_goals_delete_owner"
  ON public.shared_goals FOR DELETE
  TO authenticated
  USING (auth.uid() = created_by);

-- Políticas para shared_goal_members
DROP POLICY IF EXISTS "shared_goal_members_select" ON public.shared_goal_members;
CREATE POLICY "shared_goal_members_select"
  ON public.shared_goal_members FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_shared_goal_member(goal_id));

DROP POLICY IF EXISTS "shared_goal_members_insert_self" ON public.shared_goal_members;
CREATE POLICY "shared_goal_members_insert_self"
  ON public.shared_goal_members FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "shared_goal_members_update_members" ON public.shared_goal_members;
CREATE POLICY "shared_goal_members_update_members"
  ON public.shared_goal_members FOR UPDATE
  TO authenticated
  USING (public.is_shared_goal_member(goal_id))
  WITH CHECK (public.is_shared_goal_member(goal_id));

DROP POLICY IF EXISTS "shared_goal_members_delete_self" ON public.shared_goal_members;
CREATE POLICY "shared_goal_members_delete_self"
  ON public.shared_goal_members FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Políticas para shared_goal_contributions
DROP POLICY IF EXISTS "shared_goal_contributions_select" ON public.shared_goal_contributions;
CREATE POLICY "shared_goal_contributions_select"
  ON public.shared_goal_contributions FOR SELECT
  TO authenticated
  USING (public.is_shared_goal_member(goal_id));

DROP POLICY IF EXISTS "shared_goal_contributions_insert" ON public.shared_goal_contributions;
CREATE POLICY "shared_goal_contributions_insert"
  ON public.shared_goal_contributions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_shared_goal_member(goal_id));

-- 4. Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_goals;
ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_goal_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.shared_goal_contributions;
