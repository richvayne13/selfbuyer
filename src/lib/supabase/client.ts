import { createBrowserClient } from "@supabase/ssr";

export const DEFAULT_SUPABASE_URL = "https://ezxgjttlmfquiucsuhnt.supabase.co";
// Supabase 공식 브라우저 공개용 Publishable Key (RLS 보호 적용, 환경변수 미주입 배포 환경 폴백용)
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_mfpjCOxpZWM0AqELLd1cWA_1qJ95I7x";

export function createClient() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY;

  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
