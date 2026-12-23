# 拾页

一个只在自己手机里看书的小说阅读器。导入 txt / epub，离线读，书和阅读进度都不上传。界面参考微信读书，安卓版基于 Capacitor 打包。

> 包名 `com.fangyuting.shiyue`。除热更列清单外不联外网，阅读本身纯本地。

## 功能

- **书架 / 书城 / 我的** 三个主页，书架按最近阅读排序，顶部一张「继续阅读」卡
- **真分页**：离屏测量 + 二分查找 + 句末回退，一个屏一页，不会在句子中间断开；改字号、转屏后回到同一句话
- **翻页**：左右点按（左侧 32% / 右侧 32%）、横滑、电脑上方向键；跨章自动接续
- **阅读设置**：字号 15–26、行距三档、背景四套（米黄 / 白纸 / 护眼 / 夜间）、字体三套（宋 / 黑 / 楷）、亮度压暗
- **目录抽屉**：跳章、显示「在读」；底部进度条拖拽定位
- **进度与统计**：每次翻页存章号 + 章内偏移；我的页统计今天 / 近七天 / 累计阅读时长、在读与读完本数
- **导入**：`.txt`（UTF-8 / GBK 自动判断，按「第 N 章 / 序章 / 楔子 / 番外」等标题切章，没标题就按 2600 字左右在段落处切）+ `.epub`（JSZip 解包，走 OPF spine，优先取 h1–h3 或 `<title>` 当章名）
- **内置样书**：原创悬疑短篇《第七个房间》4 章 + 四篇公版古文，装好就能直接翻
- **静默热更新**：改界面不用重装 APK，见下文

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | React 19 + TypeScript + Vite 8 |
| 样式 | Tailwind CSS v4（`@theme` 自定义色板） |
| 路由 | react-router-dom（HashRouter，安卓返回键友好） |
| 图标 | lucide-react |
| 解包 | jszip（epub） |
| 原生 | Capacitor 7 + `@capgo/capacitor-updater`（热更） |

## 目录结构

```
src/
  app.tsx                 路由、返回键、启动静默检查更新
  main.tsx                入口（先 notifyReady 再渲染）
  index.css               设计令牌、封面、阅读器、翻页动画
  data/samples.ts         内置样书
  lib/
    types.ts              Book / Progress / ReaderSettings
    db.ts                 IndexedDB（正文，一本几十万字不塞 localStorage）
    parse.ts              txt 解码切章 + epub 解析
    paginate.ts           分页算法（离屏测量 + 二分 + 句末回退）
    store.tsx             书架 / 进度 / 设置 / 时长，localStorage 持久化
    import.ts             选文件 → 解析 → 进书架
    updater.ts            热更：拉清单、比版本、下载、生效
  components/             BookCover（字封面）/ Sheet（底部抽屉）/ TabBar
  pages/                  ShelfPage / StorePage / MePage / BookDetailPage / ReaderPage
tools/
  make-bundle.mjs         把 dist 打成热更 zip
  shot.mjs / console.mjs / probe.js    headless Chrome 自测截图与抓控制台
updates/
  latest.json             热更清单（App 直接从 GitHub 读这个文件）
```

## 开发

```bash
npm install
npm run dev        # 浏览器里调界面（热更模块在网页环境自动禁用）
npm run build      # 产物在 dist/
npm run typecheck
```

## 打包 APK

```powershell
npx cap add android      # 首次：生成原生工程（android/ 不入库）
npm run build
npx cap sync android
$env:JAVA_HOME="D:\DevTools\jdk-21.0.13.1+2"
& "D:\DevTools\gradle-8.11.1\bin\gradle.bat" assembleDebug -p android --no-daemon
```

产物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

## 热更（改界面不用重装 APK）

原理：前端资源打成 zip 放 CDN，App 启动后拉清单→比版本→下载→下次启动生效。原生包版本（`versionName`，现为 `1.0.0`）不动，热更包版本从 `1.0.1` 开始递增。

发一个热更版本：

1. `npm run build`
2. `node tools/make-bundle.mjs 1.0.2` → 生成 `updates/bundle-1.0.2.zip`，同时输出 `bytes` 与 `sha256`
3. 把 zip 传到随便一个能直链下载的地方（本仓用豆包 CDN），拿到 `url`
4. 改 `updates/latest.json`：

```json
{
  "version": "1.0.2",
  "url": "https://<直链>/bundle-1.0.2.zip",
  "size": 146811,
  "sha256": "<上一步输出的 sha256>",
  "notes": "这次改了什么"
}
```

用户端：App 启动 2 秒后静默检查，下好了弹一句「已下载 X 更新，下次打开生效」；想立刻切可以在「我的 → 检查更新」手动确认后重启界面。书和进度都存在本地，更新不会丢。

**注意**：zip 根目录必须直接是 `index.html`，不能再套一层文件夹（`make-bundle.mjs` 已经处理）。改完 `capacitor.config.ts` 或加了新原生插件，就不属于热更范围了，得重新打 APK。

清单地址（代码内按序 fallback）：

1. `https://api.github.com/repos/1551584647fyt-cloud/shiyue/contents/updates/latest.json`（主用）
2. `https://raw.githubusercontent.com/1551584647fyt-cloud/shiyue/main/updates/latest.json`
3. `https://cdn.jsdelivr.net/gh/1551584647fyt-cloud/shiyue@main/updates/latest.json`

为什么主用 contents API：国内网络下 `github.com` / `raw.githubusercontent.com` / `jsdelivr` 大概率连不上，`api.github.com` 稳定可达。

## 数据存在哪

| 内容 | 位置 |
| --- | --- |
| 书籍正文（含章节） | IndexedDB `shiyue` / 对象仓库 `books` |
| 书架元信息 | localStorage `shiyue:library` |
| 阅读进度 | localStorage `shiyue:progress` |
| 阅读设置 | localStorage `shiyue:settings` |
| 每日阅读秒数 | localStorage `shiyue:daily` |

卸载 App 会一并清掉，请自己备好原文件。
