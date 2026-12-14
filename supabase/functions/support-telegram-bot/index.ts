import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-telegram-bot-api-secret-token",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function formatKstShort(iso: string): string {
  try {
    return new Date(iso).toLocaleString("ko-KR", {
      timeZone: "Asia/Seoul",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return iso;
  }
}

async function sendTelegramMessage(
  botToken: string,
  chatId: string,
  text: string,
  replyToMessageId?: number
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
        }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      return { ok: true, messageId: data.result?.message_id };
    }
    return {
      ok: false,
      error: data?.description || `Telegram HTTP ${res.status}`,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || "Telegram network error" };
  }
}

async function resolveAdminChatIds(supabaseAdmin: any): Promise<string[]> {
  const fromEnv = (Deno.env.get("TELEGRAM_ADMIN_CHAT_IDS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const set = new Set<string>(fromEnv);

  try {
    const { data } = await supabaseAdmin
      .from("admin_alert_recipients")
      .select("telegram_chat_id")
      .eq("telegram_enabled", true)
      .not("telegram_chat_id", "is", null);

    if (Array.isArray(data)) {
      for (const row of data) {
        const cid = String(row.telegram_chat_id || "").trim();
        if (cid) set.add(cid);
      }
    }
  } catch {
    // ignore DB lookup error
  }

  return Array.from(set);
}

async function findInquiryByPrefixOrId(
  supabaseAdmin: any,
  idOrPrefix: string
): Promise<any | null> {
  const cleaned = idOrPrefix.trim().toLowerCase();
  if (!cleaned) return null;

  if (/^[0-9a-f-]{36}$/i.test(cleaned)) {
    const { data } = await supabaseAdmin
      .from("support_inquiries")
      .select("*")
      .eq("id", cleaned)
      .maybeSingle();
    return data || null;
  }

  const { data: list } = await supabaseAdmin
    .from("support_inquiries")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(100);

  if (!Array.isArray(list)) return null;
  return (
    list.find((row: any) =>
      String(row.id || "").toLowerCase().startsWith(cleaned)
    ) || null
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const botToken = (Deno.env.get("TELEGRAM_BOT_TOKEN") || "").trim();
  const webhookSecret = (Deno.env.get("TELEGRAM_WEBHOOK_SECRET") || "").trim();

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // GET: 상태 확인
  if (req.method === "GET") {
    const adminChatIds = await resolveAdminChatIds(supabaseAdmin);
    let webhookInfo: Record<string, unknown> | null = null;
    if (botToken) {
      try {
        const r = await fetch(
          `https://api.telegram.org/bot${botToken}/getWebhookInfo`
        );
        const d = await r.json().catch(() => null);
        if (d?.ok) {
          webhookInfo = {
            url: d.result?.url || "",
            pendingUpdateCount: d.result?.pending_update_count || 0,
            lastErrorMessage: d.result?.last_error_message || null,
          };
        }
      } catch {
        // ignore
      }
    }

    return jsonResponse({
      ok: true,
      telegramConfigured: Boolean(botToken && adminChatIds.length > 0),
      hasBotToken: Boolean(botToken),
      adminChatCount: adminChatIds.length,
      webhookUrl: `${supabaseUrl}/functions/v1/support-telegram-bot`,
      webhookInfo,
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  let body: Record<string, any>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ ok: false, error: "Invalid JSON" }, 400);
  }

  // =========================================================================
  // 1. 텔레그램 웹훅 자동 등록
  // =========================================================================
  if (body.action === "setup-webhook") {
    if (!botToken) {
      return jsonResponse(
        {
          ok: false,
          error:
            "Supabase Secrets에 TELEGRAM_BOT_TOKEN이 아직 등록되지 않았습니다.",
        },
        400
      );
    }

    const targetUrl = `${supabaseUrl}/functions/v1/support-telegram-bot`;
    const payload: Record<string, unknown> = {
      url: targetUrl,
      allowed_updates: ["message"],
    };
    if (webhookSecret) {
      payload.secret_token = webhookSecret;
    }

    const r = await fetch(
      `https://api.telegram.org/bot${botToken}/setWebhook`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data?.ok) {
      return jsonResponse(
        {
          ok: false,
          error: data?.description || `Telegram setWebhook 실패 (HTTP ${r.status})`,
        },
        502
      );
    }

    // 봇 명령어 메뉴도 자동 등록 (/list, /myid, /help)
    await fetch(`https://api.telegram.org/bot${botToken}/setMyCommands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commands: [
          { command: "list", description: "답변대기 1:1 문의 목록 보기" },
          { command: "myid", description: "내 텔레그램 채팅 ID 확인" },
          { command: "help", description: "1:1 고객 답변 방법 안내" },
        ],
      }),
    }).catch(() => null);

    const adminChatIds = await resolveAdminChatIds(supabaseAdmin);
    return jsonResponse({
      ok: true,
      webhookUrl: targetUrl,
      adminChatCount: adminChatIds.length,
      message: "텔레그램 양방향 웹훅 및 명령어 메뉴가 정상 연결되었습니다.",
    });
  }

  // =========================================================================
  // 2. 텔레그램 -> 웹 챗봇 (Telegram Webhook Update 수신)
  // =========================================================================
  if (typeof body.update_id === "number" && body.message) {
    if (webhookSecret) {
      const headerSecret = req.headers.get("x-telegram-bot-api-secret-token") || "";
      if (headerSecret !== webhookSecret) {
        return jsonResponse({ ok: false, error: "Forbidden" }, 403);
      }
    }

    if (!botToken) {
      return jsonResponse({ ok: true, ignored: "no_bot_token" });
    }

    const msg = body.message;
    const chatId = String(msg.chat?.id ?? "").trim();
    const text = String(msg.text || "").trim();
    const messageId = typeof msg.message_id === "number" ? msg.message_id : undefined;

    if (!chatId || !text) {
      return jsonResponse({ ok: true, ignored: "empty_text" });
    }

    // /start 또는 /myid
    if (text === "/start" || text === "/myid" || text.startsWith("/myid@")) {
      await sendTelegramMessage(
        botToken,
        chatId,
        [
          `🤖 셀프바이어 1:1 문의 양방향 봇입니다.`,
          ``,
          `• 현재 채팅 ID: ${chatId}`,
          `• 고객 답변 방법: 고객 문의 알림 메시지를 길게 눌러 [답장(Reply)]으로 보내세요.`,
          `• 명령어: /list (대기 문의 목록), /history <ID> (대화 보기), /close <ID> (상담 종료)`,
        ].join("\n"),
        messageId
      );
      return jsonResponse({ ok: true, handled: "myid" });
    }

    // 관리자 허용 Chat ID 검증
    const adminChatIds = await resolveAdminChatIds(supabaseAdmin);
    if (adminChatIds.length > 0 && !adminChatIds.includes(chatId)) {
      await sendTelegramMessage(
        botToken,
        chatId,
        `⛔ 등록된 관리자 채팅방이 아닙니다. (Chat ID: ${chatId})`,
        messageId
      );
      return jsonResponse({ ok: true, ignored: "unauthorized_chat" });
    }

    // /help 명령어
    if (text === "/help" || text.startsWith("/help@")) {
      await sendTelegramMessage(
        botToken,
        chatId,
        [
          `📘 셀프바이어 1:1 상담 텔레그램 사용법`,
          ``,
          `1. 고객 답변하기`,
          `   고객 문의 알림 메시지를 길게 눌러 [답장(Reply)]으로 내용을 보내면 해당 고객에게만 정확히 전달됩니다.`,
          `2. /list — 최근 답변대기 및 진행 중 문의 목록 조회`,
          `3. /history <앞8자리ID> — 특정 고객 최근 대화 8건 조회`,
          `4. /close <앞8자리ID> (또는 알림에 답장으로 /close) — 상담 종료 처리`,
        ].join("\n"),
        messageId
      );
      return jsonResponse({ ok: true, handled: "help" });
    }

    // /list 명령어: 최근 답변대기 & 최근 문의 목록
    if (text === "/list" || text.startsWith("/list@")) {
      const { data: openList } = await supabaseAdmin
        .from("support_inquiries")
        .select("*")
        .neq("status", "CLOSED")
        .order("updated_at", { ascending: false })
        .limit(10);

      if (!openList || openList.length === 0) {
        await sendTelegramMessage(
          botToken,
          chatId,
          "✅ 현재 답변대기 또는 진행 중인 1:1 문의가 없습니다.",
          messageId
        );
        return jsonResponse({ ok: true, handled: "list_empty" });
      }

      const lines = openList.map((inq: any, idx: number) => {
        const badge = inq.status === "OPEN" ? "🔴 대기" : "🟢 답변완료";
        const role = inq.user_role === "BUYER" ? "구매자" : "판매자";
        const shortId = String(inq.id).slice(0, 8);
        const preview = String(inq.last_message_preview || "").slice(0, 45);
        return `${idx + 1}. ${badge} [${role}] ${inq.user_name} (${inq.region})\n   "${preview}"\n   ID: ${shortId} · ${formatKstShort(inq.updated_at)}`;
      });

      await sendTelegramMessage(
        botToken,
        chatId,
        [
          `📋 진행 중인 1:1 문의 (${openList.length}건)`,
          ``,
          ...lines,
          ``,
          `💡 특정 고객 대화 보기: /history <ID앞8자리>`,
          `💡 상담 종료하기: /close <ID앞8자리>`,
        ].join("\n"),
        messageId
      );
      return jsonResponse({ ok: true, handled: "list" });
    }

    // /history <id> 명령어
    if (text.startsWith("/history")) {
      const arg = text.replace(/^\/history(@\S+)?\s*/i, "").trim();
      const repliedOrigin = String(msg.reply_to_message?.text || "");
      const replyMatch = repliedOrigin.match(/#inquiry:([0-9a-f-]{36})/i);
      const targetKey = arg || (replyMatch ? replyMatch[1] : "");

      if (!targetKey) {
        await sendTelegramMessage(
          botToken,
          chatId,
          "사용법: /history <문의ID 앞 8자리> 또는 고객 알림에 답장으로 /history 를 보내세요.",
          messageId
        );
        return jsonResponse({ ok: true, handled: "history_usage" });
      }

      const inquiry = await findInquiryByPrefixOrId(supabaseAdmin, targetKey);
      if (!inquiry) {
        await sendTelegramMessage(
          botToken,
          chatId,
          `⚠️ '${targetKey}'에 해당하는 문의를 찾을 수 없습니다.`,
          messageId
        );
        return jsonResponse({ ok: true, handled: "history_not_found" });
      }

      const { data: msgs } = await supabaseAdmin
        .from("support_messages")
        .select("*")
        .eq("inquiry_id", inquiry.id)
        .order("created_at", { ascending: false })
        .limit(8);

      const ordered = (msgs || []).reverse();
      const lines = ordered.map((m: any) => {
        const who = m.sender_type === "ADMIN" ? "👨‍💼 관리자" : `👤 ${m.sender_name}`;
        return `[${formatKstShort(m.created_at)}] ${who}: ${m.content}`;
      });

      await sendTelegramMessage(
        botToken,
        chatId,
        [
          `💬 [${inquiry.user_name}] 최근 대화 (${ordered.length}건)`,
          `• 이메일: ${inquiry.user_email} · 권역: ${inquiry.region}`,
          ``,
          ...(lines.length > 0 ? lines : ["(대화 내역 없음)"]),
          ``,
          `↩️ 이 메시지에 바로 '답장(Reply)'하시면 [${inquiry.user_name}]님에게 전달됩니다.`,
          `#inquiry:${inquiry.id}`,
        ].join("\n"),
        messageId
      );
      return jsonResponse({ ok: true, handled: "history" });
    }

    // /close <id> 또는 알림에 답장으로 /close
    if (text === "/close" || text.startsWith("/close ")) {
      const arg = text.replace(/^\/close(@\S+)?\s*/i, "").trim();
      const repliedOrigin = String(msg.reply_to_message?.text || "");
      const replyMatch = repliedOrigin.match(/#inquiry:([0-9a-f-]{36})/i);
      const targetKey = arg || (replyMatch ? replyMatch[1] : "");

      if (!targetKey) {
        await sendTelegramMessage(
          botToken,
          chatId,
          "사용법: 고객 알림 메시지에 답장으로 /close 를 보내거나, /close <문의ID 앞 8자리> 를 입력하세요.",
          messageId
        );
        return jsonResponse({ ok: true, handled: "close_usage" });
      }

      const inquiry = await findInquiryByPrefixOrId(supabaseAdmin, targetKey);
      if (!inquiry) {
        await sendTelegramMessage(
          botToken,
          chatId,
          `⚠️ '${targetKey}'에 해당하는 문의를 찾을 수 없습니다.`,
          messageId
        );
        return jsonResponse({ ok: true, handled: "close_not_found" });
      }

      await supabaseAdmin
        .from("support_inquiries")
        .update({ status: "CLOSED", updated_at: new Date().toISOString() })
        .eq("id", inquiry.id);

      await sendTelegramMessage(
        botToken,
        chatId,
        `🔒 [${inquiry.user_name}]님 상담이 종료(CLOSED) 처리되었습니다.`,
        messageId
      );
      return jsonResponse({ ok: true, handled: "closed", inquiryId: inquiry.id });
    }

    // 답장(Reply) 대상 메시지에서 #inquiry:<uuid> 추출
    const repliedOrigin = String(msg.reply_to_message?.text || "");
    const match = repliedOrigin.match(/#inquiry:([0-9a-f-]{36})/i);
    if (!match) {
      // 일반 메시지를 답장 없이 보냈을 때 오발송/누락 방지를 위해 명확히 안내
      await sendTelegramMessage(
        botToken,
        chatId,
        [
          `⚠️ 어떤 고객에게 보낼 답변인지 지정되지 않아 전송되지 않았습니다.`,
          ``,
          `• 답변할 고객의 문의 알림 메시지를 길게 눌러 [답장(Reply)]으로 보내주세요.`,
          `• 대기 중인 고객 목록을 보려면 /list 를 입력하세요.`,
        ].join("\n"),
        messageId
      );
      return jsonResponse({ ok: true, handled: "reply_target_missing" });
    }

    const inquiryId = match[1];
    const { data: inquiryRow } = await supabaseAdmin
      .from("support_inquiries")
      .select("id, user_name")
      .eq("id", inquiryId)
      .maybeSingle();

    if (!inquiryRow) {
      await sendTelegramMessage(
        botToken,
        chatId,
        "⚠️ 해당 문의 세션을 DB에서 찾을 수 없습니다.",
        messageId
      );
      return jsonResponse({ ok: true, handled: "inquiry_not_found" });
    }

    const adminName =
      [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") ||
      "셀프바이어 운영관리자";

    const { error: insErr } = await supabaseAdmin.from("support_messages").insert({
      inquiry_id: inquiryId,
      sender_type: "ADMIN",
      sender_name: adminName,
      content: text,
      channel: "TELEGRAM",
    });

    if (insErr) {
      await sendTelegramMessage(
        botToken,
        chatId,
        `❌ 답변 저장 중 오류가 발생했습니다: ${insErr.message}`,
        messageId
      );
      return jsonResponse({ ok: false, error: insErr.message }, 500);
    }

    await supabaseAdmin
      .from("support_inquiries")
      .update({
        status: "ANSWERED",
        updated_at: new Date().toISOString(),
      })
      .eq("id", inquiryId);

    await sendTelegramMessage(
      botToken,
      chatId,
      `✅ [${inquiryRow.user_name}]님 채팅창에 답변이 즉시 전달되었습니다.`,
      messageId
    );

    return jsonResponse({ ok: true, handled: "reply_synced", inquiryId });
  }

  // =========================================================================
  // 3. 웹 챗봇 -> 텔레그램 관리자 알림 발송
  // =========================================================================
  const inquiryId = String(body.inquiryId || "").trim();
  const messageText = String(body.message || "").trim();

  if (!inquiryId || !messageText) {
    return jsonResponse(
      { ok: false, error: "inquiryId와 message가 필요합니다." },
      400
    );
  }

  const { data: inquiryRow } = await supabaseAdmin
    .from("support_inquiries")
    .select("id, user_role, region, user_name, user_email")
    .eq("id", inquiryId)
    .maybeSingle();

  if (!inquiryRow) {
    return jsonResponse(
      { ok: false, error: "유효한 1:1 문의 세션을 찾을 수 없습니다." },
      404
    );
  }

  if (!botToken) {
    return jsonResponse({
      ok: false,
      telegram: {
        ok: false,
        error:
          "Supabase Secrets에 TELEGRAM_BOT_TOKEN이 아직 설정되지 않았습니다.",
      },
    });
  }

  const adminChatIds = await resolveAdminChatIds(supabaseAdmin);
  if (adminChatIds.length === 0) {
    return jsonResponse({
      ok: false,
      telegram: {
        ok: false,
        error:
          "Supabase Secrets에 TELEGRAM_ADMIN_CHAT_IDS가 아직 설정되지 않았습니다.",
      },
    });
  }

  const roleLabel =
    inquiryRow.user_role === "BUYER" ? "🟠 구매자(식당)" : "🟣 판매자(유통사)";
  const shortId = String(inquiryRow.id).slice(0, 8);

  const alertText = [
    `📩 [1:1 문의] ${inquiryRow.user_name} (${shortId})`,
    `• 구분: ${roleLabel}`,
    `• 권역: ${inquiryRow.region}`,
    `• 계정: ${inquiryRow.user_email}`,
    `━━━━━━━━━━━━━━━━━━`,
    messageText,
    `━━━━━━━━━━━━━━━━━━`,
    `↩️ 이 메시지에 '답장(Reply)'하면 [${inquiryRow.user_name}]님에게만 전달됩니다.`,
    `#inquiry:${inquiryRow.id}`,
  ].join("\n");

  const errors: string[] = [];
  let sentCount = 0;
  let firstMsgId: number | undefined;

  for (const chatId of adminChatIds) {
    const res = await sendTelegramMessage(botToken, chatId, alertText);
    if (res.ok) {
      sentCount += 1;
      if (!firstMsgId && res.messageId) firstMsgId = res.messageId;
    } else {
      errors.push(`chat ${chatId}: ${res.error}`);
    }
  }

  if (firstMsgId) {
    await supabaseAdmin
      .from("support_inquiries")
      .update({ telegram_message_id: firstMsgId })
      .eq("id", inquiryRow.id);
  }

  if (sentCount === 0) {
    return jsonResponse({
      ok: false,
      telegram: { ok: false, error: errors.join("; ") },
    });
  }

  return jsonResponse({
    ok: true,
    telegram: {
      ok: true,
      sentCount,
      partialErrors: errors.length ? errors : undefined,
    },
  });
});
