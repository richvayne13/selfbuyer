import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = Number(process.env.KAKAO_NOTIFY_PORT || 4100);
const PROJECT_ROOT = process.cwd();

/**
 * 프로젝트 루트의 .env / .env.local 파일을 매 요청마다 읽어 최신 ENV 값을 반환합니다.
 * (.env.local 이 .env 보다 우선순위가 높으며, 코드에는 키를 하드코딩하지 않습니다.)
 */
function loadProjectEnv() {
  const merged = { ...process.env };
  const files = [".env", ".env.local"];

  for (const filename of files) {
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
      if (key) {
        merged[key] = val;
      }
    }
  }
  return merged;
}

function getKakaoCredentials(env) {
  const restApiKey =
    env.KAKAO_REST_API_KEY ||
    env.kakao_rest_api_key ||
    env.kakao_resat_api_key ||
    "";
  const clientSecret =
    env.KAKAO_CLIENT_SECRET || env.kakao_client_secret || "";
  const refreshToken =
    env.KAKAO_REFRESH_TOKEN || env.kakao_refresh_token || "";
  const directAccessToken =
    env.KAKAO_ACCESS_TOKEN || env.kakao_access_token || "";
  const siteUrl =
    env.KAKAO_SITE_URL ||
    env.NEXT_PUBLIC_SITE_URL ||
    "https://richvayne13.github.io/selfbuyer";

  return {
    restApiKey: restApiKey.trim(),
    clientSecret: clientSecret.trim(),
    refreshToken: refreshToken.trim(),
    directAccessToken: directAccessToken.trim(),
    siteUrl: siteUrl.replace(/\/+$/, ""),
  };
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

function buildKakaoTemplate(body, siteUrl) {
  const eventType = body.eventType; // "SELLER_BID_SUBMITTED" | "BUYER_PR_CREATED"
  const storeName = String(body.storeName || "매장명 미입력").trim();
  const location = String(body.location || "위치 미입력").trim();
  const priceText = String(body.priceText || "가격 미입력").trim();
  const relativePath = String(body.linkPath || "").trim();

  const normalizedPath = relativePath.startsWith("/")
    ? relativePath
    : `/${relativePath}`;
  const fullUrl = `${siteUrl}${normalizedPath}`;

  if (eventType === "SELLER_BID_SUBMITTED") {
    // 판매자가 입찰 → 구매자에게 알림 ('구매하러가기')
    const rawText = [
      "[셀프바이어 · 구매자 알림]",
      "판매자의 새 입찰 견적이 도착했습니다!",
      `• 가게: ${storeName}`,
      `• 위치: ${location}`,
      `• 가격: ${priceText}`,
    ].join("\n");

    return {
      recipientRole: "BUYER",
      buttonTitle: "구매하러가기",
      targetUrl: fullUrl,
      text: rawText.slice(0, 200),
    };
  }

  if (eventType === "BUYER_PR_CREATED") {
    // 구매자가 구매요청서 등록 → 판매자에게 알림 ('판매하러가기')
    const rawText = [
      "[셀프바이어 · 판매자 알림]",
      "새 구매요청서(PR)가 등록되었습니다!",
      `• 가게: ${storeName}`,
      `• 위치: ${location}`,
      `• 가격: ${priceText}`,
    ].join("\n");

    return {
      recipientRole: "SELLER",
      buttonTitle: "판매하러가기",
      targetUrl: fullUrl,
      text: rawText.slice(0, 200),
    };
  }

  return null;
}

async function resolveAccessToken(creds) {
  if (creds.refreshToken) {
    if (!creds.restApiKey) {
      return {
        ok: false,
        stage: "ENV_CHECK",
        status: 400,
        error:
          "프로젝트 ENV(.env 또는 .env.local)에 KAKAO_REST_API_KEY가 설정되어 있지 않습니다.",
      };
    }

    const params = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: creds.restApiKey,
      refresh_token: creds.refreshToken,
    });
    if (creds.clientSecret) {
      params.set("client_secret", creds.clientSecret);
    }

    let tokenRes;
    let tokenData;
    try {
      tokenRes = await fetch("https://kauth.kakao.com/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
        },
        body: params.toString(),
      });
      tokenData = await tokenRes.json().catch(() => ({}));
    } catch (err) {
      return {
        ok: false,
        stage: "TOKEN_REFRESH_NETWORK",
        status: 502,
        error: `카카오 토큰 서버(kauth.kakao.com) 연결 실패: ${err?.message || String(err)}`,
      };
    }

    if (!tokenRes.ok || !tokenData.access_token) {
      return {
        ok: false,
        stage: "TOKEN_REFRESH",
        status: tokenRes.status || 401,
        error: `카카오 액세스 토큰 갱신 실패 (${tokenData.error || tokenRes.status}): ${
          tokenData.error_description || JSON.stringify(tokenData)
        }`,
        kakaoError: tokenData,
      };
    }

    return {
      ok: true,
      accessToken: tokenData.access_token,
      rotatedRefreshToken: tokenData.refresh_token || null,
    };
  }

  if (creds.directAccessToken) {
    return {
      ok: true,
      accessToken: creds.directAccessToken,
      rotatedRefreshToken: null,
    };
  }

  return {
    ok: false,
    stage: "ENV_CHECK",
    status: 400,
    error:
      "프로젝트 ENV(.env 또는 .env.local)에 KAKAO_REFRESH_TOKEN이 없습니다. 카카오 인가 코드로 리프레시 토큰을 발급받아 KAKAO_REFRESH_TOKEN 항목에 저장해 주세요.",
  };
}

async function sendKakaoMemoToMe(accessToken, template) {
  const templateObject = {
    object_type: "text",
    text: template.text,
    link: {
      web_url: template.targetUrl,
      mobile_web_url: template.targetUrl,
    },
    button_title: template.buttonTitle,
  };

  const form = new URLSearchParams({
    template_object: JSON.stringify(templateObject),
  });

  let memoRes;
  let memoData;
  try {
    memoRes = await fetch(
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
    memoData = await memoRes.json().catch(() => ({}));
  } catch (err) {
    return {
      ok: false,
      stage: "MEMO_SEND_NETWORK",
      status: 502,
      error: `카카오톡 전송 서버(kapi.kakao.com) 연결 실패: ${err?.message || String(err)}`,
    };
  }

  if (!memoRes.ok || memoData.result_code !== 0) {
    return {
      ok: false,
      stage: "MEMO_SEND",
      status: memoRes.status || 400,
      error: `카카오톡 '나에게 보내기' API 전송 실패 (HTTP ${memoRes.status}, code: ${
        memoData.code ?? "unknown"
      }): ${memoData.msg || JSON.stringify(memoData)}`,
      kakaoError: memoData,
    };
  }

  return {
    ok: true,
    resultCode: memoData.result_code,
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    sendJson(res, 204, {});
    return;
  }

  const reqUrl = new URL(req.url || "/", `http://localhost:${PORT}`);

  if (req.method === "GET" && reqUrl.pathname === "/api/kakao/health") {
    const creds = getKakaoCredentials(loadProjectEnv());
    sendJson(res, 200, {
      ok: true,
      hasRestApiKey: Boolean(creds.restApiKey),
      hasClientSecret: Boolean(creds.clientSecret),
      hasRefreshToken: Boolean(creds.refreshToken),
      hasAccessToken: Boolean(creds.directAccessToken),
      siteUrl: creds.siteUrl,
    });
    return;
  }

  if (req.method === "POST" && reqUrl.pathname === "/api/kakao/notify") {
    let rawBody = "";
    for await (const chunk of req) {
      rawBody += chunk;
    }

    let body;
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      sendJson(res, 400, {
        ok: false,
        stage: "REQUEST_PARSE",
        error: "요청 JSON 본문을 파싱할 수 없습니다.",
      });
      return;
    }

    const env = loadProjectEnv();
    const creds = getKakaoCredentials(env);
    const template = buildKakaoTemplate(body, creds.siteUrl);

    if (!template) {
      sendJson(res, 400, {
        ok: false,
        stage: "VALIDATION",
        error:
          "지원하지 않는 알림 유형입니다. (SELLER_BID_SUBMITTED 또는 BUYER_PR_CREATED 필요)",
      });
      return;
    }

    const tokenResult = await resolveAccessToken(creds);
    if (!tokenResult.ok) {
      sendJson(res, tokenResult.status || 400, {
        ok: false,
        stage: tokenResult.stage,
        recipientRole: template.recipientRole,
        error: tokenResult.error,
        kakaoError: tokenResult.kakaoError || null,
      });
      return;
    }

    const sendResult = await sendKakaoMemoToMe(
      tokenResult.accessToken,
      template
    );
    if (!sendResult.ok) {
      sendJson(res, sendResult.status || 400, {
        ok: false,
        stage: sendResult.stage,
        recipientRole: template.recipientRole,
        error: sendResult.error,
        kakaoError: sendResult.kakaoError || null,
      });
      return;
    }

    sendJson(res, 200, {
      ok: true,
      recipientRole: template.recipientRole,
      buttonTitle: template.buttonTitle,
      targetUrl: template.targetUrl,
      sentText: template.text,
      resultCode: sendResult.resultCode,
    });
    return;
  }

  sendJson(res, 404, {
    ok: false,
    stage: "NOT_FOUND",
    error: `존재하지 않는 경로입니다: ${req.method} ${reqUrl.pathname}`,
  });
});

server.listen(PORT, () => {
  const creds = getKakaoCredentials(loadProjectEnv());
  console.log(
    `[Kakao Notify Server] Listening on http://localhost:${PORT}/api/kakao/notify`
  );
  console.log(
    `[Kakao Notify Server] ENV Check -> REST_API_KEY: ${
      creds.restApiKey ? "OK" : "MISSING"
    }, CLIENT_SECRET: ${creds.clientSecret ? "OK" : "MISSING"}, REFRESH_TOKEN: ${
      creds.refreshToken ? "OK" : "MISSING"
    }`
  );
});
