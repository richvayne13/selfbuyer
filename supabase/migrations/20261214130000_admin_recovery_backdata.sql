-- =========================================================================
-- 관리자 계정복구 백데이터 · 감사 로그 · CS 조치 스키마 확장
-- =========================================================================

-- 1. account_recovery_tokens.purpose 확장 (ADMIN_SESSION 추가)
ALTER TABLE public.account_recovery_tokens
  DROP CONSTRAINT IF EXISTS account_recovery_tokens_purpose_check;

ALTER TABLE public.account_recovery_tokens
  ADD CONSTRAINT account_recovery_tokens_purpose_check CHECK (
    purpose IN (
      'PASSWORD_RESET_OTP',
      'PASSWORD_RESET_SMS_OTP',
      'PASSWORD_RESET_VERIFIED',
      'FIND_ID_BRIDGE',
      'ADMIN_SESSION'
    )
  );

-- 2. account_recovery_logs.action 확장 (관리자 CS 감사 로그 추가)
ALTER TABLE public.account_recovery_logs
  DROP CONSTRAINT IF EXISTS account_recovery_logs_action_check;

ALTER TABLE public.account_recovery_logs
  ADD CONSTRAINT account_recovery_logs_action_check CHECK (
    action IN (
      'FIND_ID',
      'SEND_RESET_EMAIL',
      'VERIFY_RESET_OTP',
      'SEND_RESET_SMS_OTP',
      'VERIFY_RESET_SMS_OTP',
      'VERIFY_BIZ_RESET',
      'COMPLETE_RESET',
      'ADMIN_AUTH',
      'ADMIN_UPDATE_MEMBER',
      'ADMIN_RESET_PASSWORD',
      'ADMIN_CLEAR_LIMITS'
    )
  );

-- 3. 관리자 대시보드 최신 로그 조회용 인덱스
CREATE INDEX IF NOT EXISTS idx_account_recovery_logs_created_at
  ON public.account_recovery_logs (created_at DESC);
