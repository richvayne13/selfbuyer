-- 1. public.rfqs: 슬라이더(1~12개월) 및 구매요청서(PR) 상세 조건 컬럼 확장
ALTER TABLE public.rfqs
  DROP CONSTRAINT IF EXISTS rfqs_contract_months_check,
  DROP CONSTRAINT IF EXISTS rfqs_payment_terms_check;

ALTER TABLE public.rfqs
  ADD CONSTRAINT rfqs_contract_months_check CHECK (contract_months BETWEEN 1 AND 12);

ALTER TABLE public.rfqs
  ADD COLUMN IF NOT EXISTS quote_accept_period text DEFAULT '7일 이내 마감',
  ADD COLUMN IF NOT EXISTS min_valid_period text DEFAULT '최소 3개월 이상 단가 유지',
  ADD COLUMN IF NOT EXISTS delivery_time_slot text,
  ADD COLUMN IF NOT EXISTS origin_preference text,
  ADD COLUMN IF NOT EXISTS processing_type text,
  ADD COLUMN IF NOT EXISTS sample_requested boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS special_note text;

-- 2. public.rfq_items: 브랜드 · 등급 · 보관형태 컬럼 추가
ALTER TABLE public.rfq_items
  ADD COLUMN IF NOT EXISTS brand text DEFAULT '상관없음',
  ADD COLUMN IF NOT EXISTS grade text DEFAULT '상관없음',
  ADD COLUMN IF NOT EXISTS storage_type text DEFAULT '상관없음';

-- 3. public.kakao_notifications: 구매자/판매자 카카오톡 알림 발송 이력 테이블
CREATE TABLE IF NOT EXISTS public.kakao_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN ('SELLER_BID_SUBMITTED', 'BUYER_PR_CREATED')),
  recipient_role text NOT NULL CHECK (recipient_role IN ('BUYER', 'SELLER')),
  rfq_id uuid REFERENCES public.rfqs(id) ON DELETE SET NULL,
  store_name text NOT NULL,
  location text,
  price_text text,
  button_title text NOT NULL,
  target_url text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('SENT', 'FAILED', 'PENDING')),
  error_stage text,
  error_detail text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_kakao_notifications_rfq_id
  ON public.kakao_notifications (rfq_id);

CREATE INDEX IF NOT EXISTS idx_kakao_notifications_created_at
  ON public.kakao_notifications (created_at DESC);

ALTER TABLE public.kakao_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read kakao_notifications for demo" ON public.kakao_notifications;
CREATE POLICY "Allow read kakao_notifications for demo"
  ON public.kakao_notifications
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow insert kakao_notifications for demo" ON public.kakao_notifications;
CREATE POLICY "Allow insert kakao_notifications for demo"
  ON public.kakao_notifications
  FOR INSERT
  WITH CHECK (true);

-- 4. 누락된 외래키 인덱스 보강 (Postgres best practices)
CREATE INDEX IF NOT EXISTS idx_supplier_catalogs_supplier_id
  ON public.supplier_catalogs (supplier_id);
CREATE INDEX IF NOT EXISTS idx_supplier_catalogs_standard_item_id
  ON public.supplier_catalogs (standard_item_id);
CREATE INDEX IF NOT EXISTS idx_rfq_items_rfq_id
  ON public.rfq_items (rfq_id);
CREATE INDEX IF NOT EXISTS idx_bids_rfq_id
  ON public.bids (rfq_id);
CREATE INDEX IF NOT EXISTS idx_bids_supplier_id
  ON public.bids (supplier_id);
CREATE INDEX IF NOT EXISTS idx_bid_items_bid_id
  ON public.bid_items (bid_id);
CREATE INDEX IF NOT EXISTS idx_contracts_rfq_id
  ON public.contracts (rfq_id);
CREATE INDEX IF NOT EXISTS idx_invoice_audits_contract_id
  ON public.invoice_audits (contract_id);

-- 5. PostgREST 스키마 캐시 갱신
NOTIFY pgrst, 'reload schema';
