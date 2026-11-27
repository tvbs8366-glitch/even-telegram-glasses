# TG Glance — your Telegram channels, at a glance, on Even G2

**Heads Up: Even Realities Hackathon** (DoraHacks) · Track 01 Messaging & News ·
competing for **Best Telegram Integration ($1,000)**.

You follow Telegram channels all day — news, crypto, your communities.
TG Glance puts them on your G2 glasses: one glance shows the latest post
from each channel you follow. Tap to read, tap to reply, save the good
ones for later. No phone in your hand.

## Demo video (2:16, silent, EN + ZH subtitles)

[`docs/demo/tg-glance-demo.mp4`](docs/demo/tg-glance-demo.mp4) — recorded in the
free Even Hub simulator with live channel data: home digest → full post →
quick reply (saved as a draft — no bot token was available) → voice reply →
save for later → Saved list. Subtitles: [`docs/demo/tg-glance-demo.srt`](docs/demo/tg-glance-demo.srt).

## What it does

- **Digest (read):** the home screen lists your channels with the latest
  headline each. Tap a channel to read the full post on the 576×288
  monochrome display. Tap again for the next post.
- **Quick reply (write):** one tap sends `👍 Got it`, `Thanks!`,
  `On my way` or `Sounds good` — no dictation, no keyboard.
- **Voice reply (write):** tap the mic, speak, tap to stop. The glasses
  record raw mic audio; the backend transcribes it (bring your own
  Whisper-compatible endpoint) and sends it as your reply.
- **Save for later:** star a post; it stays on the glasses in Saved.

## How Telegram works here — and what needs an account

**Reading needs nothing.** Public channel posts are fetched live from the
public `t.me/s/<channel>` preview pages by the bundled backend
(`server/server.mjs`). No Telegram login, no phone number, no API key.
Open the app and it works.

**Sending needs your own bot (2 minutes).** Telegram only lets bots send
messages, and only the bot's owner can create one:

1. In Telegram, talk to `@BotFather` → `/newbot` → copy the token.
2. Add the bot to the chat/channel you want to reply in.
3. Start the backend with `TELEGRAM_BOT_TOKEN=<token> npm run server`.

Without a token, replies are **saved as drafts on the device** and the app
says so on screen — nothing is faked. The send code path (Bot API
`sendMessage`) is implemented and tested against a local stub of the
Telegram API (see `server/test-stub.mjs`).

Voice transcription is the same deal: set `WHISPER_API_URL` to any
Whisper-compatible endpoint (plus `WHISPER_API_KEY` if it needs one).
Without it, the app tells you and offers quick replies instead.

## Run it (no glasses needed)

```bash
npm install

# Terminal 1 — backend (Telegram digest + replies), port 3001
npm run server

# Terminal 2 — G2 app dev server, port 5173
npm run dev

# Terminal 3 — free Even Hub simulator (renders the 576×288 lens view)
npm run simulate
```

Click in the simulator to tap; double-click to go back (on Home, to exit).
Edit `src/main.ts` — Vite hot-reloads into the simulator.

To change channels, edit `DEFAULT_CHANNELS` in `server/server.mjs`
(defaults: `telegram`, `durov`, `toncoin`, `BinanceAnnouncements`).

## Testing (verified 2026-11-26 in the free simulator)

The simulator has a headless automation API (`--automation-port 9898`):

```bash
# Xvfb display, backend :3001, Vite :5173, then:
node node_modules/@evenrealities/evenhub-simulator/bin/index.js \
  --automation-port 9898 http://localhost:5173

curl http://127.0.0.1:9898/api/ping            # pong
curl -X POST http://127.0.0.1:9898/api/input \
  -H 'Content-Type: application/json' -d '{"action":"click"}'
curl http://127.0.0.1:9898/api/screenshot/glasses -o shot.png   # 576x288 RGBA
curl http://127.0.0.1:9898/api/console          # webview logs + errors
```

Verified end to end: Home digest (live data) → open post → Reply list →
quick reply → backend 501 → draft saved + bot-token hint; Save toggles;
voice screen opens, tap to stop falls back honestly with no mic audio;
double-click returns Home. Zero validation warnings, zero console errors.
Screenshots: `docs/sim-shots/`.

Simulator notes that cost real debugging time: list items are rejected
past 63 UTF-8 bytes; only one event-capturing container per page;
protobuf omits zero values (a list event with no index means index 0);
the simulator's `up` often emits no event (drive with down+click);
Vite HMR does not reliably reload the simulator webview — restart the
simulator after code changes.

## Package for the store

```bash
npm run pack   # builds dist/ and produces the .ehpk
```

## What existed before Nov 23, 2026

Only the official Even Hub `minimal` template, the public Even Hub SDK,
and the Telegram Bot API docs. All TG Glance code (app, backend, parser,
reply/voice flows) was written during the hackathon.

## Feature requests (things the APIs we used were missing)

1. Telegram: a **read-only public API for channel posts** (no scraping of
   preview pages) with stable IDs and pagination.
2. Telegram: a way for an app to send a message **as the user** with a
   scoped permission, without running a bot — bots can't reply in
   channels/groups the user merely reads.
3. Even Hub SDK: a **font-size control** for text containers (headlines
   vs body text on 576×288).
4. Even Hub SDK: a **built-in speech-to-text** hook (even a
   bring-your-own-key one) instead of raw PCM + a self-hosted service.
5. Even Hub: **background refresh** — let a digest app update while
   closed, so opening it shows fresh posts instead of a loading screen.

## Prize / payout notes

Cash prizes are paid in **USDT on TON within 7 days of Demo Day (Dec 3, 2026),
no KYC needed** (confirmed on the DoraHacks detail page, 2026-11-26). That
means a **TON wallet address** is needed to receive a prize — an EVM address
cannot receive USDT on TON. Our EVM wallet for the builder identity is
`0x32b1EEE30eA2121f4dEe2E32B065d94bCEF3847C`; a TON wallet (e.g. Tonkeeper,
free, no phone number needed) will be set up if the project places.
