"use client";

import {
  createClient,
  DEFAULT_SUPABASE_URL,
  DEFAULT_SUPABASE_PUBLISHABLE_KEY,
} from "@/lib/supabase/client";
import {
  UserAccount,
  registerUser,
  getRegisteredUsers,
  markLocalAccountSupabaseManaged,
} from "@/lib/auth-storage";
import { UserRole } from "@/types/database";

export interface SupabaseAuthResult {
  success: boolean;
  user?: UserAccount;
  authProvider?: "SUPABASE_AUTH" | "LOCAL_DEMO";
  needsEmailConfirm?: boolean;
  error?: string;
}

function mapSupabaseAuthError(message?: string): string {
  const m = (message || "").toLowerCase();
  if (m.includes("invalid login credentials")) {
    return "이메일 또는 비밀번호가 일치하지 않습니다.";
  }
  if (m.includes("email not confirmed")) {
    return "이메일 인증이 완료되지 않았습니다. 받은 편지함을 확인해 주세요.";
  }
  if (m.includes("user already registered") || m.includes("already been registered")) {
    return "이미 Supabase Auth에 가입된 이메일입니다. 로그인해 주세요.";
  }
  if (m.includes("password should be at least")) {
    return "비밀번호는 최소 6자 이상이어야 합니다.";
  }
  if (m.includes("unable to validate email address") || m.includes("invalid format")) {
    return "올바른 이메일 주소 형식으로 입력해 주세요.";
  }
  return message || "Supabase 인증 처리 중 오류가 발생했습니다.";
}

/**
 * Supabase Auth user + public.members_registry / public.profiles 정보를 조합해 UserAccount 생성
 */
export async function hydrateUserFromSupabaseAuth(authUser: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, any>;
  created_at?: string;
}): Promise<UserAccount> {
  const supabase = createClient();
  const email = (authUser.email || "").trim().toLowerCase();

  let memberRow: any = null;
  let profileRow: any = null;

  try {
    const [mRes, pRes] = await Promise.all([
      email
        ? supabase
            .from("members_registry")
            .select("*")
            .eq("email", email)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("profiles").select("*").eq("id", authUser.id).maybeSingle(),
    ]);
    memberRow = mRes.data;
    profileRow = pRes.data;
  } catch {
    // 네트워크/권한 조회 실패 시 메타데이터 기본값으로 폴백
  }

  const rawRole = (
    memberRow?.role ||
    profileRow?.role ||
    authUser.user_metadata?.role ||
    "RESTAURANT"
  ) as UserRole;

  const companyName =
    memberRow?.company_name ||
    profileRow?.company_name ||
    authUser.user_metadata?.company_name ||
    (email ? email.split("@")[0] : "셀프바이어 회원");

  return {
    id: authUser.id,
    email: email || authUser.id,
    name: companyName,
    role: rawRole,
    badge:
      rawRole === "ADMIN"
        ? "운영관리자"
        : rawRole === "SUPPLIER"
          ? "Supabase 인증 공급사"
          : "Supabase 인증 바이어",
    description:
      memberRow?.region && memberRow?.cuisine_category
        ? `${memberRow.region} / ${memberRow.cuisine_category}`
        : profileRow?.address || "Supabase Auth 로그인 계정",
    businessNumber: memberRow?.business_number || profileRow?.business_number || undefined,
    representative: memberRow?.representative || companyName,
    phone: memberRow?.phone || undefined,
    address: memberRow?.address || profileRow?.address || undefined,
    cuisine: memberRow?.cuisine_category || undefined,
    monthlySpend: memberRow?.monthly_spend || undefined,
    paymentTerms: memberRow?.payment_terms || undefined,
    categories: memberRow?.supply_categories || (memberRow?.cuisine_category ? [memberRow.cuisine_category] : undefined),
    regions: memberRow?.delivery_regions || (memberRow?.region ? [memberRow.region] : undefined),
    taxType: memberRow?.tax_type || undefined,
    businessVerified: memberRow?.business_verified ?? false,
    openingDate: memberRow?.opening_date || undefined,
    operatingYears: memberRow?.operating_years || undefined,
    naverPlaceUrl: memberRow?.naver_place_url || undefined,
    naverReviewCount: memberRow?.naver_review_count ?? 0,
    lastYearRevenueTier: memberRow?.last_year_revenue_tier || undefined,
    safePayOptIn: memberRow?.safe_pay_opt_in ?? false,
    safePayTxCount: memberRow?.safe_pay_tx_count ?? 0,
    badgeExposure: memberRow?.badge_exposure || undefined,
    earnedBadges: memberRow?.earned_badges || undefined,
    trucks: memberRow?.refrigerated_trucks ?? undefined,
    moqAmount: memberRow?.moq_amount ?? undefined,
    trustScore: memberRow?.trust_score ?? profileRow?.trust_score ?? 100,
    isHaccp: memberRow?.is_haccp ?? false,
    status: memberRow?.status || "ACTIVE",
    createdAt: memberRow?.created_at || authUser.created_at || new Date().toISOString(),
  };
}

/**
 * Supabase Auth 이메일+비밀번호 로그인
 */
export async function signInWithSupabaseEmail(
  email: string,
  password: string
): Promise<SupabaseAuthResult> {
  const supabase = createClient();
  const normalizedEmail = email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error || !data.user) {
    return {
      success: false,
      error: mapSupabaseAuthError(error?.message),
    };
  }

  const hydrated = await hydrateUserFromSupabaseAuth(data.user);
  return {
    success: true,
    user: hydrated,
    authProvider: "SUPABASE_AUTH",
  };
}

/**
 * Supabase Auth 회원가입 + public.profiles 자동 생성
 */
export async function signUpWithSupabaseEmail(params: {
  email: string;
  password: string;
  role: UserRole;
  companyName: string;
  businessNumber?: string;
  phone?: string;
  representative?: string;
  address?: string;
  region?: string;
  cuisineCategory?: string;
  monthlySpend?: string;
  supplyCategories?: string[];
  deliveryRegions?: string[];
}): Promise<{
  success: boolean;
  authUserId?: string;
  needsEmailConfirm?: boolean;
  error?: string;
}> {
  const supabase = createClient();
  const normalizedEmail = params.email.trim().toLowerCase();

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: params.password,
    options: {
      data: {
        role: params.role,
        company_name: params.companyName,
        business_number: params.businessNumber || "",
        phone: params.phone || "",
        representative: params.representative || "",
        address: params.address || "",
        region: params.region || params.deliveryRegions?.[0] || "",
        cuisine_category: params.cuisineCategory || "",
        monthly_spend: params.monthlySpend || "",
        supply_categories: params.supplyCategories || [],
        delivery_regions: params.deliveryRegions || [],
      },
    },
  });

  if (error) {
    return {
      success: false,
      error: mapSupabaseAuthError(error.message),
    };
  }

  const userId = data.user?.id;
  if (userId) {
    // public.profiles 동기화 (FK 연결 보장)
    try {
      await supabase.from("profiles").upsert(
        {
          id: userId,
          role: params.role,
          company_name: params.companyName,
          business_number: params.businessNumber || null,
          address: params.address || null,
          delivery_regions: params.deliveryRegions || [],
          is_admin_managed: false,
          trust_score: 100.0,
        },
        { onConflict: "id" }
      );
    } catch {
      // profiles 트리거가 이미 생성했거나 RLS 제한 시 무시
    }
  }

  return {
    success: true,
    authUserId: userId,
    needsEmailConfirm: !data.session,
  };
}

/**
 * Supabase Auth 로그아웃
 */
export async function signOutFromSupabase(): Promise<void> {
  try {
    const supabase = createClient();
    await supabase.auth.signOut();
  } catch {
    // 로컬 로그아웃은 계속 진행
  }
}

/**
 * 로컬 저장소에도 최신 Supabase Auth 계정을 미러링하여 기존 화면 호환성 유지
 */
export function mirrorUserToLocalRegistry(user: UserAccount) {
  try {
    const exists = getRegisteredUsers().some(
      (u) => u.email.trim().toLowerCase() === user.email.trim().toLowerCase()
    );
    if (!exists) {
      registerUser({
        email: user.email,
        password: "supabase-auth-managed",
        name: user.name,
        role: user.role,
        badge: user.badge,
        description: user.description,
        businessNumber: user.businessNumber,
        representative: user.representative,
        phone: user.phone,
        address: user.address,
        cuisine: user.cuisine,
        monthlySpend: user.monthlySpend,
        paymentTerms: user.paymentTerms,
        categories: user.categories,
        regions: user.regions,
        status: user.status || "ACTIVE",
      });
    }
  } catch {
    // ignore
  }
}

// =========================================================================
// 계정 복구 (아이디 찾기 / 비밀번호 찾기·재설정) Edge Function 클라이언트
// =========================================================================

export interface FindIdMatch {
  maskedEmail: string;
  role: "RESTAURANT" | "SUPPLIER";
  companyName: string;
  representative?: string;
  maskedPhone?: string;
  createdAt: string;
  hasPhoneOnFile: boolean;
  bridgeToken: string;
}

export interface FindIdResponse {
  ok: boolean;
  matches?: FindIdMatch[];
  message?: string;
  error?: string;
}

export interface SendPasswordResetSmsOtpResponse {
  ok: boolean;
  deliveryMode?: "SOLAPI_SMS" | "TEST_SIMULATION";
  testOtpCode?: string;
  maskedEmail?: string;
  maskedPhone?: string;
  companyName?: string;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  retryAfterSeconds?: number;
  error?: string;
}

export interface RequestPasswordResetResponse {
  ok: boolean;
  mode?: "OTP_EMAIL" | "RECOVERY_LINK_EMAIL" | "FALLBACK_SMS_REQUIRED" | "FALLBACK_VERIFICATION_REQUIRED";
  smtpLimited?: boolean;
  maskedEmail?: string;
  maskedPhone?: string;
  companyName?: string;
  hasPhoneOnFile?: boolean;
  expiresInMinutes?: number;
  reason?: string;
  error?: string;
}

export interface VerifyResetResponse {
  ok: boolean;
  verifiedToken?: string;
  maskedEmail?: string;
  companyName?: string;
  error?: string;
}

export interface CompleteResetResponse {
  ok: boolean;
  email?: string;
  maskedEmail?: string;
  message?: string;
  error?: string;
}

async function callAccountRecoveryApi<T>(payload: Record<string, unknown>): Promise<T> {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY;

  const res = await fetch(`${supabaseUrl}/functions/v1/account-recovery`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${supabaseAnonKey}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({
    ok: false,
    error: "서버 응답을 해석할 수 없습니다.",
  }));
  return data as T;
}

export async function findAccountId(params: {
  role: "ALL" | "RESTAURANT" | "SUPPLIER";
  companyName: string;
  businessNumber: string;
  representative: string;
}): Promise<FindIdResponse> {
  return callAccountRecoveryApi<FindIdResponse>({
    action: "find-id",
    ...params,
  });
}

export async function sendPasswordResetSmsOtp(params: {
  email?: string;
  bridgeToken?: string;
  phone?: string;
}): Promise<SendPasswordResetSmsOtpResponse> {
  return callAccountRecoveryApi<SendPasswordResetSmsOtpResponse>({
    action: "send-password-reset-sms-otp",
    ...params,
  });
}

export async function verifyPasswordResetSmsOtp(params: {
  email?: string;
  bridgeToken?: string;
  phone?: string;
  code: string;
}): Promise<VerifyResetResponse> {
  return callAccountRecoveryApi<VerifyResetResponse>({
    action: "verify-password-reset-sms-otp",
    ...params,
  });
}

export async function requestPasswordReset(params: {
  email?: string;
  bridgeToken?: string;
  redirectTo?: string;
}): Promise<RequestPasswordResetResponse> {
  return callAccountRecoveryApi<RequestPasswordResetResponse>({
    action: "request-password-reset",
    ...params,
  });
}

export async function verifyResetOtp(params: {
  email?: string;
  bridgeToken?: string;
  code: string;
}): Promise<VerifyResetResponse> {
  return callAccountRecoveryApi<VerifyResetResponse>({
    action: "verify-reset-otp",
    ...params,
  });
}

export async function completePasswordResetWithToken(params: {
  verifiedToken: string;
  newPassword: string;
}): Promise<CompleteResetResponse> {
  const res = await callAccountRecoveryApi<CompleteResetResponse>({
    action: "complete-password-reset",
    ...params,
  });
  if (res.ok && res.email) {
    markLocalAccountSupabaseManaged(res.email);
  }
  return res;
}

export async function updatePasswordWithRecoverySession(
  newPassword: string
): Promise<{ ok: boolean; email?: string; error?: string }> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) {
    return { ok: false, error: mapSupabaseAuthError(error.message) };
  }
  const email = data.user?.email || undefined;
  if (email) {
    markLocalAccountSupabaseManaged(email);
  }
  return { ok: true, email };
}

// =========================================================================
// 운영관리자(ADMIN) 계정복구 백데이터 · SMS 로그 · CS 조치 클라이언트
// =========================================================================

const ADMIN_RECOVERY_TOKEN_STORAGE_KEY = "selfbuyer_admin_recovery_token_v1";

export function getStoredAdminRecoveryToken(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(ADMIN_RECOVERY_TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredAdminRecoveryToken(token: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage.setItem(ADMIN_RECOVERY_TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ADMIN_RECOVERY_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

export async function issueAdminRecoverySession(
  adminId: string,
  adminPassword: string
): Promise<{ ok: boolean; adminSessionToken?: string; expiresAt?: string; error?: string }> {
  const res = await callAccountRecoveryApi<{
    ok: boolean;
    adminSessionToken?: string;
    expiresAt?: string;
    error?: string;
  }>({
    action: "admin-issue-session",
    adminId,
    adminPassword,
  });
  if (res.ok && res.adminSessionToken) {
    setStoredAdminRecoveryToken(res.adminSessionToken);
  }
  return res;
}

export interface AdminRecoveryLogRow {
  id: string;
  action: string;
  target_email_masked: string | null;
  success: boolean;
  detail: string | null;
  created_at: string;
}

export interface AdminIncompleteMember {
  email: string;
  role: "RESTAURANT" | "SUPPLIER";
  companyName: string;
  representative: string;
  businessNumber: string;
  phone: string;
  missing: string[];
}

export interface AdminRecoveryOverviewResponse {
  ok: boolean;
  solapiConfigured?: boolean;
  stats?: {
    todaySmsReal: number;
    todaySmsTest: number;
    monthSmsReal: number;
    monthSmsTest: number;
    monthEstimatedCostKrw: number;
    last24hFailedOtp: number;
    last24hSolapiErrors: number;
    last24hFindIdTotal: number;
    last24hFindIdFail: number;
    totalMembers: number;
    readyForFindId: number;
    readyForSmsReset: number;
    incompleteCount: number;
  };
  incompleteMembers?: AdminIncompleteMember[];
  logs?: AdminRecoveryLogRow[];
  error?: string;
}

export async function fetchAdminRecoveryOverview(
  limit = 100
): Promise<AdminRecoveryOverviewResponse> {
  return callAccountRecoveryApi<AdminRecoveryOverviewResponse>({
    action: "admin-list-recovery-logs",
    adminSessionToken: getStoredAdminRecoveryToken(),
    limit,
  });
}

export async function adminUpdateMemberRecoveryInfo(params: {
  email: string;
  companyName: string;
  businessNumber: string;
  representative: string;
  phone: string;
}): Promise<{
  ok: boolean;
  member?: {
    email: string;
    company_name: string;
    representative: string;
    business_number: string;
    phone: string;
  };
  message?: string;
  error?: string;
}> {
  return callAccountRecoveryApi({
    action: "admin-update-member-recovery-info",
    adminSessionToken: getStoredAdminRecoveryToken(),
    ...params,
  });
}

export async function adminResetMemberPassword(params: {
  email: string;
  newPassword: string;
}): Promise<{ ok: boolean; email?: string; maskedEmail?: string; message?: string; error?: string }> {
  const res = await callAccountRecoveryApi<{
    ok: boolean;
    email?: string;
    maskedEmail?: string;
    message?: string;
    error?: string;
  }>({
    action: "admin-reset-member-password",
    adminSessionToken: getStoredAdminRecoveryToken(),
    ...params,
  });
  if (res.ok && res.email) {
    markLocalAccountSupabaseManaged(res.email);
  }
  return res;
}

export async function adminClearRecoveryLimits(params: {
  email?: string;
  phone?: string;
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  return callAccountRecoveryApi({
    action: "admin-clear-recovery-limits",
    adminSessionToken: getStoredAdminRecoveryToken(),
    ...params,
  });
}
