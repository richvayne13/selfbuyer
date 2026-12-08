import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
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

async function sha256Hex(raw: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${raw}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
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
        m.company_name ||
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
  // 1. 아이디 찾기 (FIND_ID)
  // =========================================================================
  if (action === "find-id") {
    const roleFilter = String(body.role || "ALL").toUpperCase();
    const companyOrRep = String(body.companyNameOrRep || "").trim();
    const businessNumber = digitsOnly(String(body.businessNumber || ""));
    const phone = digitsOnly(String(body.phone || ""));

    if (normalizeText(companyOrRep).length < 2) {
      return jsonResponse(
        { ok: false, error: "상호명 또는 대표자명을 2자 이상 입력해 주세요." },
        400
      );
    }
    if (businessNumber.length < 8 && phone.length < 9) {
      return jsonResponse(
        {
          ok: false,
          error: "본인 확인을 위해 사업자등록번호 또는 연락처 중 하나 이상을 입력해 주세요.",
        },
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
    const normInputName = normalizeText(companyOrRep);

    const matched = accounts.filter((acc) => {
      if (roleFilter !== "ALL" && acc.role !== roleFilter) return false;

      const nameMatch =
        normalizeText(acc.companyName) === normInputName ||
        (acc.representative &&
          normalizeText(acc.representative) === normInputName);
      if (!nameMatch) return false;

      if (businessNumber.length >= 8) {
        const accBiz = digitsOnly(acc.businessNumber);
        if (!accBiz || accBiz !== businessNumber) return false;
      }
      if (phone.length >= 9) {
        const accPhone = digitsOnly(acc.phone);
        if (!accPhone || accPhone !== phone) return false;
      }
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
        message: "입력하신 정보와 일치하는 가입 계정을 찾을 수 없습니다.",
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

      results.push({
        maskedEmail: maskEmail(acc.email),
        role: acc.role,
        companyName: acc.companyName,
        createdAt: acc.createdAt,
        hasPhoneOnFile: digitsOnly(acc.phone).length >= 9,
        bridgeToken,
      });
    }

    return jsonResponse({
      ok: true,
      matches: results,
    });
  }

  // =========================================================================
  // 2. 비밀번호 재설정 요청 (이메일 인증코드/링크 발송 또는 대체 본인확인 안내)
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
          companyName: acc.companyName,
          hasPhoneOnFile,
        });
      }

      // Supabase 내장 SMTP 제한(team-member-only 또는 rate-limit) 시 투명하게 사업자 본인확인 경로 안내
      await logRecovery(supabaseAdmin, {
        action: "SEND_RESET_EMAIL",
        identifierHash: emailHash,
        targetEmailMasked: maskEmail(acc.email),
        success: false,
        detail: `supabase_smtp_error:${resetErr.message}`,
      });

      return jsonResponse({
        ok: true,
        mode: "FALLBACK_VERIFICATION_REQUIRED",
        smtpLimited: true,
        maskedEmail: maskEmail(acc.email),
        companyName: acc.companyName,
        hasPhoneOnFile,
        reason: resetErr.message,
      });
    }

    // members_registry 시드 계정이 아직 auth.users에 없는 경우 사업자 본인확인 경로로 안내
    await logRecovery(supabaseAdmin, {
      action: "SEND_RESET_EMAIL",
      identifierHash: emailHash,
      targetEmailMasked: maskEmail(acc.email),
      success: true,
      detail: "legacy_registry_requires_biz_verification",
    });

    return jsonResponse({
      ok: true,
      mode: "FALLBACK_VERIFICATION_REQUIRED",
      smtpLimited: false,
      maskedEmail: maskEmail(acc.email),
      companyName: acc.companyName,
      hasPhoneOnFile,
    });
  }

  // =========================================================================
  // 3. 이메일 6자리 OTP 검증 (VERIFY_RESET_OTP)
  // =========================================================================
  if (action === "verify-reset-otp") {
    let targetEmail = String(body.email || "").trim().toLowerCase();
    const bridgeToken = String(body.bridgeToken || "").trim();
    const code = digitsOnly(String(body.code || ""));

    if (!targetEmail && bridgeToken) {
      targetEmail = (await resolveBridgeEmail(supabaseAdmin, bridgeToken, hashSalt)) || "";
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
  // 4. 휴대폰·사업자 등록 정보 본인확인 (VERIFY_BIZ_RESET)
  // =========================================================================
  if (action === "verify-business-for-reset") {
    let targetEmail = String(body.email || "").trim().toLowerCase();
    const bridgeToken = String(body.bridgeToken || "").trim();
    const companyName = String(body.companyName || "").trim();
    const businessNumber = digitsOnly(String(body.businessNumber || ""));
    const phone = digitsOnly(String(body.phone || ""));

    if (!targetEmail && bridgeToken) {
      targetEmail = (await resolveBridgeEmail(supabaseAdmin, bridgeToken, hashSalt)) || "";
    }

    if (!companyName || businessNumber.length < 8) {
      return jsonResponse(
        {
          ok: false,
          error: "상호명과 사업자등록번호를 모두 정확히 입력해 주세요.",
        },
        400
      );
    }

    // 이메일 없이 조회할 때는 등록된 휴대폰 번호(9자리 이상) 필수
    if (!targetEmail && phone.length < 9) {
      return jsonResponse(
        {
          ok: false,
          error: "이메일을 입력하지 않는 경우 등록된 휴대폰 번호를 반드시 입력해 주세요.",
        },
        400
      );
    }

    const rateKey = targetEmail || `${phone}:${businessNumber}`;
    const emailHash = await sha256Hex(rateKey, hashSalt);
    if (
      (await isRateLimited(supabaseAdmin, emailHash, "VERIFY_BIZ_RESET", 15, 5, true)) ||
      (await isRateLimited(supabaseAdmin, ipHash, "VERIFY_BIZ_RESET", 15, 10, true))
    ) {
      return jsonResponse(
        {
          ok: false,
          error: "본인확인 실패 횟수를 초과했습니다. 15분 후 다시 시도해 주세요.",
        },
        429
      );
    }

    const accounts = await loadUnifiedAccounts(supabaseAdmin);

    let acc: UnifiedAccount | undefined;
    if (targetEmail) {
      acc = accounts.find((a) => a.email === targetEmail);
      if (!acc) {
        await logRecovery(supabaseAdmin, {
          action: "VERIFY_BIZ_RESET",
          identifierHash: emailHash,
          targetEmailMasked: maskEmail(targetEmail),
          success: false,
          detail: "account_not_found",
        });
        return jsonResponse(
          { ok: false, error: "일치하는 회원 정보를 찾을 수 없습니다." },
          404
        );
      }

      const nameMatches =
        normalizeText(acc.companyName) === normalizeText(companyName) ||
        (acc.representative &&
          normalizeText(acc.representative) === normalizeText(companyName));
      const bizMatches =
        digitsOnly(acc.businessNumber).length >= 8 &&
        digitsOnly(acc.businessNumber) === businessNumber;
      const accPhoneDigits = digitsOnly(acc.phone);
      const phoneRequired = accPhoneDigits.length >= 9;
      const phoneMatches = !phoneRequired || accPhoneDigits === phone;

      if (!nameMatches || !bizMatches || !phoneMatches) {
        await logRecovery(supabaseAdmin, {
          action: "VERIFY_BIZ_RESET",
          identifierHash: emailHash,
          targetEmailMasked: maskEmail(targetEmail),
          success: false,
          detail: `mismatch(name=${nameMatches},biz=${bizMatches},phone=${phoneMatches})`,
        });
        return jsonResponse(
          {
            ok: false,
            error: phoneRequired
              ? "가입 시 등록한 상호명, 사업자등록번호, 휴대폰 번호 정보가 일치하지 않습니다."
              : "가입 시 등록한 상호명 또는 사업자등록번호가 일치하지 않습니다.",
          },
          403
        );
      }
    } else {
      // 이메일 없이 휴대폰 번호 + 상호명 + 사업자등록번호 3중 일치로 계정 특정
      const candidates = accounts.filter((a) => {
        const nameOk =
          normalizeText(a.companyName) === normalizeText(companyName) ||
          (a.representative &&
            normalizeText(a.representative) === normalizeText(companyName));
        const bizOk =
          digitsOnly(a.businessNumber).length >= 8 &&
          digitsOnly(a.businessNumber) === businessNumber;
        const phoneOk =
          digitsOnly(a.phone).length >= 9 && digitsOnly(a.phone) === phone;
        return nameOk && bizOk && phoneOk;
      });

      if (candidates.length === 0) {
        await logRecovery(supabaseAdmin, {
          action: "VERIFY_BIZ_RESET",
          identifierHash: emailHash,
          success: false,
          detail: "phone_3factor_no_match",
        });
        return jsonResponse(
          {
            ok: false,
            error:
              "입력하신 휴대폰 번호, 상호명, 사업자등록번호와 일치하는 계정을 찾을 수 없습니다.",
          },
          403
        );
      }

      if (candidates.length > 1) {
        return jsonResponse(
          {
            ok: false,
            error:
              "동일 정보로 가입된 계정이 여러 개입니다. 아이디 찾기로 이메일을 먼저 확인한 뒤 진행해 주세요.",
          },
          409
        );
      }

      acc = candidates[0];
    }

    const verifiedToken = generateSecureToken();
    const verifiedHash = await sha256Hex(verifiedToken, hashSalt);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    await supabaseAdmin.from("account_recovery_tokens").insert({
      user_id: acc.userId || null,
      email: acc.email,
      purpose: "PASSWORD_RESET_VERIFIED",
      token_hash: verifiedHash,
      expires_at: expiresAt,
    });

    await logRecovery(supabaseAdmin, {
      action: "VERIFY_BIZ_RESET",
      identifierHash: emailHash,
      targetEmailMasked: maskEmail(acc.email),
      success: true,
    });

    return jsonResponse({
      ok: true,
      verifiedToken,
      maskedEmail: maskEmail(acc.email),
      companyName: acc.companyName,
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

  return jsonResponse({ ok: false, error: `Unknown action: ${action}` }, 400);
});
