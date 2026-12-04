-- ============================================================
-- 셀프바이어 (selfbuyer) 플로팅 1:1 챗봇 문의 & 관리자 알림 수신자 스키마
-- ============================================================

-- 1. 관리자 알림 수신자 목록 (이메일 + 텔레그램 양방향 연동용)
CREATE TABLE IF NOT EXISTS public.admin_alert_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'ADMIN' CHECK (role = 'ADMIN'),
  telegram_chat_id text,
  email_enabled boolean NOT NULL DEFAULT true,
  telegram_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.admin_alert_recipients ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read admin_alert_recipients" ON public.admin_alert_recipients;
CREATE POLICY "Allow read admin_alert_recipients"
  ON public.admin_alert_recipients
  FOR SELECT
  USING (true);

INSERT INTO public.admin_alert_recipients (email, display_name, role, email_enabled, telegram_enabled)
VALUES
  ('qkrtpgus1214@naver.com', '운영관리자 1 (qkrtpgus1214)', 'ADMIN', true, true),
  ('richman13@naver.com', '운영관리자 2 (richman13)', 'ADMIN', true, true)
ON CONFLICT (email) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  email_enabled = true,
  telegram_enabled = true;

-- 두 관리자 이메일을 members_registry에도 ADMIN 역할로 등록 (Supabase Auth 로그인 시 ADMIN 권한 자동 인식)
INSERT INTO public.members_registry (
  role,
  email,
  company_name,
  representative,
  business_number,
  phone,
  address,
  region,
  status
) VALUES
  ('ADMIN', 'qkrtpgus1214@naver.com', '셀프바이어 운영본부', '운영관리자 1', '000-00-00001', '-', '서울특별시', '전국', 'ACTIVE'),
  ('ADMIN', 'richman13@naver.com', '셀프바이어 운영본부', '운영관리자 2', '000-00-00002', '-', '서울특별시', '전국', 'ACTIVE')
ON CONFLICT (email) DO UPDATE SET
  role = 'ADMIN',
  status = 'ACTIVE';

-- 2. 플로팅 챗봇 1:1 문의 세션 테이블
CREATE TABLE IF NOT EXISTS public.support_inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text,
  user_email text NOT NULL,
  user_name text NOT NULL,
  user_role text NOT NULL CHECK (user_role IN ('BUYER', 'SELLER')),
  region text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'ANSWERED', 'CLOSED')),
  telegram_message_id bigint,
  last_message_preview text,
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_inquiries_user_email
  ON public.support_inquiries (user_email);
CREATE INDEX IF NOT EXISTS idx_support_inquiries_updated_at
  ON public.support_inquiries (updated_at DESC);

ALTER TABLE public.support_inquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read support_inquiries" ON public.support_inquiries;
CREATE POLICY "Allow read support_inquiries"
  ON public.support_inquiries
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow insert support_inquiries" ON public.support_inquiries;
CREATE POLICY "Allow insert support_inquiries"
  ON public.support_inquiries
  FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update support_inquiries" ON public.support_inquiries;
CREATE POLICY "Allow update support_inquiries"
  ON public.support_inquiries
  FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- 3. 플로팅 챗봇 1:1 대화 메시지 테이블 (웹 + 텔레그램 답장 통합)
CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id uuid NOT NULL REFERENCES public.support_inquiries(id) ON DELETE CASCADE,
  sender_type text NOT NULL CHECK (sender_type IN ('USER', 'ADMIN', 'BOT')),
  sender_name text NOT NULL,
  sender_email text,
  content text NOT NULL,
  channel text NOT NULL DEFAULT 'WEB' CHECK (channel IN ('WEB', 'TELEGRAM', 'EMAIL')),
  created_at timestamptz NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_support_messages_inquiry_id
  ON public.support_messages (inquiry_id, created_at ASC);

ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow read support_messages" ON public.support_messages;
CREATE POLICY "Allow read support_messages"
  ON public.support_messages
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Allow insert support_messages" ON public.support_messages;
CREATE POLICY "Allow insert support_messages"
  ON public.support_messages
  FOR INSERT
  WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
