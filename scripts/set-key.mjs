#!/usr/bin/env node
// set-key.mjs —— 把 RunningHub API 密钥写进技能目录的 config.json
// 用法：node scripts/set-key.mjs 你的密钥
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = resolve(HERE, '..', 'config.json');

const key = String(process.argv[2] || '').trim();
if (!key) {
  console.error('用法：node scripts/set-key.mjs 你的密钥');
  console.error('（密钥在 RunningHub 控制台 → 左侧「密钥」→「企业级共享」→「新建密钥」获取）');
  process.exit(2);
}

let cfg = {};
if (existsSync(CONFIG)) {
  try { cfg = JSON.parse(readFileSync(CONFIG, 'utf8')); } catch { cfg = {}; }
}
if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) cfg = {};
cfg.apiKey = key;
writeFileSync(CONFIG, JSON.stringify(cfg, null, 2) + '\n', 'utf8');

const mask = key.length <= 8 ? '*'.repeat(key.length) : `${key.slice(0, 4)}${'*'.repeat(key.length - 8)}${key.slice(-4)}`;
console.log('OK 已写入配置文件');
console.log(`  路径：${CONFIG}`);
console.log(`  密钥（脱敏）：${mask}`);
console.log('提示：如果环境变量 RUNNINGHUB_API_KEY 已经设置，会优先使用环境变量。');
console.log('下一步：运行 node scripts/check-key.mjs 验证密钥是否可用。');
