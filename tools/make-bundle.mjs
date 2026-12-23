/* 把 dist 打成热更包：zip 根目录必须直接是 index.html，外面不能再套一层文件夹 */
import JSZip from 'jszip';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, posix } from 'node:path';

const version = process.argv[2];
if (!version) {
  console.error('用法: node tools/make-bundle.mjs 1.0.1');
  process.exit(1);
}

const dist = 'dist';
const outDir = 'updates';
mkdirSync(outDir, { recursive: true });

const zip = new JSZip();
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else zip.file(relative(dist, p).split('\\').join(posix.sep), readFileSync(p));
  }
};
walk(dist);

const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
const out = join(outDir, `bundle-${version}.zip`);
writeFileSync(out, buf);
const sha = createHash('sha256').update(buf).digest('hex');
console.log(JSON.stringify({ file: out, bytes: buf.length, kb: Math.round(buf.length / 1024), sha256: sha }, null, 2));
