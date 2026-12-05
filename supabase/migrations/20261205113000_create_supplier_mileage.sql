-- Supplier Mileage Balance & Ledger for Per-Bid 1,000 KRW Deduction
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS mileage_balance INTEGER NOT NULL DEFAULT 10000;

CREATE TABLE IF NOT EXISTS public.mileage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('BID_DEDUCT', 'CHARGE', 'BONUS', 'REFUND')),
  rfq_id TEXT,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mileage_ledger_user_created
  ON public.mileage_ledger (user_id, created_at DESC);

ALTER TABLE public.mileage_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "mileage_ledger_select_all" ON public.mileage_ledger;
CREATE POLICY "mileage_ledger_select_all"
  ON public.mileage_ledger FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "mileage_ledger_insert_all" ON public.mileage_ledger;
CREATE POLICY "mileage_ledger_insert_all"
  ON public.mileage_ledger FOR INSERT
  WITH CHECK (true);

UPDATE public.profiles
SET mileage_balance = 10000
WHERE role = 'SUPPLIER' AND (mileage_balance IS NULL OR mileage_balance = 0);
