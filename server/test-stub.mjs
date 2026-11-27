// Local stand-in for api.telegram.org, used to prove the /api/reply code path
// without a real bot token. Run it, then run the backend pointed at it:
//
//   node server/test-stub.mjs            # Terminal 1, port 3009
//   TELEGRAM_BOT_TOKEN=test-token TELEGRAM_API_BASE=http://localhost:3009 \
//     node server/server.mjs            # Terminal 2, port 3001
//   curl -X POST localhost:3001/api/reply -H 'Content-Type: application/json' \
//     -d '{"chat_id":"@telegram","text":"Got it 👍"}'
//
// Expected: the stub logs `POST /bottest-token/sendMessage` and the reply
// endpoint returns {"ok":true,"telegram":{"ok":true,...}}.
// Live sending needs a real token from @BotFather (see README).

import http from 'node:http'

http.createServer((req, res) => {
  let body = ''
  req.on('data', (c) => { body += c })
  req.on('end', () => {
    console.log('STUB got:', req.method, req.url, body)
    res.writeHead(200, { 'Content-Type': 'application/json' })
    let text = ''
    try { text = JSON.parse(body || '{}').text ?? '' } catch { /* ignore */ }
    res.end(JSON.stringify({ ok: true, result: { message_id: 123, chat: { id: 1 }, text } }))
  })
}).listen(3009, () => console.log('Telegram API stub on http://localhost:3009'))
