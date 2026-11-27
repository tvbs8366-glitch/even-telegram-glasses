// TG Glance — backend (zero dependencies, Node >= 20)
// Serves live Telegram data to the G2 app. No login, no phone, no keys
// needed for reading: public channel posts come from the public t.me/s/
// preview pages. Sending needs TELEGRAM_BOT_TOKEN (BotFather, 2 min).

import http from 'node:http'

const PORT = Number(process.env.PORT ?? 3001)
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? ''
const API_BASE = process.env.TELEGRAM_API_BASE ?? 'https://api.telegram.org'
const DEFAULT_CHANNELS = ['telegram', 'durov', 'toncoin', 'BinanceAnnouncements']
const CACHE_TTL_MS = 90_000
const FETCH_TIMEOUT_MS = 10_000

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

const cache = new Map() // channel -> { at, data }

function stripTags(html) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseChannelPage(name, html) {
  const titleMatch = html.match(/<meta property="og:title" content="([^"]*)"/)
  const title = titleMatch ? titleMatch[1].trim() : name
  const posts = []
  const blocks = html.split('tgme_widget_message_wrap')
  for (const block of blocks.slice(1)) {
    const postMatch = block.match(/data-post="([^"]+)"/)
    const dateMatch = block.match(/<time datetime="([^"]+)"/)
    const textMatch = block.match(/<div class="tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)
    const viewsMatch = block.match(/tgme_widget_message_views">([^<]*)</)
    if (!postMatch || !textMatch) continue
    const text = stripTags(textMatch[1])
    if (!text) continue
    posts.push({
      id: postMatch[1],
      text: text.slice(0, 600),
      date: dateMatch ? dateMatch[1] : '',
      views: viewsMatch ? viewsMatch[1].trim() : '',
      url: `https://t.me/${postMatch[1]}`,
    })
    if (posts.length >= 20) break
  }
  return { name, title, posts }
}

async function fetchChannel(name) {
  const hit = cache.get(name)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(`https://t.me/s/${encodeURIComponent(name)}`, {
      headers: { 'User-Agent': UA },
      signal: ctrl.signal,
    })
    if (!res.ok) throw new Error(`t.me returned ${res.status}`)
    const html = await res.text()
    const data = parseChannelPage(name, html)
    cache.set(name, { at: Date.now(), data })
    return data
  } finally {
    clearTimeout(timer)
  }
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return {}
  try { return JSON.parse(raw) } catch { return {} }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`)
    if (req.method === 'OPTIONS') {
      // CORS preflight: the app POSTs JSON (a non-simple request), so the
      // browser asks first. Answer with the same CORS headers or the
      // real request is blocked.
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      })
      res.end()
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, time: new Date().toISOString(), botConfigured: Boolean(BOT_TOKEN) })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/channels') {
      sendJson(res, 200, { channels: DEFAULT_CHANNELS })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/digest') {
      const names = (url.searchParams.get('channels') || DEFAULT_CHANNELS.join(','))
        .split(',').map(s => s.trim()).filter(Boolean).slice(0, 8)
      const channels = []
      for (const name of names) {
        try {
          channels.push(await fetchChannel(name))
        } catch (e) {
          channels.push({ name, title: name, posts: [], error: String(e.message ?? e) })
        }
      }
      sendJson(res, 200, { generatedAt: new Date().toISOString(), channels })
      return
    }

    if (req.method === 'POST' && url.pathname === '/api/reply') {
      const body = await readBody(req)
      const chatId = String(body.chat_id ?? body.chatId ?? '').trim()
      const text = String(body.text ?? '').trim()
      if (!chatId || !text) { sendJson(res, 400, { ok: false, error: 'chat_id and text are required' }); return }
      if (!BOT_TOKEN) {
        sendJson(res, 501, {
          ok: false,
          error: 'bot_not_configured',
          hint: 'Sending needs your own Telegram bot: talk to @BotFather, create a bot, set TELEGRAM_BOT_TOKEN and restart. Reading works without it.',
        })
        return
      }
      const tg = await fetch(`${API_BASE}/bot${BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      })
      const data = await tg.json().catch(() => ({}))
      sendJson(res, tg.ok ? 200 : 502, { ok: tg.ok, telegram: data })
      return
    }

    if (req.method === 'POST' && url.pathname === '/api/stt') {
      // Voice transcription plugs in here. Bring your own Whisper-compatible
      // endpoint via WHISPER_API_URL (+ optional WHISPER_API_KEY). No key is
      // bundled; without one the app falls back to quick replies.
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const audio = Buffer.concat(chunks)
      const whisperUrl = process.env.WHISPER_API_URL ?? ''
      if (!whisperUrl || audio.length === 0) {
        sendJson(res, 501, {
          ok: false,
          error: 'stt_not_configured',
          hint: 'Set WHISPER_API_URL to a Whisper-compatible endpoint to enable voice replies. Quick replies work without it.',
        })
        return
      }
      const form = new FormData()
      form.append('file', new Blob([audio], { type: 'audio/wav' }), 'voice.wav')
      form.append('model', process.env.WHISPER_MODEL ?? 'whisper-1')
      const headers = {}
      if (process.env.WHISPER_API_KEY) headers.Authorization = `Bearer ${process.env.WHISPER_API_KEY}`
      const stt = await fetch(whisperUrl, { method: 'POST', headers, body: form })
      const data = await stt.json().catch(() => ({}))
      sendJson(res, stt.ok ? 200 : 502, { ok: stt.ok, text: data.text ?? '', raw: data })
      return
    }

    if (req.method === 'GET' && url.pathname === '/') {
      sendJson(res, 200, { service: 'tg-glance-backend', endpoints: ['/api/health', '/api/channels', '/api/digest', '/api/reply', '/api/stt'] })
      return
    }

    sendJson(res, 404, { ok: false, error: 'not_found' })
  } catch (e) {
    sendJson(res, 500, { ok: false, error: String(e.message ?? e) })
  }
})

server.listen(PORT, () => {
  console.log(`TG Glance backend on http://localhost:${PORT} (bot configured: ${Boolean(BOT_TOKEN)})`)
})
