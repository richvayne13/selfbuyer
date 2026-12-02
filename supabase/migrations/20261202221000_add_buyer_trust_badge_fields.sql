-- =========================================================================
-- 마이그레이션: 구매자(자영업자) 신뢰 배지 및 검증 백데이터 컬럼 확장
-- =========================================================================

ALTER TABLE members_registry
  ADD COLUMN IF NOT EXISTS tax_type TEXT DEFAULT '일반과세자',
  ADD COLUMN IF NOT EXISTS business_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS business_doc_name TEXT,
  ADD COLUMN IF NOT EXISTS account_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS bank_name TEXT,
  ADD COLUMN IF NOT EXISTS opening_date TEXT,
  ADD COLUMN IF NOT EXISTS operating_years INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS naver_place_url TEXT,
  ADD COLUMN IF NOT EXISTS naver_review_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_active_store_badge BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_year_revenue_tier TEXT,
  ADD COLUMN IF NOT EXISTS revenue_doc_name TEXT,
  ADD COLUMN IF NOT EXISTS safe_pay_opt_in BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS safe_pay_tx_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_safe_pay_certified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS badge_exposure JSONB DEFAULT '{"operating_years": true, "active_store": true, "revenue_tier": true, "safe_pay": true}'::jsonb,
  ADD COLUMN IF NOT EXISTS earned_badges TEXT[] DEFAULT '{}';

-- 데모 시드 구매자 배지 백데이터 갱신
UPDATE members_registry
SET
  tax_type = '일반과세자',
  business_verified = TRUE,
  business_doc_name = '살롱순라_사업자등록증.pdf',
  account_verified = TRUE,
  bank_name = '국민은행',
  opening_date = '2020-03-15',
  operating_years = 6,
  naver_place_url = 'https://map.naver.com/p/entry/place/salonsoonra',
  naver_review_count = 3840,
  is_active_store_badge = TRUE,
  last_year_revenue_tier = '10억 ~ 15억',
  revenue_doc_name = '부가세_과세표준증명원_2025.pdf',
  safe_pay_opt_in = TRUE,
  safe_pay_tx_count = 3,
  is_safe_pay_certified = TRUE,
  earned_badges = ARRAY['영업 6년차', '활성화 매장', '연매출 10억~15억', '안심결제 인증']
WHERE email = 'salon@soonra.com';

UPDATE members_registry
SET
  tax_type = '일반과세자',
  business_verified = TRUE,
  business_doc_name = '행복한고깃집_사업자등록증.pdf',
  account_verified = TRUE,
  bank_name = '신한은행',
  opening_date = '2018-06-01',
  operating_years = 8,
  naver_place_url = 'https://map.naver.com/p/entry/place/haengbokbbq',
  naver_review_count = 4520,
  is_active_store_badge = TRUE,
  last_year_revenue_tier = '15억 ~ 20억',
  revenue_doc_name = '부가세_과세표준증명원_2025.pdf',
  safe_pay_opt_in = TRUE,
  safe_pay_tx_count = 4,
  is_safe_pay_certified = TRUE,
  earned_badges = ARRAY['영업 8년차', '활성화 매장', '연매출 15억~20억', '안심결제 인증']
WHERE email = 'haengbok@bbq.com';
