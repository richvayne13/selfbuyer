import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.SUPPORT_ALERT_PORT || 4101);
const PROJECT_ROOT = process.cwd();

function loadProjectEnv() {
  const merged = { ...process.env };
  for (const filename of [".env", ".env.local"]) {
    const filePath = path.join(PROJECT_ROOT, filename);
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key) merged[key] = val;
    }
  }
  return merged;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Private-Network": "true",
  });
  res.end(JSON.stringify(payload));
}

async function sendTelegramToAdmins(env, payload) {
  const botToken = (env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatIds = (env.TELEGRAM_ADMIN_CHAT_IDS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!botToken || chatIds.length === 0) {
    return {
      ok: false,
      error:
        ".env.local에 TELEGRAM_BOT_TOKEN 또는 TELEGRAM_ADMIN_CHAT_IDS가 아직 설정되지 않았습니다.",
    };
  }

  const roleLabel = payload.userRole === "BUYER" ? "구매자(식당)" : "판매자(유통사)";
  const text = [
    `📩 [셀프바이어 1:1 문의 도착]`,
    `• 구분: ${roleLabel}`,
    `• 권역: ${payload.region}`,
    `• 회원: ${payload.userName} (${payload.userEmail})`,
    `• 내용: ${payload.message}`,
    ``,
    `↩️ 이 메시지에 '답장(Reply)'하시면 사용자 챗봇 화면에 답변이 바로 표시됩니다.`,
    `#inquiry:${payload.inquiryId}`,
  ].join("\n");

  const errors = [];
  let sentCount = 0;

  for (const chatId of chatIds) {
    try {
      const r = await fetch(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: chatId, text }),
        }
      );
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) {
        sentCount += 1;
      } else {
        errors.push(`chat ${chatId}: ${d.description || r.status}`);
      }
    } catch (err) {
      errors.push(`chat ${chatId}: ${err?.message || String(err)}`);
    }
  }

  if (sentCount === 0) {
    return { ok: false, error: errors.join("; ") };
  }
  return { ok: true, sentCount, partialErrors: errors.length ? errors : undefined };
}

async function sendEmailToAdmins(env, payload) {
  const resendKey = (env.RESEND_API_KEY || "").trim();
  const fromEmail = (env.ALERT_EMAIL_FROM || "onboarding@resend.dev").trim();
  const recipients = (
    env.ADMIN_ALERT_EMAILS || "qkrtpgus1214@naver.com,richman13@naver.com"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (!resendKey) {
    return {
      ok: false,
      recipients,
      error: `.env.local에 RESEND_API_KEY가 아직 설정되지 않았습니다. (수신자: ${recipients.join(", ")})`,
    };
  }

  const roleLabel = payload.userRole === "BUYER" ? "구매자(식당)" : "판매자(유통사)";
  const subject = `[셀프바이어 1:1 문의] ${roleLabel} · ${payload.region} · ${payload.userName}`;
  const html = `
    <div style="font-family:sans-serif;line-height:1.6;color:#111">
      <h2>셀프바이어 1:1 플로팅 챗봇 문의가 도착했습니다</h2>
      <ul>
        <li><strong>구분:</strong> ${roleLabel}</li>
        <li><strong>거래 권역:</strong> ${payload.region}</li>
        <li><strong>회원:</strong> ${payload.userName} (${payload.userEmail})</li>
      </ul>
      <div style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
        ${String(payload.message || "").replace(/\n/g, "<br/>")}
      </div>
      <p style="margin-top:16px;">
        <a href="https://richvayne13.github.io/selfbuyer/admin/inquiries/" style="display:inline-block;padding:10px 16px;background:#2563eb;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;">
          관리자 콘솔에서 답변하기
        </a>
      </p>
    </div>
  `;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: recipients,
        subject,
        html,
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      return {
        ok: false,
        recipients,
        error: d.message || `Resend HTTP ${r.status}`,
      };
    }
    return { ok: true, recipients, id: d.id };
  } catch (err) {
    return { ok: false, recipients, error: err?.message || String(err) };
  }
}

// 텔레그램 양방향 답장 수신 폴러: 관리자가 문의 메시지에 Reply하면 Supabase support_messages에 자동 저장
let telegramOffset = 0;
async function pollTelegramReplies() {
  const env = loadProjectEnv();
  const botToken = (env.TELEGRAM_BOT_TOKEN || "").trim();
  const supabaseUrl = (env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const serviceKey = (
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();

  if (!botToken || !supabaseUrl || !serviceKey) return;

  try {
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/getUpdates?offset=${telegramOffset}&timeout=1`
    );
    const data = await res.json().catch(() => null);
    if (!data?.ok || !Array.isArray(data.result)) return;

    for (const update of data.result) {
      telegramOffset = Math.max(telegramOffset, (update.update_id || 0) + 1);
      const msg = update.message;
      const replyText = msg?.text?.trim();
      const repliedOrigin = msg?.reply_to_message?.text || "";
      const match = repliedOrigin.match(/#inquiry:([0-9a-f-]{36})/i);
      if (!replyText || !match) continue;

      const inquiryId = match[1];
      const adminName =
        [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") ||
        "셀프바이어 운영관리자";

      await fetch(`${supabaseUrl}/rest/v1/support_messages`, {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          inquiry_id: inquiryId,
          sender_type: "ADMIN",
          sender_name: adminName,
          content: replyText,
          channel: "TELEGRAM",
        }),
      });

      await fetch(`${supabaseUrl}/rest/v1/support_inquiries?id=eq.${inquiryId}`, {
        method: "PATCH",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          status: "ANSWERED",
          updated_at: new Date().toISOString(),
        }),
      });

      console.log(`[Support Alert] Telegram reply synced to inquiry ${inquiryId}`);
    }
  } catch {
    // ignore transient poll errors
  }
}

setInterval(() => {
  void pollTelegramReplies();
}, 4000);

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  const reqUrl = new URL(req.url || "/", `http://localhost:${PORT}`);
  const env = loadProjectEnv();

  if (req.method === "GET" && reqUrl.pathname === "/api/support/health") {
    sendJson(res, 200, {
      ok: true,
      adminEmails: (env.ADMIN_ALERT_EMAILS || "").split(",").filter(Boolean),
      hasTelegramBot: Boolean((env.TELEGRAM_BOT_TOKEN || "").trim()),
      hasResendKey: Boolean((env.RESEND_API_KEY || "").trim()),
    });
    return;
  }

  if (req.method === "POST" && reqUrl.pathname === "/api/support/alert") {
    let rawBody = "";
    for await (const chunk of req) rawBody += chunk;

    let body;
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      sendJson(res, 400, { ok: false, error: "Invalid JSON body" });
      return;
    }

    const [telegram, email] = await Promise.all([
      sendTelegramToAdmins(env, body),
      sendEmailToAdmins(env, body),
    ]);

    sendJson(res, 200, {
      ok: Boolean(telegram.ok || email.ok),
      telegram,
      email,
    });
    return;
  }

  sendJson(res, 404, { ok: false, error: "Not found" });
});

server.listen(PORT, () => {
  const env = loadProjectEnv();
  console.log(
    `[Support Alert Server] Listening on http://localhost:${PORT}/api/support/alert`
  );
  console.log(
    `[Support Alert Server] Admin Emails: ${env.ADMIN_ALERT_EMAILS || "NONE"} | Telegram: ${
      env.TELEGRAM_BOT_TOKEN ? "OK" : "NOT_SET"
    } | Resend Email: ${env.RESEND_API_KEY ? "OK" : "NOT_SET"}`
  );
});
