// Аудит безопасности (декабрь 2026): регрессионные проверки бота на локальной копии — подменённые Telegram и Remnawave,
// хранилище в памяти. Запуск: node tests/check-security.mjs
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const errs = [], fail = m => { errs.push(m); console.log('::error::' + m) }
const sent = [], patches = [], subs = new Set([6002, 6003, 6004]) // у этих «друзей» есть действующая подписка
globalThis.fetch = async (url, init = {}) => {
  url = String(url)
  if (url.includes('tg/bot.json')) return new Response(JSON.stringify({ features: { invite: true, refbonus: true, forward: true, followup: true, adstats: true }, refBonus: { every: 3, days: 7, auto: true } }))
  if (url.includes('by-telegram-id/')) { const id = +url.split('/').pop(); return new Response(JSON.stringify({ response: subs.has(id) || id === 777 ? [{ uuid: 'u-' + id, status: 'ACTIVE', expireAt: new Date(Date.now() + 864e5).toISOString() }] : [] })) }
  if (url.endsWith('/api/users') && init.method === 'PATCH') { patches.push(JSON.parse(init.body)); return new Response('{"response":{}}') }
  if (url.includes('api.telegram.org')) { const b = JSON.parse(init.body || '{}'); sent.push([url.split('/').pop(), b.chat_id, b.text]); return new Response(JSON.stringify({ ok: true, result: { message_id: 1, username: 't_bot' } })) }
  return new Response('{}', { status: 404 })
}
const store = new Map()
const env = { BOT_TOKEN: '1:test', WEBHOOK_SECRET: 'test-secret-word-123', OWNER_ID: '1', REMNA_URL: 'https://panel.test', REMNA_TOKEN: 'x',
  APEX_KV: { get: async k => store.get(k) ?? null, put: async (k, v) => store.set(k, String(v)), delete: async k => store.delete(k), list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } }
const w = (await import(pathToFileURL(path.join(ROOT, 'tools/tg-bot/worker.js')).href + '?sec')).default
const tgUpd = u => w.fetch(new Request('https://bot.test/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify(u) }), env)
const start = (id, text) => tgUpd({ update_id: id, message: { message_id: id, chat: { id, type: 'private' }, from: { id, first_name: 'u' + id }, text } })

// H2: 6 новых аккаунтов без подписки — бонуса нет; 3 друга с подпиской — один бонус; старый пользователь не засчитывается
for (let id = 5001; id <= 5006; id++) await start(id, '/start ref_777')
if (patches.length) fail('H2: бонус за аккаунты без подписки')
await start(8000, '/start'); store.set('u:8000', JSON.stringify({ ...JSON.parse(store.get('u:8000')), first: Date.now() - 864e5 })); await start(8000, '/start ref_777')
if (JSON.parse(store.get('refl:777') || '[]').includes(8000)) fail('H2: старый пользователь засчитан как приглашённый')
for (const id of subs) await start(id, '/start ref_777')
if (patches.filter(p => p.uuid === 'u-777').length !== 1) fail('H2: за 3 друзей с подпиской должен быть ровно 1 бонус, было ' + patches.length)

// H1: подпись v2 — содержимое, адрес и одноразовость
const sign = (p, body, ts = String(Date.now())) => ({ 'x-ts': ts, 'x-sig': crypto.createHmac('sha256', env.WEBHOOK_SECRET).update(`v2\n${ts}\nPOST\n${p}\n${crypto.createHash('sha256').update(body).digest('hex')}`).digest('hex') })
const post = (p, h, body) => w.fetch(new Request('https://bot.test' + p, { method: 'POST', headers: h, body }), env)
{ const ts = String(Date.now()), old = { 'x-ts': ts, 'x-sig': crypto.createHmac('sha256', env.WEBHOOK_SECRET).update(ts).digest('hex') }
  if ((await post('/api/admin', old, '{"act":"msg","uid":42,"text":"x"}')).status !== 403) fail('H1: старая подпись (только время) принята') }
{ const h = sign('/api/admin', '{"act":"ban","uid":5}')
  if ((await post('/api/admin', h, '{"act":"msg","uid":42,"text":"оплатите"}')).status !== 403) fail('H1: подпись подошла к чужому содержимому')
  if ((await post('/api/admin', h, '{"act":"ban","uid":5}')).status !== 200) fail('H1: честный запрос не прошёл')
  if ((await post('/api/admin', h, '{"act":"ban","uid":5}')).status !== 403) fail('H1: повтор запроса принят') }
if ((await post('/api/draw', { 'x-key': env.WEBHOOK_SECRET }, '{}')).status !== 403) fail('H1: вход по слову в заголовке x-key всё ещё работает')

// M3: подделанное «Не помогло» по чужому вопросу и повторное — без сообщений владельцу
store.set('q', JSON.stringify([{ id: 11, uid: 9001, text: 'q', at: 1, ans: 'да' }]))
sent.length = 0
for (let i = 0; i < 10; i++) await tgUpd({ update_id: 9100 + i, callback_query: { id: 'c' + i, from: { id: 31337 }, data: 'fb:0:11', message: { message_id: 1, chat: { id: 31337 } } } })
for (let i = 0; i < 5; i++) await tgUpd({ update_id: 9200 + i, callback_query: { id: 'd' + i, from: { id: 9001 }, data: 'fb:0:11', message: { message_id: 1, chat: { id: 9001 } } } })
const toOwner = sent.filter(s => s[0] === 'sendMessage' && String(s[1]) === '1').length
if (toOwner !== 1) fail('M3: сообщений владельцу о «Не помогло» должно быть 1, было ' + toOwner)

// M4: нереальные числа счётчика рекламы обрезаются
const day = new Date().toISOString().slice(0, 10)
await w.fetch(new Request('https://bot.test/api/ads', { method: 'POST', body: JSON.stringify({ day, dev: 'abcdef0123456789', ads: 50000 }) }), env)
const { adsFlush } = await import(pathToFileURL(path.join(ROOT, 'tools/tg-bot/worker.js')).href + '?sec'); await adsFlush(env)
const st = JSON.parse(store.get('adst:' + day) || '{"d":{}}')
if ((st.d.abcdef0123456789 || 0) > 5000) fail('M4: счётчик рекламы принял 50000 с одного телефона')

// L1: /setup работает без слова в адресе
if ((await w.fetch(new Request('https://bot.test/setup'), env)).status !== 200) fail('L1: /setup требует слово в адресе')

console.log(errs.length ? `✗ Безопасность бота: ${errs.length} ошибок` : '✓ Безопасность бота — без ошибок')
process.exit(errs.length ? 1 : 0)
