#!/usr/bin/env node
// check-key.mjs —— 检查 RUNNINGHUB_API_KEY 是否已配置且可用（免费，不生成任务）
// 用法：node scripts/check-key.mjs
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG = resolve(HERE, '..', 'config.json');
const WORKFLOW_ID = '2134378958505467905';

const GUIDE = `配置方法（二选一）：
  方式一 · 环境变量（推荐）
    Windows 永久生效（重开终端）：  setx RUNNINGHUB_API_KEY "你的密钥"
    Windows 仅当前终端：            $env:RUNNINGHUB_API_KEY="你的密钥"
    macOS / Linux：                 export RUNNINGHUB_API_KEY="你的密钥"（写进 ~/.zshrc 或 ~/.bashrc）
  方式二 · 配置文件
    把技能目录的 config.example.json 复制成 config.json，把 apiKey 填成你的密钥；
    或直接运行：node scripts/set-key.mjs 你的密钥
  密钥怎么获取：
    1. 打开注册链接：https://www.runninghub.cn?inviteCode=kol01-rh035 ，注册账号并填写邀请码 kol01-rh035
    2. 点击右上角头像 → 控制台
    3. 左侧「密钥」→ 点击「企业级共享」→ 点击「新建密钥」，复制生成的密钥
配置完成后重新运行：node scripts/check-key.mjs`;

function findKey() {
  const env = (process.env.RUNNINGHUB_API_KEY || '').trim();
  if (env) return { key: env, source: '环境变量 RUNNINGHUB_API_KEY' };
  if (existsSync(CONFIG)) {
    try {
      const cfg = JSON.parse(readFileSync(CONFIG, 'utf8'));
      const k = String(cfg.apiKey || '').trim();
      if (k) return { key: k, source: `配置文件 ${CONFIG}` };
    } catch (e) {
      return { error: `config.json 不是合法 JSON：${e.message}` };
    }
  }
  return null;
}

const found = findKey();
if (found && found.error) {
  console.error(`FAIL ${found.error}`);
  console.error('可以重新运行 node scripts/set-key.mjs 你的密钥 覆写配置文件。');
  console.error('');
  console.error(GUIDE);
  process.exit(3);
}
if (!found) {
  console.log('MISSING 没有找到密钥（既没有环境变量 RUNNINGHUB_API_KEY，也没有 config.json）。');
  console.log('');
  console.log(GUIDE);
  process.exit(3);
}

let res = null;
let raw = '';
try {
  const r = await fetch('https://www.runninghub.cn/api/openapi/getJsonApiFormat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${found.key}` },
    body: JSON.stringify({ apiKey: found.key, workflowId: WORKFLOW_ID }),
    signal: AbortSignal.timeout(30000),
  });
  raw = await r.text();
  try { res = JSON.parse(raw); } catch { res = null; }
} catch (e) {
  console.error(`FAIL 网络请求失败：${e.message}`);
  console.error('请检查网络后重新运行 node scripts/check-key.mjs');
  process.exit(4);
}

const data = res && (res.data || res);
const promptStr = data && typeof data.prompt === 'string' ? data.prompt : null;
if (promptStr) {
  let nodeCount = 0;
  try { nodeCount = Object.keys(JSON.parse(promptStr)).length; } catch {}
  console.log('OK 密钥可用');
  console.log(`  来源：${found.source}`);
  console.log(`  工作流 ${WORKFLOW_ID} 可读取（${nodeCount} 个节点）`);
  console.log('下一步：按 SKILL.md 第 8 节流程调用 scripts/get-workflow.mjs 与 scripts/generate.mjs。');
  process.exit(0);
}

const code = res ? (res.code ?? '?') : '?';
const msg = res ? (res.msg ?? res.message ?? '') : String(raw).slice(0, 200);
console.error(`INVALID 密钥校验失败：code=${code} msg=${msg}`);
console.error('可能原因：密钥复制不完整 / 已被删除 / 账号无权限。');
console.error('请回控制台重新「新建密钥」，然后按下面的方法重新配置：');
console.error('');
console.error(GUIDE);
process.exit(3);
