# Read · 本地小说阅读器（Android）

一个能离线看小说的安卓 App，界面参考微信读书：书架、阅读器、我的。
书源来自**本地导入的 txt / epub**，加上内置的 5 本样书；不登录、不采集数据。可选开启 Supabase 云同步（书和阅读进度）。

- 应用名：Read（之前叫「拾页」，1.1.0 起改名，包名不变）
- 包名：`com.fangyuting.shiyue`
- 版本：1.3.7
- 技术栈：React 19 + TypeScript + Vite 8 + Tailwind v4 + Capacitor 7（Android WebView）
- 在线版（网页，也是热更新清单/包的托管站点）：https://4mpf78ag5fs5w.doubao.link/app/app_17mhnf30bjs

## 功能

**书架**
- 3 列封面网格，莫兰迪色系渐变字封面（无需封面图）
- 点书封直接进入阅读器（自动回到上次位置），不再经过详情/章节页（1.3.4 去掉了书架顶部的「继续阅读」卡片）
- 长按书本弹出 iPad 风格白色圆角菜单：添加类别 / 重命名 / 添加作者 / 删除（删除为红色，1.3.6 文案精简）；顶部「共 N 本」不再显示「长按可删除」
- 本地导入卡片收窄，右上方不再重复放「+」；搜索框展开/收起做了平滑过渡，书不再突然跳上去
- 已同步到云端的书，封面右下角显示一个圈里的小勾
- 顶部「从本地导入」卡片：支持 txt / epub / md / html / fb2 / docx，导入完就上架；也支持在文件管理器、微信、QQ 里「用其他应用打开」直接调起 Read（1.3.2 起加了微信/QQ 需要的 `*/*` + content/file 通配 VIEW filter；旧安装包缺原生插件时只提示升级，不再报 IncomingFile 错误）
- 继续阅读卡片：1.3.4 已移除
- 书名搜索过滤；右上角「+」也能导入
- 内置 5 本样书：原创悬疑短篇《第七个房间》（4 章）、公版《桃花源记》《陋室铭》《爱莲说》《记承天寺夜游》
- 底部导航只有「书架 / 我的」两栏（1.1.0 起去掉了书城页）
- 全局提示（删除完成、导入完成等）是白色圆角小浮条，淡入淡出共 2 秒自动消失

**阅读器**
- 真实分页：离屏测量 + 逐段贪心 + 二分找每页字数，回退到句末标点，不会把句子劈开
- 左右点按翻页（左 32% / 右 32%）、横向滑动翻页（`touch-action: none`，安卓 WebView 上也能滑）、跨章连续翻页；翻页只滑入不透明新页，不再新旧两页叠字（1.3.3）；四种翻页方式：滑动（150ms）/ 淡入 / 仿真 / 无动画；1.3.6 仿真翻页更顺滑：460ms 单段缓动、带透视/纸页阴影与投影，旧页彻底滑走后由 `animationend` 收尾，不再翻到末尾卡一下
- 页脚显示全书页码/总页数和百分比（如 `20/1223 · 15%`），大书分批算总页数并先用估算值顶上
- 8 款内置阅读字体：宋体（Noto Serif SC）、系统黑体、小赖字体、霞鹜文楷、朱雀仿宋、鸿蒙黑体、霞鹜新致宋、霞鹜新晰黑；后六款按现有常用字库（约 7900 字）裁成 woff2 打进包里，离线可用、切换真实可见
- 点中间呼出工具栏时正文保持原亮度，不做雾化变暗
- 点中间唤出工具栏：1.3.5 起顶栏右侧不再放 `Aa`，底部工具栏中间改为「设置」（滑杆图标）打开阅读设置：目录左侧抽屉（点正文关闭）、字号（15–26）、行距（三条四横线图标表示紧凑/适中/宽松）、背景（纸白/米白/护眼/雾蓝灰/浅豆沙/灰紫/夜间共 7 款）、字体（4 列 8 款）、翻页方式（滑动/淡入/仿真/无动画）；1.3.3 起进度条更圆润并跟随主题换色，字号右侧的 px 与「8 款内置字体」字样已删；1.3.4 删除了阅读器亮度压暗，直接跟随手机系统亮度
- 进度滑块按全书字符定位；夜间模式；阅读时长每 15 秒累计一次；1.3.6 起状态栏背景自动染成当前阅读背景同色（纸色、夜间等），图标深浅随底色切换
- 退出自动保存进度，下次打开回到原页；改字号/行距时按字符位置保位，不会跳页
- 安卓返回键：先关抽屉/面板，再退出阅读
- 音量键翻页（1.3.6，原生插件 `ReaderUi`）：全屏阅读时音量下键下一页、音量上键上一页，不改变系统音量；点中间呼出工具栏 / 打开目录或设置弹层时自动放行音量键，仍由系统调音量；离开阅读页自动关闭
- 长按选字复制（1.3.7）：阅读时按住正文约 0.43 秒，自动选中长按位置所在的完整句子并显示主题色高亮，底部弹出「已选 N 字 · 复制 · 取消」浮条；点「复制」写入剪贴板并提示「已复制」，点「取消」或点正文空白处收起选区；选区存在时不会误触翻页、滑动或呼出工具栏，正常点按/滑动/音量键翻页保持不变

**分类**（1.3.4 新增，1.3.5 改版，1.3.6 细节优化）
- 底部导航变成「书架 / 分类 / 我的」三栏，中间是分类
- 分类页可以新建、重命名、删除分类；1.3.5 参考微信读书改为三列模板：叠页封面（最多三本错落叠放，空分类显示浅色文件夹占位）+ 大号分类名 + 灰色本数；点进去看该分类的书；包含「未分类」自动归类；封面上的 Read / 书名 / 作者字号随封面宽度等比缩小，缩略图不溢出不裁切
- 1.3.6 控制区不再放右上角三个点，改成**长按分类**弹出白色圆角菜单（重命名 / 删除）；分类封面与书架书封统一为同样的列宽和 3:4 高度（106×141），从书架切到分类不跳高度
- 在书架长按一本书 → 添加类别，可以选已有分类、设为未分类，或点「新建分类」直接放进去；1.3.6 起改名 / 作者 / 新建分类等输入弹层下移到屏幕上方约四分之一处（圆角卡片，离顶栏更舒服），入场带轻投影回弹、关闭先淡出再收起，等入场动画走完才聚焦弹键盘；键盘弹起也不会挡住输入框和保存按钮；书架搜索框聚焦时整圈蓝色边框不再被顶部裁切
- 删除分类后书会回到未分类，书和进度保留
- 书名、作者、所属分类会作为轻量 `meta` 与分类 `group` 行同步到 Supabase（删除分类写 `deletedAt` 墓碑），不需要重传整本书

**我的**
- 阅读时长：今天 / 最近七天 / 累计（向下取整：不到 1 分钟显示 `0 分钟`，不到 2 分钟显示 `1 分钟`，不再出现「不到 1 分钟」）
- 在读、读完、书架数量
- 云端同步入口（立即同步、改配置、复制建表 SQL、断开）
- 检查更新（1.2.3 起去掉了「本地读者」卡片和「清空书架与进度」入口）

**检查更新**（和手帳同一套模式）
- 点「我的 → 检查更新」弹出底部弹层，自动检查并直接进入下载（清单走自己线上站点，不用 GitHub API，很快）
- 下载时显示百分比进度条，下完给一个「立即重启安装」按钮（`reload()` 立刻切新包）
- 平时启动 3 秒后静默检查，有新版自动下载并把进度显示在页面底部的全局更新浮条上，不打断阅读
- 重启后新包第一次跑起来显示「安装完成」，3 秒后自动收起；弹层里还能看到上次检查的诊断记录
- 版本用一个 12 位构建戳（年月日时分，构建时盖的）比新旧，`package.json` 的 `version` 只作展示

## 本地开发

```bash
npm install
npm run dev        # http://localhost:28321（同时伺服 /spark.json 给部署链路校验）
npm run typecheck
npm run build      # 分层产物：dist/output（站点）、dist/output_resource（CDN 资源）、dist/native（APK/热更包用）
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
    version.ts           APP_VERSION（读 package.json）与 12 位构建戳 BUILD_STAMP
    updater.ts           热更新：线上清单、构建戳比对、下载进度、重启安装、诊断记录
    useUpdateProgress.ts 订阅更新进度
  data/samples.ts        内置样书
  components/            BookCover / TabBar / Sheet / UpdateSheet / UpdateProgressView / UpdateBanner
  pages/                 Shelf / Me / BookDetail / Reader
android/                 Capacitor 生成的安卓工程
public/updates/          热更包 + latest.json（tools/hot-update.mjs 生成，随站点部署上线）
spark.json               妙搭部署声明（app.id / app.online_url / dev.port / build 配置）
tools/                   自测脚本（CDP 截图）、hot-update.mjs（打热更包+写清单）
```

## 数据存储

| 内容 | 位置 |
| --- | --- |
| 书籍正文 | IndexedDB `shiyue` / `books` |
| 书架元信息 | localStorage `shiyue:library` |
| 阅读进度 | localStorage `shiyue:progress` |
| 阅读设置 | localStorage `shiyue:settings` |
| 时长统计 | localStorage `shiyue:daily`（删书不动它） |
| 云同步配置 | localStorage `shiyue:cloud` |
| 已同步书目（封面小勾） | localStorage `shiyue:cloud-synced` |

没开云同步时数据只在本机；开启后书和进度同步到自己的 Supabase 项目。

## 云端同步（Supabase）

v1.3.0 起不再内置任何 Supabase 配置和同步码，首次安装后在「我的 → 云端同步」里自己填 Project URL、anon key 和同步码，填完保存在本机，之后只在打开 App、导入新书、删书、阅读进度变化时自动同步。
「我的 → 云端同步」里可看状态、立即同步、改配置或断开云端。同步码相同才会看到同一批云端书籍与进度；把安装包发给朋友不会自动看到你的书。

- 项目：`https://fbobbegriesacuqdorek.supabase.co`（Read，免费版）
- 表 `public.read_sync`：一行存一条数据，`kind = book` 整本书（含正文）、`kind = progress` 阅读进度、`kind = deleted` 删除墓碑
- 权限：RLS 按请求头 `x-sync-code` 校验（`code = current_setting('request.headers', true)::json->>'x-sync-code'`），只带 anon key 不带同步码读不到任何行；App 每次请求都带 `x-sync-code`
- 删除书时本地立刻移除、云端后台删除（并行删 book/progress 行 + 写删除墓碑），阅读时长统计不动
- 自动同步只在四种时候触发：打开 App（启动 2.5 秒后）、导入新书、删除书、阅读进度真的发生变化（翻页/跳章，停下 6 秒后合并同步）；回到前台不再额外同步，打开书恢复上次位置也不算进度变化
- 手动同步仍可在「我的 → 云端同步 → 立即同步」里点
- 1.3.7 修复：删除书后若云端旧正文/进度/meta 因网络失败或同步交错没删干净，之后任意设备同步时会按 `deleted` 墓碑自动补清云端残留行（保留墓碑、不再占空间）；删除时并行清云端旧行和写墓碑，任一步失败都会留在本机待删标记里，下次同步自动补删

## 热更（改界面不用重装 APK，和手帳同一套）

用的是 `@capgo/capacitor-updater`，但**不走 capgo 的服务器**（`autoUpdate: false`、`statsUrl` 为空），清单和包都放在自己的线上站点（妙搭）`updates/` 下，随 `lark-cli apps +deploy` 一起部署。

- 站点：`https://4mpf78ag5fs5w.doubao.link/app/app_17mhnf30bjs`（app_id `app_17mhnf30bjs`，公开访问）
- 清单：`{站点}/updates/latest.json` → `{ version: "202612231418"(12 位构建戳), appVersion: "1.2.3", url: "{站点}/updates/bundle-<戳>.zip", checksum: "<zip 的 SHA-256>", builtAt }`
- 读取方式：`CapacitorHttp.get` 原生 HTTP 拉清单（线上域名跨域，还会 302 跳到 CDN，原生 HTTP 不吃 CORS、能顺着跳转），不再走 GitHub API，秒开
- 比新旧：`vite.config.ts` 每次构建盖一个年月日分构建戳 `__BUILD_VERSION__`，`latest.version <= 当前构建戳` 就算最新；装上新 APK 后不会被旧包倒灌
- 逻辑：启动 3 秒后静默检查 → 有新版 `download({ url, version, checksum })`（checksum 必须是 zip 的 SHA-256）→ `next()` 挂起，下次启动生效；下载/安装/待重启时页面底部出现全局更新浮条（我的页里由弹层展示，不重复）
- 「我的 → 检查更新」：弹层里看检查/下载百分比进度，下完点「立即重启安装」→ `reload()` 立刻切过去
- 诊断：最近一次自动/手动检查的结果和失败步骤存 localStorage（`shiyue:update-diag`），弹层里能回看
- 安全网：每次 JS 起来立刻 `notifyAppReady()`，新包 10 秒内没报到就自动回滚到上一版；`resetWhenUpdate: true`，重装新版 APK 时自动退回内置包

发布一个新包（改完代码后）：

```powershell
# 1. 递增 package.json 的 version（给人看的版本号，如 1.2.1），再构建 + 打热更包
npm run build
npm run hot-update                    # = node tools/hot-update.mjs，生成 public/updates/bundle-<构建戳>.zip + latest.json
# 2. 确保 npm run dev（端口 28321）在跑，部署站点（会把 public/updates 一起发上去；会自动再构建一次，不影响清单里的包）
lark-cli apps +deploy
# 3. 用 lark-cli apps +release-get --app-id app_17mhnf30bjs --release-id <id> 轮询到 status=finished
```

`latest.json` 里的 `version`（构建戳）只要比手机上运行的新，就会自动更新；原生 `versionName` 不用动。打 APK 时本地 `npm run build`（不带妙搭环境变量）→ `dist/native` 里是 `/assets/...` 根路径，`npx cap sync android` 会把它拷进安卓工程。