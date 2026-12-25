---
name: museconnect-gateway
description: Connect FreeAI or any OpenAI/Anthropic-compatible client to the deployed MuseConnect gateway as a model provider. Use when the user asks to add MuseConnect as a model, configure base URL / API key, or pick a Muse model alias.
---

# 把 MuseConnect 作为模型网关接入客户端

MuseConnect 对外提供 OpenAI 兼容、Anthropic 兼容与 Responses 兼容接口。网关默认地址 `http://127.0.0.1:8080`；远程部署时替换为其 HTTPS 地址。

## 连接参数

| 项 | 值 |
| --- | --- |
| OpenAI 兼容 Base URL | `http://127.0.0.1:8080/v1` |
| Anthropic 兼容 Base URL | `http://127.0.0.1:8080`（末尾**省略** `/v1`） |
| 鉴权 | `Authorization: Bearer <ADMIN_TOKEN 或 API_KEYS 中的密钥>` |
| 模型别名 | `muse-side`、`muse-main`、`muse-ephemeral`、`muse` |

## 模型别名（对话模式）

| 模型名 | 模式 | 说明 |
| --- | --- | --- |
| `muse-side` | 旁支 | 历史连续时只发送新增内容；默认推荐 |
| `muse-main` | 主对话 | 与网页版主对话共享历史 |
| `muse-ephemeral` | 临时旁支 | 每次创建临时旁支，处理完即回收 |
| `muse` | 默认 | 跟随 `API_DEFAULT_MODE`，默认 `side` |

其他模型名也按默认模式处理；含 `haiku` 的名称使用临时旁支。可用 `GET /v1/models/{id}` 校验某个模型名是否受支持。

## OpenAI SDK 示例

```python
import os
from openai import OpenAI

client = OpenAI(
    base_url="http://127.0.0.1:8080/v1",
    api_key=os.environ["MUSE_API_KEY"],
)
reply = client.chat.completions.create(
    model="muse-side",
    messages=[{"role": "user", "content": "用三句话说明你能做什么。"}],
)
print(reply.choices[0].message.content)
```

## Anthropic / Claude Code 示例

```bash
export ANTHROPIC_BASE_URL=http://127.0.0.1:8080
export ANTHROPIC_AUTH_TOKEN="$MUSE_API_KEY"
export ANTHROPIC_MODEL=muse-side
export ANTHROPIC_DEFAULT_HAIKU_MODEL=muse-ephemeral
```

PowerShell：

```powershell
$env:ANTHROPIC_BASE_URL = "http://127.0.0.1:8080"
$env:ANTHROPIC_AUTH_TOKEN = "$MUSE_API_KEY"
$env:ANTHROPIC_MODEL = "muse-side"
```

## 保持同一场对话

请求里带 `conversation_id`（1–128 位，`[A-Za-z0-9_.:@-]`）即可复用 Muse 对话；切换模型别名或系统提示仍可继续。响应的 JSON 或 `X-Muse-Conversation` 响应头也会返回该 ID。

## 长文本 / 文件

- 上传：`POST /v1/files`（multipart，字段 `file`、`purpose=user_data`），拿到 `file_id`。
- 引用：在消息内容里按协议放入文件块；三套接口也共用顶层 `muse_files`（`system_prompt` / `user_prompt` / `context` / `tools`）。
- 列表/删除：`GET /v1/files`、`DELETE /v1/files/{id}`。

## 常见错误处理

- `401 muse_auth_error`：Cookie 失效或未配置，去控制台更新登录。
- `429`：限流，按 `Retry-After` 等待后重试。
- `502/503/504`：上游网关错误、暂不可用或超时，稍后重试。
- `409 conversation_busy`：同一会话上一轮未完成，等待后再发。
- 更多错误码见上游 `docs/API.md`。

> 安全提示：对外暴露网关时必须使用强 `ADMIN_TOKEN` 与 HTTPS/WSS；不要把密钥写进分享出去的配置或提示词。
