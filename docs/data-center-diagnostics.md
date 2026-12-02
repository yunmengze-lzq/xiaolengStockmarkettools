# 数据状态

「系统 → 数据状态」（`/data`）把行情和资讯的来源放在同一页。桌面端并排显示，手机端按同一顺序纵向排列。

## 页面内容

- 行情来源列出已启用适配器，以及各自支持的报价、日线和市场。打开页面只读已有概览。点「检测三地行情」才依次抽查 QQQ、腾讯控股和宇树科技，显示实际返回报价及日线的来源。也可展开检查单只股票。
- 资讯来源显示最近抓取状态和最近成功时间。点「刷新资讯状态」抓取已启用的订阅。
- 「覆盖范围与备用来源」保留数据集质量、按市场的来源、路由优先级和已记录的错误。

## 状态边界

- 页面不会根据“已知 provider 名称”把冷启动状态推断为 `ok`；后端返回 `unknown` 时原样展示。
- 页面不会把 Provider 的 `markets` 与 `datasets` 计算笛卡尔积；精确支持范围以 `dataset_markets` 为准。
- 多市场数据集使用不同 provider 时，顶层 `source` 合法地为空；页面会读取 `coverage.markets`，按市场展示实际来源，而不是显示成 `--`。
- 行情概览请求失败时可在行情来源区重试，资讯状态独立加载。
- 「未检测」表示缺少运行状态。抽样结果说明本次标的请求成功或失败，覆盖范围以各来源支持的市场和数据类型为准。

## 安全边界

该页面不调用 `/api/v1/system/config`，不展示 API Key、Token、Cookie 或原始环境变量。需要修改配置时仅跳转到 Settings，由现有配置脱敏和权限边界负责处理。

## 验证与回滚

前端测试使用与 `DataCapabilityOverviewResponse` 同形的 payload，覆盖 success、cold-start unknown、warning、empty、error 和 retry。回滚页面时可移除 `/data` 路由、导航、API/type、页面及文档；后端 capability 契约不受影响。

## 浏览器验收

`cd apps/dsa-web && npx playwright test --config playwright.fixture.config.ts` 使用固定 API fixture 渲染真实页面，不依赖后端服务或密钥。CI 的 `web-gate` 安装 Chromium、执行验收，并将截图上传为 `web-ui-evidence-<head SHA>` artifact（保留 30 天）；截图不提交到仓库。该验收验证页面交互和展示，不代表实时 provider/LLM 可用性。

桌面导航在短窗口中仅滚动链接列表，主题、语言与退出控件保留在可见区域；主题菜单不进入滚动裁剪容器。浏览器验收包括 1280×720、认证与选股均开启时的设置/退出可达性、主题菜单及取消退出。
