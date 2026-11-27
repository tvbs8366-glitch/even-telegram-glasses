// TG Glance — Telegram channels at a glance, on Even G2.
// Track 01 Messaging & News + Best Telegram Integration ($1,000).
// Read: live public channel posts via our backend (t.me/s/, no login).
// Write: quick replies + voice drafts via the Telegram Bot API
// (needs the user's own bot token; without one, replies are saved
// as drafts and the app says so — nothing is faked).

import {
  waitForEvenAppBridge,
  TextContainerProperty,
  ListContainerProperty,
  ListItemContainerProperty,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'

const API_BASE = import.meta.env.VITE_API_BASE ?? 'http://localhost:3001'
const W = 576
const H = 288

type Post = { id: string; text: string; date: string; views: string; url: string }
type ChannelDigest = { name: string; title: string; posts: Post[]; error?: string }

type Screen = 'home' | 'post' | 'reply' | 'listening' | 'saved' | 'info'

const QUICK_REPLIES = ['Got it', 'Thanks!', 'On my way', 'Sounds good']
// What actually gets sent (emoji are fine here — Telegram renders them).
const QUICK_REPLY_TEXT = ['👍 Got it', 'Thanks!', 'On my way', 'Sounds good']

const store = {
  get(key: string, fallback: string): string {
    try { return localStorage.getItem(key) ?? fallback } catch { return fallback }
  },
  set(key: string, value: string) {
    try { localStorage.setItem(key, value) } catch { /* WebView may block storage */ }
  },
}

function loadSaved(): Post[] {
  try { return JSON.parse(store.get('tgglance.saved', '[]')) as Post[] } catch { return [] }
}
function loadDrafts(): { chat: string; text: string; at: string }[] {
  try { return JSON.parse(store.get('tgglance.drafts', '[]')) } catch { return [] }
}

const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
// The glasses font has no emoji/dingbat glyphs (missing-glyph boxes), so
// strip them from DISPLAYED text only. Stored data keeps the original.
const stripEmoji = (s: string) =>
  s.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2190}-\u{21FF}]/gu, '').replace(/[ \t]{2,}/g, ' ')
// List items are rejected by the host if any item exceeds 63 BYTES
// (UTF-8), so truncate by byte length, not characters.
const truncBytes = (s: string, maxBytes: number) => {
  const enc = new TextEncoder()
  if (enc.encode(s).length <= maxBytes) return s
  let lo = 0
  let hi = s.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (enc.encode(s.slice(0, mid)).length <= maxBytes - 1) lo = mid
    else hi = mid - 1
  }
  return `${s.slice(0, lo)}…`
}
const listItem = (s: string) => truncBytes(s, 60)
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
function relTime(iso: string): string {
  const t = Date.parse(iso)
  if (!t) return ''
  const mins = Math.max(0, Math.round((Date.now() - t) / 60000))
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 48) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

const bridge = await waitForEvenAppBridge()

let screen: Screen = 'home'
let digest: ChannelDigest[] = []
let channelIdx = 0
let postIdx = 0
let saved: Post[] = loadSaved()
let listening = false
let pcmChunks: Uint8Array[] = []
let infoReturn: Screen = 'home'

function currentPost(): Post | null {
  const ch = digest[channelIdx]
  if (!ch || ch.posts.length === 0) return null
  return ch.posts[Math.min(postIdx, ch.posts.length - 1)]
}

function homeRows(): string[] {
  const rows: string[] = digest.map((c) => {
    const top = c.posts[0] ? trunc(oneLine(stripEmoji(c.posts[0].text)), 26) : c.error ? '(unreachable)' : '(no posts)'
    return listItem(`${c.name} - ${top}`)
  })
  rows.push(listItem(`Saved (${saved.length})`))
  rows.push(listItem('Refresh'))
  return rows
}

async function render() {
  if (screen === 'home') {
    await bridge.rebuildPageContainer(new RebuildPageContainer({
      containerTotalNum: 1,
      listObject: [new ListContainerProperty({
        xPosition: 0, yPosition: 0, width: W, height: H,
        borderWidth: 0, borderColor: 5, paddingLength: 4,
        containerID: 1, containerName: 'home',
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: homeRows().length, itemWidth: W,
          isItemSelectBorderEn: 1, itemName: homeRows(),
        }),
      })],
    }))
    return
  }

  if (screen === 'post') {
    const post = currentPost()
    const ch = digest[channelIdx]
    const body = post
      ? `${ch?.title ?? ch?.name ?? ''} - ${relTime(post.date)} - ${post.views} views\n\n${trunc(stripEmoji(post.text), 780)}`
      : 'No posts in this channel yet.'
    const isSaved = post ? saved.some((s) => s.id === post.id) : false
    await bridge.rebuildPageContainer(new RebuildPageContainer({
      containerTotalNum: 2,
      textObject: [new TextContainerProperty({
        xPosition: 0, yPosition: 0, width: W, height: 180,
        borderWidth: 0, borderColor: 5, paddingLength: 4,
        containerID: 2, containerName: 'post',
        // Display-only: the page may have only ONE event-capturing
        // container, and that is the action list below.
        content: body, isEventCapture: 0,
      })],
      listObject: [new ListContainerProperty({
        xPosition: 0, yPosition: 180, width: W, height: 108,
        borderWidth: 0, borderColor: 5, paddingLength: 4,
        containerID: 3, containerName: 'actions',
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: 4, itemWidth: W, isItemSelectBorderEn: 1,
          itemName: ['Reply', isSaved ? 'Saved - tap to remove' : 'Save for later', 'Next post', 'Back'].map(listItem),
        }),
      })],
    }))
    return
  }

  if (screen === 'reply') {
    await bridge.rebuildPageContainer(new RebuildPageContainer({
      containerTotalNum: 1,
      listObject: [new ListContainerProperty({
        xPosition: 0, yPosition: 0, width: W, height: H,
        borderWidth: 0, borderColor: 5, paddingLength: 4,
        containerID: 4, containerName: 'reply',
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: QUICK_REPLIES.length + 2, itemWidth: W, isItemSelectBorderEn: 1,
          itemName: [...QUICK_REPLIES, 'Voice reply', 'Back'].map(listItem),
        }),
      })],
    }))
    return
  }

  if (screen === 'listening') {
    await bridge.rebuildPageContainer(new RebuildPageContainer({
      containerTotalNum: 1,
      textObject: [new TextContainerProperty({
        xPosition: 0, yPosition: 0, width: W, height: H,
        borderWidth: 0, borderColor: 5, paddingLength: 4,
        containerID: 5, containerName: 'listening',
        content: 'Listening...\n\nSpeak your reply, then tap to stop.',
        isEventCapture: 1,
      })],
    }))
    return
  }

  if (screen === 'saved') {
    const rows = saved.length === 0
      ? ['(nothing saved yet)', 'Back']
      : [...saved.map((p) => listItem(trunc(oneLine(p.text), 48))), 'Back']
    await bridge.rebuildPageContainer(new RebuildPageContainer({
      containerTotalNum: 1,
      listObject: [new ListContainerProperty({
        xPosition: 0, yPosition: 0, width: W, height: H,
        borderWidth: 0, borderColor: 5, paddingLength: 4,
        containerID: 6, containerName: 'saved',
        isEventCapture: 1,
        itemContainer: new ListItemContainerProperty({
          itemCount: rows.length, itemWidth: W, isItemSelectBorderEn: 1, itemName: rows,
        }),
      })],
    }))
    return
  }

  // info
  await bridge.rebuildPageContainer(new RebuildPageContainer({
    containerTotalNum: 1,
    textObject: [new TextContainerProperty({
      xPosition: 0, yPosition: 0, width: W, height: H,
      borderWidth: 0, borderColor: 5, paddingLength: 4,
      containerID: 7, containerName: 'info',
      content: infoText, isEventCapture: 1,
    })],
  }))
}

let infoText = ''
function showInfo(text: string, ret: Screen) {
  infoText = text
  infoReturn = ret
  screen = 'info'
  void render()
}

async function loadDigest() {
  try {
    const res = await fetch(`${API_BASE}/api/digest`)
    if (!res.ok) throw new Error(`backend ${res.status}`)
    const data = await res.json()
    digest = (data.channels ?? []) as ChannelDigest[]
  } catch (e) {
    digest = []
    showInfo(
      `Cannot reach the backend.\n\nStart it first:\n  npm run server\n\n(${String((e as Error).message ?? e)})`,
      'home',
    )
  }
}

async function sendReply(text: string) {
  const post = currentPost()
  const chat = post ? `@${digest[channelIdx]?.name ?? ''}` : ''
  try {
    const res = await fetch(`${API_BASE}/api/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text }),
    })
    const data = await res.json()
    if (res.ok && data.ok) {
      showInfo(`Sent ✓\n\n"${text}"\n→ ${chat}`, 'post')
      return
    }
    // No bot token (or send failed): keep it as a draft, say so plainly.
    const drafts = loadDrafts()
    drafts.push({ chat, text, at: new Date().toISOString() })
    store.set('tgglance.drafts', JSON.stringify(drafts))
    showInfo(
      `Draft saved ✓\n\n"${text}"\n→ ${chat}\n\nSending needs your own Telegram bot.\n2 min in @BotFather, then set\nTELEGRAM_BOT_TOKEN and restart.`,
      'post',
    )
  } catch {
    const drafts = loadDrafts()
    drafts.push({ chat, text, at: new Date().toISOString() })
    store.set('tgglance.drafts', JSON.stringify(drafts))
    showInfo(`Draft saved ✓ (backend unreachable)\n\n"${text}"`, 'post')
  }
}

function toggleSave() {
  const post = currentPost()
  if (!post) return
  const i = saved.findIndex((s) => s.id === post.id)
  if (i >= 0) saved.splice(i, 1)
  else saved.push(post)
  store.set('tgglance.saved', JSON.stringify(saved))
  void render()
}

function nextPost() {
  const ch = digest[channelIdx]
  if (!ch || ch.posts.length === 0) return
  postIdx = (postIdx + 1) % ch.posts.length
  void render()
}

async function startListening() {
  screen = 'listening'
  pcmChunks = []
  listening = true
  await render()
  await bridge.audioControl(true)
}

async function stopListening() {
  listening = false
  await bridge.audioControl(false)
  const total = pcmChunks.reduce((n, c) => n + c.length, 0)
  if (total === 0) {
    showInfo('No audio captured.\n\nTry a quick reply instead.', 'reply')
    return
  }
  // Wrap raw 16 kHz 16-bit mono PCM in a minimal WAV header for the STT endpoint.
  const pcm = new Uint8Array(total)
  let off = 0
  for (const c of pcmChunks) { pcm.set(c, off); off += c.length }
  const wav = new Uint8Array(44 + pcm.length)
  const view = new DataView(wav.buffer)
  const writeStr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)) }
  writeStr(0, 'RIFF'); view.setUint32(4, 36 + pcm.length, true); writeStr(8, 'WAVE')
  writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true)
  view.setUint16(22, 1, true); view.setUint32(24, 16000, true); view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  writeStr(36, 'data'); view.setUint32(40, pcm.length, true)
  wav.set(pcm, 44)
  try {
    const res = await fetch(`${API_BASE}/api/stt`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/wav' },
      body: wav as unknown as BodyInit,
    })
    const data = await res.json()
    if (res.ok && data.text) {
      await sendReply(String(data.text))
    } else {
      showInfo('Voice needs an STT service.\nSet WHISPER_API_URL on the backend.\n\nQuick replies work without it.', 'reply')
    }
  } catch {
    showInfo('Voice needs an STT service.\nSet WHISPER_API_URL on the backend.\n\nQuick replies work without it.', 'reply')
  }
}

// ---- boot: loading page, then the real home list ----
await bridge.createStartUpPageContainer(new CreateStartUpPageContainer({
  containerTotalNum: 1,
  textObject: [new TextContainerProperty({
    xPosition: 0, yPosition: 0, width: W, height: H,
    borderWidth: 0, borderColor: 5, paddingLength: 4,
    containerID: 1, containerName: 'home',
    content: 'TG Glance\n\nLoading your Telegram digest…',
    isEventCapture: 1,
  })],
}))

await loadDigest()
if (screen === 'home') await render()

// ---- events ----
function eventTypeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

const unsubscribe = bridge.onEvenHubEvent((event) => {
  // Note: protobuf omits zero-value fields on the wire, so a list event
  // with NO currentSelectItemIndex means index 0 — it is still a real
  // selection, not "no selection".
  // Microphone audio frames.
  if (event.audioEvent?.audioPcm) {
    if (listening) pcmChunks.push(event.audioEvent.audioPcm)
    return
  }

  // List taps. A missing index means 0 (protobuf omits zero values).
  const list = event.listEvent
  if (list) {
    const idx = list.currentSelectItemIndex ?? 0
    if (list.containerID === 1) { // home
      if (idx < digest.length) {
        if (digest[idx].posts.length === 0) {
          showInfo(`${digest[idx].name}\n\nNo posts right now.\nTry Refresh.`, 'home')
          return
        }
        channelIdx = idx; postIdx = 0; screen = 'post'; void render()
      } else if (idx === digest.length) { screen = 'saved'; void render() }
      else { void loadDigest().then(() => { if (screen === 'home') void render() }) }
      return
    }
    if (list.containerID === 3) { // post actions
      if (idx === 0) { screen = 'reply'; void render() }
      else if (idx === 1) toggleSave()
      else if (idx === 2) nextPost()
      else { screen = 'home'; void render() }
      return
    }
    if (list.containerID === 4) { // reply options
      if (idx < QUICK_REPLIES.length) void sendReply(QUICK_REPLY_TEXT[idx])
      else if (idx === QUICK_REPLIES.length) void startListening()
      else { screen = 'post'; void render() }
      return
    }
    if (list.containerID === 6) { // saved
      if (saved.length === 0 || idx === saved.length) { screen = 'home'; void render(); return }
      const post = saved[idx]
      const chIdx = digest.findIndex((c) => c.posts.some((p) => p.id === post.id))
      if (chIdx >= 0) {
        channelIdx = chIdx
        postIdx = digest[chIdx].posts.findIndex((p) => p.id === post.id)
      } else {
        digest = [{ name: 'saved', title: 'Saved', posts: [post] }, ...digest]
        channelIdx = 0; postIdx = 0
      }
      screen = 'post'; void render()
      return
    }
    return
  }

  // Tap / double-tap (sys + text envelopes).
  const sysType = eventTypeOf(event.sysEvent)
  const textType = eventTypeOf(event.textEvent)
  if (sysType === OsEventTypeList.DOUBLE_CLICK_EVENT || textType === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    if (screen === 'home') {
      bridge.shutDownPageContainer(1) // required exit-confirm on the root page
    } else if (screen === 'listening') {
      void stopListening()
    } else {
      screen = 'home'; void render()
    }
    return
  }
  if (sysType === OsEventTypeList.CLICK_EVENT || textType === OsEventTypeList.CLICK_EVENT) {
    if (screen === 'post') nextPost()
    else if (screen === 'listening') void stopListening()
    else if (screen === 'info') { screen = infoReturn; void render() }
    return
  }

  if (sysType === OsEventTypeList.SYSTEM_EXIT_EVENT || sysType === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    unsubscribe()
  }
})
