-- ============================================================================
-- Migration: 20261214140000_sync_members_registry_from_profiles.sql
-- 목적:
--   1. auth.users + public.profiles 에는 가입되어 있으나 public.members_registry
--      (운영관리자 회원명부 엑셀)에서 누락된 실제 회원(예: yuji gyepsal) 백필
--   2. public.profiles INSERT/UPDATE 시 public.members_registry 로 자동 동기화되는
--      SECURITY DEFINER 트리거를 추가해 향후 이메일 인증/RLS 조건과 무관하게
--      신규 가입 회원이 회원명부 엑셀에서 누락되지 않도록 원천 방지
-- ============================================================================

CREATE OR REPLACE FUNCTION public.extract_region_from_address(addr text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  cleaned text;
  parts text[];
BEGIN
  IF addr IS NULL OR btrim(addr) = '' THEN
    RETURN NULL;
  END IF;

  -- 선행 우편번호 "(05318) " 제거
  cleaned := btrim(regexp_replace(addr, '^\(\d{5}\)\s*', ''));
  parts := regexp_split_to_array(cleaned, '\s+');

  IF array_length(parts, 1) >= 2 THEN
    RETURN parts[1] || ' ' || parts[2];
  ELSIF array_length(parts, 1) = 1 AND parts[1] <> '' THEN
    RETURN parts[1];
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.extract_region_from_address(text) FROM PUBLIC, anon, authenticated;

-- 1) 기존 누락 실제 회원 백필 (가상 계정 및 이미 등록된 시드/회원 제외)
INSERT INTO public.members_registry (
  id,
  role,
  email,
  company_name,
  representative,
  business_number,
  phone,
  address,
  region,
  cuisine_category,
  monthly_spend,
  delivery_regions,
  trust_score,
  status,
  created_at,
  updated_at
)
SELECT
  p.id,
  CASE
    WHEN p.role IN ('RESTAURANT', 'SUPPLIER', 'ADMIN') THEN p.role
    ELSE 'RESTAURANT'
  END AS role,
  lower(btrim(u.email)) AS email,
  COALESCE(NULLIF(btrim(p.company_name), ''), split_part(u.email, '@', 1)) AS company_name,
  COALESCE(
    NULLIF(btrim(u.raw_user_meta_data->>'representative'), ''),
    NULLIF(btrim(p.company_name), ''),
    split_part(u.email, '@', 1)
  ) AS representative,
  NULLIF(btrim(p.business_number), '') AS business_number,
  NULLIF(btrim(u.raw_user_meta_data->>'phone'), '') AS phone,
  NULLIF(btrim(p.address), '') AS address,
  COALESCE(
    NULLIF(btrim(u.raw_user_meta_data->>'region'), ''),
    public.extract_region_from_address(p.address),
    '서울'
  ) AS region,
  NULLIF(btrim(u.raw_user_meta_data->>'cuisine_category'), '') AS cuisine_category,
  NULLIF(btrim(u.raw_user_meta_data->>'monthly_spend'), '') AS monthly_spend,
  CASE
    WHEN jsonb_typeof(p.delivery_regions) = 'array' THEN
      ARRAY(SELECT jsonb_array_elements_text(p.delivery_regions))
    ELSE '{}'::text[]
  END AS delivery_regions,
  COALESCE(p.trust_score, 100.0) AS trust_score,
  'ACTIVE' AS status,
  COALESCE(p.created_at, u.created_at, now()) AS created_at,
  now() AS updated_at
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE COALESCE(p.is_admin_managed, false) = false
  AND p.role IN ('RESTAURANT', 'SUPPLIER')
  AND u.email IS NOT NULL
  AND btrim(u.email) <> ''
  AND lower(u.email) NOT LIKE '%@bidplate.local'
  AND NOT EXISTS (
    SELECT 1
    FROM public.members_registry m
    WHERE m.id = p.id
       OR lower(btrim(m.email)) = lower(btrim(u.email))
  );

-- 2) 향후 신규 가입/프로필 변경 시 자동 동기화 트리거 함수
CREATE OR REPLACE FUNCTION public.sync_profile_to_members_registry()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
  v_meta jsonb;
  v_region text;
  v_delivery_regions text[];
  v_supply_categories text[];
BEGIN
  -- 관리자 가상 계정 또는 ADMIN 역할은 회원명부 자동 동기화 대상에서 제외
  IF COALESCE(NEW.is_admin_managed, false) = true OR NEW.role NOT IN ('RESTAURANT', 'SUPPLIER') THEN
    RETURN NEW;
  END IF;

  SELECT lower(btrim(u.email)), COALESCE(u.raw_user_meta_data, '{}'::jsonb)
    INTO v_email, v_meta
  FROM auth.users u
  WHERE u.id = NEW.id;

  IF v_email IS NULL OR v_email = '' OR v_email LIKE '%@bidplate.local' THEN
    RETURN NEW;
  END IF;

  IF jsonb_typeof(NEW.delivery_regions) = 'array' THEN
    v_delivery_regions := ARRAY(SELECT jsonb_array_elements_text(NEW.delivery_regions));
  ELSE
    v_delivery_regions := '{}'::text[];
  END IF;

  IF jsonb_typeof(v_meta->'supply_categories') = 'array' THEN
    v_supply_categories := ARRAY(SELECT jsonb_array_elements_text(v_meta->'supply_categories'));
  ELSE
    v_supply_categories := '{}'::text[];
  END IF;

  v_region := COALESCE(
    NULLIF(btrim(v_meta->>'region'), ''),
    CASE WHEN array_length(v_delivery_regions, 1) >= 1 THEN v_delivery_regions[1] ELSE NULL END,
    public.extract_region_from_address(NEW.address),
    '서울'
  );

  INSERT INTO public.members_registry (
    id,
    role,
    email,
    company_name,
    representative,
    business_number,
    phone,
    address,
    region,
    cuisine_category,
    monthly_spend,
    supply_categories,
    delivery_regions,
    trust_score,
    status,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    NEW.role,
    v_email,
    COALESCE(NULLIF(btrim(NEW.company_name), ''), split_part(v_email, '@', 1)),
    COALESCE(
      NULLIF(btrim(v_meta->>'representative'), ''),
      NULLIF(btrim(NEW.company_name), ''),
      split_part(v_email, '@', 1)
    ),
    NULLIF(btrim(NEW.business_number), ''),
    NULLIF(btrim(v_meta->>'phone'), ''),
    NULLIF(btrim(NEW.address), ''),
    v_region,
    NULLIF(btrim(v_meta->>'cuisine_category'), ''),
    NULLIF(btrim(v_meta->>'monthly_spend'), ''),
    v_supply_categories,
    v_delivery_regions,
    COALESCE(NEW.trust_score, 100.0),
    'ACTIVE',
    COALESCE(NEW.created_at, now()),
    now()
  )
  ON CONFLICT (email) DO UPDATE SET
    role = EXCLUDED.role,
    company_name = COALESCE(NULLIF(btrim(EXCLUDED.company_name), ''), public.members_registry.company_name),
    representative = COALESCE(NULLIF(btrim(public.members_registry.representative), ''), EXCLUDED.representative),
    business_number = COALESCE(NULLIF(btrim(EXCLUDED.business_number), ''), public.members_registry.business_number),
    phone = COALESCE(NULLIF(btrim(public.members_registry.phone), ''), EXCLUDED.phone),
    address = COALESCE(NULLIF(btrim(EXCLUDED.address), ''), public.members_registry.address),
    region = COALESCE(NULLIF(btrim(public.members_registry.region), ''), EXCLUDED.region),
    cuisine_category = COALESCE(NULLIF(btrim(public.members_registry.cuisine_category), ''), EXCLUDED.cuisine_category),
    monthly_spend = COALESCE(NULLIF(btrim(public.members_registry.monthly_spend), ''), EXCLUDED.monthly_spend),
    supply_categories = CASE
      WHEN COALESCE(array_length(public.members_registry.supply_categories, 1), 0) > 0
        THEN public.members_registry.supply_categories
      ELSE EXCLUDED.supply_categories
    END,
    delivery_regions = CASE
      WHEN COALESCE(array_length(EXCLUDED.delivery_regions, 1), 0) > 0
        THEN EXCLUDED.delivery_regions
      ELSE public.members_registry.delivery_regions
    END,
    updated_at = now();

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_profile_to_members_registry() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sync_profile_to_members_registry ON public.profiles;
CREATE TRIGGER trg_sync_profile_to_members_registry
  AFTER INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_to_members_registry();
