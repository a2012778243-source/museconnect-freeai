---
description: 通过 MuseConnect 网关向 Muse 发送一条消息并取回回复
argument-hint: 要发送给 Muse 的消息
---

请把下面的消息通过 MuseConnect 网关发送给 Muse 并取回回复：

消息内容：$ARGUMENTS

步骤：
1. 若未提供消息内容，先向用户确认要发送什么。
2. 调用 `muse_send_message`，把消息正文放入 `text`；如需指定侧边对话，使用 `session_id`（用户未提供则留空）。
3. 把 Muse 的回复整理后返回；若返回错误（未登录、会话忙碌、超时等），按 `museconnect-admin` 技能的错误处理给出可操作建议。
4. 不要在结果中附带令牌、Cookie 或其他凭据。
