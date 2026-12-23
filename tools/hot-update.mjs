// 打完包后跑一次：把 dist/native 压成 zip 放进 public/updates/，再写一份 latest.json。
// 之后 `lark-cli apps +deploy` 会把 public/updates 一起发到线上，手机端启动时来拉（和手帳同一套）。
// 用法：npm run build && node tools/hot-update.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const native = path.join(dist, 'native');
const outDir = path.join(root, 'public', 'updates');
/* 线上站点（妙搭）的 updates 目录：部署后由 lark-cli 回写到 spark.json 的 app.online_url */
const onlineUrl = JSON.parse(fs.readFileSync(path.join(root, 'spark.json'), 'utf8')).app?.online_url;
if (!onlineUrl) {
  console.error('spark.json 里还没有 app.online_url，先把站点部署一次');
  process.exit(1);
}
const UPDATE_BASE = `${onlineUrl.replace(/\/$/, '')}/updates`;

const stampFile = path.join(dist, 'build-version.txt');
if (!fs.existsSync(stampFile) || !fs.existsSync(path.join(native, 'index.html'))) {
  console.error('没找到 dist/native 或版本戳，先 npm run build');
  process.exit(1);
}
const stampLines = fs.readFileSync(stampFile, 'utf8').trim().split(/\r?\n/);
const version = stampLines[0].trim();
const appVersion = (stampLines[1] || '').trim();
const zipName = `bundle-${version}.zip`;
const zipPath = path.join(outDir, zipName);

fs.mkdirSync(outDir, { recursive: true });
/* 只留最新这一版，老的删掉，线上别越堆越胖 */
for (const name of fs.readdirSync(outDir)) {
  if (name.startsWith('bundle-') && name.endsWith('.zip') && name !== zipName) {
    fs.rmSync(path.join(outDir, name), { force: true });
  }
}
if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });

/* Windows 自带的 tar（bsdtar）按后缀 .zip 直接出 zip 包；文件铺在 zip 根上，
   这样插件解出来直接是 index.html + assets/ ... */
const entries = fs.readdirSync(native);
execFileSync('tar', ['-a', '-c', '-f', zipPath, '-C', native, ...entries], {
  stdio: 'inherit',
});

/* 热更新插件（capgo）下载完必须核对 SHA-256，清单里不带 checksum 会直接报「Checksum required」拒绝下载。
   小写十六进制，跟插件原生端算出来的格式一致 */
const checksum = crypto
  .createHash('sha256')
  .update(fs.readFileSync(zipPath))
  .digest('hex');

const manifest = {
  version,
  appVersion,
  url: `${UPDATE_BASE}/${zipName}`,
  checksum,
  builtAt: new Date().toISOString(),
};
fs.writeFileSync(
  path.join(outDir, 'latest.json'),
  JSON.stringify(manifest, null, 2) + '\n',
);

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
console.log(`热更新包好了：${zipName}（${kb(fs.statSync(zipPath).size)}）`);
console.log(`清单：public/updates/latest.json → ${manifest.url}`);