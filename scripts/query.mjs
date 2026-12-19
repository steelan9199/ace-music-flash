#!/usr/bin/env node
// query.mjs —— 查询音乐生成任务状态；--watch 会每 5 秒轮询直到结束
// 用法：node scripts/query.mjs <taskId> [--watch] [--interval 5] [--timeout 600]
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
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
if (!taskId) die(2, '用法：node scripts/query.mjs <taskId> [--watch] [--interval 5] [--timeout 600]');

const watch = process.argv.includes('--watch');
const interval = Math.max(1, Number(argOf('interval') || 5));
const timeout = Math.max(10, Number(argOf('timeout') || 600));
const key = loadKey();

const FAIL_STATES = new Set(['FAILED', 'FAIL', 'ERROR', 'CANCELED', 'CANCELLED']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function queryOnce() {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`${API_BASE}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ taskId }),
        signal: AbortSignal.timeout(30000),
      });
      const text = await r.text();
      let j;
      try { j = JSON.parse(text); } catch { throw new Error(`返回不是 JSON：${text.slice(0, 200)}`); }
      return j.data && j.data.status ? j.data : j;
    } catch (e) {
      lastErr = e;
      if (attempt < 2) await sleep(2000);
    }
  }
  throw lastErr;
}

function urlsOf(body) {
  const arr = Array.isArray(body.results) ? body.results : [];
  return arr.map((r) => (r && (r.url || r.fileUrl)) || '').filter((u) => /^https?:\/\//.test(u));
}

function printFail(body) {
  console.error('任务失败');
  console.error(`  taskId: ${body.taskId || taskId}`);
  console.error(`  status: ${body.status || '?'}`);
  if (body.errorCode) console.error(`  errorCode: ${body.errorCode}`);
  if (body.errorMessage) console.error(`  errorMessage: ${body.errorMessage}`);
  if (body.failedReason) console.error(`  failedReason: ${JSON.stringify(body.failedReason).slice(0, 500)}`);
  console.error('常见原因：曲风描述+歌词超过 4096 字符、duration 不在 0.08–600、或提示词格式异常。');
}

function printSuccess(body) {
  const urls = urlsOf(body);
  console.log('OK 任务完成');
  console.log(`  taskId: ${body.taskId || taskId}`);
  console.log(`  status: ${body.status || 'SUCCESS'}`);
  if (urls.length) {
    console.log('  产物地址（有时效，请当天下载）：');
    for (const u of urls) console.log(`    - ${u}`);
    console.log('下一步：');
    console.log(`  node scripts/download.mjs ${taskId} --out ./my-music`);
  } else {
    console.log('  注意：状态为 SUCCESS 但没有拿到产物地址（results 为空）。可重跑一次 generate 再查。');
  }
}

if (!watch) {
  let body;
  try { body = await queryOnce(); } catch (e) { die(4, `查询失败（网络错误）：${e.message}`); }
  const status = String(body.status || '');
  console.log(`taskId: ${taskId}`);
  console.log(`status: ${status || '?'}`);
  if (status === 'SUCCESS') {
    printSuccess(body);
    process.exit(0);
  }
  if (FAIL_STATES.has(status)) {
    printFail(body);
    process.exit(5);
  }
  if (body.errorMessage) console.log(`errorMessage: ${body.errorMessage}`);
  console.log(`任务还在执行，继续等待请运行：node scripts/query.mjs ${taskId} --watch`);
  process.exit(0);
}

const t0 = Date.now();
let last = '';
for (;;) {
  const elapsed = Math.round((Date.now() - t0) / 1000);
  if (elapsed > timeout) {
    die(6, `超时：等了 ${timeout} 秒仍未完成（最后状态 ${last || '?'}）。\n可再跑一次继续等：node scripts/query.mjs ${taskId} --watch`);
  }
  let body;
  try { body = await queryOnce(); } catch (e) { die(4, `查询失败（网络错误）：${e.message}`); }
  const status = String(body.status || '?');
  if (status !== last) {
    console.log(`[query] ${elapsed}s ${status}`);
    last = status;
  }
  if (status === 'SUCCESS') {
    printSuccess(body);
    process.exit(0);
  }
  if (FAIL_STATES.has(status)) {
    printFail(body);
    process.exit(5);
  }
  await sleep(interval * 1000);
}
