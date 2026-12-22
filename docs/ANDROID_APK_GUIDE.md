# 安卓离线独立版（APK）构建与发布指南

本项目通过 **Capacitor 8** 将根目录 Web 生产构建产物（`dist/`）封装为纯本地离线的 Android APK（包名 `com.oni.moduleplanner`，显示名 `缺氧规划器`），内置完整 U60 本体、全 DLC、工业革命配方与图标资源，零联网依赖，并配套 GitHub Actions 云端自动签名编译与 Releases 发布流水线。

---

## 1. 需要国内 APP 备案吗？

- **直接发到 GitHub Releases / 玩家群 / 网盘供自行安装**：**不需要备案，也不需要软著**。本应用纯前端本地计算 + `localStorage` 本地存档，不连接大陆服务器或域名，不走国内应用商店分发渠道。
- **如果未来计划上架国内主流应用商店**（华为、小米、OPPO、vivo、应用宝、TapTap 等）：需按各平台规范办理工信部 APP 备案、实名开发者认证及软著等资质。
- **侧载安装提示说明**：未上架商店的 APK 在国产系统（澎湃 OS / HarmonyOS / ColorOS 等）安装时会弹出“未知来源 / 未经安全检测”提示，点击「继续安装」即可。只要长期使用**同一份签名密钥（Keystore）**打包，后续新版本即可直接覆盖安装并**保留所有本地殖民地存档**。

---

## 2. 安卓原生适配亮点

- **状态栏与安全区**：开启 `viewport-fit=cover` 与 Capacitor `SystemBars`，顶部状态栏与底部导航栏自动跟随浅色/深色主题同步图标对比度，并自动避让刘海屏/挖孔屏与底部手势条。
- **物理返回键 / 侧滑返回分层拦截**：依次关闭「导出/导入弹窗」→ 关闭「移动端全局配置抽屉」→ 返回默认「关系导图」页签 → 提示「再按一次返回键退出应用」（2 秒内再按退出）。
- **后台自动刷盘**：切后台或锁屏时立即刷新防抖中的存档，防止系统回收导致进度丢失。
- **剪贴板与 JSON 存档互通**：支持原生剪贴板一键复制/粘贴 `ONI1:` 蓝图分享码，支持调起安卓系统分享面板导出/保存 `.json` 存档文件，以及从手机文件管理器选择 `.json` 文件直接导入（与 Web / 小黑盒 / 游戏内 C# Mod 全端互通）。

---

## 3. 一次性配置云端自动签名（免装 Android Studio）

工作流位于 `.github/workflows/android-apk.yml`，全程在 GitHub 云端（Ubuntu + Node 22 + Java 21 + Android SDK）自动编译打包，本机无需安装 Android Studio。

### 第一步：生成固定签名密钥（只需做一次，务必离线备份！）

如果你本机已安装任意 JDK（Java 11/17/21，或者 Android Studio 自带的 `keytool`），在终端执行：

```bash
keytool -genkeypair -v \
  -keystore oni-planner-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias oni-planner
```

按提示设置密钥库密码（Store Password）与密钥密码（Key Password，建议与密钥库密码一致）。

> **安全提醒**：`*.jks` / `*.keystore` 已被加入 `.gitignore`，**切勿将密钥文件提交到 Git 仓库**！请把 `oni-planner-release.jks` 和密码单独加密备份到个人网盘/U盘，一旦丢失，后续版本将无法直接覆盖安装旧版 APK。

### 第二步：将 `.jks` 文件转为单行 Base64 字符串

- **Windows PowerShell**：
  ```powershell
  [Convert]::ToBase64String([IO.File]::ReadAllBytes("oni-planner-release.jks")) | Set-Clipboard
  ```
  （执行后 Base64 内容已直接复制到剪贴板）

- **macOS / Linux**：
  ```bash
  base64 -i oni-planner-release.jks | tr -d '\n'
  ```

### 第三步：在 GitHub 仓库配置 4 个 Secrets

打开 GitHub 仓库 → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**，依次添加：

| Secret 名称 | 填写内容 |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | 第二步生成的 `.jks` 单行 Base64 字符串 |
| `ANDROID_KEYSTORE_PASSWORD` | 创建密钥库时输入的密钥库密码 |
| `ANDROID_KEY_ALIAS` | 密钥别名（如上面命令中的 `oni-planner`） |
| `ANDROID_KEY_PASSWORD` | 密钥密码（如果与密钥库密码相同，填同一个密码） |

---

## 4. 如何触发打包与发布到 GitHub Releases

### 方式 A：推送版本标签自动发版（推荐）

先更新 `package.json` 的 `version`（例如 `0.2.0`），提交代码后打标签并推送：

```bash
git tag v0.2.0
git push origin v0.2.0
```

等待约 2–4 分钟，GitHub Actions 会自动完成：
1. 运行 `npm run test:engine`、`npm run lint`、`npm run build`；
2. 同步静态产物至 `android/`；
3. 自动从标签解析 `versionName` 与递增 `versionCode`；
4. 构建正式签名 APK（`ONI-Module-Planner-v0.2.0-android.apk`）及 `.sha256` 校验文件，并自动收集仓库中已打好包的 `oni-mod/release/OniModulePlanner-*.zip`（排除其他无关 Mod）及对应 `.sha256`；
5. 自动创建 **GitHub Release** 并同时挂载 APK 与 C# Mod 离线包，直接把 Release 链接分享给玩家即可。

### 方式 B：手动测试构建（无需先配密钥也能试跑）

打开 GitHub 仓库 → **Actions** → 选择 **Build & Release Android APK** → 点击右侧 **Run workflow**：
- 若已配置 4 个签名 Secrets，会产出正式签名版 APK；
- 若暂未配置签名 Secrets，工作流会自动兜底构建 `assembleDebug` 测试版 APK 并上传到本次运行的 **Artifacts** 中，方便你第一时间下载到手机真机体验。

---

## 5. 可选：本机使用 Android Studio 手动打包

如果你本机安装了 Android Studio，也可以随时本地同步并打开工程：

```bash
npm run android:sync   # 编译 Web 产物并同步至 android/
npm run android:open   # 用 Android Studio 打开 android/ 工程
```
