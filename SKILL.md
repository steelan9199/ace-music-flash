---
name: ace-music-flash
description: 用 RunningHub 上的「Ace Music Flash」工作流一句话生成完整歌曲。当用户想 AI 写歌 / AI 作曲 / 生成歌曲 / 文生音乐 / 做带歌词的歌 / 做纯音乐（无人声配乐、BGM、垫乐）/ 导出 mp3 时使用。只调用固定工作流 2134378958505467905，自带 Node 脚本（查密钥、拉工作流、提交、轮询、下载）和两套可直接抄的提示词模板（带歌词 / 纯音乐）。首次使用需按文档配置 RUNNINGHUB_API_KEY（环境变量或 config.json）。
agent_created: true
version: 1.0.0
---

# Ace Music Flash · 文生音乐

一句话：给一段英文曲风描述，再给一段歌词（或者留空），这个工作流直接生成一首歌并输出 mp3。

- **唯一工作流**：RunningHub workflowId `2134378958505467905`。脚本里已写死，不要换成别的 workflowId，也不要调用 RunningHub 上其他工作流。
- **能做什么**：带歌词的完整歌曲（模型自己唱）、纯音乐（无人声）、任意曲风、时长最高可设 600 秒、直出 mp3。
- **不做**：翻唱、改别人的歌、图片/视频生成。
- **环境**：Node.js ≥ 22（只用内置 fetch，不需要 npm install）。

## 0. 最快路径（已经配好密钥时）

```bash
# 1) 生成（曲风描述、歌词、时长必须先给用户确认过，见第 6、8 节）
node scripts/generate.mjs --caption "英文曲风描述…" --lyrics-file lyrics.txt --duration 120 --seed 20261221

# 2) 等它跑完（自动轮询）
node scripts/query.mjs <taskId> --watch

# 3) 下载 mp3
node scripts/download.mjs <taskId> --out ./my-music
```

不确定密钥配没配？先跑：`node scripts/check-key.mjs`

## 1. 第一步：配置密钥（必做，没配好什么都跑不了）

### 1.1 密钥怎么获取

1. 打开注册链接：https://www.runninghub.cn?inviteCode=kol01-rh035 ，注册账号并填写邀请码 `kol01-rh035`
2. 点击右上角头像 → 控制台
3. 左侧「密钥」→ 点击 `企业级共享` → 点击「新建密钥」，把生成的密钥复制下来

### 1.2 配到技能里（两种方式二选一）

**方式一（推荐）· 环境变量 `RUNNINGHUB_API_KEY`**

```powershell
# Windows · 永久生效（设置后要重开终端）
setx RUNNINGHUB_API_KEY "你的密钥"

# Windows · 只在当前终端临时生效
$env:RUNNINGHUB_API_KEY="你的密钥"
```

```bash
# macOS / Linux（写进 ~/.zshrc 或 ~/.bashrc 后重开终端）
export RUNNINGHUB_API_KEY="你的密钥"
```

**方式二 · 技能目录的配置文件 `config.json`**

- 手工：把技能目录里的 `config.example.json` 复制成 `config.json`，把 `"apiKey": ""` 改成你的密钥。
- 或者一条命令（在技能目录执行）：`node scripts/set-key.mjs 你的密钥`

**优先级**：环境变量 `RUNNINGHUB_API_KEY` > `config.json`。两边都配了用环境变量。

### 1.3 必须自检（不许猜）

```bash
node scripts/check-key.mjs
```

| 输出 | 含义 | 下一步 |
|---|---|---|
| `OK 密钥可用` | 密钥正确，能读到工作流 | 继续第 2 节 |
| `MISSING ...` | 环境变量和 config.json 里都没有密钥 | 按脚本输出的指引做 1.2，再重跑 |
| `INVALID ...` | 密钥不对 / 被删 / 无权限 | 回控制台重新「新建密钥」，再按 1.2 配好重跑 |

注意：不要把密钥原文贴进回复里，也不要写进任何交付文件。

## 2. 脚本一览（一个功能一个脚本）

| 脚本 | 干什么 | 命令 |
|---|---|---|
| `scripts/check-key.mjs` | 检查密钥是否存在、是否可用 | `node scripts/check-key.mjs` |
| `scripts/set-key.mjs` | 把密钥写进技能目录 `config.json` | `node scripts/set-key.mjs 你的密钥` |
| `scripts/get-workflow.mjs` | 拉工作流信息：节点、可调参数、当前值 | `node scripts/get-workflow.mjs [--json]` |
| `scripts/generate.mjs` | 提交生成任务，返回 taskId | `node scripts/generate.mjs --caption ... [--dry-run]` |
| `scripts/query.mjs` | 查任务状态 / 轮询到结束 | `node scripts/query.mjs <taskId> [--watch]` |
| `scripts/download.mjs` | 把生成好的 mp3 下载到本地 | `node scripts/download.mjs <taskId> --out <目录>` |

`generate.mjs` 参数：

- `--caption "英文曲风描述"`（必填）或 `--caption-file 路径`
- `--lyrics "歌词"` 或 `--lyrics-file 路径`；**都不传 = 纯音乐（歌词为空）**
- `--duration 秒`（默认 120，范围 0.08–600）
- `--seed 整数`（不传自动随机，结果里会回显，记下来可复现）
- `--dry-run`：只打印提交内容，不真的提交、不扣费

## 3. 工作流里有哪些参数（`get-workflow.mjs` 会打印当前值）

| nodeId.fieldName | 含义 | 类型 | 说明 |
|---|---|---|---|
| `242.value` | 曲风描述 caption | string | 英文最优，必填 |
| `125.value` | 歌词 lyrics | string | 带歌词：写分段歌词；纯音乐：留空或只写段落标签 |
| `647.value` | 歌曲时长 duration | number | 秒，0.08–600；是上限，成曲可能略短 |
| `474.seed` | 种子 seed | number | 整数；换种子 = 同一套词曲的另一版；不改种子可复现 |

其余节点（加载模型、生成 ABC 乐谱、采样、解码、保存 mp3）的默认参数就很好，**不要改**。

## 4. 怎么生成「带歌词的音乐」

1. 曲风描述（caption）：英文写清楚 曲风 / 人声 / 主奏乐器 / 情绪 / 制作质感 / 速度调式。
2. 歌词（lyrics）：写要唱的词，用方括号标签分段，方括号后面可以加破折号写编曲注记。
3. 时长与歌词量要匹配（示例见 7.1）。

完整可抄模板见 **7.1**。

## 5. 怎么生成「纯音乐」

1. 曲风描述开头写死这句：`Instrumental only, no vocals, no lyrics, no singing.`，后面照常写曲风 / 乐器 / 情绪 / 制作 / 速度调式。
2. 歌词栏：**留空**，或者只写段落标签 + 编曲注记、不写任何唱词行（推荐后者，能控制段落顺序和编曲）。
3. `--lyrics` 不传或传空字符串都行（PowerShell 里空字符串容易被吃掉，推荐用 `--lyrics-file` 指向一个写了标签的文件）。

完整可抄模板见 **7.2**。

## 6. 提示词规则（照着写就行）

### 6.1 曲风描述 caption

- 用**英文**写最稳；其他语言也支持，但「英文描述 + 歌曲语言歌词」是官方推荐组合。
- 写六样：① 曲风（写具体，可混搭，如 Chinese city-folk / synthwave）② 人声（性别、音区、唱法；纯音乐就写无人声）③ 主奏乐器 ④ 情绪与能量走向 ⑤ 制作质感 ⑥ 速度 / 调 / 拍号写成值（如 `128 BPM, 4/4, C major`）。
- 长度：官方示例 **30–600 字符**，中位约 350；别太长，会挤占总额度。
- 写「听到的声音」，**不写艺人名、歌名**。
- **别写自相矛盾的话**（比如一边写 slow 一边写 high-energy），模型只会按其中一边解释。

### 6.2 歌词 lyrics

- 每个段落以方括号标签开头：`[Intro]` `[Verse 1]` `[Verse 2]` `[Pre-Chorus]` `[Chorus]` `[Post-Chorus]` `[Bridge]` `[Breakdown]` `[Instrumental Break]` `[Guitar Solo]` `[Interlude]` `[Final Chorus]` `[Outro]`。
- **破折号后面写编曲注记**最有用：`[Chorus - Full Band, Stacked Harmonies]`、`[Verse 1 - Whispered Female Vocal, Piano Only]`——谁唱、什么乐器在哪进、哪里留白，都靠它。
- **只有标签、没有唱词行的段落 = 纯器乐段**。
- **副歌每次回来都要把词完整再写一遍**——模型只唱写出来的，不会自动重复；重复的主歌要编号。
- 一行一句；段内各行长度尽量接近；不要写很长的行（会被赶着唱完）。
- 和声 / 衬词放圆括号，如 `(Aaaah-ah-ah)`；拟声词直接写出来，如 `Na na na`。
- 歌词写要唱的语言（中文、英文等都支持）。
- 不要写非标签的舞台说明、编号、emoji。

### 6.3 硬限制

- **曲风描述 + 歌词合计 ≤ 4,096 字符**（超了会被截 / 丢内容）。
- 歌词为空或只有标签 → 自动变成纯器乐（`[Instrumental]`）。
- 时长 0.08–600 秒；`duration` 是上限，成曲可能提前收尾。
- 歌词量与时长匹配：60 秒 ≈ 1 段主歌 + 2 遍副歌；120 秒 ≈ 两段主歌 + 预副歌 + 2–3 遍副歌 + 桥段。

## 7. 可直接抄的完整模板

### 7.1 模板 A · 带歌词（中文城市民谣，90 秒）

曲风描述 caption：

```text
Warm Chinese city-folk ballad, acoustic fingerstyle guitar, gentle harmonica, soft upright bass and brushed shakers, 92 BPM, 4/4, G major. Intimate slightly husky male lead vocal with conversational phrasing, light doubling on the choruses, soft female harmony on the final chorus. Honest, nostalgic late-night mood. Sparse arrangement: guitar and harmonica open, strummed guitar and bass join the chorus, a short harmonica solo in the bridge, quiet humming outro.
```

歌词 lyrics（结构示例，实际按如下结构写全）：

```text
[Intro - Solo Fingerpicked Guitar, Distant Street Ambience]

[Verse 1 - Close Intimate Male Vocal, Acoustic Guitar Only]
末班车靠站 带走最后的人群
便利店的招牌 还亮着一盏灯
我数着地砖 走回租来的房间
口袋里剩 半张没写完的便签

[Pre-Chorus - Harmonica Joins, Soft Upright Bass, Building]
你说过 城市很大 别走得太慢
可有些路 只能一个人走完

[Chorus - Full Acoustic Guitar, Brushed Shakers, Doubled Male Vocal]
巷口的那盏灯 还照着回家的路
谁家飘来的饭香 把疲惫都煮熟
我把想念折好 放进外套的口袋
等一个晴天 就把它晒出来

[Outro - Guitar Fades Out, Soft Humming]
嗯…… 回家吧 回家吧
```

用法：`--duration 90`。歌词按「Intro → Verse 1 → Pre-Chorus → Chorus → Verse 2 → Pre-Chorus → Chorus → Bridge → Final Chorus → Outro」写全，副歌每次写全。

### 7.2 模板 B · 纯音乐（温暖钢琴，60 秒）

曲风描述 caption：

```text
Instrumental only, no vocals, no lyrics, no singing. Warm solo felt piano, gentle and hopeful, 84 BPM, 4/4, F major. Soft left-hand arpeggios, simple singable right-hand melody, light pedal resonance, a few high bell-like notes. Calm, clean, uncluttered background music for narration and explainer videos: steady from start to finish, a small lift in the middle, gentle slowing and fade at the end.
```

歌词 lyrics（只写标签，不写唱词）：

```text
[Intro - Soft Felt Piano, Slow Arpeggios]

[Main Theme A - Gentle Right-Hand Melody, Light Left-Hand Chords]

[Main Theme A Repeat - Add High Bell-Like Notes]

[Bridge - Slight Lift, Fuller Chords, Warm Low Notes]

[Main Theme B - Return to Solo Piano, Slower and Softer]

[Outro - Single Held Chord, Fade Out]
```

用法：`--duration 60`。

### 7.3 改写模板时只动这几处

- 换曲风：改 caption 第一句的曲风词 + 人声 + 乐器 + 速度调式（六个要素保持齐全）。
- 换歌词：按 6.2 的标签与注记写；纯音乐只留标签。
- 时长：按 6.3 匹配歌词量。

## 8. 标准作业流程（Agent 必须按这个顺序）

1. **自检密钥**：`node scripts/check-key.mjs` → 必须看到 `OK 密钥可用`；否则按第 1 节处理完再继续。
2. **（可选）了解工作流**：`node scripts/get-workflow.mjs` 查看节点与当前参数，确认节点号没变。
3. **把用户需求补全成草稿**（用户可能只说一句「帮我写一首夏天民谣」）：
   - 判断类型：要唱词 / 歌词 → 带歌词；要背景音乐 / 纯音乐 / 无人声 → 纯音乐。
   - 按第 6 节写英文 caption；按 6.2 写歌词（纯音乐只写标签）；时长按歌词量给（默认 120 秒，可改）。
   - 种子：不指定也行，脚本会随机并回显。
4. **先给用户确认，再提交**（必须，不要跳过）。回复格式：

   ```text
   【待确认】要生成一首：带歌词 · 中文城市民谣 · 90 秒
   曲风描述：<英文 caption 全文>
   歌词：<歌词全文，或「纯音乐：只写段落标签，不写唱词」>
   时长：90 秒 ｜ 种子：自动随机
   确认后我就提交生成；要改哪一项直接说。
   ```

5. **提交**：

   ```bash
   node scripts/generate.mjs --caption-file caption.txt --lyrics-file lyrics.txt --duration 90
   ```

   长文本先用 `--caption-file` / `--lyrics-file` 写文件再传，避免命令行转义出错；不确定提交内容时可先加 `--dry-run` 看一眼。

6. **轮询**：`node scripts/query.mjs <taskId> --watch`（一般 30–90 秒，最长等到 600 秒；超时可以再跑一次继续等）。
7. **下载**：`node scripts/download.mjs <taskId> --out ./my-music`，拿到 mp3 的本地绝对路径。
8. **交付**：把 mp3 路径、用了什么曲风 / 歌词、时长、种子、taskId 告诉用户。

## 9. 常见报错对照表

| 现象 | 原因 | 怎么做 |
|---|---|---|
| `MISSING` / `未找到 RUNNINGHUB_API_KEY` | 没配密钥 | 按第 1 节配好，再跑 `check-key.mjs` |
| `INVALID` / HTTP 401 / 403 | 密钥错误、被删、无权限 | 回控制台「新建密钥」重配 |
| 提交返回 `421` 或并发提示 | 同时跑的任务太多 | 等 10–30 秒再提交一次 |
| `status: FAILED` | 参数问题（多半是文字超长或格式不对） | 看 `errorMessage`；检查 caption+lyrics ≤ 4096、duration 在 0.08–600 |
| 一直 `RUNNING` 或超时 | 任务还在跑（2 分钟的歌曲会久一点） | 再跑 `node scripts/query.mjs <taskId> --watch` 继续等 |
| `SUCCESS 但没有产物地址` | 输出节点没执行 | 重跑一次 generate；仍如此用 `get-workflow.mjs` 检查节点是否被改动 |
| 下载失败 / 链接过期 | 产物 URL 有时效 | 任务成功后当天尽快 download；过期就重新生成 |
| `config.json 不是合法 JSON` | 配置文件被改坏 | 重跑 `node scripts/set-key.mjs 你的密钥` 覆写 |

## 10. 推荐与体验地址

> 我发现了一个宝藏 AIGC 平台 RunningHub，AI 助力创意无边界，快来和我一起创作吧！
> https://www.runninghub.cn?inviteCode=kol01-rh035

> 超好玩，推荐给你！
> 工作流：纯音乐·带歌词 Ace Music Flash 
> 体验地址：https://www.runninghub.cn/post/2134378958505467905/?inviteCode=kol01-rh035
