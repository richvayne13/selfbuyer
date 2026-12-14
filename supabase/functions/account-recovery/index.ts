import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-admin-session-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface UnifiedAccount {
  userId?: string;
  email: string;
  role: "RESTAURANT" | "SUPPLIER";
  companyName: string;
  representative: string;
  businessNumber: string;
  phone: string;
  createdAt: string;
  hasAuthUser: boolean;
}

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function normalizeText(value?: string | null): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, "");
}

function digitsOnly(value?: string | null): string {
  return (value || "").replace(/\D/g, "");
}

function maskEmail(email: string): string {
  const trimmed = (email || "").trim().toLowerCase();
  const atIdx = trimmed.indexOf("@");
  if (atIdx <= 0) return "***";
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  if (local.length <= 2) return `${local[0]}*${domain}`;
  if (local.length <= 4) return `${local.slice(0, 2)}**${domain}`;
  return `${local.slice(0, 3)}${"*".repeat(Math.min(5, local.length - 3))}${domain}`;
}

function maskPhone(phone?: string | null): string {
  const digits = digitsOnly(phone);
  if (digits.length < 9) return "";
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}-****-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `${digits.slice(0, 3)}-***-${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}-****-${digits.slice(-4)}`;
}

function formatBizNumber(raw?: string | null): string {
  const d = digitsOnly(raw).slice(0, 10);
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
  return (raw || "").trim();
}

function formatPhoneKorean(raw?: string | null): string {
  const d = digitsOnly(raw).slice(0, 11);
  if (d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return (raw || "").trim();
}

async function verifyAdminAccess(params: {
  req: Request;
  body: Record<string, any>;
  supabaseAdmin: any;
  hashSalt: string;
}): Promise<{ ok: boolean; adminActor?: string; error?: string }> {
  const { req, body, supabaseAdmin, hashSalt } = params;

  // 1. Admin Session Token 검증
  const adminToken = String(
    body.adminSessionToken || req.headers.get("x-admin-session-token") || ""
  ).trim();
  if (adminToken) {
    const tokenHash = await sha256Hex(adminToken, hashSalt);
    const { data: sessionRow } = await supabaseAdmin
      .from("account_recovery_tokens")
      .select("id, email")
      .eq("token_hash", tokenHash)
      .eq("purpose", "ADMIN_SESSION")
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (sessionRow) {
      return { ok: true, adminActor: sessionRow.email || "admin" };
    }
  }

  // 2. Supabase Auth ADMIN JWT 검증 (보조)
  const authHeader = req.headers.get("authorization") || "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (jwt && jwt.split(".").length === 3) {
    try {
      const { data: userData } = await supabaseAdmin.auth.getUser(jwt);
      if (userData?.user?.id) {
        const { data: prof } = await supabaseAdmin
          .from("profiles")
          .select("role")
          .eq("id", userData.user.id)
          .maybeSingle();
        if (prof?.role === "ADMIN") {
          return { ok: true, adminActor: userData.user.email || userData.user.id };
        }
      }
    } catch {
      // fallback to unauthorized
    }
  }

  return {
    ok: false,
    error: "관리자 보안 세션이 만료되었거나 인증되지 않았습니다. 관리자 암호를 다시 확인해 주세요.",
  };
}

async function sha256Hex(raw: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${raw}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function generateNumericOtp(digits = 6): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  const mod = 10 ** digits;
  const min = 10 ** (digits - 1);
  return String(min + (arr[0] % (mod - min)));
}

function generateSecureToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getClientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("cf-connecting-ip") || "unknown";
}

function sanitizeRedirectTo(rawUrl?: string | null): string {
  const fallback = "https://richvayne13.github.io/selfbuyer/reset-password/";
  if (!rawUrl) return fallback;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const allowed =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "richvayne13.github.io" ||
      host.endsWith(".vercel.app");
    if (!allowed) return fallback;
    return parsed.toString();
  } catch {
    return fallback;
  }
}

async function sendSolapiSms(params: {
  apiKey: string;
  apiSecret: string;
  senderPhone: string;
  to: string;
  text: string;
}): Promise<{ ok: boolean; error?: string; messageId?: string }> {
  const date = new Date().toISOString();
  const salt = generateSecureToken().slice(0, 32);
  const signature = await hmacSha256Hex(params.apiSecret, `${date}${salt}`);

  const authHeader = `HMAC-SHA256 apiKey=${params.apiKey}, date=${date}, salt=${salt}, signature=${signature}`;

  try {
    const res = await fetch("https://api.solapi.com/messages/v4/send", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          to: digitsOnly(params.to),
          from: digitsOnly(params.senderPhone),
          text: params.text,
        },
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg =
        data?.errorMessage ||
        data?.message ||
        `Solapi SMS 발송 실패 (HTTP ${res.status})`;
      return { ok: false, error: msg };
    }

    return {
      ok: true,
      messageId: data?.messageId || data?.groupId || undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "SMS 발송 서버와 통신하지 못했습니다.",
    };
  }
}

async function isRateLimited(
  supabaseAdmin: any,
  identifierHash: string,
  action: string,
  windowMinutes: number,
  maxAttempts: number,
  onlyFailures = false
): Promise<boolean> {
  const since = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();
  let query = supabaseAdmin
    .from("account_recovery_logs")
    .select("id", { count: "exact", head: true })
    .eq("identifier_hash", identifierHash)
    .eq("action", action)
    .gte("created_at", since);

  if (onlyFailures) {
    query = query.eq("success", false);
  }

  const { count } = await query;
  return (count || 0) >= maxAttempts;
}

async function logRecovery(
  supabaseAdmin: any,
  params: {
    action: string;
    identifierHash: string;
    targetEmailMasked?: string;
    success: boolean;
    detail?: string;
  }
) {
  try {
    await supabaseAdmin.from("account_recovery_logs").insert({
      action: params.action,
      identifier_hash: params.identifierHash,
      target_email_masked: params.targetEmailMasked || null,
      success: params.success,
      detail: params.detail || null,
    });
  } catch {
    // 로그 저장 실패로 본 흐름을 막지 않음
  }
}

async function loadUnifiedAccounts(supabaseAdmin: any): Promise<UnifiedAccount[]> {
  const [membersRes, profilesRes, authUsersRes] = await Promise.all([
    supabaseAdmin.from("members_registry").select("*"),
    supabaseAdmin.from("profiles").select("*"),
    supabaseAdmin.rpc("service_list_auth_users_for_recovery"),
  ]);

  const members: any[] = membersRes.data || [];
  const profiles: any[] = profilesRes.data || [];
  const authUsers: any[] = Array.isArray(authUsersRes.data)
    ? authUsersRes.data.map((u: any) => ({
        id: u.id,
        email: u.email,
        phone: u.phone,
        user_metadata: u.raw_user_meta_data || {},
        created_at: u.created_at,
      }))
    : [];

  const profileById = new Map<string, any>();
  for (const p of profiles) {
    profileById.set(p.id, p);
  }

  const authByEmail = new Map<string, any>();
  for (const u of authUsers) {
    if (u.email) {
      authByEmail.set(u.email.trim().toLowerCase(), u);
    }
  }

  const unifiedMap = new Map<string, UnifiedAccount>();

  // 1. members_registry 기반 병합
  for (const m of members) {
    const email = (m.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) continue;
    if (m.role === "ADMIN" || email.endsWith("@bidplate.local")) continue;

    const authUser = authByEmail.get(email);
    const profile = authUser ? profileById.get(authUser.id) : null;
    if (profile?.is_admin_managed) continue;

    const role = (m.role || profile?.role || "RESTAURANT") as
      | "RESTAURANT"
      | "SUPPLIER";
    if (role !== "RESTAURANT" && role !== "SUPPLIER") continue;

    unifiedMap.set(email, {
      userId: authUser?.id,
      email,
      role,
      companyName:
        m.company_name ||
        profile?.company_name ||
        authUser?.user_metadata?.company_name ||
        "",
      representative:
        m.representative ||
        authUser?.user_metadata?.representative ||
        "",
      businessNumber:
        m.business_number ||
        profile?.business_number ||
        authUser?.user_metadata?.business_number ||
        "",
      phone:
        (m.phone && m.phone !== "-" ? m.phone : "") ||
        authUser?.user_metadata?.phone ||
        authUser?.phone ||
        "",
      createdAt: m.created_at || authUser?.created_at || new Date().toISOString(),
      hasAuthUser: Boolean(authUser),
    });
  }

  // 2. auth.users + profiles에만 존재하는 계정 병합 (members_registry 누락 계정 대응)
  for (const u of authUsers) {
    const email = (u.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) continue;
    if (email.endsWith("@bidplate.local")) continue;

    const profile = profileById.get(u.id);
    if (profile?.is_admin_managed || u.user_metadata?.is_admin_managed) continue;

    const rawRole = profile?.role || u.user_metadata?.role || "RESTAURANT";
    if (rawRole === "ADMIN") continue;
    const role = rawRole === "SUPPLIER" ? "SUPPLIER" : "RESTAURANT";

    if (!unifiedMap.has(email)) {
      unifiedMap.set(email, {
        userId: u.id,
        email,
        role,
        companyName:
          profile?.company_name || u.user_metadata?.company_name || "",
        representative: u.user_metadata?.representative || "",
        businessNumber:
          profile?.business_number || u.user_metadata?.business_number || "",
        phone: u.user_metadata?.phone || u.phone || "",
        createdAt: u.created_at || new Date().toISOString(),
        hasAuthUser: true,
      });
    }
  }

  return Array.from(unifiedMap.values());
}

async function resolveBridgeEmail(
  supabaseAdmin: any,
  bridgeToken: string,
  salt: string
): Promise<string | null> {
  const tokenHash = await sha256Hex(bridgeToken, salt);
  const { data } = await supabaseAdmin
    .from("account_recovery_tokens")
    .select("*")
    .eq("token_hash", tokenHash)
    .eq("purpose", "FIND_ID_BRIDGE")
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();

  return data?.email || null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "").trim();
  const alertEmailFrom = (
    Deno.env.get("ALERT_EMAIL_FROM") || "onboarding@resend.dev"
  ).trim();
  const solapiApiKey = (Deno.env.get("SOLAPI_API_KEY") || "").trim();
  const solapiApiSecret = (Deno.env.get("SOLAPI_API_SECRET") || "").trim();
  const solapiSenderPhone = digitsOnly(
    Deno.env.get("SOLAPI_SENDER_PHONE") || ""
  );
  const hashSalt = serviceRoleKey.slice(0, 24);

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const supabaseAnon = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "잘못된 JSON 요청입니다." }, 400);
  }

  const action = String(body.action || "");
  const ipHash = await sha256Hex(getClientIp(req), hashSalt);

  // =========================================================================
  // 1. 아이디 찾기 (FIND_ID) — 휴대폰 인증 없이 가게명 + 사업자등록번호 + 대표자명 일치 조회
  // =========================================================================
  if (action === "find-id") {
    const roleFilter = String(body.role || "ALL").toUpperCase();
    const companyName = String(
      body.companyName || body.companyNameOrRep || ""
    ).trim();
    const representative = String(body.representative || "").trim();
    const businessNumber = digitsOnly(String(body.businessNumber || ""));

    if (normalizeText(companyName).length < 2) {
      return jsonResponse(
        { ok: false, error: "가게명(상호명)을 2자 이상 입력해 주세요." },
        400
      );
    }
    if (businessNumber.length < 8) {
      return jsonResponse(
        { ok: false, error: "사업자등록번호 10자리를 정확히 입력해 주세요." },
        400
      );
    }
    if (normalizeText(representative).length < 2) {
      return jsonResponse(
        { ok: false, error: "대표자 이름을 2자 이상 입력해 주세요." },
        400
      );
    }

    if (await isRateLimited(supabaseAdmin, ipHash, "FIND_ID", 10, 20)) {
      return jsonResponse(
        {
          ok: false,
          error: "요청이 너무 많습니다. 10분 후 다시 시도해 주세요.",
        },
        429
      );
    }

    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    const normCompany = normalizeText(companyName);
    const normRep = normalizeText(representative);

    const matched = accounts.filter((acc) => {
      if (roleFilter !== "ALL" && acc.role !== roleFilter) return false;

      const companyOk = normalizeText(acc.companyName) === normCompany;
      if (!companyOk) return false;

      const accBiz = digitsOnly(acc.businessNumber);
      if (!accBiz || accBiz !== businessNumber) return false;

      const accRep = normalizeText(acc.representative);
      if (!accRep || accRep !== normRep) return false;

      return true;
    });

    await logRecovery(supabaseAdmin, {
      action: "FIND_ID",
      identifierHash: ipHash,
      targetEmailMasked: matched[0] ? maskEmail(matched[0].email) : undefined,
      success: matched.length > 0,
      detail: `matches=${matched.length}`,
    });

    if (matched.length === 0) {
      return jsonResponse({
        ok: true,
        matches: [],
        message:
          "입력하신 가게명(상호명), 사업자등록번호, 대표자 이름과 모두 일치하는 계정을 찾을 수 없습니다.",
      });
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const results = [];
    for (const acc of matched) {
      const bridgeToken = generateSecureToken();
      const tokenHash = await sha256Hex(bridgeToken, hashSalt);
      await supabaseAdmin.from("account_recovery_tokens").insert({
        user_id: acc.userId || null,
        email: acc.email,
        purpose: "FIND_ID_BRIDGE",
        token_hash: tokenHash,
        expires_at: expiresAt,
      });

      const phoneDigits = digitsOnly(acc.phone);
      results.push({
        maskedEmail: maskEmail(acc.email),
        role: acc.role,
        companyName: acc.companyName,
        representative: acc.representative,
        maskedPhone: maskPhone(acc.phone),
        createdAt: acc.createdAt,
        hasPhoneOnFile: phoneDigits.length >= 9,
        bridgeToken,
      });
    }

    return jsonResponse({
      ok: true,
      matches: results,
    });
  }

  // =========================================================================
  // 2A. 비밀번호 찾기 - 휴대폰 SMS 6자리 인증번호 발송 (SEND_RESET_SMS_OTP)
  // =========================================================================
  if (action === "send-password-reset-sms-otp") {
    let targetEmail = String(body.email || "").trim().toLowerCase();
    const bridgeToken = String(body.bridgeToken || "").trim();
    const inputPhone = digitsOnly(String(body.phone || ""));

    if (!targetEmail && bridgeToken) {
      const resolved = await resolveBridgeEmail(
        supabaseAdmin,
        bridgeToken,
        hashSalt
      );
      if (!resolved) {
        return jsonResponse(
          {
            ok: false,
            error: "아이디 찾기 세션이 만료되었습니다. 다시 조회하거나 이메일과 휴대폰 번호를 입력해 주세요.",
          },
          400
        );
      }
      targetEmail = resolved;
    }

    if (!targetEmail && inputPhone.length < 9) {
      return jsonResponse(
        {
          ok: false,
          error: "가입 시 등록한 휴대폰 번호를 정확히 입력해 주세요.",
        },
        400
      );
    }

    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    let acc: UnifiedAccount | undefined;

    if (targetEmail) {
      acc = accounts.find((a) => a.email === targetEmail);
      if (!acc) {
        return jsonResponse(
          {
            ok: false,
            error:
              "입력하신 이메일로 가입된 계정을 찾을 수 없습니다. 아이디 찾기를 먼저 이용해 주세요.",
          },
          404
        );
      }

      const accPhone = digitsOnly(acc.phone);
      if (accPhone.length < 9) {
        return jsonResponse(
          {
            ok: false,
            error:
              "이 계정에 등록된 휴대폰 번호가 없습니다. 이메일 인증으로 비밀번호를 재설정해 주세요.",
          },
          400
        );
      }

      // bridgeToken이 없는 직접 입력이면 휴대폰 번호 일치 필수 검증
      // bridgeToken이 있더라도 휴대폰 번호를 입력했다면 일치 검증
      if ((!bridgeToken && inputPhone.length < 9) || (inputPhone.length > 0 && inputPhone !== accPhone)) {
        const failKey = await sha256Hex(targetEmail, hashSalt);
        await logRecovery(supabaseAdmin, {
          action: "SEND_RESET_SMS_OTP",
          identifierHash: failKey,
          targetEmailMasked: maskEmail(acc.email),
          success: false,
          detail: "phone_mismatch",
        });
        return jsonResponse(
          {
            ok: false,
            error: "계정에 등록된 휴대폰 번호와 일치하지 않습니다.",
          },
          403
        );
      }
    } else {
      // 휴대폰 번호만으로 계정 조회
      const candidates = accounts.filter(
        (a) => digitsOnly(a.phone).length >= 9 && digitsOnly(a.phone) === inputPhone
      );

      if (candidates.length === 0) {
        const phoneHashFail = await sha256Hex(inputPhone, hashSalt);
        await logRecovery(supabaseAdmin, {
          action: "SEND_RESET_SMS_OTP",
          identifierHash: phoneHashFail,
          success: false,
          detail: "phone_not_found",
        });
        return jsonResponse(
          {
            ok: false,
            error: "입력하신 휴대폰 번호로 가입된 계정을 찾을 수 없습니다.",
          },
          404
        );
      }

      if (candidates.length > 1) {
        return jsonResponse(
          {
            ok: false,
            error:
              "동일한 휴대폰 번호로 가입된 계정이 여러 개입니다. 가입 이메일(아이디)을 함께 입력하거나 아이디 찾기에서 계정을 먼저 선택해 주세요.",
          },
          409
        );
      }

      acc = candidates[0];
    }

    const targetPhone = digitsOnly(acc.phone);
    const phoneHash = await sha256Hex(targetPhone, hashSalt);

    // Rate Limit: 동일 휴대폰 10분 최대 5회 / 동일 IP 10분 최대 15회
    if (
      (await isRateLimited(supabaseAdmin, phoneHash, "SEND_RESET_SMS_OTP", 10, 5)) ||
      (await isRateLimited(supabaseAdmin, ipHash, "SEND_RESET_SMS_OTP", 10, 15))
    ) {
      return jsonResponse(
        {
          ok: false,
          error:
            "SMS 인증번호 발송 한도를 초과했습니다. 10분 후 다시 시도해 주세요.",
        },
        429
      );
    }

    // 30초 재발송 쿨다운 체크
    const cooldownSince = new Date(Date.now() - 30 * 1000).toISOString();
    const { data: recentOtp } = await supabaseAdmin
      .from("account_recovery_tokens")
      .select("created_at")
      .eq("email", acc.email)
      .eq("purpose", "PASSWORD_RESET_SMS_OTP")
      .gte("created_at", cooldownSince)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (recentOtp?.created_at) {
      const elapsedSec = Math.floor(
        (Date.now() - new Date(recentOtp.created_at).getTime()) / 1000
      );
      const waitSec = Math.max(1, 30 - elapsedSec);
      return jsonResponse(
        {
          ok: false,
          error: `인증번호 재발송은 ${waitSec}초 후에 다시 시도할 수 있습니다.`,
          retryAfterSeconds: waitSec,
        },
        429
      );
    }

    // 기존 미사용 SMS OTP 무효화 (최신 인증번호만 유효)
    await supabaseAdmin
      .from("account_recovery_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("email", acc.email)
      .eq("purpose", "PASSWORD_RESET_SMS_OTP")
      .is("used_at", null);

    const otpCode = generateNumericOtp(6);
    const otpHash = await sha256Hex(otpCode, hashSalt);
    const expiresInSeconds = 180; // 3분
    const expiresAt = new Date(
      Date.now() + expiresInSeconds * 1000
    ).toISOString();

    const { data: insertedToken, error: insertErr } = await supabaseAdmin
      .from("account_recovery_tokens")
      .insert({
        user_id: acc.userId || null,
        email: acc.email,
        purpose: "PASSWORD_RESET_SMS_OTP",
        token_hash: otpHash,
        phone_hash: phoneHash,
        expires_at: expiresAt,
      })
      .select("id")
      .single();

    if (insertErr) {
      return jsonResponse(
        { ok: false, error: "인증번호 생성 중 DB 오류가 발생했습니다." },
        500
      );
    }

    const solapiConfigured = Boolean(
      solapiApiKey && solapiApiSecret && solapiSenderPhone.length >= 8
    );

    if (solapiConfigured) {
      const smsText = `[셀프바이어] 비밀번호 재설정 인증번호 [${otpCode}]을 3분 이내에 입력해 주세요.`;
      const smsResult = await sendSolapiSms({
        apiKey: solapiApiKey,
        apiSecret: solapiApiSecret,
        senderPhone: solapiSenderPhone,
        to: targetPhone,
        text: smsText,
      });

      if (!smsResult.ok) {
        // 발송 실패 시 생성된 토큰 무효화
        if (insertedToken?.id) {
          await supabaseAdmin
            .from("account_recovery_tokens")
            .update({ used_at: new Date().toISOString() })
            .eq("id", insertedToken.id);
        }

        await logRecovery(supabaseAdmin, {
          action: "SEND_RESET_SMS_OTP",
          identifierHash: phoneHash,
          targetEmailMasked: maskEmail(acc.email),
          success: false,
          detail: `solapi_error:${smsResult.error}`,
        });

        return jsonResponse(
          {
            ok: false,
            error: `SMS 발송에 실패했습니다. 잠시 후 다시 시도해 주세요. (${smsResult.error})`,
          },
          502
        );
      }

      await logRecovery(supabaseAdmin, {
        action: "SEND_RESET_SMS_OTP",
        identifierHash: phoneHash,
        targetEmailMasked: maskEmail(acc.email),
        success: true,
        detail: `solapi_sent:${smsResult.messageId || "ok"}`,
      });

      return jsonResponse({
        ok: true,
        deliveryMode: "SOLAPI_SMS",
        maskedEmail: maskEmail(acc.email),
        maskedPhone: maskPhone(targetPhone),
        companyName: acc.companyName,
        expiresInSeconds,
        resendCooldownSeconds: 30,
      });
    }

    // Solapi Secrets 미설정 시 테스트 시뮬레이션 모드
    await logRecovery(supabaseAdmin, {
      action: "SEND_RESET_SMS_OTP",
      identifierHash: phoneHash,
      targetEmailMasked: maskEmail(acc.email),
      success: true,
      detail: "test_simulation_mode",
    });

    return jsonResponse({
      ok: true,
      deliveryMode: "TEST_SIMULATION",
      testOtpCode: otpCode,
      maskedEmail: maskEmail(acc.email),
      maskedPhone: maskPhone(targetPhone),
      companyName: acc.companyName,
      expiresInSeconds,
      resendCooldownSeconds: 30,
    });
  }

  // =========================================================================
  // 2B. 비밀번호 찾기 - 휴대폰 SMS 6자리 인증번호 검증 (VERIFY_RESET_SMS_OTP)
  // =========================================================================
  if (action === "verify-password-reset-sms-otp") {
    let targetEmail = String(body.email || "").trim().toLowerCase();
    const bridgeToken = String(body.bridgeToken || "").trim();
    const inputPhone = digitsOnly(String(body.phone || ""));
    const code = digitsOnly(String(body.code || ""));

    if (code.length !== 6) {
      return jsonResponse(
        { ok: false, error: "문자로 받으신 6자리 인증번호를 입력해 주세요." },
        400
      );
    }

    if (!targetEmail && bridgeToken) {
      targetEmail =
        (await resolveBridgeEmail(supabaseAdmin, bridgeToken, hashSalt)) || "";
    }

    const phoneHash =
      inputPhone.length >= 9 ? await sha256Hex(inputPhone, hashSalt) : "";

    if (!targetEmail && !phoneHash) {
      return jsonResponse(
        {
          ok: false,
          error: "인증 대상 휴대폰 번호 또는 계정 정보가 누락되었습니다.",
        },
        400
      );
    }

    let query = supabaseAdmin
      .from("account_recovery_tokens")
      .select("*")
      .eq("purpose", "PASSWORD_RESET_SMS_OTP")
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1);

    if (targetEmail) {
      query = query.eq("email", targetEmail);
    }
    if (phoneHash) {
      query = query.eq("phone_hash", phoneHash);
    }

    const { data: tokenRow } = await query.maybeSingle();

    if (!tokenRow) {
      return jsonResponse(
        {
          ok: false,
          error: "유효한 SMS 인증번호가 없거나 만료되었습니다. 인증번호를 다시 발송해 주세요.",
        },
        400
      );
    }

    const logHash =
      phoneHash || tokenRow.phone_hash || (await sha256Hex(tokenRow.email, hashSalt));

    if (tokenRow.attempts >= tokenRow.max_attempts) {
      return jsonResponse(
        {
          ok: false,
          error: "인증번호 입력 횟수(5회)를 초과했습니다. 새 인증번호를 발급받아 주세요.",
        },
        429
      );
    }

    const inputHash = await sha256Hex(code, hashSalt);
    if (inputHash !== tokenRow.token_hash) {
      await supabaseAdmin
        .from("account_recovery_tokens")
        .update({ attempts: tokenRow.attempts + 1 })
        .eq("id", tokenRow.id);

      await logRecovery(supabaseAdmin, {
        action: "VERIFY_RESET_SMS_OTP",
        identifierHash: logHash,
        targetEmailMasked: maskEmail(tokenRow.email),
        success: false,
        detail: "sms_otp_mismatch",
      });

      const left = Math.max(0, tokenRow.max_attempts - (tokenRow.attempts + 1));
      return jsonResponse(
        {
          ok: false,
          error: `인증번호가 일치하지 않습니다. (남은 시도 ${left}회)`,
        },
        400
      );
    }

    // 일회용 OTP 원자적 소멸
    const { data: consumed } = await supabaseAdmin
      .from("account_recovery_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("id", tokenRow.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();

    if (!consumed) {
      return jsonResponse(
        { ok: false, error: "이미 사용된 인증번호입니다. 다시 발송해 주세요." },
        409
      );
    }

    const verifiedToken = generateSecureToken();
    const verifiedHash = await sha256Hex(verifiedToken, hashSalt);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await supabaseAdmin.from("account_recovery_tokens").insert({
      user_id: tokenRow.user_id,
      email: tokenRow.email,
      purpose: "PASSWORD_RESET_VERIFIED",
      token_hash: verifiedHash,
      phone_hash: tokenRow.phone_hash || null,
      expires_at: expiresAt,
    });

    await logRecovery(supabaseAdmin, {
      action: "VERIFY_RESET_SMS_OTP",
      identifierHash: logHash,
      targetEmailMasked: maskEmail(tokenRow.email),
      success: true,
    });

    return jsonResponse({
      ok: true,
      verifiedToken,
      maskedEmail: maskEmail(tokenRow.email),
    });
  }

  // =========================================================================
  // 3. 비밀번호 재설정 요청 - 이메일 인증 보조 수단 (SEND_RESET_EMAIL)
  // =========================================================================
  if (action === "request-password-reset") {
    let targetEmail = String(body.email || "").trim().toLowerCase();
    const bridgeToken = String(body.bridgeToken || "").trim();

    if (!targetEmail && bridgeToken) {
      const resolved = await resolveBridgeEmail(
        supabaseAdmin,
        bridgeToken,
        hashSalt
      );
      if (!resolved) {
        return jsonResponse(
          {
            ok: false,
            error: "아이디 찾기 세션이 만료되었습니다. 다시 조회해 주세요.",
          },
          400
        );
      }
      targetEmail = resolved;
    }

    if (!targetEmail || !targetEmail.includes("@")) {
      return jsonResponse(
        { ok: false, error: "가입하신 이메일 주소를 정확히 입력해 주세요." },
        400
      );
    }

    const emailHash = await sha256Hex(targetEmail, hashSalt);
    if (
      (await isRateLimited(supabaseAdmin, emailHash, "SEND_RESET_EMAIL", 15, 5)) ||
      (await isRateLimited(supabaseAdmin, ipHash, "SEND_RESET_EMAIL", 15, 20))
    ) {
      return jsonResponse(
        {
          ok: false,
          error: "비밀번호 재설정 요청 한도를 초과했습니다. 15분 후 다시 시도해 주세요.",
        },
        429
      );
    }

    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    const acc = accounts.find((a) => a.email === targetEmail);

    if (!acc) {
      await logRecovery(supabaseAdmin, {
        action: "SEND_RESET_EMAIL",
        identifierHash: emailHash,
        targetEmailMasked: maskEmail(targetEmail),
        success: false,
        detail: "not_found",
      });
      return jsonResponse(
        {
          ok: false,
          error:
            "입력하신 이메일로 가입된 구매자·판매자 계정을 찾을 수 없습니다. 아이디 찾기를 먼저 이용해 주세요.",
        },
        404
      );
    }

    const redirectTo = sanitizeRedirectTo(body.redirectTo);
    const hasPhoneOnFile = digitsOnly(acc.phone).length >= 9;

    // 경로 A: Resend API 키가 설정된 경우 6자리 OTP + 복구 링크 메일 직접 발송
    if (resendApiKey) {
      const otpCode = generateNumericOtp(6);
      const otpHash = await sha256Hex(otpCode, hashSalt);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

      await supabaseAdmin.from("account_recovery_tokens").insert({
        user_id: acc.userId || null,
        email: acc.email,
        purpose: "PASSWORD_RESET_OTP",
        token_hash: otpHash,
        expires_at: expiresAt,
      });

      let actionLink = "";
      if (acc.hasAuthUser) {
        const { data: linkData } = await supabaseAdmin.auth.admin.generateLink({
          type: "recovery",
          email: acc.email,
          options: { redirectTo },
        });
        actionLink = linkData?.properties?.action_link || "";
      }

      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: alertEmailFrom,
          to: [acc.email],
          subject: "[셀프바이어] 비밀번호 재설정 인증번호 안내",
          html: `
            <div style="font-family: 'Apple SD Gothic Neo', sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 16px;">
              <h2 style="margin: 0 0 12px; color: #111827;">셀프바이어 비밀번호 재설정</h2>
              <p style="color: #4b5563; font-size: 14px; line-height: 1.6;">
                <strong>${acc.companyName || "회원"}</strong>님의 비밀번호 재설정 요청이 접수되었습니다.<br/>
                아래 6자리 인증번호를 화면에 입력해 주세요. (유효시간 10분)
              </p>
              <div style="margin: 20px 0; padding: 16px; background: #eff6ff; border-radius: 12px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #1d4ed8;">
                ${otpCode}
              </div>
              ${
                actionLink
                  ? `<p style="margin-top: 16px;"><a href="${actionLink}" style="display:inline-block;padding:12px 20px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:10px;font-weight:700;font-size:14px;">비밀번호 재설정 페이지 바로가기</a></p>`
                  : ""
              }
              <p style="color: #9ca3af; font-size: 12px; margin-top: 20px;">본인이 요청하지 않으셨다면 이 메일을 무시해 주세요.</p>
            </div>
          `,
        }),
      });

      if (emailRes.ok) {
        await logRecovery(supabaseAdmin, {
          action: "SEND_RESET_EMAIL",
          identifierHash: emailHash,
          targetEmailMasked: maskEmail(acc.email),
          success: true,
          detail: "resend_otp_sent",
        });

        return jsonResponse({
          ok: true,
          mode: "OTP_EMAIL",
          maskedEmail: maskEmail(acc.email),
          maskedPhone: maskPhone(acc.phone),
          companyName: acc.companyName,
          hasPhoneOnFile,
          expiresInMinutes: 10,
        });
      }
    }

    // 경로 B: Supabase Auth 기본 비밀번호 재설정 메일 발송 시도
    if (acc.hasAuthUser) {
      const { error: resetErr } = await supabaseAnon.auth.resetPasswordForEmail(
        acc.email,
        { redirectTo }
      );

      if (!resetErr) {
        await logRecovery(supabaseAdmin, {
          action: "SEND_RESET_EMAIL",
          identifierHash: emailHash,
          targetEmailMasked: maskEmail(acc.email),
          success: true,
          detail: "supabase_recovery_link_sent",
        });

        return jsonResponse({
          ok: true,
          mode: "RECOVERY_LINK_EMAIL",
          maskedEmail: maskEmail(acc.email),
          maskedPhone: maskPhone(acc.phone),
          companyName: acc.companyName,
          hasPhoneOnFile,
        });
      }

      await logRecovery(supabaseAdmin, {
        action: "SEND_RESET_EMAIL",
        identifierHash: emailHash,
        targetEmailMasked: maskEmail(acc.email),
        success: false,
        detail: `supabase_smtp_error:${resetErr.message}`,
      });

      return jsonResponse({
        ok: true,
        mode: "FALLBACK_SMS_REQUIRED",
        smtpLimited: true,
        maskedEmail: maskEmail(acc.email),
        maskedPhone: maskPhone(acc.phone),
        companyName: acc.companyName,
        hasPhoneOnFile,
        reason: resetErr.message,
      });
    }

    await logRecovery(supabaseAdmin, {
      action: "SEND_RESET_EMAIL",
      identifierHash: emailHash,
      targetEmailMasked: maskEmail(acc.email),
      success: true,
      detail: "legacy_registry_requires_sms_verification",
    });

    return jsonResponse({
      ok: true,
      mode: "FALLBACK_SMS_REQUIRED",
      smtpLimited: false,
      maskedEmail: maskEmail(acc.email),
      maskedPhone: maskPhone(acc.phone),
      companyName: acc.companyName,
      hasPhoneOnFile,
    });
  }

  // =========================================================================
  // 4. 이메일 6자리 OTP 검증 (VERIFY_RESET_OTP)
  // =========================================================================
  if (action === "verify-reset-otp") {
    let targetEmail = String(body.email || "").trim().toLowerCase();
    const bridgeToken = String(body.bridgeToken || "").trim();
    const code = digitsOnly(String(body.code || ""));

    if (!targetEmail && bridgeToken) {
      targetEmail =
        (await resolveBridgeEmail(supabaseAdmin, bridgeToken, hashSalt)) || "";
    }

    if (!targetEmail || code.length !== 6) {
      return jsonResponse(
        { ok: false, error: "이메일과 6자리 인증번호를 입력해 주세요." },
        400
      );
    }

    const emailHash = await sha256Hex(targetEmail, hashSalt);
    const { data: tokenRow } = await supabaseAdmin
      .from("account_recovery_tokens")
      .select("*")
      .eq("email", targetEmail)
      .eq("purpose", "PASSWORD_RESET_OTP")
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!tokenRow) {
      return jsonResponse(
        {
          ok: false,
          error: "유효한 인증번호가 없거나 만료되었습니다. 다시 발송해 주세요.",
        },
        400
      );
    }

    if (tokenRow.attempts >= tokenRow.max_attempts) {
      return jsonResponse(
        {
          ok: false,
          error: "인증번호 입력 횟수를 초과했습니다. 새 인증번호를 발급받아 주세요.",
        },
        429
      );
    }

    const inputHash = await sha256Hex(code, hashSalt);
    if (inputHash !== tokenRow.token_hash) {
      await supabaseAdmin
        .from("account_recovery_tokens")
        .update({ attempts: tokenRow.attempts + 1 })
        .eq("id", tokenRow.id);

      await logRecovery(supabaseAdmin, {
        action: "VERIFY_RESET_OTP",
        identifierHash: emailHash,
        targetEmailMasked: maskEmail(targetEmail),
        success: false,
        detail: "otp_mismatch",
      });

      const left = Math.max(0, tokenRow.max_attempts - (tokenRow.attempts + 1));
      return jsonResponse(
        {
          ok: false,
          error: `인증번호가 일치하지 않습니다. (남은 시도 ${left}회)`,
        },
        400
      );
    }

    await supabaseAdmin
      .from("account_recovery_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("id", tokenRow.id);

    const verifiedToken = generateSecureToken();
    const verifiedHash = await sha256Hex(verifiedToken, hashSalt);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await supabaseAdmin.from("account_recovery_tokens").insert({
      user_id: tokenRow.user_id,
      email: targetEmail,
      purpose: "PASSWORD_RESET_VERIFIED",
      token_hash: verifiedHash,
      expires_at: expiresAt,
    });

    await logRecovery(supabaseAdmin, {
      action: "VERIFY_RESET_OTP",
      identifierHash: emailHash,
      targetEmailMasked: maskEmail(targetEmail),
      success: true,
    });

    return jsonResponse({
      ok: true,
      verifiedToken,
      maskedEmail: maskEmail(targetEmail),
    });
  }

  // =========================================================================
  // 5. 최종 새 비밀번호 DB 반영 (COMPLETE_RESET)
  // =========================================================================
  if (action === "complete-password-reset") {
    const verifiedToken = String(body.verifiedToken || "").trim();
    const newPassword = String(body.newPassword || "");

    if (!verifiedToken) {
      return jsonResponse(
        { ok: false, error: "인증 토큰이 누락되었습니다. 처음부터 다시 진행해 주세요." },
        400
      );
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      return jsonResponse(
        { ok: false, error: "새 비밀번호는 6자 이상 72자 이하로 입력해 주세요." },
        400
      );
    }

    const verifiedHash = await sha256Hex(verifiedToken, hashSalt);
    const { data: tokenRow } = await supabaseAdmin
      .from("account_recovery_tokens")
      .select("*")
      .eq("token_hash", verifiedHash)
      .eq("purpose", "PASSWORD_RESET_VERIFIED")
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();

    if (!tokenRow) {
      return jsonResponse(
        {
          ok: false,
          error: "비밀번호 재설정 인증이 만료되었거나 이미 사용되었습니다.",
        },
        400
      );
    }

    // 일회용 토큰 원자적 소멸
    const { data: consumed, error: consumeErr } = await supabaseAdmin
      .from("account_recovery_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("id", tokenRow.id)
      .is("used_at", null)
      .select("id")
      .maybeSingle();

    if (consumeErr || !consumed) {
      return jsonResponse(
        { ok: false, error: "이미 처리된 비밀번호 재설정 요청입니다." },
        409
      );
    }

    const emailHash = await sha256Hex(tokenRow.email, hashSalt);
    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    const acc = accounts.find((a) => a.email === tokenRow.email);

    if (!acc) {
      return jsonResponse(
        { ok: false, error: "대상 계정을 찾을 수 없습니다." },
        404
      );
    }

    if (acc.userId) {
      const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(
        acc.userId,
        {
          password: newPassword,
          email_confirm: true,
        }
      );

      if (updateErr) {
        await logRecovery(supabaseAdmin, {
          action: "COMPLETE_RESET",
          identifierHash: emailHash,
          targetEmailMasked: maskEmail(acc.email),
          success: false,
          detail: updateErr.message,
        });
        return jsonResponse(
          {
            ok: false,
            error: updateErr.message || "비밀번호 변경 중 서버 오류가 발생했습니다.",
          },
          500
        );
      }
    } else {
      // members_registry 시드 계정을 실제 Supabase Auth 계정으로 승격 생성
      const { data: created, error: createErr } =
        await supabaseAdmin.auth.admin.createUser({
          email: acc.email,
          password: newPassword,
          email_confirm: true,
          user_metadata: {
            role: acc.role,
            company_name: acc.companyName,
            business_number: acc.businessNumber,
            phone: acc.phone,
            representative: acc.representative,
          },
        });

      if (createErr || !created?.user) {
        await logRecovery(supabaseAdmin, {
          action: "COMPLETE_RESET",
          identifierHash: emailHash,
          targetEmailMasked: maskEmail(acc.email),
          success: false,
          detail: createErr?.message || "create_user_failed",
        });
        return jsonResponse(
          {
            ok: false,
            error: createErr?.message || "계정 비밀번호 설정 중 오류가 발생했습니다.",
          },
          500
        );
      }
    }

    await logRecovery(supabaseAdmin, {
      action: "COMPLETE_RESET",
      identifierHash: emailHash,
      targetEmailMasked: maskEmail(acc.email),
      success: true,
    });

    return jsonResponse({
      ok: true,
      email: acc.email,
      maskedEmail: maskEmail(acc.email),
      message: "비밀번호가 성공적으로 변경되었습니다. 새 비밀번호로 로그인해 주세요.",
    });
  }

  // =========================================================================
  // 6. 관리자 보안 세션 발급 (ADMIN_AUTH)
  // =========================================================================
  if (action === "admin-issue-session") {
    const adminId = String(body.adminId || "").trim().toLowerCase();
    const adminPassword = String(body.adminPassword || "");

    const expectedId = (Deno.env.get("ADMIN_CONSOLE_ID") || "richman2561")
      .trim()
      .toLowerCase();
    const expectedPw = Deno.env.get("ADMIN_CONSOLE_PASSWORD") || "11qqaazz..";

    if (await isRateLimited(supabaseAdmin, ipHash, "ADMIN_AUTH", 15, 10, true)) {
      return jsonResponse(
        {
          ok: false,
          error: "관리자 인증 실패 횟수를 초과했습니다. 15분 후 다시 시도해 주세요.",
        },
        429
      );
    }

    const validIds = new Set([expectedId, "admin@bidplate.kr", "richman2561"]);
    if (!validIds.has(adminId) || adminPassword !== expectedPw) {
      await logRecovery(supabaseAdmin, {
        action: "ADMIN_AUTH",
        identifierHash: ipHash,
        targetEmailMasked: adminId || "unknown",
        success: false,
        detail: "invalid_admin_credentials",
      });
      return jsonResponse(
        { ok: false, error: "운영관리자 아이디 또는 비밀번호가 일치하지 않습니다." },
        401
      );
    }

    const adminSessionToken = generateSecureToken();
    const tokenHash = await sha256Hex(adminSessionToken, hashSalt);
    const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

    await supabaseAdmin.from("account_recovery_tokens").insert({
      user_id: null,
      email: adminId,
      purpose: "ADMIN_SESSION",
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

    await logRecovery(supabaseAdmin, {
      action: "ADMIN_AUTH",
      identifierHash: ipHash,
      targetEmailMasked: adminId,
      success: true,
      detail: "admin_session_issued",
    });

    return jsonResponse({
      ok: true,
      adminSessionToken,
      expiresAt,
    });
  }

  // =========================================================================
  // 7. 관리자: SMS · 계정복구 감사 로그 & 통계 & 회원 정합성 조회
  // =========================================================================
  if (action === "admin-list-recovery-logs") {
    const auth = await verifyAdminAccess({ req, body, supabaseAdmin, hashSalt });
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, 401);
    }

    const limit = Math.min(200, Math.max(20, Number(body.limit) || 100));
    const now = new Date();
    const kstOffsetMs = 9 * 60 * 60 * 1000;
    const kstNow = new Date(now.getTime() + kstOffsetMs);
    const todayStartKst = new Date(
      Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), kstNow.getUTCDate()) -
        kstOffsetMs
    ).toISOString();
    const monthStartKst = new Date(
      Date.UTC(kstNow.getUTCFullYear(), kstNow.getUTCMonth(), 1) - kstOffsetMs
    ).toISOString();
    const last24hIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const [logsRes, monthLogsRes, accounts] = await Promise.all([
      supabaseAdmin
        .from("account_recovery_logs")
        .select("id, action, target_email_masked, success, detail, created_at")
        .order("created_at", { ascending: false })
        .limit(limit),
      supabaseAdmin
        .from("account_recovery_logs")
        .select("action, success, detail, created_at")
        .gte("created_at", monthStartKst)
        .order("created_at", { ascending: false })
        .limit(2000),
      loadUnifiedAccounts(supabaseAdmin),
    ]);

    const logs = logsRes.data || [];
    const monthLogs = monthLogsRes.data || [];

    let todaySmsReal = 0;
    let todaySmsTest = 0;
    let monthSmsReal = 0;
    let monthSmsTest = 0;
    let last24hFailedOtp = 0;
    let last24hSolapiErrors = 0;
    let last24hFindIdTotal = 0;
    let last24hFindIdFail = 0;

    for (const row of monthLogs) {
      const detail = String(row.detail || "");
      const isToday = row.created_at >= todayStartKst;
      const isLast24h = row.created_at >= last24hIso;

      if (row.action === "SEND_RESET_SMS_OTP") {
        if (row.success && detail.startsWith("solapi_sent")) {
          monthSmsReal += 1;
          if (isToday) todaySmsReal += 1;
        } else if (row.success && detail === "test_simulation_mode") {
          monthSmsTest += 1;
          if (isToday) todaySmsTest += 1;
        } else if (!row.success && detail.startsWith("solapi_error") && isLast24h) {
          last24hSolapiErrors += 1;
        }
      }

      if (row.action === "VERIFY_RESET_SMS_OTP" && !row.success && isLast24h) {
        last24hFailedOtp += 1;
      }

      if (row.action === "FIND_ID" && isLast24h) {
        last24hFindIdTotal += 1;
        if (!row.success) last24hFindIdFail += 1;
      }
    }

    const incompleteMembers = accounts
      .map((acc) => {
        const missing: string[] = [];
        if (normalizeText(acc.companyName).length < 2) missing.push("상호명");
        if (digitsOnly(acc.businessNumber).length < 8) missing.push("사업자번호");
        if (normalizeText(acc.representative).length < 2) missing.push("대표자명");
        if (digitsOnly(acc.phone).length < 9) missing.push("휴대폰번호");
        return {
          email: acc.email,
          role: acc.role,
          companyName: acc.companyName,
          representative: acc.representative,
          businessNumber: acc.businessNumber,
          phone: acc.phone,
          missing,
        };
      })
      .filter((item) => item.missing.length > 0);

    const readyForFindId = accounts.filter(
      (a) =>
        normalizeText(a.companyName).length >= 2 &&
        digitsOnly(a.businessNumber).length >= 8 &&
        normalizeText(a.representative).length >= 2
    ).length;

    const readyForSmsReset = accounts.filter(
      (a) => digitsOnly(a.phone).length >= 9
    ).length;

    const solapiConfigured = Boolean(
      solapiApiKey && solapiApiSecret && solapiSenderPhone.length >= 8
    );

    return jsonResponse({
      ok: true,
      solapiConfigured,
      stats: {
        todaySmsReal,
        todaySmsTest,
        monthSmsReal,
        monthSmsTest,
        monthEstimatedCostKrw: monthSmsReal * 18,
        last24hFailedOtp,
        last24hSolapiErrors,
        last24hFindIdTotal,
        last24hFindIdFail,
        totalMembers: accounts.length,
        readyForFindId,
        readyForSmsReset,
        incompleteCount: incompleteMembers.length,
      },
      incompleteMembers,
      logs,
    });
  }

  // =========================================================================
  // 8. 관리자: 회원 계정복구 핵심 정보 수정 (members_registry + profiles + auth.users)
  // =========================================================================
  if (action === "admin-update-member-recovery-info") {
    const auth = await verifyAdminAccess({ req, body, supabaseAdmin, hashSalt });
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, 401);
    }

    const email = String(body.email || "").trim().toLowerCase();
    const companyName = String(body.companyName || "").trim();
    const representative = String(body.representative || "").trim();
    const businessNumberRaw = String(body.businessNumber || "").trim();
    const phoneRaw = String(body.phone || "").trim();

    if (!email || !email.includes("@")) {
      return jsonResponse({ ok: false, error: "대상 회원 이메일이 필요합니다." }, 400);
    }
    if (normalizeText(companyName).length < 2) {
      return jsonResponse({ ok: false, error: "상호명은 2자 이상 입력해 주세요." }, 400);
    }
    if (digitsOnly(businessNumberRaw).length < 8) {
      return jsonResponse({ ok: false, error: "사업자등록번호를 정확히 입력해 주세요." }, 400);
    }
    if (normalizeText(representative).length < 2) {
      return jsonResponse({ ok: false, error: "대표자 이름을 2자 이상 입력해 주세요." }, 400);
    }
    if (digitsOnly(phoneRaw).length < 9) {
      return jsonResponse({ ok: false, error: "휴대폰 번호를 정확히 입력해 주세요." }, 400);
    }

    const formattedBiz = formatBizNumber(businessNumberRaw);
    const formattedPhone = formatPhoneKorean(phoneRaw);

    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    const acc = accounts.find((a) => a.email === email);

    // 1. members_registry 업데이트
    const { error: regErr } = await supabaseAdmin
      .from("members_registry")
      .update({
        company_name: companyName,
        representative,
        business_number: formattedBiz,
        phone: formattedPhone,
        updated_at: new Date().toISOString(),
      })
      .ilike("email", email);

    if (regErr) {
      return jsonResponse(
        { ok: false, error: `members_registry 수정 실패: ${regErr.message}` },
        500
      );
    }

    // 2. auth.users + profiles 동기화 (존재하는 경우)
    if (acc?.userId) {
      await Promise.all([
        supabaseAdmin
          .from("profiles")
          .update({
            company_name: companyName,
            business_number: formattedBiz,
          })
          .eq("id", acc.userId),
        supabaseAdmin.auth.admin.updateUserById(acc.userId, {
          user_metadata: {
            role: acc.role,
            company_name: companyName,
            representative,
            business_number: formattedBiz,
            phone: formattedPhone,
          },
        }),
      ]);
    }

    await logRecovery(supabaseAdmin, {
      action: "ADMIN_UPDATE_MEMBER",
      identifierHash: ipHash,
      targetEmailMasked: maskEmail(email),
      success: true,
      detail: `by=${auth.adminActor};updated=company,biz,rep,phone`,
    });

    return jsonResponse({
      ok: true,
      member: {
        email,
        company_name: companyName,
        representative,
        business_number: formattedBiz,
        phone: formattedPhone,
      },
      message: "회원의 아이디/SMS 복구 핵심 정보가 DB에 즉시 반영되었습니다.",
    });
  }

  // =========================================================================
  // 9. 관리자 CS: 임시 비밀번호 강제 설정 (ADMIN_RESET_PASSWORD)
  // =========================================================================
  if (action === "admin-reset-member-password") {
    const auth = await verifyAdminAccess({ req, body, supabaseAdmin, hashSalt });
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, 401);
    }

    const email = String(body.email || "").trim().toLowerCase();
    const newPassword = String(body.newPassword || "");

    if (!email || !email.includes("@")) {
      return jsonResponse({ ok: false, error: "대상 회원 이메일이 필요합니다." }, 400);
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      return jsonResponse(
        { ok: false, error: "임시 비밀번호는 6자 이상 72자 이하로 입력해 주세요." },
        400
      );
    }

    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    const acc = accounts.find((a) => a.email === email);
    if (!acc) {
      return jsonResponse(
        { ok: false, error: "해당 이메일의 구매자·판매자 계정을 찾을 수 없습니다." },
        404
      );
    }

    if (acc.userId) {
      const { error: updErr } = await supabaseAdmin.auth.admin.updateUserById(
        acc.userId,
        {
          password: newPassword,
          email_confirm: true,
        }
      );
      if (updErr) {
        return jsonResponse(
          { ok: false, error: updErr.message || "임시 비밀번호 반영에 실패했습니다." },
          500
        );
      }
    } else {
      const { error: createErr } = await supabaseAdmin.auth.admin.createUser({
        email: acc.email,
        password: newPassword,
        email_confirm: true,
        user_metadata: {
          role: acc.role,
          company_name: acc.companyName,
          business_number: acc.businessNumber,
          phone: acc.phone,
          representative: acc.representative,
        },
      });
      if (createErr) {
        return jsonResponse(
          { ok: false, error: createErr.message || "계정 승격 및 비밀번호 설정에 실패했습니다." },
          500
        );
      }
    }

    // 진행 중이던 미사용 OTP 무효화
    await supabaseAdmin
      .from("account_recovery_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("email", acc.email)
      .in("purpose", ["PASSWORD_RESET_OTP", "PASSWORD_RESET_SMS_OTP", "PASSWORD_RESET_VERIFIED"])
      .is("used_at", null);

    await logRecovery(supabaseAdmin, {
      action: "ADMIN_RESET_PASSWORD",
      identifierHash: ipHash,
      targetEmailMasked: maskEmail(acc.email),
      success: true,
      detail: `by=${auth.adminActor}`,
    });

    return jsonResponse({
      ok: true,
      email: acc.email,
      maskedEmail: maskEmail(acc.email),
      message: `${acc.companyName || acc.email} 계정의 임시 비밀번호가 즉시 적용되었습니다.`,
    });
  }

  // =========================================================================
  // 10. 관리자 CS: SMS 발송/인증 Rate Limit 및 쿨다운 차단 해제 (ADMIN_CLEAR_LIMITS)
  // =========================================================================
  if (action === "admin-clear-recovery-limits") {
    const auth = await verifyAdminAccess({ req, body, supabaseAdmin, hashSalt });
    if (!auth.ok) {
      return jsonResponse({ ok: false, error: auth.error }, 401);
    }

    const email = String(body.email || "").trim().toLowerCase();
    const phoneDigits = digitsOnly(String(body.phone || ""));
    if (!email && phoneDigits.length < 9) {
      return jsonResponse(
        { ok: false, error: "차단 해제할 회원의 이메일 또는 휴대폰 번호가 필요합니다." },
        400
      );
    }

    const accounts = await loadUnifiedAccounts(supabaseAdmin);
    const acc = email
      ? accounts.find((a) => a.email === email)
      : accounts.find((a) => digitsOnly(a.phone) === phoneDigits);

    const targetEmail = acc?.email || email;
    const targetPhone = digitsOnly(acc?.phone || phoneDigits);

    const hashesToClear: string[] = [];
    if (targetEmail) {
      hashesToClear.push(await sha256Hex(targetEmail, hashSalt));
    }
    if (targetPhone.length >= 9) {
      hashesToClear.push(await sha256Hex(targetPhone, hashSalt));
    }

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    if (hashesToClear.length > 0) {
      await supabaseAdmin
        .from("account_recovery_logs")
        .delete()
        .in("identifier_hash", hashesToClear)
        .in("action", ["SEND_RESET_SMS_OTP", "VERIFY_RESET_SMS_OTP", "SEND_RESET_EMAIL", "VERIFY_RESET_OTP"])
        .gte("created_at", since24h);
    }

    if (targetEmail) {
      // 최근 쿨다운 걸린 미사용 OTP 정리
      await supabaseAdmin
        .from("account_recovery_tokens")
        .delete()
        .eq("email", targetEmail)
        .in("purpose", ["PASSWORD_RESET_SMS_OTP", "PASSWORD_RESET_OTP"]);
    }

    await logRecovery(supabaseAdmin, {
      action: "ADMIN_CLEAR_LIMITS",
      identifierHash: ipHash,
      targetEmailMasked: targetEmail ? maskEmail(targetEmail) : maskPhone(targetPhone),
      success: true,
      detail: `by=${auth.adminActor}`,
    });

    return jsonResponse({
      ok: true,
      message: "해당 회원의 SMS 발송 한도·오입력 차단 및 재발송 쿨다운이 즉시 해제되었습니다.",
    });
  }

  return jsonResponse({ ok: false, error: `Unknown action: ${action}` }, 400);
});
