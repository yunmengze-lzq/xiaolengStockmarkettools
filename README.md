# 小冷交易终端

小冷股市工具是一套面向个人投资者的研究工作台，把看行情、读资讯、做分析、管持仓和设告警放在同一套界面里。主要覆盖 A 股、港股、美股和相关 ETF。

## 使用哪个版本

| 版本 | 使用方式 |
| --- | --- |
| 网页版 | 启动 Python 服务后，在浏览器打开工作台。适合在电脑上看图、研究和配置。 |
| Android 独立版 | [下载 Android APK](https://github.com/yunmengze-lzq/xiaolengStockmarkettools/releases/tag/android-v0.2.3) · [安装与构建说明](apps/dsa-android/README.md)。支持 Android 11 及以上的 ARM64 设备。 |
| 桌面版 | [Electron 工程](apps/dsa-desktop) 与网页端共用工作台和后端。 |

Android 内置同一套 React 界面、FastAPI 后端、行情适配器和新闻订阅，安装后直接打开即可使用。设置、持仓和历史记录保存在手机应用的私有目录。行情、新闻、模型和通知仍通过互联网访问相应服务。模型和其他需要授权的服务在「接入与配置」中填自己的 API 密钥。

## 工作台能做什么

| 板块 | 用法 |
| --- | --- |
| 行情与分析 | 从首页进入大盘或个股研究。K 线与折线可切换，并按需叠加均线、布林带和神奇九转。 |
| 市场资讯 | 按市场和来源阅读资讯，优先关注公告、财报、监管与宏观事件。在「接入与配置 → 新闻资讯」管理来源和摘要，并打开原文核对。 |
| 问股、Skill 与 Agent | 在问股里提出具体问题，选用已有 Skill 或 Agent。Skill 定义分析方法，Agent 用来配置研究视角和使用的技能。 |
| 量化回测 | 选择标的、时间范围和策略，设置参数后运行，查看收益、回撤和交易记录。 |
| 持仓与告警 | 手工录入持仓，或上传截图识别后核对再保存。按需要设置告警，并配置接收渠道。 |
| 系统 | 管理模型、行情、资讯及通知，查看数据状态与模型用量，切换黑金或白红主题。 |

## 在电脑上启动网页版

需要 Python 和 Node.js。从仓库根目录运行：

```sh
git clone https://github.com/yunmengze-lzq/xiaolengStockmarkettools.git
cd xiaolengStockmarkettools
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm --prefix apps/dsa-web ci
npm --prefix apps/dsa-web run build
python -m uvicorn server:app --host 127.0.0.1 --port 8000
```

打开 [本机工作台](http://127.0.0.1:8000/)。配置模型时先选服务商，再填该服务商的 API 密钥。持仓截图识别需要支持图像输入的模型。

## 文档与来源

- [完整配置指南](docs/full-guide.md)
- [行情与市场覆盖范围](docs/market-support.md)
- [上游文档索引](docs/INDEX.md)

本项目基于 [ZhuLinsen / Daily Stock Analysis](https://github.com/ZhuLinsen/daily_stock_analysis) 定制，沿用 [MIT 许可证](LICENSE)。数据与分析供研究使用，交易由使用者自行决定。
