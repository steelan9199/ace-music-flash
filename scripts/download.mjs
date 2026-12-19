#!/usr/bin/env node
// download.mjs —— 把已完成任务的音乐产物（mp3）下载到本地目录
// 用法：node scripts/download.mjs <taskId> --out <目录> [--name 文件名前缀]
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API_BASE = 'https://www.runninghub.cn/openapi/v2';
const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = resolve(HERE, '..', 'config.json');

function die(code, msg) { console.error(msg); process.exit(code); }

function loadKey() {
  const env = (process.env.RUNNINGHUB_API_KEY || '').trim();
  if (env) return env;
  if (existsSync(CONFIG)) {
    try {
      const k = String(JSON.parse(readFileSync(CONFIG, 'utf8')).apiKey || '').trim();
      if (k) return k;
    } catch (e) {
      die(3, `config.json 不是合法 JSON：${e.message}\n请重新运行：node scripts/set-key.mjs 你的密钥`);
    }
  }
  die(3, '未找到 RUNNINGHUB_API_KEY（环境变量和 config.json 都没有）。\n请先运行 node scripts/check-key.mjs，按它给出的步骤配置密钥。');
}

function argOf(name) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return null;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) return '';
  return v;
}

const taskId = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
if (!taskId) die(2, '用法：node scripts/download.mjs <taskId> --out <目录> [--name 文件名前缀]');

const outDir = resolve(argOf('out') || './ace-music-output');
const namePrefix = argOf('name') || '';
const key = loadKey();

let body;
try {
  const r = await fetch(`${API_BASE}/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ taskId }),
    signal: AbortSignal.timeout(30000),
  });
  const text = await r.text();
  const j = JSON.parse(text);
  body = j.data && j.data.status ? j.data : j;
} catch (e) {
  die(4, `查询任务失败：${e.message}\n请检查网络后重试。`);
}

const status = String(body.status || '');
if (status !== 'SUCCESS') {
  if (status === 'FAILED' || status === 'ERROR' || status === 'CANCELED' || status === 'CANCELLED') {
    die(5, `任务状态是 ${status}，没有可下载的产物。\nerrorMessage: ${body.errorMessage || body.failedReason || '（无）'}`);
  }
  die(5, `任务还在执行（status=${status || '?'}），请先等它完成：\n  node scripts/query.mjs ${taskId} --watch`);
}

const results = Array.isArray(body.results) ? body.results : [];
const urls = results.map((r) => (r && (r.url || r.fileUrl)) || '').filter((u) => /^https?:\/\//.test(u));
if (!urls.length) die(7, '任务 SUCCESS 但没有产物地址（results 为空）。请重跑一次 generate 再查。');

mkdirSync(outDir, { recursive: true });
console.log(`OK 开始下载 ${urls.length} 个文件 → ${outDir}`);

let saved = 0;
for (let i = 0; i < urls.length; i++) {
  const url = urls[i];
  let base = '';
  try { base = decodeURIComponent(new URL(url).pathname.split('/').pop() || ''); } catch {}
  const m = base.match(/\.(mp3|wav|flac|m4a|ogg)$/i);
  const ext = m ? m[0] : '.mp3';
  const fileName = namePrefix ? `${namePrefix}_${i + 1}${ext}` : (m ? base : `music_${i + 1}${ext}`);
  const dst = join(outDir, fileName);
  let buf;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    buf = Buffer.from(await r.arrayBuffer());
  } catch (e) {
    die(4, `下载失败（${url}）：${e.message}\n产物链接有时效；过期请重新 generate，或稍后重试。`);
  }
  writeFileSync(dst, buf);
  saved++;
  console.log(`  ↓ ${dst}（${buf.length} 字节）`);
}
console.log(`OK 下载完成：${saved} 个文件在 ${outDir}`);
