# 小冷交易终端 Android 独立版

Android App 内置网页端的 React 工作台、FastAPI 后端和 SQLite。打开 App 时，后端在手机的回环地址启动，网页端原有导航、页面和接口由 App 直接使用。配置、持仓、历史报告和自定义 Skill 保存在应用私有目录，独立于电脑端的记录。

## 安装与配置

1. 在 Android 11 及以上的 ARM64 设备从 [GitHub Releases](https://github.com/yunmengze-lzq/xiaolengStockmarkettools/releases/tag/android-v0.2.4) 下载并安装 APK，打开「小冷行情」。首次启动需要解包运行时。启动页用应用头像显示等待状态，服务就绪后自动进入；启动失败可重试或打开模拟行情。
2. 在「接入与配置 → 模型」中选服务商，填写自己的 API 密钥。持仓截图识别另需选择支持图片输入的模型。
3. 内置行情适配器包括 Yahoo Finance、腾讯、东方财富（efinance）、Baostock 和通达信。Tushare、TickFlow 等授权源可按需配置。可在「接入与配置」添加需要授权的数据或通知服务，并在资讯设置里管理内置订阅。

预置订阅为中国新闻网财经、SEC 新闻稿、美联储、Reuters 标题索引与 Bloomberg。可在「新闻订阅」试读 NVIDIA 官方新闻稿并绑定 NVDA，或添加其他来源。手机需联网才能刷新行情、资讯和使用外部 API。第三方源可能要求订阅、授权或网络可达性。AkShare、Longbridge SDK 及富途桌面网关渠道需要在支持其依赖的电脑环境使用。应用进程结束后，在进程内运行的定时任务会停止。

## 常用路径与行情排查

以下工作台和结果页路径适用于当前源码构建。

- **首页 → 查行情**：输入 `QQQ`、`英伟达`（`NVDA`）、`纳指`（纳斯达克综合指数，`^IXIC`）或 `纳斯达克100`（`^NDX`）。首页先显示搜索与「自选与报告」。输入后点「查找」即可看对应报价和 K 线。`QQQ` 是 ETF，与 `^NDX` 指数是不同标的。
- **生成报告**：查行情时在行情区点「个股分析」，保留当前股票、ETF 或指数。看大盘时点「大盘分析」。报告打开后正文优先显示，需要修改时点「调整分析设置」。AI 报告需要先配置模型。美国标的没有本项目的筹码分布数据，技术指标依赖历史 K 线数量。没有新闻时，查看资讯订阅是否已刷新、标题是否匹配标的，以及新闻搜索渠道是否可用。
- **系统 → 数据状态**：可以对股票、ETF 或指数单独检查报价和近 60 天日线，也可直接查看行情源、资讯源及其状态，点「检测三地行情」抽查美股 ETF、港股和 A 股。
- **行情更新时间**：Android 的美股、港股 Yahoo 通道直接请求公开 Chart 接口。报价与历史 K 线独立获取，行情页打开时每两分钟尝试刷新报价，也可手动刷新；请看来源和源端报价时间，第三方数据可能延迟。出现缺项时先试 `QQQ`，再看来源与时间；如果一组标的持续失败，切换 Wi-Fi/流量可以帮助判断是网络可达性还是数据源问题。
- **分析研究 → 量化回测**：手动选择已有策略，或点「与 AI 讨论策略」。将对话生成的草稿载入表单、检查参数后再运行。当前草稿支持价格与均线、双均线、区间突破和布林带回归四类规则。
- **跟踪管理 → 持仓**：录入后可为该标的添加告警，也可切换到「研究信号」复看已保存报告的观点。告警推送需要配置监控和通知渠道；应用进程被终止时，本机监控也停止。

The Android app reads quotes and historical bars separately. The quote card shows the provider and source timestamp when available. Use **Home → Symbol quotes** for charts, **Research → Backtest** for editable strategy drafts, and **Tracking → Holdings** for optional position alerts and saved research signals.

## 从源码构建

准备 JDK 21、Gradle 9.8.2、Android SDK 36、Python 3.13 和 Node.js 20.19 或更新的兼容版本。设置 `ANDROID_HOME` 后，从仓库根目录运行：

```sh
npm --prefix apps/dsa-web ci
npm --prefix apps/dsa-web run build
python3.13 apps/dsa-android/generate_demo.py
scripts/prepare_android_backend.sh
gradle -p apps/dsa-android :app:assembleDebug
```

测试包生成在 `apps/dsa-android/app/build/outputs/apk/debug/app-debug.apk`。用于分发的构建可执行 `:app:assembleRelease`，再用自己的发行签名签署生成的 APK。升级时使用与上次安装相同的签名。

构建脚本只复制程序、策略、模板和配置示例。Android 依赖通过 Chaquopy 和 Flet 的 Android wheel 索引打包，只提供源码的纯 Python 依赖按记录的哈希在构建机上生成 wheel。Android 使用 Python 标准库的 `uuid4` 为已锁定的 LiteLLM 版本提供兼容。
