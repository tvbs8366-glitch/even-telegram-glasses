# TG Glance — 演示视频脚本（3 分钟内，无声录屏 + 字幕）

> 用户不能说话，所以视频全程无声：录模拟器操作画面，配中英双语字幕。
> 录制：Xvfb 下跑模拟器 + 后端，ffmpeg 录 x11 画面；或 Playwright 录 Vite 页面。
> 目标时长：2 分 30 秒左右。

## 分镜

### 0:00–0:15 开场（字幕）
- 画面：模拟器窗口，576×288 绿色画布，Home 列表（4 个频道 + 最新标题）。
- 字幕 EN：`Your Telegram channels — at a glance, on your glasses.`
- 字幕 ZH：`你关注的 Telegram 频道，一眼看完，不用掏手机。`

### 0:15–0:50 读：摘要与全文（字幕）
- 画面：点 `telegram` → 帖子全文（标题、时间、阅读量）；点一下 → 下一条帖子。
- 字幕 EN：`Live posts from public channels. No login, no phone number.`
- 字幕 ZH：`公开频道的实时帖子，不用登录，不用手机号。`

### 0:50–1:20 写：快捷回复（字幕）
- 画面：点 `💬 Reply` → 快捷回复列表 → 点 `👍 Got it`。
- 画面：弹出提示 `Draft saved ✓ — sending needs your own bot (2 min in @BotFather)`。
- 字幕 EN：`One tap replies. With your own bot token, it sends for real.`
- 字幕 ZH：`点一下就回复。接上你自己的 bot，就能真的发出去。`
- （诚实说明：我们没有 Telegram 账号建 bot，所以视频里演示到“草稿已保存”这一步，并用字幕说明原因。）

### 1:20–1:50 写：语音回复（字幕）
- 画面：点 `🎤 Voice reply` → `Listening…` → 点一下停止 → 提示需要 STT 服务。
- 字幕 EN：`Voice reply records from the glasses mic. Transcription plugs into any Whisper endpoint.`
- 字幕 ZH：`语音回复用眼镜麦克风录音，转文字接任何 Whisper 接口。`

### 1:50–2:20 收藏与架构（字幕）
- 画面：点 `☆ Save for later` → 回 Home → 点 `★ Saved (1)` → 看到收藏的帖子。
- 画面（切到终端/架构图）：`G2 → Even Hub WebView → backend → t.me/s + Bot API`。
- 字幕 EN：`Save the good ones. A tiny backend does the Telegram work — the glasses just show it.`
- 字幕 ZH：`好的帖子先收藏。一个小后端负责 Telegram，眼镜只负责显示。`

### 2:20–2:30 结尾（字幕）
- 画面：GitHub 仓库页 + DoraHacks 提交页。
- 字幕 EN：`TG Glance — Telegram, at a glance. Built for Even G2.`
- 字幕 ZH：`TG Glance —— Telegram，一眼看完。为 Even G2 而做。`

## 录制清单
- [ ] 后端跑在 :3001（`npm run server`），Vite 跑在 :5173（`npm run dev`）
- [ ] 模拟器 `npm run simulate`，窗口放大到 576×288 画布清晰可见
- [ ] 录之前先刷新一次摘要，保证画面里是当天的真帖子
- [ ] ffmpeg：`ffmpeg -f x11grab -r 30 -s 1280x800 -i :99 -c:v libx264 demo.mp4`
- [ ] 字幕：用上面文案做 SRT（EN 一行 + ZH 一行），烧进视频或挂 YouTube 字幕
