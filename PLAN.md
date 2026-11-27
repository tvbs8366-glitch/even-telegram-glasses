# TG Glance — 方案与进度（2026-11-26）

## 点子（一句话）
**Telegram 频道速览上眼镜**：你关注的 Telegram 频道（新闻、币圈、社区），
最新帖子一眼看完，点一下读全文，点一下回消息。不用掏手机。

## 为什么选这个（冲“最佳 Telegram 集成”$1,000）
- 比赛最看重“read and write”（读+写，20%）和“真实账号真实数据，不是 mock”（技术执行，20%）。
- **读是真的**：后端实时抓公开频道 t.me/s/ 预览页，零登录、零手机号、零 API key，
  打开就用。今天已验证：telegram / durov / toncoin / BinanceAnnouncements 四个频道，
  每个 20 条真帖子（含时间、阅读量）。
- **写是全的**：快捷回复（👍/Thanks!/On my way）+ 语音回复（眼镜麦克风录音 → Whisper 转文字 → 发出）。
  发送走 Telegram Bot API，需要用户自己的 bot token（@BotFather 两分钟建好）。
  没有 token 时，回复存为草稿并在屏幕上明说——不造假。
- 屏幕 576×288 单色绿：只做“一眼一件事”，符合官方设计要求。

## 诚实说明：手机号限制
- 用户没有电话号码，登不了 Telegram，所以**没法自己建 bot、没法拿真 token**。
- 因此现场发送路径用本地 stub 测通（Bot API 请求形状正确），读路径用真数据。
- README 里写明了这一点，并给出两分钟建 bot 的步骤；评委/用户有 Telegram 账号即可完整体验发送。
- 奖金链与 KYC：DoraHacks 页面只写“Demo Day 后 7 天内以 USDT 支付”，没写哪条链、要不要 KYC，
  需在比赛群里问主办方。用户已有 EVM 钱包 0x32b1EEE30eA2121f4dEe2E32B065d94bCEF3847C 可收 USDT。

## 架构
```
G2 眼镜 (576×288) ⇄ Even Hub App (WebView) ⇄ Vite 应用 (src/main.ts, SDK)
                                        ↕ fetch http://localhost:3001
                              后端 server/server.mjs (零依赖 Node)
                                        ↕
                    t.me/s/<频道> 公开页（读） / api.telegram.org（发，需 token）
```

## 已完成（本轮）
- [x] 调研：DoraHacks 规则、赛道、评分；Even Hub SDK/模拟器/模板；Telegram 集成方式
- [x] 脚手架：官方 minimal 模板 + SDK 0.0.10 + CLI 0.1.14 + 模拟器 0.7.3，npm install 通过
- [x] 后端 server/server.mjs：/api/health、/api/channels、/api/digest（真数据已验证）、
      /api/reply（无 token 返回 501 + 提示；有 token 走 Bot API sendMessage）、/api/stt（接 Whisper 兼容接口）
- [x] /api/digest 真数据验证：telegram、durov 各 20 条真帖子
- [x] /api/reply 发送路径验证：本地 stub 收到正确请求 POST /bottest-token/sendMessage
- [x] G2 应用 src/main.ts：Home 摘要列表、帖子全文、快捷回复、语音录音（PCM→WAV→/api/stt）、
      收藏（localStorage）、草稿（无 token 时保存并明示）、双击返回/退出
- [x] app.json：包名 com.tvbs8366.tgglance，network 白名单 + g2-microphone 权限
- [x] README（含赛前已有声明、5 条 feature requests、奖金说明）、.gitignore、DEMO_SCRIPT.md
- [x] **模拟器端到端实测通过（2026-11-26 15:17 PST，Xvfb + automation API）**：
      Home 摘要（真数据）→ 点 telegram → 帖子全文（Telegram News，1.75M views）→ Reply 列表
      → 点 Got it → 后端 501 → 草稿已保存 + 建 bot 提示；收藏切换正常；语音界面正常
      （无麦克风音频时提示 "No audio captured"）；双击回 Home；全程 0 校验警告、0 控制台错误。
      截图证据：docs/sim-shots/（01-home、02-post、03-reply、04-draft、05-listening）。
- [x] 修掉 5 个真 bug（见下“模拟器实测发现”）

## 模拟器实测发现（已修，都是真问题）
1. **列表项超过 63 字节会被拒**：模拟器校验 `list item text length 71 exceeds limit of 63 bytes`，
   导致整个 rebuild 失败、界面卡在 Loading。修：所有 list 文案按 UTF-8 字节截到 60（truncBytes）。
2. **一页只能有一个可捕获事件的容器**：帖子页同时给 text 和 list 设 isEventCapture:1，
   校验报 `multiple event listeners (2) not allowed`，rebuild 被拒。修：text 容器只显示（capture 0），
   操作全走下面的 action list。
3. **protobuf 会省略 0 值**：list 事件里 currentSelectItemIndex=0 会被省略（和 CLICK_EVENT=0 一个道理），
   所以“没有 index”= 选了第 0 项，不是“没选”。修：`?? 0`。注意：不要用“记住上次 index”做后备，
   那会在 up/down 后选错频道（已验证会错选 durov）。另：模拟器里 up 经常不发事件，down/click 才发；
   演示视频里用 down+click 导航，别用 up。
4. **CORS 预飞行缺响应头**：后端 OPTIONS 只回 204 没带 CORS 头，浏览器拦截了 POST /api/reply。
   修：OPTIONS 也带 Allow-Origin/Methods/Headers。GET 摘要不受影响（简单请求不预检）。
5. **Vite HMR 在模拟器 webview 里不热更新**：改完代码后模拟器仍跑旧模块（甚至跑过中间 broken 版，
   报 `Can't find variable: lastListIndex`）。教训：并行多次改文件时，Vite 可能serve中间态；
   改完后必须**重启模拟器**再测，不要信 HMR。

## 待做（下一轮）
- [x] `npm run build` 编译验证（tsc + vite）——通过
- [x] 模拟器实测——通过（见上）
- [ ] （可选）本地免费 STT：试 @xenova/transformers 的 whisper-tiny，让语音回复不依赖外部 key；
      若太重则保持现状（quick replies 为主，语音走可插拔接口）
- [x] 录 3 分钟无声演示视频——**已完成 2026-11-26 16:14 PST**：`docs/demo/tg-glance-demo.mp4`
      （2:16，1152×756，H.264，2.3MB，无声，中英字幕烧录；字幕文件 docs/demo/tg-glance-demo.srt/.ass）。
      录制方法：ffmpeg x11grab 录 Xvfb :99 全屏（1280×800），自动化 API 驱动（down+click），
      后期裁到眼镜窗口（660,0,576×328）放大 2 倍 + 底部 100px 黑条放字幕。
      注意：`/api/screenshot/glasses` 和 `/api/console` 在本轮的模拟器实例里返回过期数据
      （空白绿屏/旧日志），但 X11 画面和输入 API 正常——以后录屏/截图直接用 X11。
      另：后端曾因代理凭证过期抓不到 t.me（4 频道全 abort），重启后端即恢复（3.6s 抓回 20 条/频道）。
      模拟器 native 进程杀 wrapper 杀不掉，要杀 native 二进制本身；localStorage（收藏/草稿）重启后仍在。
- [x] `npm run pack` 打包验证——通过：`tg-glance.ehpk`（33KB，已进仓库）
- [ ] 建公开 GitHub 仓库 tvbs8366-glitch/even-telegram-glasses 并推送——**卡住**：
      本地仓库已建好并提交（commit 3993e1f，含视频 + .ehpk + 截图）。
      GitHub App 的 create_repository 调了两次都没建成：第一次服务重启中断，
      第二次要用户在审批卡上点批准（用户在休息，没人点，超时作废）。
      gh CLI 未登录。**只能走浏览器在 github.com 网页上建库（公开、空仓库、不加 README），
      建好后 `git remote add origin https://github.com/tvbs8366-glitch/even-telegram-glasses.git
      && git push -u origin main`。**
- [ ] DoraHacks 上注册队伍并提交——**待仓库建好后走浏览器**：https://dorahacks.io/hackathon/even-realities/detail
      （需登录 dorahacks.io，队名/项目简介 + 公开仓库链接 + 演示视频链接）。
      截止 11-29 23:59 迪拜时间（北京时间 11-30 03:59）。提交要求：公开仓库链接（必填）、
      演示视频（必填，≤3 分钟）、简介；.ehpk 可选。目标：Best Telegram Integration $1,000 + 01 赛道。
- [x] 奖金链与 KYC——**已确认（不用问组织者了）**：DoraHacks 详情页原文
      “Cash is paid in USDT on TON within 7 days of Demo Day, no KYC needed.”
      奖金是 TON 链上的 USDT、不用 KYC。注意：领奖要一个 TON 钱包地址
      （EVM 地址收不了 TON 上的 USDT；Tonkeeper 免费、不用手机号，中了再建）。
      已更新进 README 的 Prize / payout notes。
