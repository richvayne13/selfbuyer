-- =========================================================================
-- 계정 복구 SMS OTP 지원 스키마 확장 (비밀번호 찾기 휴대폰 SMS 인증용)
-- =========================================================================

-- 1. SMS OTP 휴대폰 바인딩용 해시 컬럼 추가
ALTER TABLE public.account_recovery_tokens
  ADD COLUMN IF NOT EXISTS phone_hash text;

CREATE INDEX IF NOT EXISTS idx_account_recovery_tokens_phone_lookup
  ON public.account_recovery_tokens (phone_hash, purpose, created_at DESC)
  WHERE phone_hash IS NOT NULL;

-- 2. account_recovery_tokens.purpose 제약조건 확장 (PASSWORD_RESET_SMS_OTP 추가)
ALTER TABLE public.account_recovery_tokens
  DROP CONSTRAINT IF EXISTS account_recovery_tokens_purpose_check;

ALTER TABLE public.account_recovery_tokens
  ADD CONSTRAINT account_recovery_tokens_purpose_check CHECK (
    purpose IN (
      'PASSWORD_RESET_OTP',
      'PASSWORD_RESET_SMS_OTP',
      'PASSWORD_RESET_VERIFIED',
      'FIND_ID_BRIDGE'
    )
  );

-- 3. account_recovery_logs.action 제약조건 확장 (SMS OTP 발송/검증 로그 추가)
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
      'COMPLETE_RESET'
    )
  );
