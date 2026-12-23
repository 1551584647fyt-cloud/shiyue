# Read · 本地小说阅读器（Android）

一个能离线看小说的安卓 App，界面参考微信读书：书架、书籍详情、阅读器、我的。
书源来自**本地导入的 txt / epub**，加上内置的 5 本样书；不联网、不登录、不采集数据。

- 应用名：Read（之前叫「拾页」，1.1.0 起改名，包名不变）
- 包名：`com.fangyuting.shiyue`
- 版本：1.1.0
- 技术栈：React 19 + TypeScript + Vite 8 + Tailwind v4 + Capacitor 7（Android WebView）

## 功能

**书架**
- 3 列封面网格，按 hue 生成渐变字封面（无需封面图）
- 顶部「从手机导入小说」卡片：直接选手机里的 txt / epub（GBK 编码自动识别），导入完就上架
- 继续阅读卡片：显示最近在读的书、进度百分比、章节数
- 书名搜索过滤；右上角「+」也能导入
- 内置 5 本样书：原创悬疑短篇《第七个房间》（4 章）、公版《桃花源记》《陋室铭》《爱莲说》《记承天寺夜游》
- 底部导航只有「书架 / 我的」两栏（1.1.0 起去掉了书城页）

**书籍详情**
- 头部按封面色做渐变背景，封面 + 书名 + 作者 + 字数/章数 + 进度
- 简介、开始/继续阅读、目录列表（点章直达）

**阅读器**
- 真实分页：离屏测量 + 逐段贪心 + 二分找每页字数，回退到句末标点，不会把句子劈开
- 左右点按翻页（左 32% / 右 32%）、横向滑动翻页、跨章连续翻页
- 点中间唤出工具栏：目录抽屉、字号（15–26）、行距、背景（纸白/米黄/护眼/夜间）、字体（宋/黑/楷）、亮度
- 进度滑块按全书字符定位；夜间模式；阅读时长每 15 秒累计一次
- 退出自动保存进度，下次打开回到原页；改字号/行距时按字符位置保位，不会跳页
- 安卓返回键：先关抽屉/面板，再退出阅读

**我的**
- 阅读时长：今天 / 最近七天 / 累计
- 在读、读完、书架数量
- 阅读偏好入口、检查更新、清空本地数据

**检查更新**（和手帳同一套交互）
- 点「我的 → 检查更新」弹出底部弹层，自动检查并直接进入下载
- 下载时显示百分比进度条，下完给一个「立即重启安装」按钮（`reload()` 立刻切新包）
- 重启后新包第一次跑起来，弹层里显示「安装完成」；平时更新不打断阅读，下次启动自动生效

## 本地开发

```bash
npm install
npm run dev        # http://localhost:28320
npm run typecheck
npm run build      # 产物在 dist/
```

## 打包 APK

环境（本机已就绪）：JDK 21、Android SDK（platform 35 / build-tools 34、35）、Gradle 8.11.1。

```powershell
$env:JAVA_HOME="D:\DevTools\jdk-21.0.13.1+2"
npm run build
npx cap sync android
& "D:\DevTools\gradle-8.11.1\bin\gradle.bat" assembleDebug -p android --no-daemon
```

产物：`android\app\build\outputs\apk\debug\app-debug.apk`
装到手机：`adb install -r android\app\build\outputs\apk\debug\app-debug.apk`

改图标：替换 `resources/icon.png`（1024×1024 以上）后跑
`npx capacitor-assets generate --android --iconBackgroundColor "#0d2a3f" --splashBackgroundColor "#f6efdf"`。

## 目录结构

```
src/
  app.tsx                路由（HashRouter）+ 安卓返回键 + Toast
  index.css              Tailwind v4 主题变量、封面样式、翻页动画
  lib/
    types.ts             Book / Chapter / Progress / Settings 类型
    db.ts                IndexedDB（库名 shiyue，表 books）存正文
    parse.ts             txt（UTF-8/GBK 自动判断 + 章节标题正则）、epub（JSZip + opf spine）
    paginate.ts          分页（离屏测量 + 二分 + 句末回退 + 缓存）
    store.tsx            LibraryProvider：书架、进度、设置、时长（localStorage）
    import.ts            导入流程 hook
  data/samples.ts        内置样书
  components/            BookCover / TabBar / Sheet / UpdateSheet
  pages/                 Shelf / Me / BookDetail / Reader
android/                 Capacitor 生成的安卓工程
tools/                   自测脚本（CDP 截图、造 epub）
```

## 数据存储

| 内容 | 位置 |
| --- | --- |
| 书籍正文 | IndexedDB `shiyue` / `books` |
| 书架元信息 | localStorage `shiyue:library` |
| 阅读进度 | localStorage `shiyue:progress` |
| 阅读设置 | localStorage `shiyue:settings` |
| 时长统计 | localStorage `shiyue:daily` |

全部数据只在本机，卸载 App 即清空。

## 热更（改界面不用重装 APK）

用的是 `@capgo/capacitor-updater`，但**不走 capgo 的服务器**（`autoUpdate: false`、`statsUrl` 为空），只读自己仓库里的清单。

- 清单：GitHub 仓库 `1551584647fyt-cloud/shiyue` 的 `updates/latest.json`
- 读取方式：`api.github.com/repos/.../contents/updates/latest.json`（本机实测 github.com / raw.githubusercontent 不通，只有 api.github.com 稳定可达），失败再试 raw 与 jsdelivr
- 包体：清单里的 `url`，目前放豆包 CDN（同上原因：GitHub Release 的下载域名在部分网络下拿不到）
- 逻辑：启动 2 秒后静默检查 → 有新版 `download({ url, version, checksum })`（checksum 必须是 zip 的 SHA-256，插件缺它直接报错）后 `next()` 挂起，下次启动生效
- 「我的 → 检查更新」：弹层里看检查/下载百分比进度，下完点「立即重启安装」→ `reload()` 立刻切过去
- 安全网：每次 JS 起来立刻 `notifyAppReady()`，新包 10 秒内没报到就自动回滚到上一版，不会变砖；`resetWhenUpdate: true`，重装新版 APK 时自动退回内置包

发布一个新包：

```powershell
npm run build
node tools/make-bundle.mjs 1.1.1      # 产出 updates/bundle-1.1.1.zip，并打印 bytes 和 sha256
# 把 zip 传到可达的 https 地址后，更新 updates/latest.json：
# { "version": "1.1.1", "url": "<zip 地址>", "size": 148845, "sha256": "<zip 的 sha256>", "notes": "改了什么" }
```

`latest.json` 里的 `version` 只要比手机上运行的大，就会自动更新；原生 `versionName` 不用动。