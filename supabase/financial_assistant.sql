-- Assistente Financeiro + Banco na Caixinha
-- Execute este script no SQL Editor do Supabase

-- 1. Vincular Caixinhas (Goals) a Bancos / Carteiras
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL;

-- 2. Módulo A: Renda Fixa (Cotação do Salário)
CREATE TABLE IF NOT EXISTS public.fixed_incomes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  expected_day integer NOT NULL DEFAULT 5 CHECK (expected_day >= 1 AND expected_day <= 31),
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fixed_incomes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own fixed_incomes" ON public.fixed_incomes;
CREATE POLICY "Users manage own fixed_incomes"
  ON public.fixed_incomes
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Módulo B: Gastos Predefinidos
CREATE TABLE IF NOT EXISTS public.predefined_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  category text NOT NULL DEFAULT 'Geral',
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.predefined_expenses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own predefined_expenses" ON public.predefined_expenses;
CREATE POLICY "Users manage own predefined_expenses"
  ON public.predefined_expenses
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Módulo C: Contas a Pagar
CREATE TABLE IF NOT EXISTS public.bills_to_pay (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  due_date date NOT NULL,
  category text NOT NULL DEFAULT 'Geral',
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bills_to_pay ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own bills_to_pay" ON public.bills_to_pay;
CREATE POLICY "Users manage own bills_to_pay"
  ON public.bills_to_pay
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
