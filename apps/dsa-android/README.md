# 小冷交易终端 Android 本地运行版

开发中的 Android 本地运行入口使用与桌面版相同的 Web 页面和 Python API。应用启动时绑定手机回环地址，并在应用私有目录保存配置与 SQLite 数据。默认新闻订阅包含 SEC、美联储、Reuters 标题索引、Bloomberg、财联社电报和金十。行情、新闻和已配置的模型仍需要互联网访问。Android 结束应用进程后，进程内调度会停止。

## 构建状态

当前 Android 原生依赖仍待解决。Chaquopy 的现有软件包索引缺少本项目所需版本的 fastuuid 等模型依赖，不能将旧的联网预览 APK 当作本地运行版分发。

通过 JDK 21、Gradle 9.8.2、SDK 36 和 Python 3.13 运行：

```sh
npm --prefix apps/dsa-web ci
npm --prefix apps/dsa-web run build
python3 apps/dsa-android/generate_demo.py
scripts/prepare_android_backend.sh
gradle -p apps/dsa-android :app:assembleDebug
```
