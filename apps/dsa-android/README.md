# 小冷交易终端 Android 独立版

Android App 内置网页端的 React 工作台、FastAPI 后端和 SQLite。打开 App 时，后端在手机的回环地址启动，网页端原有导航、页面和接口由 App 直接使用。配置、持仓、历史报告和自定义 Skill 保存在应用私有目录，独立于电脑端的记录。

## 安装与配置

1. 在 Android 11 及以上的 ARM64 设备从 [GitHub Releases](https://github.com/yunmengze-lzq/xiaolengStockmarkettools/releases/tag/android-v0.2.0) 下载并安装 APK，打开「小冷交易终端」。首次启动需要解包运行时。
2. 在「接入与配置 → 模型」中选服务商，填写自己的 API 密钥。持仓截图识别另需选择支持图片输入的模型。
3. 内置行情适配器包括 Yahoo Finance、腾讯、东方财富（efinance）、Baostock 和通达信。Tushare、TickFlow 等授权源可按需配置。可在「接入与配置」添加需要授权的数据或通知服务，并在资讯设置里管理内置订阅。

预置订阅为 SEC、美联储、Reuters 标题索引、Bloomberg、财联社电报和金十。手机需联网才能刷新行情、资讯和使用外部 API。第三方源可能要求订阅、授权或网络可达性。AkShare、Longbridge SDK 及富途桌面网关渠道需要在支持其依赖的电脑环境使用。应用进程结束后，在进程内运行的定时任务会停止。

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
