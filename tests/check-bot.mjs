// Проверка бота и меню сервера (tools/tg-bot) без настоящего Telegram: node tests/check-bot.mjs
// Бот: подменяем Telegram и сайт, гоняем сообщения через server.js → worker.js и сверяем ответы.
// Меню: синтаксис bash, токен не попадает в командную строку, восстановление не принимает чужие архивы.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), BOT = path.join(ROOT, 'tools/tg-bot')
const errs = [], fail = m => { errs.push(m); console.log('::error::' + m) }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apexbot-'))

// ── 1. Бот: подменённый Telegram
const mock = path.join(tmp, 'mock.mjs')
fs.writeFileSync(mock, `
let n = 0, mid = 100; const sent = []
const msg = (text, from = { id: 7, first_name: 'Ivan', language_code: 'ru' }, x = {}) => ({ chat: { id: from.id, type: 'private' }, from, text, message_id: ++mid, ...x })
const U = [msg('/start'), msg('/status'), msg('/ping', { id: 1 }), msg('/ping'), msg('it does not connect', { id: 8, language_code: 'en' }), msg('как установить'),
  msg('вопрос 1'), msg('вопрос 2'), msg('вопрос 3'), msg('вопрос 4'), msg('/stats', { id: 1 }), msg('/stats'), msg('<b>x</b>', { id: 9, first_name: '<i>' }),
  msg('/start ref_23', { id: 20 }), msg('/start install', { id: 21 }), msg('/invite', { id: 23 }), msg('у меня версия 3.20', { id: 22 }), msg('/stop', { id: 21 }),
  msg('не работает Германия', { id: 30 }), msg('не работает Германия', { id: 31 }), msg('не работает Германия', { id: 32 }),
  ...Array.from({ length: 10 }, (_, i) => msg('флуд ' + i, { id: 40 })),
  { chat: { id: -100, type: 'supergroup' }, from: { id: 50 }, message_id: 500, new_chat_members: [{ id: 50, first_name: 'Нов' }] },
  { chat: { id: -100, type: 'supergroup' }, from: { id: 50 }, message_id: 501, text: 'купи https://spam.example', entities: [{ type: 'url', offset: 5, length: 20 }] },
  { chat: { id: -100, type: 'supergroup' }, from: { id: 51 }, message_id: 502, text: 'https://ok.example', entities: [{ type: 'url', offset: 0, length: 18 }] },
  msg('🙋 Написать человеку', { id: 70, first_name: 'Lena', language_code: 'ru' }), msg('как установить', { id: 70, first_name: 'Lena', language_code: 'ru' }), msg('💬 Мои вопросы', { id: 70, first_name: 'Lena', language_code: 'ru' })]
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const ok = r => new Response(JSON.stringify({ ok: true, result: r }))
  if (url.includes('config/app.json')) return new Response(JSON.stringify({ servers: { status: { 'Германия': { state: 'maintenance', until: Date.now() + 3600e3 } } } }))
  if (url.includes('tg/bot.json')) return new Response(JSON.stringify({ channel: '@apextestch', features: { forward: true, captcha: true, groupFaq: true, miniapp: true, appFirst: true, adminApp: true }, broadcast: { id: 'bc-test-1', text: 'Привет всем' }, description: 'Описание' }))
  if (url.includes('releases/latest')) return new Response(JSON.stringify({ tag_name: 'v3.22.0' }))
  if (url.includes('panel.test/api/users/by-telegram-id/')) return new Response(JSON.stringify({ response: [{ uuid: 'u-1', status: 'ACTIVE', expireAt: new Date(Date.now() + 5 * 864e5).toISOString(), usedTrafficBytes: 5368709120, trafficLimitBytes: 0, subscriptionUrl: 'https://secret.example/sub/XYZ' }] }))
  if (url === 'https://panel.test/api/users' && init.method === 'PATCH') { sent.push(['remnaPatch', 0, init.body || '']); return new Response(JSON.stringify({ response: {} })) }
  if (!url.includes('api.telegram.org')) return new Response('{}', { status: 404 })
  const m = url.split('/').pop(), b = m === 'sendDocument' ? { chat_id: 1, text: 'FILE ' + new TextDecoder().decode(init.body) } : JSON.parse(init.body || '{}')
  if (m === 'getMe') return ok({ username: 'test_bot' })
  if (m === 'getUpdates') { n++
    if (n === 1) return ok(U.map((message, i) => ({ update_id: i + 1, message })))
    if (n === 2) return ok([{ update_id: 99, message: msg('Ответ владельца', { id: 1 }, { reply_to_message: { message_id: 1000 } }) }, { update_id: 100, message: msg('чужой ответ', { id: 5 }, { reply_to_message: { message_id: 1000 } }) },
      { update_id: 101, callback_query: { id: 'c1', from: { id: 1 }, data: 'qr:0:1000', message: { chat: { id: 1 }, message_id: 7 } } }, { update_id: 102, callback_query: { id: 'c2', from: { id: 5 }, data: 'qr:1:1000', message: { chat: { id: 5 }, message_id: 8 } } },
      { update_id: 103, message: msg('/settings', { id: 1 }) }, { update_id: 104, callback_query: { id: 'c3', from: { id: 5 }, data: 'ft:status', message: { chat: { id: 5 }, message_id: 9 } } }, { update_id: 105, callback_query: { id: 'c4', from: { id: 1 }, data: 'ft:status', message: { chat: { id: 1 }, message_id: 10 } } }, { update_id: 106, message: msg('/status', { id: 60 }) }, { update_id: 107, message: msg('/settings', { id: 70 }) }, { update_id: 108, message: msg('/stats', { id: 71 }) }, { update_id: 109, message: msg('/ping', { id: 71 }) }, { update_id: 110, message: msg('/contests', { id: 71 }) }, { update_id: 111, message: msg('/draw 1', { id: 71 }) }, { update_id: 112, callback_query: { id: 'c9', from: { id: 77 }, data: 'ft:news', message: { chat: { id: 77 }, message_id: 11 } } }])
    if (n === 3) return ok([{ update_id: 200, message: msg('/start', { id: 1 }) }, { update_id: 201, callback_query: { id: 'a1', from: { id: 1 }, data: 'ad:today', message: { chat: { id: 1 }, message_id: 50 } } },
      { update_id: 202, callback_query: { id: 'a2', from: { id: 1 }, data: 'ad:q', message: { chat: { id: 1 }, message_id: 50 } } }, { update_id: 203, callback_query: { id: 'a3', from: { id: 1 }, data: 'ad:qa:1003', message: { chat: { id: 1 }, message_id: 50 } } },
      { update_id: 204, message: msg('Ответ из панели', { id: 1 }) }, { update_id: 205, callback_query: { id: 'a4', from: { id: 1 }, data: 'ad:bc', message: { chat: { id: 1 }, message_id: 50 } } },
      { update_id: 206, message: msg('Рассылка из бота', { id: 1 }) }, { update_id: 207, callback_query: { id: 'a5', from: { id: 1 }, data: 'ad:bcok', message: { chat: { id: 1 }, message_id: 51 } } },
      { update_id: 208, callback_query: { id: 'a6', from: { id: 88 }, data: 'ad:today', message: { chat: { id: 88 }, message_id: 52 } } }, { update_id: 209, message: msg('🛠 Админ', { id: 88 }) }, { update_id: 210, callback_query: { id: 'u1', from: { id: 1 }, data: 'ad:users', message: { chat: { id: 1 }, message_id: 60 } } }, { update_id: 211, callback_query: { id: 'u2', from: { id: 1 }, data: 'ad:uc:20', message: { chat: { id: 1 }, message_id: 60 } } }, { update_id: 212, callback_query: { id: 'u3', from: { id: 1 }, data: 'ad:ub2:20', message: { chat: { id: 1 }, message_id: 60 } } }, { update_id: 213, callback_query: { id: 'u4', from: { id: 88 }, data: 'ad:ub2:7', message: { chat: { id: 88 }, message_id: 61 } } }, { update_id: 214, message: msg('/today', { id: 1 }) }, { update_id: 215, message: msg('/queue', { id: 1 }) }, { update_id: 216, message: msg('/top', { id: 1 }) }, { update_id: 217, message: msg('/today', { id: 72 }) }, { update_id: 218, callback_query: { id: 'm1', from: { id: 1 }, data: 'ad:mt:1000', message: { chat: { id: 1 }, message_id: 62 } } }, { update_id: 219, callback_query: { id: 'm2', from: { id: 1 }, data: 'ad:kt', message: { chat: { id: 1 }, message_id: 62 } } }, { update_id: 220, callback_query: { id: 'p1', from: { id: 1 }, data: 'ad:poll', message: { chat: { id: 1 }, message_id: 63 } } }, { update_id: 221, message: msg('Как работает?\\nОтлично\\nПлохо', { id: 1 }) }, { update_id: 222, callback_query: { id: 'p2', from: { id: 1 }, data: 'ad:pok', message: { chat: { id: 1 }, message_id: 64 } } }, { update_id: 223, callback_query: { id: 'p3', from: { id: 1 }, data: 'ad:pres', message: { chat: { id: 1 }, message_id: 64 } } }, { update_id: 224, callback_query: { id: 'p4', from: { id: 88 }, data: 'ad:poll', message: { chat: { id: 88 }, message_id: 65 } } }, { update_id: 225, callback_query: { id: 'e1', from: { id: 1 }, data: 'ad:qe:0_1000', message: { chat: { id: 1 }, message_id: 66 } } }, { update_id: 226, message: msg('❌ Отмена', { id: 1 }) }, { update_id: 227, callback_query: { id: 'k1', from: { id: 1 }, data: 'ad:post', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 228, message: msg('Новость для канала', { id: 1 }) }, { update_id: 229, callback_query: { id: 'k2', from: { id: 1 }, data: 'ad:postok', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 230, callback_query: { id: 'k3', from: { id: 1 }, data: 'ad:cnew', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 231, message: msg('Разыгрываем подписку', { id: 1 }) }, { update_id: 232, callback_query: { id: 'k4', from: { id: 1 }, data: 'ad:cgo:1_1', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 233, callback_query: { id: 'k5', from: { id: 1 }, data: 'ad:backup', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 234, callback_query: { id: 'k6', from: { id: 1 }, data: 'ad:sys', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 235, callback_query: { id: 'k7', from: { id: 88 }, data: 'ad:post', message: { chat: { id: 88 }, message_id: 67 } } }, { update_id: 236, callback_query: { id: 'k8', from: { id: 88 }, data: 'ad:backup', message: { chat: { id: 88 }, message_id: 67 } } }, { update_id: 237, callback_query: { id: 'k9', from: { id: 1 }, data: 'ad:rst', message: { chat: { id: 1 }, message_id: 67 } } }, { update_id: 238, callback_query: { id: 'h0', from: { id: 1, username: 'hlp' }, data: 'ad:hmk:23', message: { chat: { id: 1 }, message_id: 68 } } }, { update_id: 239, callback_query: { id: 'h1', from: { id: 23, username: 'hlp' }, data: 'ad:q', message: { chat: { id: 23 }, message_id: 68 } } }, { update_id: 240, callback_query: { id: 'h2', from: { id: 23, username: 'hlp' }, data: 'ad:qa:1007', message: { chat: { id: 23 }, message_id: 68 } } }, { update_id: 241, message: msg('Ответ помощника', { id: 23, username: 'hlp' }) }, { update_id: 242, callback_query: { id: 'h3', from: { id: 23, username: 'hlp' }, data: 'ad:bc', message: { chat: { id: 23 }, message_id: 68 } } }, { update_id: 243, callback_query: { id: 'h4', from: { id: 23, username: 'hlp' }, data: 'ad:ub2:7', message: { chat: { id: 23 }, message_id: 68 } } }, { update_id: 244, callback_query: { id: 'h5', from: { id: 23, username: 'hlp' }, data: 'ad:feat', message: { chat: { id: 23 }, message_id: 68 } } }, { update_id: 245, callback_query: { id: 'h6', from: { id: 1, username: 'hlp' }, data: 'ad:helpers', message: { chat: { id: 1 }, message_id: 68 } } }, { update_id: 246, callback_query: { id: 'h7', from: { id: 22, username: 'hlp' }, data: 'ad:q', message: { chat: { id: 22 }, message_id: 68 } } }, { update_id: 247, message: msg('🛟 Помощник', { id: 23, username: 'hlp' }) }, { update_id: 248, message: msg('/start', { id: 61 }) }, { update_id: 249, callback_query: { id: 'hm1', from: { id: 62 }, data: 'human', message: { chat: { id: 62 }, message_id: 70 } } }, { update_id: 250, message: msg('как установить', { id: 62 }) }, { update_id: 251, callback_query: { id: 'cp1', from: { id: 77 }, data: 'cap:50', message: { chat: { id: -200 }, message_id: 80 } } }, { update_id: 252, callback_query: { id: 'cp2', from: { id: 50 }, data: 'cap:50', message: { chat: { id: -200 }, message_id: 80 } } }, { update_id: 253, message: { chat: { id: -100, type: 'supergroup' }, from: { id: 1, first_name: 'G1' }, message_id: 853, text: '/warn', reply_to_message: { message_id: 502, from: { id: 51, first_name: 'Спамер' } } } }, { update_id: 254, message: { chat: { id: -100, type: 'supergroup' }, from: { id: 52, first_name: 'G52' }, message_id: 854, text: '/ban', reply_to_message: { message_id: 502, from: { id: 51, first_name: 'Спамер' } } } }, { update_id: 255, message: msg('как устоновить', { id: 63 }) }, { update_id: 256, message: msg('/report', { id: 64 }) }, { update_id: 257, message: msg('Samsung A52', { id: 64 }) }, { update_id: 258, message: msg('не знаю', { id: 64 }) }, { update_id: 259, message: msg('ничего не грузит', { id: 64 }) }, { update_id: 260, message: msg('/quiz', { id: 65 }) }, { update_id: 261, callback_query: { id: 'z1', from: { id: 65 }, data: 'qz:0:0:0', message: { chat: { id: 65 }, message_id: 90 } } }, { update_id: 262, callback_query: { id: 'z2', from: { id: 65 }, data: 'qz:4:0:4', message: { chat: { id: 65 }, message_id: 90 } } }, { update_id: 263, message: msg('как установить', { id: 66 }) }, { update_id: 264, message: msg('не помогло', { id: 66 }) }, { update_id: 265, callback_query: { id: 'fs1', from: { id: 1 }, data: 'fs:cmd', message: { chat: { id: 1 }, message_id: 91 } } }, { update_id: 266, callback_query: { id: 'fs2', from: { id: 67 }, data: 'fs:cmd', message: { chat: { id: 67 }, message_id: 92 } } }, { update_id: 267, callback_query: { id: 'sc1', from: { id: 1 }, data: 'ad:sec:ppl', message: { chat: { id: 1 }, message_id: 93 } } }, { update_id: 268, callback_query: { id: 'sc2', from: { id: 68 }, data: 'ad:sec:ppl', message: { chat: { id: 68 }, message_id: 94 } } }, { update_id: 269, message: msg('/video', { id: 69 }) }, { update_id: 270, message: msg('/sub', { id: 69 }) }, { update_id: 271, callback_query: { id: 'vd', from: { id: 70 }, data: 'vid', message: { chat: { id: 70 }, message_id: 95 } } }, { update_id: 272, callback_query: { id: 'rb', from: { id: 71 }, data: 'ad:rb:23', message: { chat: { id: 71 }, message_id: 96 } } }, { update_id: 273, callback_query: { id: 'rb2', from: { id: 1 }, data: 'ad:rb:23', message: { chat: { id: 1 }, message_id: 97 } } }, { update_id: 274, message: msg('/start v3_20_0', { id: 72 }) }, { update_id: 275, message: msg('/web', { id: 73 }) }, { update_id: 276, message: msg('/start sub', { id: 74 }) }, { update_id: 277, message: msg('', { id: 75 }, { web_app_data: { data: '{"a":"sub"}', button_text: 'APEX' } }) }, { update_id: 278, message: msg('', { id: 76 }, { web_app_data: { data: '{"a":"ask","text":"почему у меня зелёный экран"}', button_text: 'APEX' } }) }, { update_id: 279, message: msg('', { id: 77 }, { web_app_data: { data: '{"a":"report","device":"Pixel 7","ver":"3.22.1","text":"вылетает"}', button_text: 'APEX' } }) }, { update_id: 280, message: msg('', { id: 78 }, { web_app_data: { data: '{"a":"cmp","name":"Франция"}', button_text: 'APEX' } }) }, { update_id: 281, message: msg('/start', { id: 79 }) }, { update_id: 282, channel_post: { message_id: 501, date: 1800000000, chat: { id: -1001, type: 'channel', username: 'apextestch' }, text: 'Вышла версия 3.23.0' } }, { update_id: 283, channel_post: { message_id: 502, date: 1800000100, chat: { id: -1002, type: 'channel', username: 'chuzhoi' }, text: 'чужой канал' } }, { update_id: 284, message: { chat: { id: -100, type: 'supergroup' }, from: { id: 95, first_name: 'G' }, message_id: 900, text: 'Ребята, как установить приложение?' } }, { update_id: 285, message: { chat: { id: -100, type: 'supergroup' }, from: { id: 96, first_name: 'H' }, message_id: 901, text: 'а как установить на телефон?' } }, { update_id: 286, message: msg('🛠 Админ', { id: 1 }) }])
    if (n < 7) { await new Promise(r => setTimeout(r, 1500)); return ok([]) }
    process.stdout.write('SENT' + JSON.stringify(sent) + '\\n'); process.exit(0) }
  if (m === 'sendPhoto') sent.push(['photo', b.chat_id, b.photo])
  sent.push([m === 'sendPhoto' && b.caption ? 'sendMessage' : m, b.chat_id, b.text || b.caption || '', b.parse_mode || '', b.from_chat_id, b.callback_query_id === 'c9' ? 77 : 0])
  return ok(m === 'forwardMessage' ? { message_id: 1000 + sent.filter(x => x[0] === 'forwardMessage').length - 1 } : {})
}`)
fs.mkdirSync(path.join(tmp, 'data'), { recursive: true }); fs.writeFileSync(path.join(tmp, 'data/kv.json'), JSON.stringify({ cauto: JSON.stringify([{ cid: 'bt1', at: 1, n: 1, mid: 5 }]), 'c:bt1': JSON.stringify({ ids: ['555'], users: { 555: { name: 'Победитель', username: 'winx' } } }) })) // конкурс, у которого вышел срок
const r = spawnSync(process.execPath, ['--import', mock, path.join(BOT, 'server.js')], { env: { ...process.env, BOT_TOKEN: '123456:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', OWNER_ID: '1', BOT_DATA: path.join(tmp, 'data'), REMNA_URL: 'https://panel.test', REMNA_TOKEN: 'test-remna-token' }, encoding: 'utf8', timeout: 30000 })
const line = (r.stdout || '').split('\n').find(l => l.startsWith('SENT'))
if (!line) fail('бот не ответил: ' + (r.stderr || r.stdout).slice(0, 300))
else {
  const sent = JSON.parse(line.slice(4)); if (process.env.DBG) for (const x of sent) console.log(JSON.stringify(x).slice(0, 170))
  const to = id => sent.filter(s => String(s[1]) === String(id) && s[0] === 'sendMessage').map(s => s[2])
  const has = (id, re, what) => { if (!to(id).some(t => re.test(t))) fail('бот: ' + what) }
  has(7, /Привет/, '/start без приветствия')
  has(7, /Германия — техработы/, '/status не показал техработы')
  has(1, /Работаю/, '/ping владельцу не ответил')
  if (to(7).some(t => /Работаю/.test(t))) fail('бот: /ping ответил не владельцу')
  has(8, /does not connect/i, 'нет ответа на английском')
  has(7, /Как установить/, 'поиск по словам не нашёл тему')
  if (!sent.some(s => s[0] === 'forwardMessage' && s[4] === 70)) fail('люди: после «🙋 Написать человеку» вопрос не ушёл владельцу')
  if (!sent.some(s => s[0] === 'sendMessage' && s[1] === 70 && /Мои вопросы/.test(s[2]) && /⏳.*как установить/.test(s[2]))) fail('люди: «💬 Мои вопросы» не показала свой вопрос со статусом')
  const fw = sent.filter(s => s[0] === 'forwardMessage' && ![62, 64, 66, 70].includes(s[4])).length // 62 — «Позвать человека», проверяется ниже
  if (fw !== 8) fail('пересылка владельцу: ожидалось 8 (по 3 от двух людей — дальше лимит — и по 1 от двух других), было ' + fw)
  has(1, /Вопросы за 7 дней/, '/stats владельцу не ответил')
  if (to(7).some(t => /Вопросы за 7 дней/.test(t))) fail('бот: /stats ответил не владельцу')
  if (!to(7).includes('Ответ владельца')) fail('ответ владельца не дошёл до человека')
  if (to(7).includes('чужой ответ') || to(9).includes('чужой ответ')) fail('ответ НЕ владельца ушёл человеку')
  if (to(7).filter(t => /Обновите подписку/.test(t)).length !== 1) fail('быстрый ответ: должен уйти один раз и только по кнопке владельца')
  has(21, /Как установить APEX CLIENT/, 'ссылка ?start=install не открыла тему')
  has(23, /start=ref_23[\s\S]*Приглашено: 1/, '/invite: нет ссылки или не засчитано приглашение')
  has(22, /Есть версия новее: 3\.22\.0/, '«у меня 3.20» — не подсказал новую версию')
  has(1, /Жалобы на сервер «Германия»: 3/, 'жалобы на сервер не дошли владельцу')
  const fl = to(40).filter(t => !/^(Привет всем|Рассылка из бота)/.test(t)); if (fl.length > 9 || !fl.some(t => /Слишком часто/.test(t))) fail('защита от флуда не сработала: ответов ' + fl.length)
  has(-100, /Добро пожаловать, Нов/, 'группа: нет приветствия новичка')
  const del = sent.filter(s => s[0] === 'deleteMessage' && s[1] === -100); if (del.length !== 1) fail('группа: ссылку от новичка надо удалить, старожила — нет; удалено ' + del.length)
  const bc = sent.filter(s => s[0] === 'sendMessage' && /^Привет всем/.test(s[2])).map(s => s[1])
  if (!bc.length || bc.includes(21) || bc.includes(1)) fail('рассылка: не дошла, или пришла тому, кто нажал /stop, или владельцу: ' + JSON.stringify(bc))
  if (!sent.some(s => s[0] === 'setMyCommands')) fail('меню команд «/» не выставлено')
  has(1, /Функции бота — нажмите/, '/settings владельцу не ответил')
  // Панель админа на кнопках
  has(1, /Внизу теперь «👑 Панель» и «📥 Вопросы»/, 'панель админа: /start владельца без нижних кнопок')
  if (!sent.some(s => s[0] === 'editMessageText' && String(s[1]) === '1' && /📊 Сегодня/.test(s[2]))) fail('панель админа: «Сегодня» не открылся')
  if (!sent.some(s => s[0] === 'editMessageText' && /Без ответа — выберите/.test(s[2]))) fail('панель админа: список вопросов не открылся')
  if (!to(9).includes('Ответ из панели') && !to(7).includes('Ответ из панели')) fail('панель админа: «Ответить» не отправил ответ человеку')
  if (!sent.some(s => s[0] === 'sendMessage' && /^Рассылка из бота/.test(s[2]) && String(s[1]) !== '1')) fail('панель админа: рассылка из бота не пошла людям')
  if (sent.some(s => s[0] === 'editMessageText' && String(s[1]) === '88')) fail('панель админа открылась у чужого человека')
  if (to(88).some(t => /Панель админа|Вы владелец/.test(t))) fail('чужой «🛠 Админ» что-то показал')
  if (!sent.some(s => s[0] === 'editMessageText' && /Пользователи бота: \d+/.test(s[2]))) fail('пользователи: список не открылся')
  if (!to(1).some(t => /📊 Сегодня[\s\S]*Новых людей за сутки/.test(t))) fail('/today не ответил владельцу')
  if (!sent.some(s => s[0] === 'sendPoll' && s[1] === 1)) fail('опрос: нет предпросмотра владельцу')
  if (!sent.some(s => s[0] === 'editMessageText' && /✅ Опрос запущен/.test(s[2]))) fail('опрос не запустился')
  if (!sent.some(s => s[0] === 'editMessageText' && /📊 (Итоги опросов|Голосов пока нет)/.test(s[2]))) fail('итоги опросов не показались')
  if (to(88).some(t => /Опрос всем/.test(t))) fail('чужой открыл «Опрос»')
  if (!to(1).some(t => /Скопируйте шаблон ниже/.test(t))) fail('шаблон с правкой не открылся')
  if (!sent.some(s => s[0] === 'sendMessage' && s[1] === '@apextestch' && s[2] === 'Новость для канала')) fail('пост в канал не опубликован')
  if (!sent.some(s => s[0] === 'sendMessage' && s[1] === '@apextestch' && /Разыгрываем подписку[\s\S]*🏆 Итоги:/.test(s[2]))) fail('конкурс из бота не опубликован')
  if (!sent.some(s => s[0] === 'editMessageText' && /✅ Конкурс b\w+ опубликован/.test(s[2]))) fail('конкурс: нет подтверждения владельцу')
  if (!sent.some(s => s[1] === '@apextestch' && /🏆 Итоги конкурса[\s\S]*@winx/.test(s[2]))) fail('конкурс из бота: итоги в канал не подведены сами')
  { const f = sent.find(s => s[0] === 'sendDocument'); if (!f) fail('копия данных: файл не отправлен'); else { if (!/"ulist"/.test(f[2]) || !/filename="apex-bot-/.test(f[2])) fail('копия данных: в файле нет данных'); if (/123456:AAAA/.test(f[2])) fail('копия данных: в файле токен') } }
  if (sent.filter(s => s[0] === 'sendDocument').length !== 1) fail('копию данных получил чужой')
  if (!sent.some(s => s[0] === 'editMessageText' && /🖥 Система[\s\S]*свой сервер/.test(s[2]))) fail('«Система и ошибки» не открылась')
  if (!sent.some(s => s[0] === 'editMessageText' && /Перезапустить бота\?/.test(s[2]))) fail('перезапуск: нет подтверждения')
  if (to(88).some(t => /Пост в|Копия данных/.test(t))) fail('чужой открыл пост в канал или копию')
  if (!to(23).some(t => /Вас назначили помощником/.test(t))) fail('помощник: не пришло назначение')
  if (!sent.some(s => s[0] === 'editMessageText' && s[1] === 23 && /📥 Без ответа/.test(s[2]))) fail('помощник: не видит вопросы')
  if (!to(23).some(t => /✅ Ответ отправлен/.test(t))) fail('помощник: ответ не отправился')
  if (!to(1).some(t => /🛟 Помощник @hlp ответил/.test(t))) fail('помощник: владельцу не пришло, кто ответил')
  if (to(23).some(t => /Рассылка всем/.test(t)) || sent.some(s => s[0] === 'editMessageText' && s[1] === 23 && /Функции бота/.test(s[2]))) fail('помощник открыл рассылку или функции')
  { const b = JSON.parse(JSON.parse(fs.readFileSync(path.join(tmp, 'data/kv.json'), 'utf8')).block || '[]'); if (b.includes(7)) fail('помощник смог забанить') }
  if (!sent.some(s => s[0] === 'editMessageText' && /🛟 Помощники \(1 из 5\)[\s\S]*помощник @hlp — 1/.test(s[2]))) fail('помощники: нет списка или счёта ответов')
  if (sent.some(s => s[0] === 'editMessageText' && s[1] === 22)) fail('не помощник открыл вопросы')
  if (!to(23).some(t => /Вы помощник поддержки/.test(t))) fail('помощник: кнопка «🛟 Помощник» не открыла меню')
  if (!to(61).some(t => /🛡 Официальный бот — только @test_bot/.test(t))) fail('нет предупреждения о поддельных ботах в приветствии')
  if (!to(62).some(t => /Напишите вопрос одним сообщением/.test(t))) fail('«Позвать человека» не ответил')
  if (!sent.some(s => s[0] === 'forwardMessage' && s[4] === 62)) fail('«Позвать человека»: сообщение не ушло человеку (ответили темой)')
  if (!to(62).some(t => /Вы в очереди: \d+-й/.test(t))) fail('нет места в очереди')
  if (!sent.some(s => s[0] === 'restrictChatMember' && s[1] === -100)) fail('капча: новичок не ограничен')
  if (!to(-100).some(t => /нажмите кнопку в течение 5 минут/.test(t))) fail('капча: нет сообщения с кнопкой')
  if (!sent.some(s => s[0] === 'restrictChatMember' && s[1] === -200) || sent.filter(s => s[0] === 'restrictChatMember').length !== 2) fail('капча: снять ограничение должен только сам новичок (ожидалось 2 вызова)')
  if (!to(-100).some(t => /Спамер, предупреждение 1 из 3/.test(t))) fail('/warn не сработал у админа')
  if (to(-100).some(t => /удалён из группы/.test(t)) || sent.some(s => s[0] === 'banChatMember')) fail('/ban сработал у не-админа')
  has(63, /Как установить/, 'умный поиск не понял опечатку')
  if (!sent.some(s => s[0] === 'editMessageReplyMarkup' && s[1] === 1)) fail('/settings: раздел не открылся')
  if (sent.some(s => s[0] === 'editMessageReplyMarkup' && s[1] === 67)) fail('/settings: чужой открыл раздел')
  if (!sent.some(s => s[0] === 'editMessageText' && s[1] === 1 && /👥 Работа с людьми/.test(s[2]))) fail('«🛠 Админ»: раздел не открылся')
  if (sent.some(s => s[0] === 'editMessageText' && s[1] === 68)) fail('«🛠 Админ»: чужой открыл раздел')
  if (!sent.some(s => s[0] === 'sendVideo' && s[1] === 69) || !sent.some(s => s[0] === 'sendVideo' && s[1] === 70)) fail('видеоинструкция не отправилась')
  if (!to(69).some(t => /Ваша подписка[\s\S]*активна[\s\S]*осталось 5 дн[\s\S]*5\.0 ГБ/.test(t))) fail('/sub не показал подписку')
  if (sent.some(s => /secret\.example|test-remna-token/.test(String(s[2])))) fail('бот показал ссылку подписки или токен панели')
  { const pt = sent.filter(s => s[0] === 'remnaPatch'); if (pt.length !== 1 || !/"uuid":"u-1"/.test(pt[0][2])) fail('бонус +7 дней: панель не продлила (или продлила чужим нажатием)') }
  if (!to(23).some(t => /добавили 7 дн\./.test(t))) fail('бонус: человеку не пришло спасибо')
  if (!to(72).some(t => /Вы из приложения, версия 3\.20\.0[\s\S]*Есть новее — 3\.22\.0/.test(t))) fail('из приложения в бота: версия не распознана')
  if (to(71).some(t => /Начислено|Панель подписок/.test(t)) || sent.some(s => s[1] === 71 && s[0] === 'editMessageText')) fail('чужой нажал «+7 дней»')
  if (!sent.some(s => s[0] === 'setChatMenuButton')) fail('кнопка мини-приложения не поставлена')
  if (!to(73).some(t => /Открыть APEX|статус серверов, скачать/.test(t))) fail('/web не ответил')
  if (!to(74).some(t => /Ваша подписка/.test(t))) fail('кнопка мини-приложения «Показать мою подписку» (start=sub) не сработала')
  if (!to(75).some(t => /Ваша подписка/.test(t))) fail('мини-приложение → подписка: бот не ответил')
  if (!to(1).some(t => /Из мини-приложения от[\s\S]*зелёный экран/.test(t)) || !to(76).some(t => /Передал в поддержку/.test(t))) fail('мини-приложение → вопрос: не дошёл до владельца')
  if (!to(1).some(t => /Форма из мини-приложения[\s\S]*Pixel 7[\s\S]*3\.22\.1[\s\S]*вылетает/.test(t))) fail('мини-приложение → форма: не дошла')
  if (!to(78).some(t => /записал жалобу на «Франция»/.test(t))) fail('мини-приложение → жалоба на сервер: не записана')
  { const ph = sent.filter(x => x[0] === 'photo').map(x => x[2]) // PRO-картинки: приветствие, тема, карточка владельца — с обложкой
    if (!ph.some(u => /img\/bot\/(install|connect|update|slow|whitelist|support)\.jpg$/.test(u))) fail('картинки: тема без обложки')
    if (!ph.some(u => /img\/bot\/owner\.jpg$/.test(u))) fail('картинки: карточка владельца без обложки')
    for (const u of new Set(ph.filter(u => u.includes('/img/bot/')))) if (!fs.existsSync('docs/img/bot/' + u.split('/').pop())) fail('картинки: нет файла ' + u.split('/').pop()) }
  { const g = sent.filter(x => x[0] === 'sendMessage' && x[1] === 1 && /РЕЖИМ ВЛАДЕЛЬЦА/.test(x[2] || '')); if (!g.length) fail('владелец: /start без карточки владельца') }
  if (!sent.some(x => /Панель владельца[\s\S]*Ждут ответа: \d+[\s\S]*Новых за сегодня: \d+/.test(x[2] || ''))) fail('«🛠 Админ»: нет чисел в панели')
  if (!to(79).some(t => /Всё — в кнопке «📱 APEX» внизу/.test(t))) fail('«Всё в мини-приложении»: нет приветствия с кнопкой')
  { const kv = JSON.parse(fs.readFileSync(path.join(tmp, 'data/kv.json'), 'utf8')), cp = JSON.parse(kv.chposts || '[]')
    if (!cp.some(x => x.id === 501 && /3\.23\.0/.test(x.text)) || cp.some(x => x.id === 502)) fail('новости канала: пост своего канала не сохранён или сохранён чужой') }
  if (to(-100).filter(t => /Как установить/.test(t)).length !== 1) fail('группа: ответ на частый вопрос — нужен ровно один (второй — через 10 минут)')
  if (!to(64).some(t => /2\/3\. Какая версия/.test(t)) || !to(64).some(t => /3\/3\. Что не так/.test(t))) fail('/report: форма не задала вопросы')
  if (!to(1).some(t => /📝 Форма от[\s\S]*Samsung A52[\s\S]*не знаю[\s\S]*ничего не грузит/.test(t))) fail('/report: карточка не пришла владельцу')
  if (!to(65).some(t => /Викторина — вопрос 1/.test(t))) fail('/quiz не начался')
  if (!sent.some(s => s[0] === 'editMessageText' && s[1] === 65 && /вопрос 2 из/.test(s[2]))) fail('/quiz: нет следующего вопроса')
  if (!sent.some(s => s[0] === 'editMessageText' && s[1] === 65 && /Правильных ответов: 5 из 5/.test(s[2]))) fail('/quiz: нет итога')
  if (!sent.some(s => s[0] === 'forwardMessage' && s[4] === 66) || !to(1).some(t => /🧠 Перед этим человек читал тему/.test(t))) fail('память разговора: «не помогло» не передано людям')
  if (!to(1).some(t => /📥 (Без ответа|Вопросов без ответа нет)/.test(t))) fail('/queue не ответил владельцу')
  if (to(72).some(t => /📊 Сегодня/.test(t))) fail('/today сработал у чужого')
  if (!sent.some(s => s[0] === 'editMessageText' && /✅ Тема добавлена/.test(s[2]))) fail('«Сделать темой» не сработало')
  if (!sent.some(s => s[0] === 'editMessageText' && /🧩 Темы, созданные в боте/.test(s[2]))) fail('темы из бота не показались')
  if (!sent.some(s => s[0] === 'editMessageText' && /👤 .*\nНомер: 20/.test(s[2]))) fail('пользователи: карточка человека не открылась')
  { const b = JSON.parse(JSON.parse(fs.readFileSync(path.join(tmp, 'data/kv.json'), 'utf8')).block || '[]'); if (!b.includes(20)) fail('пользователи: «Забанить» не сработал'); if (b.includes(7)) fail('пользователи: чужой человек смог забанить') }
  // Команды владельца у других: не работают и ничего не выдают
  for (const c of ['/settings', '/stats', '/ping', '/contests', '/draw 1', '/help']) if (to(70).concat(to(71)).some(t => /Функции бота|Вопросы за 7|Работаю|Команды владельца|Конкурс|уч\./.test(t))) fail('команда владельца сработала у другого человека: ' + c)
  if (!to(70).some(t => /Такой команды нет/.test(t))) fail('чужой /settings должен получить «такой команды нет»')
  if (sent.some(s => s[0] === 'answerCallbackQuery' && /Отправлено|включено|выключено/.test(s[2]) && s[5] === 77)) fail('кнопка владельца ответила другому человеку')
  { const ov = JSON.parse(JSON.parse(fs.readFileSync(path.join(tmp, 'data/kv.json'), 'utf8')).fover || '{}'); if (ov.news) fail('чужое нажатие кнопки /settings переключило функцию') }
  if (!sent.some(s => s[0] === 'answerCallbackQuery' && s[5] === 77 && s[2] === '')) fail('чужая кнопка владельца: нет тихого ответа (у человека будет крутиться загрузка)')
  if (to(60).some(t => /Состояние серверов|Все серверы/.test(t))) fail('/settings: выключили /status кнопкой, а он всё равно отвечает')
  if (sent.filter(s => s[0] === 'editMessageReplyMarkup' && String(s[1]) === '5').length) fail('/settings: кнопки сработали не у владельца')
  const kvj = JSON.parse(fs.readFileSync(path.join(tmp, 'data/kv.json'), 'utf8')); if (!JSON.parse(kvj.fover || '{}').status || JSON.parse(kvj.fover).status.v !== false) fail('/settings: переключение не сохранилось')
  if (sent.some(s => s[3])) fail('бот отправил сообщение с разметкой (parse_mode) — имена людей могли бы сломать текст')
  const kv = JSON.parse(fs.readFileSync(path.join(tmp, 'data/kv.json'), 'utf8'))
  if (!kv.__exp || !Object.keys(kv).some(k => k.startsWith('st:'))) fail('счёт тем не записан или без срока хранения')
}
if (/\d{6,}:[A-Za-z0-9_-]{30,}/.test((r.stdout || '') + (r.stderr || ''))) fail('токен бота попал в журнал')

// ── 1b. Связь с пультом: /api/data только с верной подписью, ответ зашифрован словом
{
  const { spawn } = await import('node:child_process'), crypto = await import('node:crypto')
  const m3 = path.join(tmp, 'mock3.mjs'), d3 = path.join(tmp, 'd3'); fs.mkdirSync(d3)
  fs.writeFileSync(path.join(d3, 'kv.json'), JSON.stringify({ q: JSON.stringify([{ id: 5, uid: 7, text: 'помогите', at: 1 }]), users: '[7,8]' }))
  fs.writeFileSync(m3, `globalThis.fetch = async (url) => { url = String(url); const ok = r => new Response(JSON.stringify({ ok: true, result: r }))
    if (!url.includes('api.telegram.org')) return new Response('{}', { status: 404 })
    const m = url.split('/').pop(); if (m === 'getMe') return ok({ username: 'b' }); if (m === 'getUpdates') { await new Promise(r => setTimeout(r, 1000)); return ok([]) } return ok({}) }`)
  const port = 18000 + Math.floor(Math.random() * 1000), key = 'secretword123456'
  const srv = spawn(process.execPath, ['--import', m3, path.join(BOT, 'server.js')], { env: { ...process.env, BOT_TOKEN: '123456:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', BOT_DATA: d3, WEBHOOK_SECRET: key, BOT_PORT: String(port), BOT_HOST: '127.0.0.1' } })
  await new Promise(r => setTimeout(r, 2500))
  // Подпись v2 (аудит H1): время + адрес + содержимое; как в scripts/tg_channel.py
  const sign = (k, p, body, ts = String(Date.now())) => ({ 'x-ts': ts, 'x-sig': crypto.createHmac('sha256', k).update(`v2\n${ts}\nPOST\n${p}\n${crypto.createHash('sha256').update(body).digest('hex')}`).digest('hex') })
  const call = (k, p = '/api/data', body = '{}') => fetch(`http://127.0.0.1:${port}${p}`, { method: 'POST', headers: sign(k, p, body), body })
  try {
    const bad = await call('wrong-word-000000'); if (bad.status !== 403) fail('связь с пультом: чужая подпись принята (' + bad.status + ')')
    const nosig = await fetch(`http://127.0.0.1:${port}/api/data`, { method: 'POST', body: '{}' }); if (nosig.status !== 403) fail('связь с пультом: запрос без подписи принят')
    const other = await fetch(`http://127.0.0.1:${port}/tg`, { method: 'POST', body: '{}' }); if (other.status !== 404) fail('связь с пультом: открыт лишний адрес /tg')
    // Аудит H1: старая подпись (только от времени) больше не принимается
    { const ts = String(Date.now()); const old = await fetch(`http://127.0.0.1:${port}/api/data`, { method: 'POST', headers: { 'x-ts': ts, 'x-sig': crypto.createHmac('sha256', key).update(ts).digest('hex') }, body: '{}' }); if (old.status !== 403) fail('связь с пультом: старая подпись без содержимого принята') }
    // Перехваченная подпись с чужим содержимым и повтор того же запроса — отказ
    { const h = sign(key, '/api/admin', '{"act":"ban","uid":7}')
      const tamper = await fetch(`http://127.0.0.1:${port}/api/admin`, { method: 'POST', headers: h, body: '{"act":"msg","uid":7,"text":"оплатите тут"}' }); if (tamper.status !== 403) fail('связь с пультом: подпись подошла к чужому содержимому')
      const first = await fetch(`http://127.0.0.1:${port}/api/admin`, { method: 'POST', headers: h, body: '{"act":"ban","uid":7}' }); if (first.status !== 200) fail('связь с пультом: честный запрос не прошёл (' + first.status + ')')
      const again = await fetch(`http://127.0.0.1:${port}/api/admin`, { method: 'POST', headers: h, body: '{"act":"ban","uid":7}' }); if (again.status !== 403) fail('связь с пультом: повтор того же запроса принят')
      const other = sign(key, '/api/data', '{"act":"ban","uid":7}'); const wrongPath = await fetch(`http://127.0.0.1:${port}/api/admin`, { method: 'POST', headers: other, body: '{"act":"ban","uid":7}' }); if (wrongPath.status !== 403) fail('связь с пультом: подпись для другого адреса принята') }
    const box = await (await call(key)).json()
    const k = crypto.createHash('sha256').update('apex-bot:' + key).digest(), raw = Buffer.from(box.c, 'base64')
    const dc = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(box.i, 'base64')); dc.setAuthTag(raw.subarray(-16))
    const data = JSON.parse(Buffer.concat([dc.update(raw.subarray(0, -16)), dc.final()]).toString())
    if (data.users !== 2 || data.q?.[0]?.text !== 'помогите') fail('связь с пультом: неверные данные ' + JSON.stringify(data).slice(0, 120))
    if (JSON.stringify(box).includes('помогите')) fail('связь с пультом: данные не зашифрованы')
  } catch (e) { fail('связь с пультом: ' + e.message) } finally { srv.kill() }
}

// ── 2. Меню сервера
const sh = path.join(BOT, 'apex.sh'), src = fs.readFileSync(sh, 'utf8')
if (spawnSync('bash', ['-n', sh]).status !== 0) fail('apex.sh: ошибка синтаксиса bash')
src.split('\n').forEach((l, i) => {
  if (/curl[^|]*api\.telegram\.org\/bot\$/.test(l) && !/curlk/.test(l)) fail(`apex.sh:${i + 1}: токен в командной строке curl — используйте curlk`)
  if (/\bcurl\b[^|]*-x\s+"\$/.test(l)) fail(`apex.sh:${i + 1}: прокси с паролем в командной строке curl — используйте curlk`)
  if (/set -x|printenv|echo[^#]*\$t\b|echo[^#]*BOT_TOKEN/.test(l)) fail(`apex.sh:${i + 1}: может напечатать токен`)
})
const ver = (src.match(/^APEX_VER="(.+?)"/m) || [])[1], top = (src.match(/^CHANGES='V\|([^|]+)\|/m) || [])[1]
if (!ver || ver !== top) fail(`apex.sh: версия меню ${ver} и первая запись «Что нового» ${top} не совпадают`)
for (const fn of ['do_install', 'do_update', 'do_uninstall', 'do_remove_menu', 'restore_file', 'do_backup', 'do_news', 'tg_check']) if (!new RegExp('^' + fn + '\\(\\)', 'm').test(src)) fail('apex.sh: нет ' + fn)
// Восстановление отказывается от архива со ссылкой вместо файла
const ar = path.join(tmp, 'evil'); fs.mkdirSync(path.join(ar, 'etc'), { recursive: true }); fs.symlinkSync('/tmp/nowhere', path.join(ar, 'etc/apex-bot.env'))
spawnSync('tar', ['-czf', path.join(tmp, 'evil.tgz'), '-C', ar, 'etc/apex-bot.env'])
const rs = spawnSync('bash', ['-c', `source <(sed -n '/^say()/,/^need_root/p;/^restore_file()/,/^}/p;/^envget()/p;/^installed()/p' "${sh}"); DIR=/nonexistent ENVF=/etc/apex-bot.env DATA=${tmp}/d; restore_file ${tmp}/evil.tgz; echo rc=$?`], { encoding: 'utf8' })
if (!/rc=1/.test(rs.stdout) || !/ссылки/.test(rs.stdout)) fail('apex.sh: восстановление приняло архив со ссылкой: ' + (rs.stdout + rs.stderr).slice(0, 200))
// Функции бота в меню: список читается из worker.js, переключение из бота видно
{
  const d = path.join(tmp, 'bf'); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'kv.json'), JSON.stringify({ fover: JSON.stringify({ status: { v: false, at: 9e12 } }) }))
  const r = spawnSync('bash', ['-c', `source <(sed -n '/^botfeat_list()/,/^}/p' "${sh}"); DIR="${BOT}" DATA="${d}"; botfeat_list`], { encoding: 'utf8', timeout: 30000 })
  const rows = (r.stdout || '').trim().split('\n').filter(Boolean)
  if (rows.length < 25) fail('меню → «Функции бота»: прочитано функций ' + rows.length + ' ' + (r.stderr || '').slice(0, 150))
  { const w = await import(path.join(BOT, 'worker.js')), used = w.FEAT_GROUPS.flatMap(g => g[2]), miss = Object.keys(w.FEAT_NAMES).filter(k => !used.includes(k)); if (miss.length) fail('функции без раздела в /settings: ' + miss.join(', ')) }
  if (!rows.some(x => /\|status\|[^|]*\|0\|📋 Команды$/.test(x))) fail('меню → «Функции бота»: не видно, что /status выключен в боте или нет раздела')
}
// «Адрес бота (https)»: домен → Caddy только для /api/*, без дублей при повторе; мусор не принимается
{
  const d = path.join(tmp, 'dom'), bin = path.join(d, 'bin'); fs.mkdirSync(bin, { recursive: true })
  fs.writeFileSync(path.join(bin, 'curl'), '#!/bin/bash\ncase "$*" in *ipify*) echo 1.2.3.4;; *OPTIONS*) echo -n 204;; *) exit 1;; esac\n', { mode: 0o755 })
  fs.writeFileSync(path.join(bin, 'getent'), '#!/bin/bash\necho "1.2.3.4 STREAM $3"\n', { mode: 0o755 })
  for (const c of ['apt-get', 'systemctl', 'ufw', 'caddy']) fs.writeFileSync(path.join(bin, c), '#!/bin/bash\n[ "$1" = status ] && echo "Status: active"\nexit 0\n', { mode: 0o755 })
  fs.writeFileSync(path.join(d, 'Caddyfile'), ':80 {\n\troot * /usr/share/caddy\n}\n'); fs.writeFileSync(path.join(d, 'env'), '')
  const run = input => { fs.writeFileSync(path.join(d, 'in'), input); fs.writeFileSync(path.join(d, 'run.sh'), `source <(sed -n '/^say()/,/^need_root/p;/^envget()/,/^}/p;/^do_domain()/,/^link_show()/{/^link_show()/!p}' "${sh}"); TTY=/dev/stdin; ENVF="${d}/env"; CADDYF="${d}/Caddyfile"; SVC=apex-bot; P=; sleep(){ :; }; step(){ :; }; item(){ :; }; T(){ echo "$*"; }; do_domain\n`); return spawnSync('bash', ['-c', `cat "${d}/in" | bash "${d}/run.sh"`], { encoding: 'utf8', env: { ...process.env, PATH: bin + ':' + process.env.PATH }, timeout: 30000 }) }
  const r1 = run('Bot.Example.COM\n'), cf = () => fs.readFileSync(path.join(d, 'Caddyfile'), 'utf8'), envs = () => fs.readFileSync(path.join(d, 'env'), 'utf8')
  if (!/работает/.test(r1.stdout) || !/^bot\.example\.com \{/m.test(cf()) || !/@api path \/api\/\*/.test(cf()) || /^:80 \{/m.test(cf()) || !/BOT_PUBLIC_URL=https:\/\/bot\.example\.com/.test(envs())) fail('меню → «Адрес бота»: не настроилось ' + (r1.stdout + r1.stderr).slice(-300))
  const r2 = run('2\nbot.example.com\n'); if (!/работает/.test(r2.stdout) || (cf().match(/^bot\.example\.com \{/gm) || []).length !== 1) fail('меню → «Адрес бота»: повтор дублирует сайт в Caddy или не прошёл ' + r2.stdout.slice(-200))
  run('3\n'); if (/bot\.example\.com/.test(cf()) || /BOT_PUBLIC_URL=https/.test(envs())) fail('меню → «Адрес бота»: «Убрать» не убрало')
  const r4 = run('http://evil;rm -rf /\n'); if (!/не похоже на домен/.test(r4.stdout)) fail('меню → «Адрес бота»: принял мусор вместо домена')
}
const ws = fs.readFileSync(path.join(BOT, 'worker.js'), 'utf8')
if (!/x-telegram-bot-api-secret-token/.test(ws) || !/WEBHOOK_SECRET/.test(ws)) fail('worker.js: нет проверки секретного слова')
if ((ws.match(/^\/\/ V\|/m) || []).length === 0) fail('worker.js: нет «Что нового в боте»')
if (!ws.includes("async scheduled(")) fail('worker.js: нет расписания для Cloudflare (scheduled) — рассылка встанет, если боту не пишут')

fs.rmSync(tmp, { recursive: true, force: true })
// ── Админ-панель в мини-приложении: только с настоящей подписью Telegram и только владелец
{
  const crypto = await import('node:crypto'), TOKEN = '123456:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'
  const sign = (user, age = 0, token = TOKEN) => { const p = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'Q1', user: JSON.stringify(user) })
    const dcs = [...p.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, v]) => k + '=' + v).join('\n'), sec = crypto.createHmac('sha256', 'WebAppData').update(token).digest()
    p.set('hash', crypto.createHmac('sha256', sec).update(dcs).digest('hex')); return p.toString() }
  const mem = {}, env = { BOT_TOKEN: TOKEN, WEBHOOK_SECRET: 'w'.repeat(32), OWNER_ID: '1', APEX_KV: { get: async k => mem[k] ?? null, put: async (k, v) => { mem[k] = String(v) }, delete: async k => { delete mem[k] }, list: async () => ({ keys: [] }) } }
  mem.fover = JSON.stringify({ adminApp: { v: true, at: Date.now() }, miniapp: { v: true, at: Date.now() } }) // по умолчанию выключено — включаем для проверки
  mem.q = JSON.stringify([{ id: 5, uid: 7, name: 'Ivan', text: 'помогите', at: Date.now() }]); mem.users = '[7]'
  const realFetch = globalThis.fetch; globalThis.fetch = async u => String(u).includes('api.telegram.org') ? new Response(JSON.stringify({ ok: true, result: { message_id: 1, username: 'test_bot' } })) : new Response('{}', { status: 404 })
  const w = (await import(path.join(BOT, 'worker.js') + '?app')).default
  const call = async (init, act, extra = {}) => { const r = await w.fetch(new Request('https://bot.example/api/app', { method: 'POST', body: JSON.stringify({ init, act, ...extra }) }), env); return [r.status, await r.json().catch(() => ({})), r.headers.get('access-control-allow-origin')] }
  const pre = await w.fetch(new Request('https://bot.example/api/app', { method: 'OPTIONS' }), env)
  if (pre.status !== 204 || pre.headers.get('access-control-allow-origin') !== 'https://dubstep2004.github.io') fail('админ-панель: CORS только для визитки')
  { const [st, b, o] = await call(sign({ id: 1, first_name: 'Owner' }), 'state'); if (st !== 200 || b.role !== 'owner' || !b.q?.length || !b.feats?.length || o !== 'https://dubstep2004.github.io') fail('админ-панель: владелец не получил данные ' + st + JSON.stringify(b).slice(0, 120)) }
  for (const [name, init] of [['чужой человек', sign({ id: 7 })], ['поддельная подпись', sign({ id: 1 }, 0, '999:BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB')], ['старая подпись', sign({ id: 1 }, 2 * 86400)], ['без подписи', 'user=%7B%22id%22%3A1%7D'], ['пусто', '']]) {
    const [st, b] = await call(init, 'state'); if (st !== 403 || b.q || b.today) fail('админ-панель: пустила — ' + name) }
  { const [st] = await call(sign({ id: 7 }), 'bc', { text: 'взлом' }); if (st !== 403 || mem.bcadm) fail('админ-панель: чужой запустил рассылку') }
  { const [, b] = await call(sign({ id: 1 }), 'reply', { qid: 5, text: 'Ответ из панели' }); if (!b.ok || !/Ответ из панели/.test(JSON.parse(mem.q)[0].ansText || '')) fail('админ-панель: ответ на вопрос не прошёл') }
  { const [, b] = await call(sign({ id: 1 }), 'feat', { k: 'quiz' }); if (!b.ok || b.on !== false) fail('админ-панель: переключение функции') }
  // общий счётчик рекламы: только числа, чужой день и мусор — отказ, повтор — не удваивает
  const ads = async b => (await w.fetch(new Request('https://bot.example/api/ads', { method: 'POST', body: JSON.stringify(b) }), env)).status
  const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10)
  if (await ads({ day, dev: 'abcdef1234567890', ads: 120 }) !== 200 || await ads({ day, dev: 'abcdef1234567890', ads: 150 }) !== 200 || await ads({ day, dev: '0011223344556677', ads: 999999 }) !== 200) fail('счётчик рекламы: не принял')
  if (await ads({ day: '2020-01-01', dev: 'abcdef1234567890', ads: 5 }) !== 400 || await ads({ day, dev: 'x', ads: 5 }) !== 400) fail('счётчик рекламы: принял мусор')
  await (await import(path.join(BOT, 'worker.js') + '?app')).adsFlush(env) // бот пишет в KV раз в минуту — дописываем остаток
  { const st = JSON.parse(mem['adst:' + day]).d; if (st.abcdef1234567890 !== 150 || st['0011223344556677'] !== 5000) fail('счётчик рекламы: неверный подсчёт ' + JSON.stringify(st)) }
  // 5.1: выбор иконки и оформления — только id; мусор и чужие поля — отказ, повтор с телефона не удваивает
  { const look = async b => (await w.fetch(new Request('https://bot.example/api/look', { method: 'POST', body: JSON.stringify(b) }), env)).status
    const ok = [await look({ dev: 'abcdef1234567890', icon: 'hd_gold', design: 'newyear', set: true }), await look({ dev: 'abcdef1234567890', icon: 'hd_ruby', design: 'newyear', set: true }),
      await look({ dev: '0011223344556677', icon: 'hd_electric', design: 'apex2' })]
    if (ok.some(x => x !== 200)) fail('выбор иконок: не принял ' + ok)
    if (await look({ dev: 'x', icon: 'hd_gold', design: 'apex2' }) !== 400 || await look({ dev: 'abcdef1234567890', icon: '<script>', design: 'apex2' }) !== 400 || await look({ dev: 'abcdef1234567890', icon: 'a'.repeat(40), design: 'apex2' }) !== 400) fail('выбор иконок: принял мусор')
    const m = await import(path.join(BOT, 'worker.js') + '?app'); await m.lookFlush(env)
    const ls = await m.lookStats(env)
    if (ls.devs !== 2 || ls.icons.hd_ruby !== 1 || ls.icons.hd_gold || ls.icons.hd_electric !== 1 || ls.designs.newyear !== 1 || ls.chosen !== 1 || JSON.stringify(ls).includes('abcdef')) fail('выбор иконок: неверный подсчёт ' + JSON.stringify(ls)) }
  // мини-приложение выключено (по умолчанию): старая кнопка «📱 APEX» у человека убирается один раз и незаметно
  { const sent2 = [], mem2 = {}, env2 = { ...env, APEX_KV: { get: async k => mem2[k] ?? null, put: async (k, v) => { mem2[k] = String(v) }, delete: async k => { delete mem2[k] }, list: async () => ({ keys: [] }) } }
    globalThis.fetch = async (u, i) => { const m = String(u).split('/').pop(); if (String(u).includes('api.telegram.org')) { sent2.push([m, i?.body ? JSON.parse(i.body) : {}]); if (m === 'editMessageText' && JSON.parse(i.body).message_id === 555) return new Response(JSON.stringify({ ok: false, description: 'Bad Request: there is no text in the message to edit' })); return new Response(JSON.stringify({ ok: true, result: { message_id: 77, username: 'test_bot' } })) } return new Response('{}', { status: 404 }) }
    const w2 = (await import(path.join(BOT, 'worker.js') + '?off')).default // отдельный экземпляр: свой кэш настроек
    const upd = n => w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify({ update_id: n, message: { message_id: n, chat: { id: 4242, type: 'private' }, from: { id: 4242, first_name: 'K' }, text: 'привет' } }) }), env2)
    await upd(1); await upd(2)
    const kbs = sent2.filter(x => x[0] === 'sendMessage' && x[1].reply_markup?.keyboard)
    if (kbs.length !== 1 || !JSON.stringify(kbs[0][1].reply_markup.keyboard).includes('📋 Темы') || !JSON.stringify(kbs[0][1].reply_markup.keyboard).includes('💬 Мои вопросы')) fail('люди: панель внизу не поставлена (или ставится каждый раз) ' + kbs.length)
    // кнопки людей: «Мои вопросы», «Темы», «Написать человеку» → следующее сообщение уходит владельцу
    const say2 = (n, t) => w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify({ update_id: n, message: { message_id: n, chat: { id: 4242, type: 'private' }, from: { id: 4242, first_name: 'K' }, text: t } }) }), env2)
    sent2.length = 0; await say2(30, '💬 Мои вопросы')
    if (!sent2.some(x => x[0] === 'sendMessage' && /Мои вопросы|Вопросов пока нет/.test(x[1].text || ''))) fail('люди: «💬 Мои вопросы» не ответила')
    if (sent2.some(x => /Ждут ответа|Панель владельца/.test(x[1].text || ''))) fail('люди: «💬 Мои вопросы» показала чужое')
    sent2.length = 0; await say2(31, '📋 Темы')
    if (!sent2.some(x => x[0] === 'sendMessage' && (x[1].reply_markup?.inline_keyboard || []).length > 1 && !JSON.stringify(x[1].reply_markup).includes('ad:menu'))) fail('люди: «📋 Темы» без списка тем (или с кнопкой владельца)')
    sent2.length = 0; await say2(32, '🙋 Написать человеку'); await say2(33, 'как установить приложение помогите')
    // в этом боте пересылка людям выключена — кнопки «🙋 Написать человеку» нет, вместо пересылки — подсказка и обычный ответ по теме
    if (JSON.stringify(kbs[0][1].reply_markup.keyboard).includes('Написать человеку')) fail('люди: «🙋 Написать человеку» при выключенной пересылке')
    if (!sent2.some(x => /Просто напишите вопрос/.test(x[1].text || '')) || !sent2.some(x => x[0] === 'sendPhoto')) fail('люди: «🙋 Написать человеку» без пересылки — нет подсказки или ответа по теме')
    if (sent2.some(x => JSON.stringify(x[1].reply_markup || {}).includes('web_app'))) fail('мини-приложение выключено, а бот показывает кнопку мини-приложения')
    await w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 3, message: { message_id: 3, chat: { id: 4243, type: 'private' }, from: { id: 4243, first_name: 'S' }, text: '/start' } }) }), env2)
    if (!sent2.some(x => x[0] === 'sendPhoto' && /img\/bot\/hello\.jpg$/.test(x[1].photo) && /APEX/.test(x[1].caption) && x[1].reply_markup?.inline_keyboard)) fail('картинки: приветствие без обложки или без кнопок тем')
    sent2.length = 0; await w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 4, callback_query: { id: 'pm', from: { id: 1 }, data: 'ad:menu', message: { message_id: 555, chat: { id: 1, type: 'private' }, photo: [{}] } } }) }), env2)
    if (!sent2.some(x => x[0] === 'sendMessage' && /Панель владельца/.test(x[1].text || '') && x[1].reply_markup?.inline_keyboard)) fail('«👑 Панель владельца» под картинкой не открылась')
    sent2.length = 0; await w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 9, message: { message_id: 9, chat: { id: 1, type: 'private' }, from: { id: 1, first_name: 'O' }, text: '/start' } }) }), env2)
    if (!sent2.some(x => (x[1].reply_markup?.inline_keyboard || []).flat().some(b => b.callback_data === 'ad:menu' && /Админ|владельца/.test(b.text)))) fail('владелец: под темами нет кнопки «🛠 Админ»')
    { const k = sent2.map(x => x[1].reply_markup?.keyboard).find(Boolean) || []; if (!k.flat().some(b => b.text === '👑 Панель' && b.style === 'primary') || !k.flat().some(b => b.text === '📥 Вопросы')) fail('владелец: внизу нет «👑 Панель» и «📥 Вопросы»') }
    // нижняя «📥 Вопросы» — список вопросов новым сообщением; старая «🛠 Админ» всё ещё открывает панель
    for (const [i, t] of [[5, '📥 Вопросы'], [6, '🛠 Админ']]) await w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify({ update_id: 900 + i, message: { message_id: 900 + i, chat: { id: 1, type: 'private' }, from: { id: 1, first_name: 'O' }, text: t } }) }), env2)
    if (!sent2.some(x => x[0] === 'sendMessage' && /Вопросов без ответа нет|Без ответа — выберите/.test(x[1].text || ''))) fail('нижняя «📥 Вопросы» не показала вопросы')
    if (!sent2.some(x => x[0] === 'sendMessage' && /Панель владельца/.test(x[1].text || ''))) fail('старая кнопка «🛠 Админ» больше не открывает панель')
    { const pm = sent2.filter(x => /Панель владельца/.test(x[1].text || '')).pop(), b = (pm?.[1].reply_markup?.inline_keyboard || []).flat()
      if (!b.some(x => x.callback_data === 'ad:q' && x.style) || !b.some(x => x.callback_data === 'ad:menu' && /Обновить/.test(x.text)) || !/🟢|🔴|⏸/.test(pm?.[1].text || '')) fail('PRO-панель: нет цветных кнопок, «🔄 Обновить» или строки состояния') }
    // ⏸ пауза: вопрос без звука, человек видит «на перерыве»; «Не помогло» — с пометкой темы
    const post = b => w2.fetch(new Request('https://bot.example/tg', { method: 'POST', headers: { 'x-telegram-bot-api-secret-token': env.WEBHOOK_SECRET }, body: JSON.stringify(b) }), env2)
    const cb = (n, from, data) => post({ update_id: n, callback_query: { id: 'c' + n, from: { id: from }, data, message: { message_id: 50, chat: { id: from } } } })
    const say = (n, from, text) => post({ update_id: n, message: { message_id: n, chat: { id: from, type: 'private' }, from: { id: from, first_name: 'P' + from }, text } })
    await cb(19, 1, 'ft:forward') // пересылка вопросов по умолчанию выключена — включаем, как владелец
    sent2.length = 0; await cb(20, 1, 'ad:pz:30')
    if (!mem2.pause || !sent2.some(x => /Пауза до/.test(x[1].text || ''))) fail('пауза: не включилась')
    sent2.length = 0; await say(21, 5151, 'у меня странная штука с экраном')
    if (!sent2.some(x => x[0] === 'forwardMessage' && x[1].disable_notification === true) || !sent2.some(x => x[1].chat_id === 5151 && /на перерыве до \d\d:\d\d/.test(x[1].text || ''))) fail('пауза: вопрос пришёл со звуком или человек не видит «на перерыве»')
    await cb(22, 5151, 'ad:pz:off'); if (!mem2.pause) fail('пауза: чужой снял паузу')
    await cb(23, 1, 'ad:pz:off'); if (JSON.parse(mem2.pause || 'null')) fail('пауза: не снялась')
    sent2.length = 0; await say(24, 5252, 'как установить')
    const hb = sent2.flatMap(x => (x[1].reply_markup?.inline_keyboard || []).flat()).find(b => /Не помогло/.test(b.text || ''))
    if (!hb) fail('под темой нет «Не помогло — написать человеку»')
    else { await cb(25, 5252, hb.callback_data); sent2.length = 0; await say(26, 5252, 'всё равно не ставится, пишет ошибку')
      if (!sent2.some(x => x[0] === 'forwardMessage') || !sent2.some(x => /Перед этим человек читал тему/.test(x[1].text || ''))) fail('«Не помогло»: вопрос не ушёл или без пометки темы') } }
  globalThis.fetch = realFetch
}
console.log(errs.length ? `✗ Бот и меню: ошибок ${errs.length}` : '✓ Бот и меню — без ошибок')
process.exit(errs.length ? 1 : 0)
