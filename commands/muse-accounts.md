---
description: 列出 MuseConnect 已登录账号及其 API Key / 渠道分配
argument-hint: （无参数）
---

请使用 MuseConnect 插件工具核对账号与分配：

1. 调用 `muse_list_accounts` 列出全部 Muse 账号、额度与登录状态。
2. 调用 `muse_get_routing` 读取服务账号、各 IM 渠道与 API Key 的绑定规则。
3. 以表格形式汇总：账号、标签/额度、登录状态、被哪个渠道或密钥使用。
4. 若存在未登录、额度异常或未分配的渠道，在汇总末尾提示。不要在回复中复述任何令牌或 Cookie。
