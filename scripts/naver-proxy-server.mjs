import http from "http";
import fs from "fs";
import path from "path";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return {};
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  const map = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return map;
}

const env = { ...loadEnvLocal(), ...process.env };
const PORT = Number(env.NAVER_PROXY_PORT || 4102);
const NAVER_CLIENT_ID = env.NAVER_CLIENT_ID || "";
const NAVER_CLIENT_SECRET = env.NAVER_CLIENT_SECRET || "";

const sendJson = (res, status, data) => {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(data));
};

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url || "/", `http://localhost:${PORT}`);

  if (urlObj.pathname === "/api/naver/health") {
    return sendJson(res, 200, {
      ok: true,
      hasClientId: Boolean(NAVER_CLIENT_ID),
      hasClientSecret: Boolean(NAVER_CLIENT_SECRET),
    });
  }

  // 1. 네이버 지역(플레이스) 검색 API 프록시
  if (urlObj.pathname === "/api/naver/local-search" && req.method === "GET") {
    const query = (urlObj.searchParams.get("query") || "").trim();
    if (!query) return sendJson(res, 400, { ok: false, error: "검색어(매장명)가 필요합니다." });
    if (!NAVER_CLIENT_ID || !NAVER_CLIENT_SECRET) {
      return sendJson(res, 500, { ok: false, error: ".env.local에 NAVER_CLIENT_ID/SECRET이 설정되지 않았습니다." });
    }

    try {
      const apiRes = await fetch(
        `https://openapi.naver.com/v1/search/local.json?query=${encodeURIComponent(query)}&display=5&sort=random`,
        {
          headers: {
            "X-Naver-Client-Id": NAVER_CLIENT_ID,
            "X-Naver-Client-Secret": NAVER_CLIENT_SECRET,
          },
        }
      );
      const data = await apiRes.json();
      if (!apiRes.ok) {
        return sendJson(res, apiRes.status, {
          ok: false,
          errorCode: data.errorCode,
          error:
            data.errorCode === "024"
              ? "네이버 개발자센터 [API 설정 > 사용 API]에서 '검색' 항목을 추가(체크)해 주셔야 지역 검색이 활성화됩니다."
              : data.errorMessage || `네이버 API 오류 (${apiRes.status})`,
        });
      }
      return sendJson(res, 200, { ok: true, items: data.items || [] });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: String(err?.message || err) });
    }
  }

  // 2. 네이버 로그인 OAuth 토큰 교환 + 프로필 조회
  if (urlObj.pathname === "/api/naver/oauth-callback" && req.method === "GET") {
    const code = urlObj.searchParams.get("code") || "";
    const state = urlObj.searchParams.get("state") || "";
    if (!code) return sendJson(res, 400, { ok: false, error: "인가 코드(code)가 없습니다." });

    try {
      const tokenUrl = `https://nid.naver.com/oauth2.0/token?grant_type=authorization_code&client_id=${encodeURIComponent(
        NAVER_CLIENT_ID
      )}&client_secret=${encodeURIComponent(NAVER_CLIENT_SECRET)}&code=${encodeURIComponent(
        code
      )}&state=${encodeURIComponent(state)}`;
      const tokenRes = await fetch(tokenUrl);
      const tokenData = await tokenRes.json();
      if (!tokenData.access_token) {
        return sendJson(res, 400, {
          ok: false,
          error: tokenData.error_description || "네이버 액세스 토큰 발급 실패",
        });
      }

      const profileRes = await fetch("https://openapi.naver.com/v1/nid/me", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const profileData = await profileRes.json();
      return sendJson(res, 200, {
        ok: true,
        profile: profileData.response || null,
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: String(err?.message || err) });
    }
  }

  sendJson(res, 404, { ok: false, error: "Not found" });
});

server.listen(PORT, () => {
  console.log(`[Naver Proxy Server] Listening on http://localhost:${PORT}`);
  console.log(
    `[Naver Proxy Server] ENV -> CLIENT_ID: ${NAVER_CLIENT_ID ? "OK" : "MISSING"}, CLIENT_SECRET: ${
      NAVER_CLIENT_SECRET ? "OK" : "MISSING"
    }`
  );
});
