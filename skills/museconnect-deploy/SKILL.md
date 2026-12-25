---
name: museconnect-deploy
description: Deploy the self-hosted MuseConnect gateway (Docker Compose or from source). Use when the user asks to install, start, reinstall, troubleshoot startup, or prepare MuseConnect before connecting it to FreeAI.
---

# 部署 MuseConnect 网关

MuseConnect 是一个自托管网关，把多个 Meta Muse 账号接入 IM 平台、网页群聊，并对外提供 OpenAI / Anthropic 兼容 API。本技能指导在接入 FreeAI 之前把网关跑起来。

## 前置条件

- 服务器/本机可联网，能访问 `muse.ai`（必要时在网关侧配置出站代理）。
- Docker 方式：已安装 Docker 与 Docker Compose。
- 源码方式：Node.js 22+、uv（Python 3.11+）、Chrome 或 Edge 浏览器。

## 方式一：Docker Compose（推荐 Linux 服务器）

一键脚本（会引导配置端口、`ADMIN_TOKEN`、可选 FFmpeg 镜像与无头浏览器登录）：

```bash
curl -fsSL https://raw.githubusercontent.com/znc15/MuseConnect/main/install.sh | bash
```

手动 Compose：

```bash
git clone https://github.com/znc15/MuseConnect.git && cd MuseConnect
cp .env.example .env
# 编辑 .env：把 ADMIN_TOKEN 改为强随机令牌；需要语音/视频转码时把 MUSE_CONNECT_IMAGE_TAG 设为 latest-ffmpeg
docker compose up -d
```

如遇数据卷权限问题，先执行：

```bash
sudo install -d -o 10001 -g 10001 -m 0700 data
```

## 方式二：本机源码运行

```bash
(cd web && npm ci && npm run build)
uv run --locked muse-connect run --host 127.0.0.1
```

Windows 也可直接双击 `start-browser.cmd`。离线模拟模式（不连真实 Muse）加 `--mock`：

```bash
uv run --locked muse-connect run --mock --host 127.0.0.1 --port 8080
```

## 关键环境变量（`.env`）

| 变量 | 说明 | 默认 |
| --- | --- | --- |
| `MUSE_CONNECT_HOST` / `MUSE_CONNECT_PORT` | 监听地址与端口 | `0.0.0.0` / `8080` |
| `ADMIN_TOKEN` | 控制台与管理 API 令牌；**必须设为强随机值** | 空 |
| `API_KEYS` | 供 `/v1` 兼容 API 使用的密钥，逗号/空格/换行分隔多条；`ADMIN_TOKEN` 也可调用 `/v1` | 空 |
| `API_ENABLED` | 是否开放兼容 API | `true` |
| `MUSE_CONNECT_IMAGE_TAG` | `latest`（精简）或 `latest-ffmpeg`（含转码） | `latest` |
| `HTTP_PROXY` / `HTTPS_PROXY` / `MUSE_PROXY` | 出站代理，按需要配置 | 空 |

## 首次登录 Muse

启动后打开控制台 `http://127.0.0.1:8080/cookie`，输入管理员令牌，点击 **登录 Muse**，在浏览器中完成 Muse 账号登录；可在「账号管理」继续添加多个账号。

## 验证网关在线

- 健康检查：`GET http://127.0.0.1:8080/healthz`（返回 `{"ok": true, ...}`）。
- 就绪检查：`GET http://127.0.0.1:8080/readyz`（返回 `{"ok": true, "db": "ok"}`）。

## 常见问题

- **401 / 未授权**：检查 `ADMIN_TOKEN` / `API_KEYS` 是否与客户端配置一致。
- **Cookie 失效**：在控制台重新登录对应 Muse 账号。
- **远程访问不可用**：未设置 `ADMIN_TOKEN` 时仅允许本机回环访问；对外暴露必须配置强令牌并使用 HTTPS/WSS。
- **上游连不通**：检查 `MUSE_PROXY` / `HTTP_PROXY`，以及本机能否访问 `muse.ai`。
- **端口占用**：修改 `MUSE_CONNECT_PORT`，并同步修改 FreeAI 插件里的 `MUSECONNECT_BASE_URL`。

部署完成后，按 `museconnect-gateway` 技能把网关作为模型接入 FreeAI；按 `museconnect-admin` 技能使用内置管理工具。
