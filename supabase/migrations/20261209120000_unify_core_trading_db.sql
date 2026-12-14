-- =========================================================================
-- 핵심 거래 데이터(요청서·품목·입찰·단가표·계약) Supabase DB 단일화 스키마 보강
-- =========================================================================

-- 1. public.rfq_items: 자유 품목명/카테고리/규격/단위 저장 지원
ALTER TABLE public.rfq_items
  ALTER COLUMN standard_item_id DROP NOT NULL;

ALTER TABLE public.rfq_items
  ADD COLUMN IF NOT EXISTS item_name text,
  ADD COLUMN IF NOT EXISTS category text DEFAULT '육류',
  ADD COLUMN IF NOT EXISTS spec text,
  ADD COLUMN IF NOT EXISTS base_unit text DEFAULT 'kg';

-- 기존 rfq_items 행 백필 (standard_items 연동 값 복사)
UPDATE public.rfq_items ri
SET
  item_name = COALESCE(ri.item_name, si.item_name),
  category = COALESCE(ri.category, si.category, '육류'),
  spec = COALESCE(ri.spec, si.spec),
  base_unit = COALESCE(ri.base_unit, si.base_unit, 'kg')
FROM public.standard_items si
WHERE ri.standard_item_id = si.id
  AND (ri.item_name IS NULL OR ri.spec IS NULL);

-- 2. public.supplier_catalogs: 공급사 실제 납품 단가표 전체 메타데이터 지원
ALTER TABLE public.supplier_catalogs
  ALTER COLUMN standard_item_id DROP NOT NULL;

ALTER TABLE public.supplier_catalogs
  DROP CONSTRAINT IF EXISTS supplier_catalogs_supplier_item_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_supplier_catalogs_supplier_std_item_unique
  ON public.supplier_catalogs (supplier_id, standard_item_id)
  WHERE standard_item_id IS NOT NULL;

ALTER TABLE public.supplier_catalogs
  ADD COLUMN IF NOT EXISTS item_name text,
  ADD COLUMN IF NOT EXISTS category text DEFAULT '육류',
  ADD COLUMN IF NOT EXISTS brand text DEFAULT '-',
  ADD COLUMN IF NOT EXISTS grade text DEFAULT '-',
  ADD COLUMN IF NOT EXISTS storage_type text DEFAULT '냉장',
  ADD COLUMN IF NOT EXISTS origin text DEFAULT '-',
  ADD COLUMN IF NOT EXISTS base_unit text DEFAULT 'kg',
  ADD COLUMN IF NOT EXISTS note text DEFAULT '-',
  ADD COLUMN IF NOT EXISTS target_store text DEFAULT '전체 매장';

UPDATE public.supplier_catalogs sc
SET
  item_name = COALESCE(sc.item_name, si.item_name),
  category = COALESCE(sc.category, si.category, '육류'),
  base_unit = COALESCE(sc.base_unit, si.base_unit, 'kg'),
  note = COALESCE(NULLIF(sc.note, ''), si.spec, '-')
FROM public.standard_items si
WHERE sc.standard_item_id = si.id
  AND sc.item_name IS NULL;

-- 3. 누락된 UPDATE / DELETE RLS 정책 보강 (입찰 수정·단가표 편집·공고 삭제 지원)
DROP POLICY IF EXISTS "Demo anon can delete rfqs" ON public.rfqs;
CREATE POLICY "Demo anon can delete rfqs"
  ON public.rfqs FOR DELETE
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Demo anon can delete rfq_items" ON public.rfq_items;
CREATE POLICY "Demo anon can delete rfq_items"
  ON public.rfq_items FOR DELETE
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Demo anon can update bids" ON public.bids;
CREATE POLICY "Demo anon can update bids"
  ON public.bids FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Demo anon can delete bids" ON public.bids;
CREATE POLICY "Demo anon can delete bids"
  ON public.bids FOR DELETE
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Demo anon can update bid_items" ON public.bid_items;
CREATE POLICY "Demo anon can update bid_items"
  ON public.bid_items FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Demo anon can delete bid_items" ON public.bid_items;
CREATE POLICY "Demo anon can delete bid_items"
  ON public.bid_items FOR DELETE
  TO anon, authenticated
  USING (true);

NOTIFY pgrst, 'reload schema';
