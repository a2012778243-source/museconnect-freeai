---
name: museconnect-admin
description: Use the bundled museconnect MCP tools to inspect and manage a deployed MuseConnect gateway. Covers available tools, their inputs, safety boundaries, and when to ask for confirmation before write actions.
---

# 使用 MuseConnect 管理工具

插件内置一个本地 stdio MCP 适配器，把 MuseConnect 的管理接口与兼容 API 暴露给 FreeAI 对话。先确认网关已部署（见 `museconnect-deploy`）且地址、密钥已配置。

## 连接配置

适配器通过环境变量读取网关信息：

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `MUSECONNECT_BASE_URL` | 网关地址，不含结尾斜杠 | `http://127.0.0.1:8080` |
| `MUSECONNECT_API_KEY` | `ADMIN_TOKEN` 或 `API_KEYS` 中的密钥，作为 Bearer 发送 | 空（回环且未设令牌时可留空） |

密钥属于敏感信息，由 FreeAI 的连接器/密钥设置安全注入；不要写进 `mcp.json`、提示词或分享记录。

## 工具清单

### 只读工具

| 工具 | 作用 |
| --- | --- |
| `muse_health` | 检查 `/healthz` 与 `/readyz`，返回在线状态、版本、Mock 模式、数据库状态 |
| `muse_status` | 读取网关状态：登录态、监视器、渠道、待审批、代理与绑定统计 |
| `muse_list_accounts` | 列出全部 Muse 账号、额度、标签与登录状态 |
| `muse_get_routing` | 读取服务账号、IM 渠道与 API Key 的账号分配规则 |
| `muse_list_models` | 列出可用模型别名 |
| `muse_list_sessions` | 列出控制台侧边对话及绑定关系（可选含归档） |
| `muse_chat_history` | 读取指定会话历史消息（`session_id` 可选，`limit` 默认 40） |
| `muse_list_conversations` | 列出当前密钥的 API 逻辑会话 |
| `muse_list_files` | 列出当前密钥已上传的文件 |
| `muse_overview` | 总览：版本、运行时长、身份、渠道与绑定数量 |

### 写操作工具

| 工具 | 作用 | 注意 |
| --- | --- | --- |
| `muse_reconnect` | 手动重连 Muse 网关、刷新登录态 | 网关在线时通常无需调用 |
| `muse_update_routing` | 更新账号分配规则 | 必须先 `muse_get_routing` 读取含 `revision` 的对象，在其基础上整体提交；密钥条目用返回的临时 ID |
| `muse_send_message` | 向 Muse 发送消息并取回回复 | 等价网页控制台发送框；需要有效登录账号 |
| `muse_delete_conversation` | 删除 API 逻辑会话及映射 | 破坏性操作，仅作用于当前密钥管理的会话 |

## 安全边界

- **只读优先**：默认先调用只读工具了解现状；写操作前向用户说明将改动什么并取得确认。
- **路由变更**：`muse_update_routing` 必须基于最新读取结果；若返回 409（分配或密钥已变化），重新读取后再提交。
- **删除确认**：`muse_delete_conversation` 执行前明确会话 ID，避免误删。
- **不泄露凭据**：工具结果可能包含账号标识，不要在回复中复述令牌、Cookie 或代理密钥。
- **远程网关**：非本机地址必须是 HTTPS；连接失败先核对地址、端口、令牌与网络可达性。
- **错误处理**：401 检查令牌；404 核对接口路径与网关版本；429 限流等待；502/503/504 查看网关控制台活动记录。

## 典型流程

1. `muse_health` 确认在线 → 2. `muse_status` / `muse_overview` 看登录态与渠道 → 3. `muse_list_accounts`、`muse_get_routing` 核对账号分配 → 4. 需要时再执行写操作。
