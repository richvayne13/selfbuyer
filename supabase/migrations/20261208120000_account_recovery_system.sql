-- =========================================================================
-- 계정 복구(아이디 찾기 / 비밀번호 찾기·재설정) 백엔드 시스템 스키마 및 RLS 보강
-- =========================================================================

-- 1. 일회용 계정 복구 토큰/인증코드 저장소 (해시 저장, Edge Function service_role 전용)
CREATE TABLE IF NOT EXISTS public.account_recovery_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  purpose text NOT NULL CHECK (
    purpose IN ('PASSWORD_RESET_OTP', 'PASSWORD_RESET_VERIFIED', 'FIND_ID_BRIDGE')
  ),
  token_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_account_recovery_tokens_lookup
  ON public.account_recovery_tokens (email, purpose, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_account_recovery_tokens_hash
  ON public.account_recovery_tokens (token_hash);

ALTER TABLE public.account_recovery_tokens ENABLE ROW LEVEL SECURITY;

-- anon / authenticated 직접 접근 전면 차단 (service_role만 Edge Function에서 접근)
REVOKE ALL ON TABLE public.account_recovery_tokens FROM PUBLIC, anon, authenticated;

-- 2. 계정 복구 요청 감사 로그 및 Rate Limit 추적 테이블
CREATE TABLE IF NOT EXISTS public.account_recovery_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL CHECK (
    action IN (
      'FIND_ID',
      'SEND_RESET_EMAIL',
      'VERIFY_RESET_OTP',
      'VERIFY_BIZ_RESET',
      'COMPLETE_RESET'
    )
  ),
  identifier_hash text NOT NULL,
  target_email_masked text,
  success boolean NOT NULL DEFAULT false,
  detail text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_account_recovery_logs_rate
  ON public.account_recovery_logs (identifier_hash, action, created_at DESC);

ALTER TABLE public.account_recovery_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.account_recovery_logs FROM PUBLIC, anon, authenticated;

-- 3. 신규 회원가입 시 본인 members_registry 레코드 동기화를 위한 RLS 정책 보강
DROP POLICY IF EXISTS "Users can insert own members_registry" ON public.members_registry;
CREATE POLICY "Users can insert own members_registry"
  ON public.members_registry
  FOR INSERT
  TO authenticated
  WITH CHECK (
    lower(email) = lower(coalesce((select auth.jwt())->>'email', ''))
    AND role IN ('RESTAURANT', 'SUPPLIER')
  );

-- 4. Edge Function(service_role) 전용 auth.users 안전 조회 RPC
CREATE OR REPLACE FUNCTION public.service_list_auth_users_for_recovery()
RETURNS TABLE (
  id uuid,
  email text,
  phone text,
  raw_user_meta_data jsonb,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT u.id, u.email::text, u.phone::text, u.raw_user_meta_data, u.created_at
  FROM auth.users u
  WHERE u.deleted_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.service_list_auth_users_for_recovery() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_list_auth_users_for_recovery() TO service_role;


DROP POLICY IF EXISTS "Users can update own members_registry" ON public.members_registry;
CREATE POLICY "Users can update own members_registry"
  ON public.members_registry
  FOR UPDATE
  TO authenticated
  USING (
    lower(email) = lower(coalesce((select auth.jwt())->>'email', ''))
  )
  WITH CHECK (
    lower(email) = lower(coalesce((select auth.jwt())->>'email', ''))
    AND role IN ('RESTAURANT', 'SUPPLIER')
  );

-- 4. Edge Function(service_role) 전용 auth.users 안전 조회 RPC
CREATE OR REPLACE FUNCTION public.service_list_auth_users_for_recovery()
RETURNS TABLE (
  id uuid,
  email text,
  phone text,
  raw_user_meta_data jsonb,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT u.id, u.email::text, u.phone::text, u.raw_user_meta_data, u.created_at
  FROM auth.users u
  WHERE u.deleted_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.service_list_auth_users_for_recovery() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_list_auth_users_for_recovery() TO service_role;

