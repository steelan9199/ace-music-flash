#!/usr/bin/env node
// get-workflow.mjs —— 拉取固定工作流 2134378958505467905 的信息：节点、可调参数、当前值（免费）
// 用法：node scripts/get-workflow.mjs [--json]
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = resolve(HERE, '..', 'config.json');
const WORKFLOW_ID = '2134378958505467905';

const KNOWN = [
  { id: '242', field: 'value', label: '曲风描述 caption', type: 'string', note: '英文最优；曲风/人声/乐器/情绪/制作质感/速度调式' },
  { id: '125', field: 'value', label: '歌词 lyrics', type: 'string', note: '带歌词写唱词；纯音乐留空或只写段落标签' },
  { id: '647', field: 'value', label: '歌曲时长 duration', type: 'number', note: '秒，0.08–600；是上限，成曲可能略短' },
  { id: '474', field: 'seed', label: '种子 seed', type: 'number', note: '整数；换种子=同一套词曲的另一版' },
];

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

const key = loadKey();

let res = null;
let raw = '';
try {
  const r = await fetch('https://www.runninghub.cn/api/openapi/getJsonApiFormat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ apiKey: key, workflowId: WORKFLOW_ID }),
    signal: AbortSignal.timeout(30000),
  });
  raw = await r.text();
  try { res = JSON.parse(raw); } catch { res = null; }
} catch (e) {
  die(4, `网络请求失败：${e.message}\n请检查网络后重试。`);
}

const data = res && (res.data || res);
if (!data || typeof data.prompt !== 'string') {
  die(4, `读取工作流失败：code=${res?.code ?? '?'} msg=${res?.msg ?? res?.message ?? ''} ${String(raw).slice(0, 200)}`);
}

let graph;
try { graph = JSON.parse(data.prompt); } catch (e) { die(4, `工作流 JSON 解析失败：${e.message}`); }

function preview(v) {
  if (typeof v === 'string') {
    const flat = v.replace(/\r?\n/g, '\\n');
    return flat.length > 90 ? `${flat.slice(0, 90)}…（共 ${v.length} 字符）` : flat;
  }
  return JSON.stringify(v);
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(graph, null, 2));
  process.exit(0);
}

const ids = Object.keys(graph);
console.log(`工作流 ${WORKFLOW_ID}（Ace Music Flash 文生音乐） · 共 ${ids.length} 个节点`);
console.log('');
console.log('【可调参数 —— 生成时改这 4 个就够】');
for (const k of KNOWN) {
  const node = graph[k.id];
  const val = node && node.inputs ? node.inputs[k.field] : undefined;
  console.log(`  nodeId ${k.id} · 字段 ${k.field} · ${k.label}（${k.type}）`);
  console.log(`      说明：${k.note}`);
  console.log(`      当前值：${val === undefined ? '（未找到该节点/字段，请检查工作流是否被改动）' : preview(val)}`);
}
console.log('');
console.log('【其他节点 —— 只读参考，不要改】');
for (const id of ids) {
  if (KNOWN.some((k) => k.id === id)) continue;
  const n = graph[id] || {};
  const fields = Object.keys(n.inputs || {});
  console.log(`  nodeId ${id} · ${n.class_type || '?'}${fields.length ? `（${fields.join(', ')}）` : ''}`);
}
console.log('');
console.log('生成命令示例：');
console.log('  node scripts/generate.mjs --caption-file caption.txt --lyrics-file lyrics.txt --duration 120');
console.log('纯音乐：歌词不传或只写段落标签（见 SKILL.md 第 5、7.2 节）。');
