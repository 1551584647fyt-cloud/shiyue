import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// ── 妙搭部署协议（和手帳同一套产物结构）───────────────────────────────
// 构建期环境变量（托管构建时由部署链路自动注入；本地开发/打 APK 不需要，缺省回退）：
//   MIAODA_CLIENT_BASE_PATH     应用路由根目录，如 /app/app_xxx
//   MIAODA_RESOURCE_CDN_PREFIX  JS/CSS 静态资源 CDN 前缀
const basePath = process.env.MIAODA_CLIENT_BASE_PATH || '/';
const cdnPrefix = process.env.MIAODA_RESOURCE_CDN_PREFIX;

// 每次构建盖一个版本戳（年月日时分），手机热更新靠它判断线上包比手里这份新
const buildVersion = (() => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}`;
})();

// 给人看的版本号：读 package.json 的 version
const appVersion: string = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf-8'),
).version;

// 产物分层：
//   dist/output/          index.html + public 同源资源 + routes.json（随站点部署）
//   dist/output_resource/ assets JS/CSS（推 CDN，公开）
//   dist/native/          打安卓包/热更包用的一整份（index.html + assets 放同一目录）
//   dist/build-version.txt 第一行构建戳、第二行版本号，供 tools/hot-update.mjs 读
function miaodaOutputPlugin(): Plugin {
  return {
    name: 'miaoda-output',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(import.meta.dirname, 'dist');
      const client = path.join(dist, 'client');
      const output = path.join(dist, 'output');
      const outputResource = path.join(dist, 'output_resource');
      const native = path.join(dist, 'native');

      fs.rmSync(output, { recursive: true, force: true });
      fs.rmSync(outputResource, { recursive: true, force: true });
      fs.rmSync(native, { recursive: true, force: true });
      fs.mkdirSync(output, { recursive: true });

      // assets 之外的所有产物（index.html + public/ 平铺文件）→ 同源 output/
      for (const entry of fs.readdirSync(client)) {
        if (entry === 'assets') continue;
        fs.cpSync(path.join(client, entry), path.join(output, entry), {
          recursive: true,
        });
      }
      // assets → CDN 桶
      const assets = path.join(client, 'assets');
      if (fs.existsSync(assets)) {
        fs.cpSync(assets, path.join(outputResource, 'assets'), {
          recursive: true,
        });
      }
      // 路由枚举：Read 用 HashRouter，真实路径只有 / 一个入口
      fs.writeFileSync(
        path.join(output, 'routes.json'),
        JSON.stringify([{ path: '/', file: 'index.html' }], null, 2) + '\n',
      );

      // 安卓包 / 热更包要用的一整份：index.html + assets 放回同一个目录
      // （平台那边 assets 走 CDN，WebView 里没有 CDN，拆开放进 APK 就是白屏）
      fs.mkdirSync(native, { recursive: true });
      for (const entry of fs.readdirSync(output)) {
        /* updates/ 是给手机热更新下载的包，只放线上，别再塞回 APK 里 */
        if (entry === 'updates') continue;
        fs.cpSync(path.join(output, entry), path.join(native, entry), {
          recursive: true,
        });
      }
      if (fs.existsSync(assets)) {
        fs.cpSync(assets, path.join(native, 'assets'), { recursive: true });
      }
      // 引用统一写成根路径（/assets/...）：WebView 里页面挂在 https://localhost/ 根上
      const nativeHtml = path.join(native, 'index.html');
      if (fs.existsSync(nativeHtml)) {
        const html = fs
          .readFileSync(nativeHtml, 'utf-8')
          .replace(/(src|href)="\.?\/?assets\//g, '$1="/assets/');
        fs.writeFileSync(nativeHtml, html);
      }

      // 构建版本戳留给热更新打包脚本读（第一行时间戳，第二行版本号）
      fs.writeFileSync(
        path.join(dist, 'build-version.txt'),
        `${buildVersion}\n${appVersion}\n`,
      );

      // 清理中间产物
      fs.rmSync(client, { recursive: true, force: true });
    },
  };
}

// 本地开发自描述端点：GET /spark.json 原样返回项目根声明文件，
// 供发布链路（lark-cli apps +deploy）校验应用身份；仅 dev server 有
function sparkJsonPlugin(): Plugin {
  return {
    name: 'spark-json-endpoint',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/spark.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          fs.readFileSync(path.resolve(import.meta.dirname, 'spark.json')),
        );
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss(), miaodaOutputPlugin(), sparkJsonPlugin()],
  // 生产构建：JS/CSS 引用带 CDN 前缀（无 CDN 时退回 base path）；dev 恒为 /
  base: command === 'build' ? cdnPrefix || basePath : '/',
  define: {
    // 路由 base（HashRouter 用不上，但保持与妙搭协议一致）
    'import.meta.env.MIAODA_CLIENT_BASE_PATH': JSON.stringify(basePath),
    // 这一份代码的构建版本戳（热更新比新旧用）
    __BUILD_VERSION__: JSON.stringify(buildVersion),
    // 给人看的版本号
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, 'src') },
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
}));