/**
 * MuseConnect REST client for the FreeAI plugin adapter.
 *
 * Zero runtime dependencies: uses the global fetch available in Node 22+.
 *
 * Configuration (environment variables):
 *   MUSECONNECT_BASE_URL  Gateway base URL, default http://127.0.0.1:8080
 *   MUSECONNECT_API_KEY   ADMIN_TOKEN or one of API_KEYS. Sent as Bearer.
 *                         May be empty when the gateway is bound to loopback
 *                         and no ADMIN_TOKEN has been set.
 */

const BASE_URL = (process.env.MUSECONNECT_BASE_URL || "http://127.0.0.1:8080")
  .trim()
  .replace(/\/+$/, "");
const API_KEY = (process.env.MUSECONNECT_API_KEY || "").trim();

const STATUS_CODE_MAP = {
  400: "invalid_request",
  401: "unauthenticated",
  403: "forbidden",
  404: "not_found",
  409: "conflict",
  413: "payload_too_large",
  429: "rate_limited",
  502: "gateway_error",
  503: "service_unavailable",
  504: "timeout",
};

const STATUS_HINTS = {
  unauthenticated: "MuseConnect 拒绝了令牌：检查 MUSECONNECT_API_KEY 是否为 ADMIN_TOKEN 或 API_KEYS 中的密钥。",
  forbidden: "当前主机或令牌无权访问该接口。",
  not_found: "接口或资源不存在，确认 MuseConnect 版本与路径。",
  conflict: "资源状态冲突，按返回的 detail 刷新后重试。",
  rate_limited: "触发限流，稍后再试。",
  gateway_error: "MuseConnect 上游网关错误，查看控制台活动记录。",
  service_unavailable: "MuseConnect 暂不可用。",
  timeout: "请求超时。",
};

/**
 * Perform an HTTP request against the gateway.
 *
 * @param {"GET"|"POST"|"PUT"|"DELETE"|"PATCH"} method
 * @param {string} path Absolute path, e.g. /api/status or /v1/models
 * @param {{ query?: Record<string, unknown>, body?: unknown, timeoutMs?: number }} [options]
 * @returns {Promise<{ ok: boolean, status: number, data?: any, code?: string, message?: string }>}
 */
export async function mcRequest(method, path, options = {}) {
  const { query, body, timeoutMs = 30_000 } = options;
  const url = new URL(BASE_URL + path);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const headers = { accept: "application/json" };
  if (API_KEY) headers.authorization = `Bearer ${API_KEY}`;

  let payload;
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: payload,
      redirect: "error",
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    const code = error?.name === "AbortError" ? "timeout" : "network_error";
    return {
      ok: false,
      status: 0,
      code,
      message:
        code === "timeout"
          ? `连接 MuseConnect 超时（${BASE_URL}）。确认服务已启动且地址可达。`
          : `无法连接 MuseConnect（${BASE_URL}）：${error?.message || "网络错误"}。`,
    };
  }
  clearTimeout(timer);

  const raw = await response.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = raw;
    }
  }

  if (!response.ok) {
    const code = STATUS_CODE_MAP[response.status] || "api_error";
    const detail =
      data && typeof data === "object"
        ? data.detail ?? data.error?.message ?? data.message
        : undefined;
    return {
      ok: false,
      status: response.status,
      code,
      message: STATUS_HINTS[code] ?? `请求失败（HTTP ${response.status}）。`,
      ...(detail ? { detail } : {}),
      ...(data ? { data } : {}),
    };
  }

  return { ok: true, status: response.status, data };
}

export function getBaseUrl() {
  return BASE_URL;
}

export function hasKey() {
  return Boolean(API_KEY);
}
