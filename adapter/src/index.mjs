#!/usr/bin/env node
/**
 * MuseConnect adapter — a zero-dependency MCP stdio server for FreeAI.
 *
 * It wraps the MuseConnect management REST API and the OpenAI-compatible
 * /v1 endpoints so the agent in FreeAI can inspect and operate a self-hosted
 * gateway without leaving the chat.
 *
 * Run directly:
 *   node adapter/src/index.mjs
 *
 * Environment:
 *   MUSECONNECT_BASE_URL  default http://127.0.0.1:8080
 *   MUSECONNECT_API_KEY   ADMIN_TOKEN / API_KEYS secret (Bearer)
 */

import { mcRequest, getBaseUrl, hasKey } from "./api.mjs";

const SERVER_NAME = "museconnect-freeai";
const SERVER_VERSION = "0.1.0";

// ---------------------------------------------------------------------------
// Tool definitions (JSON Schema)
// ---------------------------------------------------------------------------

const TEXT = (description, { max = 10_000, optional = false } = {}) => ({
  type: "string",
  description,
  maxLength: max,
  ...(optional ? { optional: true } : {}),
});

const TOOLS = [
  {
    name: "muse_health",
    description: "检查 MuseConnect 服务是否在线（/healthz 与 /readyz），返回版本、Mock 模式与数据库状态。无需鉴权即可调用。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_status",
    description: "读取网关当前状态：Muse 登录态、轮询监视器、渠道连接、待审批数量、代理与绑定统计。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_list_accounts",
    description: "列出已登录的全部 Muse 账号及其额度、标签与登录状态。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_get_routing",
    description: "读取账号分配规则：服务账号、各 IM 渠道与 API Key 分别绑定到哪个账号。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_list_models",
    description: "列出网关支持的模型别名：muse-side（旁支）、muse-main（主对话）、muse-ephemeral（临时旁支）、muse（默认模式）。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_list_sessions",
    description: "列出控制台可见的 Muse 侧边对话（会话）及其绑定关系。",
    inputSchema: {
      type: "object",
      properties: {
        include_archived: {
          type: "boolean",
          description: "是否包含已归档对话，默认 false。",
          optional: true,
        },
      },
      required: [],
    },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_chat_history",
    description: "读取指定会话的历史消息；不传 session_id 时读取当前默认会话。",
    inputSchema: {
      type: "object",
      properties: {
        session_id: TEXT("Muse 会话 ID（侧边对话）。", { optional: true }),
        limit: {
          type: "integer",
          description: "返回条数，1–200，默认 40。",
          minimum: 1,
          maximum: 200,
          optional: true,
        },
      },
      required: [],
    },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_list_conversations",
    description: "列出当前密钥下 API 创建的逻辑会话（OpenAI 兼容 /v1/conversations）及其模式、到期时间。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_list_files",
    description: "列出当前密钥已上传的长文本/文件（OpenAI 兼容 /v1/files）。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_overview",
    description: "读取总览信息：版本、运行时长、网关身份、Muse 资料、渠道与绑定数量。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_reconnect",
    description: "手动重连 Muse 网关，刷新登录态。写操作；若网关已在线通常无需调用。",
    inputSchema: { type: "object", properties: {}, required: [] },
    annotations: { readOnlyHint: false, openWorldHint: true, idempotentHint: true },
  },
  {
    name: "muse_update_routing",
    description: "更新账号分配规则。须先调用 muse_get_routing 读取当前对象与 revision，在其基础上修改后整体提交；密钥条目使用返回的临时 ID。",
    inputSchema: {
      type: "object",
      properties: {
        routing: {
          type: "object",
          description: "完整的路由分配对象，结构与 muse_get_routing 返回一致（含 revision、service、channels、keys）。",
        },
      },
      required: ["routing"],
    },
    annotations: { readOnlyHint: false, openWorldHint: true, idempotentHint: false },
  },
  {
    name: "muse_send_message",
    description: "通过控制台网关向 Muse 发送一条消息并取回回复（等价于网页控制台发送框）。需要网关已登录有效账号。",
    inputSchema: {
      type: "object",
      properties: {
        text: TEXT("要发送给 Muse 的消息正文。", { max: 20_000 }),
        session_id: TEXT("目标侧边对话 ID；不传则使用当前/新建会话。", { optional: true }),
      },
      required: ["text"],
    },
    annotations: { readOnlyHint: false, openWorldHint: true, idempotentHint: false },
  },
  {
    name: "muse_delete_conversation",
    description: "删除一个 API 逻辑会话及其映射（破坏性操作）。仅删除当前密钥管理的会话。",
    inputSchema: {
      type: "object",
      properties: {
        conversation_id: TEXT("要删除的逻辑会话 ID。", { max: 128 }),
      },
      required: ["conversation_id"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  },
];

// ---------------------------------------------------------------------------
// Tool handlers
// ---------------------------------------------------------------------------

function success(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data ?? null, null, 2) }],
    ...(data !== undefined && data !== null ? { structuredContent: data } : {}),
  };
}

function failure(result) {
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            error: {
              code: result.code,
              message: result.message,
              status: result.status,
              ...(result.detail ? { detail: result.detail } : {}),
            },
          },
          null,
          2,
        ),
      },
    ],
  };
}

async function handleTool(name, args) {
  switch (name) {
    case "muse_health": {
      const [health, ready] = await Promise.all([
        mcRequest("GET", "/healthz"),
        mcRequest("GET", "/readyz"),
      ]);
      return success({
        base_url: getBaseUrl(),
        key_configured: hasKey(),
        health: health.ok ? health.data : { error: health.code, message: health.message },
        ready: ready.ok ? ready.data : { error: ready.code, message: ready.message },
        online: health.ok && ready.ok,
      });
    }

    case "muse_status":
      return await wrap(mcRequest("GET", "/api/status"));

    case "muse_list_accounts":
      return await wrap(mcRequest("GET", "/api/accounts"));

    case "muse_get_routing":
      return await wrap(mcRequest("GET", "/api/account-routing"));

    case "muse_list_models":
      return await wrap(mcRequest("GET", "/v1/models"));

    case "muse_list_sessions":
      return await wrap(
        mcRequest("GET", "/api/chats", {
          query: { include_archived: args.include_archived ? "true" : undefined },
        }),
      );

    case "muse_chat_history":
      return await wrap(
        mcRequest("GET", "/api/chats/messages", {
          query: { session_id: args.session_id, limit: args.limit ?? 40 },
        }),
      );

    case "muse_list_conversations":
      return await wrap(mcRequest("GET", "/v1/conversations"));

    case "muse_list_files":
      return await wrap(mcRequest("GET", "/v1/files"));

    case "muse_overview":
      return await wrap(mcRequest("GET", "/api/info/overview"));

    case "muse_reconnect":
      return await wrap(mcRequest("POST", "/api/gateway/reconnect", { body: {} }));

    case "muse_update_routing":
      return await wrap(mcRequest("PUT", "/api/account-routing", { body: args.routing }));

    case "muse_send_message":
      return await wrap(
        mcRequest(
          "POST",
          "/api/chat/send",
          {
            body: { text: args.text, ...(args.session_id ? { session_id: args.session_id } : {}) },
          },
          { timeoutMs: 240_000 },
        ),
      );

    case "muse_delete_conversation":
      return await wrap(mcRequest("DELETE", `/v1/conversations/${encodeURIComponent(args.conversation_id)}`));

    default:
      return failure({ code: "unknown_tool", message: `未知工具：${name}`, status: 400 });
  }
}

async function wrap(request) {
  const result = await request;
  return result.ok ? success(result.data) : failure(result);
}

// ---------------------------------------------------------------------------
// Minimal MCP stdio JSON-RPC transport (newline-delimited JSON)
// ---------------------------------------------------------------------------

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\n");
}

function reply(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function replyError(id, code, message, data) {
  send({
    jsonrpc: "2.0",
    id,
    error: { code, message, ...(data ? { data } : {}) },
  });
}

async function handleMessage(message) {
  // Notifications carry no id; acknowledge nothing.
  if (message.id === undefined || message.id === null) return;

  switch (message.method) {
    case "initialize":
      reply(message.id, {
        protocolVersion: message.params?.protocolVersion ?? "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      });
      return;

    case "ping":
      reply(message.id, {});
      return;

    case "tools/list":
      reply(message.id, { tools: TOOLS });
      return;

    case "tools/call": {
      const params = message.params ?? {};
      const result = await handleTool(params.name, params.arguments ?? {});
      reply(message.id, result);
      return;
    }

    default:
      replyError(message.id, -32601, `方法不存在：${message.method}`);
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (!line) continue;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      continue;
    }
    handleMessage(message).catch((error) => {
      replyError(message.id, -32603, error?.message || "内部错误", {
        stack: error?.stack,
      });
    });
  }
});

process.stdin.on("end", () => process.exit(0));

// Surface fatal startup issues instead of hanging silently.
process.on("uncaughtException", (error) => {
  process.stderr.write(`[museconnect] uncaught: ${error?.stack || error}\n`);
  process.exit(1);
});
