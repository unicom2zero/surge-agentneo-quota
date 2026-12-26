# AgentNEO 流量面板

适用于 Surge iOS 6.1+ / Mac，读取当前配置中的「🚀 我的节点」策略组的 AgentNEO 订阅（www.neofeed.org）。不保存或发布订阅 URL，不需要网页登录 Cookie、MITM 或额外后台服务。

安装模块：在 Surge 配置 → 模块 → 安装新模块，输入：

https://raw.githubusercontent.com/unicom2zero/surge-agentneo-quota/main/AgentNEO-Quota.sgmodule

打开代理策略页显示已用、总量、剩余、使用率、重置时间、套餐到期与更新时间。每 15 分钟在进入策略页时刷新；支持手动刷新，失败时显示上一次有效数据并标记更新失败。实时字节由订阅响应头计算；正文中特殊节点提供重置日期，避免把套餐到期误作流量重置。
