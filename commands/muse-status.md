---
description: 检查 MuseConnect 网关在线状态与运行概况
argument-hint: （无参数）
---

请使用 MuseConnect 插件工具完成一次网关体检：

1. 先调用 `muse_health` 确认 `/healthz` 与 `/readyz` 都在线。
2. 再调用 `muse_status`（必要时补充 `muse_overview`）读取登录态、渠道连接、待审批数量、代理与绑定统计。
3. 用简洁的中文汇总：网关版本、是否 Mock 模式、Muse 登录是否有效、各渠道连接状态、有无待审批或最近错误。
4. 若任一检查失败，按 `museconnect-admin` 技能的错误处理给出排查建议（地址/端口/令牌/网络），不要自行编造状态。
