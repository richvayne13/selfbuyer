import fs from "node:fs";
import path from "node:path";

const PROJECT_ROOT = process.cwd();

function loadEnvWithLocalFallback() {
  const merged = {};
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
  // GitHub Actions 환경변수(process.env)가 로컬 파일보다 우선
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined && v !== "") merged[k] = v;
  }
  return merged;
}

async function fetchSupabaseSummary(env) {
  const url = (env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();

  if (!url || !key || key.includes("dummy")) {
    return {
      connected: false,
      reason: "Supabase 키 미설정 (기본 현황 요약 사용)",
      latestRfq: null,
      latestBid: null,
    };
  }

  try {
    const headers = {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: "application/json",
    };

    const [rfqRes, bidRes] = await Promise.all([
      fetch(
        `${url}/rest/v1/rfqs?select=id,title,region,created_at,profiles(company_name)&order=created_at.desc&limit=1`,
        { headers }
      ),
      fetch(
        `${url}/rest/v1/bids?select=id,rfq_id,moq_amount,created_at,profiles(company_name)&order=created_at.desc&limit=1`,
        { headers }
      ),
    ]);

    const rfqs = rfqRes.ok ? await rfqRes.json() : [];
    const bids = bidRes.ok ? await bidRes.json() : [];

    return {
      connected: true,
      latestRfq: Array.isArray(rfqs) && rfqs.length > 0 ? rfqs[0] : null,
      latestBid: Array.isArray(bids) && bids.length > 0 ? bids[0] : null,
    };
  } catch (err) {
    return {
      connected: false,
      reason: `Supabase 조회 오류: ${err?.message || String(err)}`,
      latestRfq: null,
      latestBid: null,
    };
  }
}

async function getKakaoAccessToken(env) {
  const restApiKey = (
    env.KAKAO_REST_API_KEY ||
    env.kakao_rest_api_key ||
    env.kakao_resat_api_key ||
    ""
  ).trim();
  const clientSecret = (
    env.KAKAO_CLIENT_SECRET ||
    env.kakao_client_secret ||
    ""
  ).trim();
  const refreshToken = (
    env.KAKAO_REFRESH_TOKEN ||
    env.kakao_refresh_token ||
    ""
  ).trim();

  if (!restApiKey) {
    throw new Error(
      "KAKAO_REST_API_KEY가 비어 있습니다. GitHub Repository Secrets 또는 .env.local에 설정해 주세요."
    );
  }
  if (!refreshToken) {
    throw new Error(
      "KAKAO_REFRESH_TOKEN이 비어 있습니다. GitHub Repository Secrets 또는 .env.local에 설정해 주세요."
    );
  }

  const params = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: restApiKey,
    refresh_token: refreshToken,
  });
  if (clientSecret) params.set("client_secret", clientSecret);

  const res = await fetch("https://kauth.kakao.com/oauth/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
    },
    body: params.toString(),
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok || !data.access_token) {
    throw new Error(
      `카카오 액세스 토큰 갱신 실패 (HTTP ${res.status}): ${JSON.stringify(data)}`
    );
  }
  return data.access_token;
}

async function sendKakaoMemo(accessToken, { text, buttonTitle, targetUrl }) {
  const templateObject = {
    object_type: "text",
    text: text.slice(0, 200),
    link: {
      web_url: targetUrl,
      mobile_web_url: targetUrl,
    },
    button_title: buttonTitle,
  };

  const form = new URLSearchParams({
    template_object: JSON.stringify(templateObject),
  });

  const res = await fetch(
    "https://kapi.kakao.com/v2/api/talk/memo/default/send",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      },
      body: form.toString(),
    }
  );
  const data = await res.json().catch(() => ({}));

  if (!res.ok || data.result_code !== 0) {
    throw new Error(
      `카카오톡 '나에게 보내기' 실패 (HTTP ${res.status}): ${JSON.stringify(data)}`
    );
  }
  return data;
}

async function main() {
  const env = loadEnvWithLocalFallback();
  const siteUrl = (
    env.KAKAO_SITE_URL || "https://richvayne13.github.io/selfbuyer"
  ).replace(/\/+$/, "");
  const notifyMode = (env.NOTIFY_MODE || "all").toLowerCase();

  console.log(`[Daily Kakao Bot] Start (mode=${notifyMode}, site=${siteUrl})`);

  const dbSummary = await fetchSupabaseSummary(env);
  console.log(
    `[Daily Kakao Bot] Supabase status: connected=${dbSummary.connected}${
      dbSummary.reason ? ` (${dbSummary.reason})` : ""
    }`
  );

  const accessToken = await getKakaoAccessToken(env);
  console.log("[Daily Kakao Bot] Kakao access token refreshed successfully.");

  const results = [];

  if (notifyMode === "all" || notifyMode === "buyer") {
    const bidRfqId = dbSummary.latestBid?.rfq_id || "demo";
    const supplierName =
      dbSummary.latestBid?.profiles?.company_name || "벨엘미트(마장동)";
    const buyerName =
      dbSummary.latestRfq?.profiles?.company_name || "살롱순라 익선점";
    const location = dbSummary.latestRfq?.region || "서울특별시 종로구";
    const moq = dbSummary.latestBid?.moq_amount
      ? `MOQ ${Number(dbSummary.latestBid.moq_amount).toLocaleString()}원`
      : "월 예상 4,250,000원 (MOQ 150,000원)";

    const msg = {
      text: [
        "[셀프바이어 · 구매자 알림]",
        "판매자의 새 입찰 견적이 도착했습니다!",
        `• 가게: ${supplierName} → ${buyerName}`,
        `• 위치: ${location}`,
        `• 가격: ${moq}`,
      ].join("\n"),
      buttonTitle: "구매하러가기",
      targetUrl: `${siteUrl}/rfq/${bidRfqId}/compare/`,
    };

    const res = await sendKakaoMemo(accessToken, msg);
    console.log("[Daily Kakao Bot] BUYER alert sent:", JSON.stringify(res));
    results.push({ role: "BUYER", ...res });
  }

  if (notifyMode === "all" || notifyMode === "seller") {
    const rfqId = dbSummary.latestRfq?.id || "demo";
    const storeName =
      dbSummary.latestRfq?.profiles?.company_name || "살롱순라 익선점";
    const location = dbSummary.latestRfq?.region || "서울특별시 종로구";
    const priceText = "월 식자재 800만원 (견적 요청 진행중)";

    const msg = {
      text: [
        "[셀프바이어 · 판매자 알림]",
        "새 구매요청서(PR)가 등록되었습니다!",
        `• 가게: ${storeName}`,
        `• 위치: ${location}`,
        `• 가격: ${priceText}`,
      ].join("\n"),
      buttonTitle: "판매하러가기",
      targetUrl: `${siteUrl}/supplier/rfqs/${rfqId}/bid/`,
    };

    const res = await sendKakaoMemo(accessToken, msg);
    console.log("[Daily Kakao Bot] SELLER alert sent:", JSON.stringify(res));
    results.push({ role: "SELLER", ...res });
  }

  console.log(
    `[Daily Kakao Bot] Completed cleanly (${results.length} message(s) sent).`
  );
}

main().catch((err) => {
  console.error("[Daily Kakao Bot] FAILED:", err?.message || err);
  process.exit(1);
});
