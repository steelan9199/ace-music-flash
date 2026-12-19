#!/usr/bin/env node
// generate.mjs —— 通过固定工作流 2134378958505467905 提交音乐生成任务，返回 taskId
// 用法：
//   node scripts/generate.mjs --caption "英文曲风描述" [--lyrics "歌词"] [--duration 120] [--seed 20261220] [--dry-run]
//   node scripts/generate.mjs --caption-file caption.txt --lyrics-file lyrics.txt --duration 90
//   说明：--lyrics 与 --lyrics-file 都不传 = 纯音乐（歌词为空）
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WORKFLOW_ID = '2134378958505467905';
const API_BASE = 'https://www.runninghub.cn/openapi/v2';
const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = resolve(HERE, '..', 'config.json');

const USAGE = `用法：
  node scripts/generate.mjs --caption "英文曲风描述" [--lyrics "歌词"] [--duration 120] [--seed 20261220] [--dry-run]
  node scripts/generate.mjs --caption-file caption.txt --lyrics-file lyrics.txt --duration 90
说明：
  --caption / --caption-file  曲风描述（必填，英文最优）
  --lyrics / --lyrics-file    歌词；都不传 = 纯音乐（歌词为空）
  --duration                  时长（秒），默认 120，范围 0.08–600
  --seed                      种子（整数）；不传自动随机，会在结果里回显
  --dry-run                   只打印提交内容，不提交、不扣费`;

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

function textOption(valueFlag, fileFlag) {
  const f = argOf(fileFlag);
  if (f) {
    if (!existsSync(f)) die(2, `--${fileFlag} 文件不存在：${f}`);
    return readFileSync(f, 'utf8');
  }
  const v = argOf(valueFlag);
  if (v !== null) return v;
  return null;
}

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}

const caption = textOption('caption', 'caption-file');
if (caption === null || !caption.trim()) {
  die(2, `缺少曲风描述（--caption 或 --caption-file 必填）。\n\n${USAGE}`);
}

let lyrics = textOption('lyrics', 'lyrics-file');
const lyricsNote = lyrics === null ? '（未提供歌词 → 按纯音乐提交，歌词为空）' : null;
if (lyrics === null) lyrics = '';

const totalLen = caption.length + lyrics.length;
if (totalLen > 4096) {
  die(2, `曲风描述（${caption.length} 字符）+ 歌词（${lyrics.length} 字符）= ${totalLen} 字符，超过 4096 上限，请精简后再提交。`);
}

const durationArg = argOf('duration');
const duration = durationArg === null || durationArg === '' ? 120 : Number(durationArg);
if (!Number.isFinite(duration) || duration < 0.08 || duration > 600) {
  die(2, `--duration 必须是 0.08–600 之间的数字（秒），收到：${durationArg}`);
}

const seedArg = argOf('seed');
let seed;
if (seedArg === null || seedArg === '') {
  seed = Math.floor(Math.random() * 2147483000) + 1;
} else {
  seed = Number(seedArg);
  if (!Number.isInteger(seed) || seed < 0) die(2, `--seed 必须是非负整数，收到：${seedArg}`);
}

const payload = {
  addMetadata: true,
  nodeInfoList: [
    { nodeId: '242', fieldName: 'value', fieldValue: caption },
    { nodeId: '125', fieldName: 'value', fieldValue: lyrics },
    { nodeId: '647', fieldName: 'value', fieldValue: duration },
    { nodeId: '474', fieldName: 'seed', fieldValue: seed },
  ],
  instanceType: 'default',
  usePersonalQueue: 'false',
};

if (process.argv.includes('--dry-run')) {
  console.log('DRY-RUN 仅打印提交内容，没有真正提交、不扣费：');
  console.log(`POST ${API_BASE}/run/workflow/${WORKFLOW_ID}`);
  console.log(JSON.stringify(payload, null, 2));
  console.log(`摘要：曲风描述 ${caption.length} 字符 ｜ 歌词 ${lyrics.length} 字符 ｜ 时长 ${duration} 秒 ｜ 种子 ${seed}`);
  process.exit(0);
}

const key = loadKey();
const kind = lyrics.trim() === '' ? '纯音乐' : '带歌词';

let raw = '';
let res = null;
try {
  const r = await fetch(`${API_BASE}/run/workflow/${WORKFLOW_ID}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60000),
  });
  raw = await r.text();
  try { res = JSON.parse(raw); } catch { res = null; }
} catch (e) {
  die(4, `提交失败（网络错误）：${e.message}\n请检查网络后重试。`);
}

const taskId = res && (res.taskId || (res.data && res.data.taskId));
if (!taskId) {
  const code = res ? (res.code ?? '?') : '?';
  const msg = res ? (res.msg ?? res.message ?? '') : String(raw).slice(0, 300);
  if (String(code) === '421' || /421/.test(String(msg))) {
    die(4, `提交失败：并发已满（code=421）。等 10–30 秒后再提交一次。`);
  }
  die(4, `提交失败：code=${code} msg=${msg}`);
}

console.log('OK 已提交生成任务');
console.log(`  taskId: ${taskId}`);
console.log(`  工作流: ${WORKFLOW_ID}（${kind}）`);
console.log(`  参数: 曲风描述 ${caption.length} 字符 ｜ 歌词 ${lyrics.length} 字符 ｜ 时长 ${duration} 秒 ｜ 种子 ${seed}`);
if (lyricsNote) console.log(`  提示: ${lyricsNote}`);
console.log('下一步（自动轮询直到完成）：');
console.log(`  node scripts/query.mjs ${taskId} --watch`);
