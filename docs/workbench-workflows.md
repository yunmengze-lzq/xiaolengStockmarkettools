# 工作台常用流程 / Workspace workflows

- **查行情**：报价、K 线和指标不调用模型，数据源的授权和限额仍生效。股票页保留「自选与报告」；「自选与报告」分为自选、今日任务、历史报告、个股栏。历史报告默认列出全部个股分析，可按代码和日期筛选；个股栏按股票展示最新报告和管理入口。打开已保存报告不发起模型调用。
- **AI 分析**：从「查行情」点「个股分析」，确认代码和策略后再开始；「看大盘」提供「大盘分析」和「大盘历史」。大盘分析选市场、分析方法和证据项；主要指数始终保留。可选涨跌家数与成交额、板块、新闻、黄金期货、美债收益率。数据覆盖随市场变化，缺失不补写。大盘历史按生成日期归档。生成分析和复盘时模型用量以服务商和调用记录为准。
- **数据状态**：按「报价或 K 线缺失」「资讯没有更新」「报告或推送没跑起来」选择检查步骤；Provider 能力、数据质量、来源顺序在覆盖详情中查看。检查模型和通知配置只读，不发测试请求。
- **持仓截图导入**：打开「当前持仓 → 补录已有持仓」，先选账户，再选截图，点「识别截图」，核对代码、股数和每股成本后保存。选择文件本身不会上传；点击识别会发送给你配置的图片模型，可能产生模型费用。也可以手工录入，已成交买卖、出入金、分红拆股和券商 CSV 在「交易记录」，汇率、敞口和回撤在「风险概览」。

Quotes and saved reports do not call a model. Open **Stock analysis** to create a report, **Data status** for guided diagnostics, and **Current holdings → Add existing holdings → Import screenshot** to review and save an editable opening-position draft. The screenshot is sent to your configured vision model only when you click **Read screenshot**.

**Market review:** Choose a market, approach, and evidence from **Market overview → Market analysis**. Major indices are always retained. Scheduled and CLI reviews keep their existing defaults.
