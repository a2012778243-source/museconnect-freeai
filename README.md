# MuseConnect · FreeAI 插件

把自托管的 [MuseConnect](https://github.com/znc15/MuseConnect) 网关接入 FreeAI：在对话里查看网关状态、账号与分配、会话和文件，并可通过内置技能完成部署与模型网关接入。

MuseConnect 本身是一个把多个 Meta Muse 账号接入 IM 平台 / 网页群聊、并对外提供 OpenAI / Anthropic 兼容 API 的自托管网关。本仓库是 FreeAI 侧的封装层，**不包含** MuseConnect 服务本体，需要先按下面的步骤部署网关。

## 仓库结构

```
museconnect-freeai/
├── plugin.json                 # Agent Plugins 1.0 清单
├── .claude-plugin/plugin.json  # Claude 兼容清单
├── mcp.json                    # Agent Plugins MCP 配置（stdio 适配器）
├── .mcp.json                   # Claude 兼容 MCP 配置
├── server.json                 # MCP 服务器目录清单（连接器元数据）
├── skills/
│   ├── museconnect-deploy/     # 部署网关（Docker Compose / 源码）
│   ├── museconnect-gateway/    # 作为 OpenAI/Anthropic 模型网关接入
│   └── museconnect-admin/      # 内置 MCP 工具用法与安全边界
├── commands/
│   ├── muse-status.md          # /muse-status  网关体检
│   ├── muse-accounts.md        # /muse-accounts 账号与分配
│   └── muse-chat.md            # /muse-chat    向 Muse 发消息
├── adapter/
│   ├── package.json
│   └── src/
│       ├── index.mjs           # 零依赖 MCP stdio 服务入口
│       └── api.mjs             # MuseConnect REST 客户端
├── .env.example
└── LICENSE
```

## 前置条件

- [Node.js](https://nodejs.org/) 22+（适配器以 stdio 方式由 FreeAI 拉起，无需安装第三方依赖）。
- 已部署可访问的 MuseConnect 网关（默认 `http://127.0.0.1:8080`）。部署见 `skills/museconnect-deploy/SKILL.md`。

## 安装到 FreeAI

1. 在 FreeAI 的「插件」页点击 **从 GitHub 添加**，填入本仓库地址（例如 `https://github.com/<你>/museconnect-freeai`）。
2. 添加后，在连接器/密钥设置中填入：
   - `MUSECONNECT_BASE_URL`：网关地址，默认 `http://127.0.0.1:8080`；远程部署填 HTTPS 地址。
   - `MUSECONNECT_API_KEY`：网关 `ADMIN_TOKEN` 或 `API_KEYS` 中的密钥（敏感信息，由客户端安全存储）。
3. 重启/重新加载插件后，对话中即可使用下列工具与斜线命令。

> 若你的 FreeAI 客户端只识别 Agent Plugins 清单，读取根目录 `plugin.json` + `mcp.json`；若识别 Claude 风格清单，读取 `.claude-plugin/plugin.json` + `.mcp.json`。两套清单指向同一个适配器。
>
> `server.json` 是可选的 MCP 服务器目录元数据（连接器商店用）；插件实际运行的适配器由 `mcp.json` / `.mcp.json` 中的 stdio 配置从仓库内 `adapter/src/index.mjs` 拉起，不依赖 npm 发布。

## 内置 MCP 工具

| 工具 | 只读 | 作用 |
| --- | --- | --- |
| `muse_health` | 是 | 健康/就绪检查，返回版本、Mock 模式、数据库状态 |
| `muse_status` | 是 | 网关登录态、监视器、渠道、待审批、代理与绑定统计 |
| `muse_list_accounts` | 是 | 列出全部 Muse 账号、额度与登录状态 |
| `muse_get_routing` | 是 | 读取账号/渠道/密钥分配规则 |
| `muse_list_models` | 是 | 列出模型别名 |
| `muse_list_sessions` | 是 | 列出侧边对话及绑定 |
| `muse_chat_history` | 是 | 读取会话历史消息 |
| `muse_list_conversations` | 是 | 列出 API 逻辑会话 |
| `muse_list_files` | 是 | 列出已上传文件 |
| `muse_overview` | 是 | 总览：版本、运行时长、身份、渠道与绑定 |
| `muse_reconnect` | 否 | 手动重连 Muse 网关 |
| `muse_update_routing` | 否 | 更新账号分配规则（基于最新读取结果整体提交） |
| `muse_send_message` | 否 | 向 Muse 发送消息并取回回复 |
| `muse_delete_conversation` | 否 | 删除 API 逻辑会话（破坏性） |

## 斜线命令

- `/muse-status`：网关体检并汇总运行概况。
- `/muse-accounts`：列出账号与渠道/密钥分配。
- `/muse-chat <消息>`：通过网关向 Muse 发送一条消息。

## 作为模型网关接入

除管理工具外，也可以把 MuseConnect 直接配置为 FreeAI / 其他兼容客户端的模型提供方：

- OpenAI Base URL：`http://127.0.0.1:8080/v1`
- Anthropic Base URL：`http://127.0.0.1:8080`（省略 `/v1`）
- 模型别名：`muse-side` / `muse-main` / `muse-ephemeral` / `muse`

完整参数、会话复用与文件上传方式见 `skills/museconnect-gateway/SKILL.md`。

## 本地自测

适配器是零依赖的 Node 脚本，可直接用 stdio 发起 MCP 握手：

```powershell
# 在插件根目录
node adapter/src/index.mjs
```

向 stdin 依次发送（每行一条 JSON-RPC）：

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"selftest","version":"0.0.0"}}}
{"jsonrpc":"2.0","id":2,"method":"tools/list"}
```

或用脚本管道传入：

```powershell
'{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}', '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' | node adapter/src/index.mjs
```

未连接网关时，`tools/list` 仍应正常返回；调用 `muse_health` 会返回在线状态与连接错误信息。

## 安全注意

- 对外暴露网关必须使用强 `ADMIN_TOKEN` 与 HTTPS/WSS；令牌不要写入 `mcp.json`、提示词或分享记录。
- 写操作（路由变更、删除会话）执行前应取得用户确认；`muse_update_routing` 若返回 409，需重新读取后再提交。
- 适配器只访问你配置的网关地址，不收集或上报对话内容。

## 许可证

[MIT](./LICENSE)。上游项目 [znc15/MuseConnect](https://github.com/znc15/MuseConnect) 亦为 MIT；本插件仅作封装，不修改其服务端代码。
