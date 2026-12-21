// Автопроверка пульта и страницы-приглашения: открывает их в настоящем браузере (Chromium),
// подменяет GitHub поддельными данными и ищет ошибки JavaScript, битые ссылки и вылезание за край экрана.
// Запуск: node tests/check-pages.js  (нужен playwright с Chromium)
const { chromium } = require('playwright')
const fs = require('fs'), http = require('http'), path = require('path')
const DOCS = path.join(__dirname, '..', 'docs')
const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }
const file = u => { let p = path.join(DOCS, decodeURIComponent(u.split('?')[0].split('#')[0])); if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); return fs.existsSync(p) ? p : null }
const srv = http.createServer((q, r) => { const p = file(q.url); if (!p) { r.writeHead(404); return r.end() } r.setHeader('content-type', TYPES[path.extname(p)] || 'application/octet-stream'); r.end(fs.readFileSync(p)) })
const app = fs.readFileSync(path.join(DOCS, 'config/app.json'), 'utf8'), b64 = s => Buffer.from(s).toString('base64')
const releases = [{ id: 1, tag_name: 'v9.9.9', name: 'APEX CLIENT 9.9.9', prerelease: false, draft: false, published_at: new Date().toISOString(), body: '- проверка', assets: [{ id: 5, name: 'apex-client-9.9.9.apk', size: 6e7, download_count: 3, browser_download_url: 'https://github.com/x.apk' }] }]
const problems = []
const bad = (where, what) => { problems.push(where + ': ' + what); console.log('::error title=' + where + '::' + what) }
// 2.40: функция, объявленная дважды, молча заменяет первую (так «Неделя» на обзоре чуть не пропала)
{
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'docs/admin/index.html'), 'utf8'), seen = {}
  for (const m of html.matchAll(/^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) seen[m[1]] = (seen[m[1]] || 0) + 1
  for (const [n, c] of Object.entries(seen)) if (c > 1) bad('Пульт', 'функция ' + n + ' объявлена ' + c + ' раза — вторая затирает первую')
}

async function github(page) {
  await page.route('https://api.github.com/**', async rt => {
    const u = rt.request().url(), m = rt.request().method()
    const J = (o, s = 200) => rt.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) })
    if (m === 'PUT') return J({ content: { sha: 'new' } })
    if (m === 'PATCH') return J(releases[0])
    if (/\/repos\/[^/]+\/[^/]+$/.test(u)) return J({ permissions: { push: true } })
    if (u.includes('/contents/docs/config/app.json')) return J({ sha: 's1', content: b64(app) })
    if (u.includes('/contents/')) { const f = path.join(__dirname, '..', u.split('/contents/')[1].split('?')[0]); return fs.existsSync(f) ? J({ sha: 's', content: b64(fs.readFileSync(f, 'utf8')) }) : J({ message: 'Not Found' }, 404) }
    if (u.includes('/releases')) return J(u.includes('page=2') ? [] : u.includes('/latest') ? releases[0] : releases)
    if (u.includes('/actions/runs')) return J({ workflow_runs: (globalThis.CI_FAIL ? ['Build APEX CLIENT', 'Проверка пульта и страниц'] : ['Build APEX CLIENT']).map((name, i) => ({ name, status: 'completed', conclusion: i ? 'failure' : 'success', updated_at: new Date().toISOString(), html_url: 'https://github.com/run/' + i })) })
    if (u.includes('/commits/')) return J({ files: [] })
    if (u.includes('/commits')) return J([{ sha: 'a', commit: { message: 'Пульт: проверка', author: { name: 'ci', date: new Date().toISOString() } } }])
    return J({})
  })
  await page.route(/raw\.githubusercontent|cdn\.jsdelivr/, rt => rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: app }))
  await page.route(/fonts\.googleapis|fonts\.gstatic|t\.me/, rt => rt.abort())
}
function watch(page, where) {
  page.on('pageerror', e => bad(where, 'ошибка JavaScript: ' + e.message))
  page.on('response', r => { if (r.status() >= 400 && r.url().startsWith('http://localhost')) bad(where, 'нет файла ' + new URL(r.url()).pathname) })
}
async function edges(page, where) {
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  if (ov > 1) bad(where, 'страница шире экрана на ' + ov + ' px')
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => /^(\.\.?\/|[a-z-]+\.(html|svg|png|json)$)/.test(h)))
  for (const h of links) if (!file(new URL(h, page.url()).pathname)) bad(where, 'битая ссылка ' + h)
}

async function dragRow(p, rowSel, from, to) { // перетащить строку from на место to (за ⠿); у края экрана ждёт автопрокрутку
  await p.evaluate(([s, f]) => document.querySelectorAll(s)[f].querySelector('.grip').scrollIntoView({ block: 'center' }), [rowSel, from]); await p.waitForTimeout(100)
  const H = p.viewportSize().height, g = await (await p.$$(rowSel + ' .grip'))[from].boundingBox(), x = g.x + g.width / 2
  let y = g.y + g.height / 2; await p.mouse.move(x, y); await p.mouse.down()
  for (let k = 0; k < 120; k++) {
    const tb = await (await p.$$(rowSel))[to].boundingBox(), want = to > from ? tb.y + tb.height * .8 : tb.y + tb.height * .2
    const goal = Math.min(H - 5, Math.max(5, want)); y += Math.sign(goal - y) * Math.min(40, Math.abs(goal - y))
    await p.mouse.move(x, y); await p.waitForTimeout(30)
    if (Math.abs(want - y) < 3) break
  }
  await p.mouse.up(); await p.waitForTimeout(250)
}
;(async () => {
  await new Promise(r => srv.listen(8199, r))
  const b = await chromium.launch()
  for (const width of [390, 1366]) {
    // Пульт: вход, все вкладки, сохранение
    // CSP пульта мешает служебным проверкам Playwright — обходим её в тестовом браузере; сама CSP проверяется ниже по тегу
    const p = await b.newPage({ viewport: { width, height: 900 }, bypassCSP: true }); const W = 'Пульт ' + width
    watch(p, W); await github(p); p.on('dialog', d => d.accept())
    await p.goto('http://localhost:8199/admin/')
    // Аудит M1: короткий PIN из цифр больше не принимается; на странице есть защита от чужих скриптов (CSP)
    if (width === 390) {
      await p.fill('#token', 'github_pat_test'); await p.fill('#newPin', '1234'); await p.click('#loginBtn'); await p.waitForTimeout(400)
      if (!(await p.isVisible('#login'))) bad(W, 'вход с коротким PIN 1234 разрешён')
      const csp = await p.$eval('meta[http-equiv="Content-Security-Policy"]', m => m.content).catch(() => '')
      if (!/script-src 'self' 'unsafe-inline'/.test(csp) || !/object-src 'none'/.test(csp)) bad(W, 'нет защиты от чужих скриптов (CSP)')
      if (await p.evaluate(() => localStorage.getItem('apex_admin_token'))) bad(W, 'токен лежит без шифрования')
    }
    await p.fill('#token', 'github_pat_test'); await p.fill('#newPin', 'apex-test-pass'); await p.click('#loginBtn'); await p.waitForTimeout(1500)
    if (await p.isHidden('#app')) bad(W, 'не открылся после входа')
    const tabs = await p.evaluate(() => TABS.map(t => t[0]))
    for (const t of tabs) { await p.evaluate(id => showTab(id), t); await p.waitForTimeout(150); await edges(p, W + ' → ' + t) }
    await p.evaluate(() => showTab('banner')); await p.click('#addBanner'); await p.fill('#banners .item:last-child textarea', 'Проверка')
    await p.click('#saveApp'); await p.waitForTimeout(400)
    if (!(await p.textContent('#toast')).includes('Сохранено')) bad(W, 'не сохраняет баннер')
    // 2.49: «Иконки и праздники» — иконка для всех, шаблон «Новый год», тип пинга; всё попадает в app.json
    await p.evaluate(() => showTab('look')); await p.click('#lkIcons [data-ic="hd_gold"]'); await p.click('#lkTpls [data-ht="0"]')
    await p.evaluate(() => showTab('features')); await p.selectOption('#pgType', 'get'); await p.click('#pgOffline', { force: true })
    { const lk = await p.evaluate(() => collectApp()), h = lk.look?.holidays?.[0]
      if (lk.look?.icon !== 'hd_gold' || h?.icon !== 'hd_winter' || h?.design !== 'newyear' || !h?.yearly || !(h.to > h.from)) bad(W, 'иконка или праздник не попадают в app.json: ' + JSON.stringify(lk.look))
      if (lk.ping?.type !== 'get' || lk.ping?.offline !== false) bad(W, 'настройки пинга не попадают в app.json: ' + JSON.stringify(lk.ping)) }
    await p.evaluate(() => showTab('look')); await p.waitForTimeout(300); await edges(p, W + ' → иконки и праздник')
    if ((await p.$$('#lkIcons img')).length < 37) bad(W, 'в пульте не все иконки')
    if (!(await p.textContent('#holidays')).includes('Новый год')) bad(W, 'праздник «Новый год» не показан')
    if (process.env.SHOT) await p.screenshot({ path: '/tmp/look-' + width + '.png', fullPage: true })
    // 2.50: «👁 Показать» — телефон с иконкой и оформлением «Новый год» (живой холст); «📊 Что выбирают»
    await p.click('#holidays [data-show]'); await p.waitForTimeout(400)
    { const v = await p.evaluate(() => ({ open: $('lookDlg').open, icon: $('lookHome').querySelector('.me img')?.getAttribute('src'), cv: !$('lookCanvas').hidden && $('lookCanvas').width > 0, cap: $('lookAppCap').textContent }))
      if (!v.open || !/hd_winter/.test(v.icon || '') || !v.cv || !/Новый год/.test(v.cap)) bad(W, 'предпросмотр праздника: ' + JSON.stringify(v)) }
    await edges(p, W + ' → предпросмотр праздника')
    if (process.env.SHOT) { await p.screenshot({ path: '/tmp/lookdlg-' + width + '.png' }); console.log(width, await p.evaluate(() => [...document.querySelectorAll('.lkphones, .lkphones figure, .lkph')].map(e => e.className + ':' + Math.round(e.getBoundingClientRect().width)).join(' '))) }
    await p.click('#lookDlgOk'); await p.click('#lkShow')
    if (!(await p.evaluate(() => $('lookDlg').open && $('lookCanvas').hidden))) bad(W, 'предпросмотр иконки для всех не открылся')
    await p.click('#lookDlgOk')
    await p.evaluate(() => { btData = { looks: { devs: 4, chosen: 1, icons: { hd_electric: 3, neon: 1 }, designs: { newyear: 2, apex2: 2 } } }; lookStatsRender() })
    { const t = await p.textContent('#lkStats'); if (!/4\s*телефонов/.test(t) || !/Электро/.test(t) || !/75%/.test(t) || !/Новый год/.test(t)) bad(W, 'статистика иконок: ' + t.slice(0, 200)) }
    await edges(p, W + ' → статистика иконок')
    await p.evaluate(() => { btData = null })
    await p.evaluate(() => { holidays.push({ name: 'Битый', from: Date.now(), to: Date.now() - 1, icon: 'hd_ruby' }) })
    if (!(await p.evaluate(() => { try { collectApp(); return '' } catch (e) { return e.message } })).includes('раньше')) bad(W, 'праздник с «до» раньше «с» не ловится')
    await p.evaluate(() => { holidays.pop(); renderHolidays() })
    await p.click('#saveApp'); await p.waitForTimeout(400)
    // 2.13: календарь, проверка перед сохранением, поиск по содержимому, быстрые действия, шаблон объявления
    await p.evaluate(() => showTab('home'))
    if (!(await p.$$('#calList .row')).length) bad(W, 'календарь пустой, хотя баннер есть')
    await edges(p, W + ' → обзор с календарём')
    await p.evaluate(() => { banners.unshift(newBanner({ text: 'Старый баннер', level: 'info', to: Date.now() - 864e5 })); renderBanners(); changed() })
    await p.click('#saveApp'); await p.waitForTimeout(500)
    if (!(await p.isVisible('#warnDlg'))) bad(W, 'нет предупреждения о закончившемся баннере'); else await p.click('#warnNo')
    await p.fill('#q', 'Старый баннер'); await p.waitForTimeout(100)
    if (!(await p.textContent('#qres')).includes('Баннер')) bad(W, 'поиск не находит текст баннера')
    await p.fill('#q', '')
    await p.evaluate(() => showTab('home')); await p.click('[data-qa=expired]'); if (await p.evaluate(() => banners.some(b => b.text === 'Старый баннер'))) bad(W, '«Удалить закончившееся» не удалило баннер')
    await p.evaluate(() => showTab('announce')); await p.click('#aTpls [data-atpl="0"]')
    if (!(await p.inputValue('#aTitle'))) bad(W, 'шаблон объявления не подставился')
    await p.evaluate(() => { $('aClear').click(); showTab('home') })
    if (!(await p.$$('#relSum div')).length) bad(W, 'нет итогов скачиваний')
    // 2.15: неделя, ответы, журнал и сравнение, ссылки, горячие клавиши, большой экран, свои цвета
    if (!(await p.$$('#weekSum div')).length) bad(W, 'нет блока «Неделя»')
    await p.evaluate(() => showTab('answers')); await p.waitForTimeout(100)
    if ((await p.$$('#ansList .ansi')).length < 5) bad(W, 'вкладка «Ответы» пустая')
    await p.fill('#ansT', 'Тест'); await p.fill('#ansX', 'Ответ'); await p.click('#ansAdd'); if (!(await p.textContent('#ansOwn')).includes('Тест')) bad(W, 'свой ответ не добавился')
    await edges(p, W + ' → ответы')
    await p.evaluate(() => showTab('tg')); await p.waitForTimeout(100); await edges(p, W + ' → Telegram')
    // 2.19: канал и группа через запятую — «Проверить» находит оба (Telegram подменён)
    await p.route('https://api.telegram.org/**', rt => { const chat = new URLSearchParams(rt.request().postData() || '').get('chat_id'); rt.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: true, result: chat === '@apex_chat' ? { type: 'supergroup', title: 'Группа APEX' } : { type: 'channel', title: 'Канал APEX' } }) }) })
    await p.fill('#tgTok', '123456789:AAbbccddeeffgghhiijjkkllmmnnooppqq'); await p.fill('#tgChat', '@apex_news, @apex_chat'); await p.click('#tgSave'); await p.waitForTimeout(300)
    await p.click('#tgTest'); await p.waitForTimeout(500)
    const tt = await p.textContent('#toast'); if (!tt.includes('канал Канал APEX') || !tt.includes('группа Группа APEX')) bad(W, 'Telegram: канал и группа не нашлись: ' + tt)
    await p.click('#tgForget')
    // 2.20: без VPN — Telegram недоступен, токена нет: «Проверить» и сообщение идут через робота GitHub (outbox → итог в tg-state)
    await p.unroute('https://api.telegram.org/**'); await p.route('https://api.telegram.org/**', rt => rt.abort())
    const ids = []
    await p.route('https://api.github.com/**/contents/docs/tg/outbox.json*', rt => { if (rt.request().method() === 'PUT') { const box = JSON.parse(Buffer.from(JSON.parse(rt.request().postData()).content, 'base64').toString()); ids.push(...box.items.map(i => i.id)); return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: 'ob' } }) }) } rt.fulfill({ status: 404, contentType: 'application/json', body: '{"message":"Not Found"}' }) })
    await p.route('https://api.github.com/**/contents/docs/stats/tg-state.json*', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'st', content: Buffer.from(JSON.stringify({ results: Object.fromEntries(ids.map(i => [i, { ok: true, done: ['канал Канал APEX'] }])) })).toString('base64') }) }))
    await p.click('#tgTest'); await p.waitForFunction(() => /через GitHub/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => bad(W, 'Telegram без VPN: проверка через GitHub не сработала: ' + ''))
    await p.fill('#tgText', 'Тест через GitHub'); await p.click('#tgSend')
    await p.waitForFunction(() => /Отправлено в канал/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => bad(W, 'Telegram без VPN: сообщение через GitHub не ушло'))
    if (ids.length < 2) bad(W, 'Telegram без VPN: пульт не положил задание для робота')
    // 2.21: «Новая версия» — без звёздочек и с картинкой через робота
    await p.evaluate(() => renderTgPick()); const vb = await p.$('#tgPick [data-tp]:has-text("Новая версия")')
    if (!vb || !(await vb.textContent()).includes('Новая версия')) bad(W, 'нет шаблона «Новая версия»')
    else {
      await vb.click(); const vt = await p.inputValue('#tgText')
      if (vt.includes('**') || !vt.includes('• проверка')) bad(W, '«Новая версия»: текст с разметкой: ' + vt.slice(0, 80))
      if (!(await p.isVisible('#tgPhotoRow'))) bad(W, '«Новая версия»: нет переключателя картинки')
      const n0 = ids.length; await p.click('#tgSend')
      await p.waitForFunction(() => /с картинкой/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => bad(W, '«Новая версия» с картинкой не ушла'))
      if (ids.length <= n0) bad(W, '«Новая версия»: нет задания для робота')
    }
    // 2.22: опрос с картинкой — через робота
    await p.fill('#tgQ', 'Какой сервер добавить?'); await p.fill('#tgOpts', 'Япония\nСША'); const n1 = ids.length; await p.click('#tgPoll')
    await p.waitForFunction(() => /Картинка и опрос/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => bad(W, 'опрос с картинкой не ушёл'))
    if (ids.length <= n1) bad(W, 'опрос с картинкой: нет задания для робота')
    // 2.23: счётчик и предпросмотр, кнопки, отложенный пост, свой шаблон, журнал
    await p.evaluate(() => { $('tgText')._ver = ''; $('tgPhotoRow').hidden = true })
    await p.fill('#tgText', 'Техработы сегодня\nС 22:00 до 23:00'); await p.check('#tgCard'); await p.check('#tgBDl'); await p.check('#tgSilent')
    if (!(await p.textContent('#tgCount')).includes('/ 1024')) bad(W, 'счётчик знаков не учитывает картинку')
    if (!(await p.$('#tgPrev .tgcard')) || !(await p.textContent('#tgPrev')).includes('📥 Скачать')) bad(W, 'предпросмотр поста без карточки или кнопки')
    await p.fill('#tgText', 'x'.repeat(1030)); if (!(await p.$eval('#tgCount', e => e.classList.contains('bad')))) bad(W, 'счётчик не краснеет при превышении')
    await p.fill('#tgText', 'Отложенный пост')
    const later = await p.evaluate(() => { const d = new Date(Date.now() + 3 * 3600e3); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }); await p.fill('#tgWhen', later)
    const n2 = ids.length; await p.click('#tgSend'); await p.waitForTimeout(800)
    if (ids.length <= n2) bad(W, 'отложенный пост: нет задания для робота')
    if (!(await p.textContent('#toast')).includes('Запланировано')) bad(W, 'отложенный пост: нет подтверждения')
    await p.uncheck('#tgCard'); await p.uncheck('#tgBDl'); await p.uncheck('#tgSilent')
    await p.evaluate(() => { tgState = { version: 'v0', log: [{ at: Date.now(), kind: 'Сообщение', text: 'Пробный пост', ok: true }, { at: Date.now(), kind: 'Опрос', text: 'Q', ok: false, err: 'чат не найден' }], last: [{ at: Date.now(), kind: 'Сообщение', text: 'Пробный пост', ids: { '@a': [1] } }], members: { 1: [['2026-11-01', 100], ['2026-11-13', 120]] } }; renderTgState() })
    if (!(await p.textContent('#tgLog')).includes('чат не найден')) bad(W, 'журнал канала не показывает ошибки')
    if (await p.isDisabled('#tgDel')) bad(W, '«Удалить последний пост» недоступна')
    if (!(await p.isVisible('#tgVerBanner'))) bad(W, 'нет плашки «версия не объявлена»')
    if (!(await p.textContent('#tgStat')).includes('120')) bad(W, 'подписчики не посчитаны')
    await edges(p, W + ' → Telegram 2.23')
    // 2.27: «Сохранить» на каждой вкладке, конкурс, перевод, подстановки, лента и готовность к выпуску
    {
      const bar = await p.evaluate(() => { saveBarState(); return getComputedStyle($('savebar')).visibility })
      if (bar !== 'hidden') bad(W, 'полоса «Сохранить» видна без изменений')
      const own = await p.evaluate(async () => { showTab('site'); const el = $('sTitle'), old = el.value; el.value = old + ' тест'; el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 50)); const r = { vis: getComputedStyle($('savebar')).visibility, msg: $('saveMsg').textContent }; el.value = old; el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 50)); r.after = getComputedStyle($('savebar')).visibility; showTab('tg'); return r })
      if (own.vis !== 'visible' || !own.msg.includes('несохранённые') || own.after !== 'hidden') bad(W, 'полоса «Сохранить» на визитке: ' + JSON.stringify(own))
      const n0 = ids.length
      await p.evaluate(() => { const d = new Date(Date.now() + 86400e3); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); $('ctUntil').value = d.toISOString().slice(0, 16); $('ctText').value = 'Разыгрываем месяц подписки' })
      await p.click('#ctSend'); await p.waitForFunction(() => /Конкурс запущен/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 }).catch(() => bad(W, 'конкурс не запустился'))
      if (ids.length <= n0) bad(W, 'конкурс: нет задания для робота')
      await p.fill('#tgText', 'Привет'); await p.evaluate(() => { $('tgTr').closest('details').open = true }); await p.click('#tgTr'); await p.waitForFunction(() => $('tgEn').value.length > 0, null, { timeout: 15000 }).catch(() => bad(W, 'перевод не подставился'))
      await p.evaluate(() => { $('tgEn').value = ''; $('tgText').value = '' })
      const ph = await p.evaluate(() => { window.prompt = () => 'Анна'; return fillPh('Привет, {имя}! Обновитесь до {версия}: {как_обновить}') })
      if (!ph.includes('Привет, Анна!') || ph.includes('{')) bad(W, 'подстановки в ответах: ' + ph)
      await p.evaluate(() => { tgState = { ...(tgState || {}), views: [{ id: '5', text: 'Вышла версия', views: 1200 }], contests: [{ cid: 'c', title: 'Конкурс', until: Date.now() + 1e6, drawn: false }] }; renderTgState() })
      if (!(await p.$eval('#tgViews', e => e.textContent)).includes('1200')) bad(W, 'просмотры постов не показаны')
      if (!(await p.$eval('#ctList', e => e.textContent)).includes('Конкурс')) bad(W, 'список конкурсов не показан')
      await p.evaluate(() => renderFeed()); if (!(await p.$eval('#feed', e => e.textContent)).length) bad(W, 'лента событий пустая')
      await p.evaluate(() => showTab('checks')); await p.click('#relReadyGo')
      await p.waitForFunction(() => document.querySelectorAll('#relReady .check').length >= 7, null, { timeout: 20000 }).catch(() => bad(W, '«Готово к выпуску?» не показал проверки'))
      await edges(p, W + ' → Проверка 2.27'); await p.evaluate(() => showTab('tg'))
    }
    // 2.32: метки изменений в пульте и «Что нового в приложении»
    {
      const r = await p.evaluate(() => { renderAppNews(); return { log: document.querySelectorAll('#pultLog .kchip').length, rows: document.querySelectorAll('#pultLog tr').length, news: document.querySelectorAll('#appNews .kchip').length } })
      if (process.env.SHOT6 && width < 500) { await p.evaluate(() => { showTab('tg'); tgCatApply('group') }); await p.screenshot({ path: process.env.SHOT6 + '-group.png' }); await p.evaluate(() => { tgCatApply(''); showTab('home') }); await p.screenshot({ path: process.env.SHOT6 + '-home.png' }); await p.evaluate(() => showTab('tg')) }
      if (r.log !== r.rows) bad(W, 'метки в «Что нового в пульте»: ' + r.log + ' из ' + r.rows)
      if (!r.news) bad(W, '«Что нового в приложении» без меток')
      if (process.env.SHOT2) { await p.evaluate(() => { showTab('home') }); const e1 = await p.$('#appNewsBlock'); if (e1) { await e1.scrollIntoViewIfNeeded(); await e1.screenshot({ path: process.env.SHOT2 + '-news-' + width + '.png' }) } await p.evaluate(() => { showTab('help'); document.querySelector('#pultLog').closest('details').open = true }); const e2 = await p.$('#pultLog'); await e2.scrollIntoViewIfNeeded(); await e2.screenshot({ path: process.env.SHOT2 + '-log-' + width + '.png' }); await p.evaluate(() => showTab('tg')) }
      if (process.env.SHOT3 && width < 500) { await p.evaluate(() => showTab('tg')); const e3 = await p.$('#srvBlock'); if (e3) { await e3.scrollIntoViewIfNeeded(); await e3.screenshot({ path: process.env.SHOT3 + '.png' }) } }
      if (process.env.SHOT4 && width < 500) { await p.evaluate(() => showTab('home')); await p.waitForTimeout(800); const e4 = await p.$('#statBlock'); await e4.scrollIntoViewIfNeeded(); await e4.screenshot({ path: process.env.SHOT4 + '-stat.png' }); await p.evaluate(() => { showTab('tg'); tgSet = { ...(tgSet || {}), botHost: 'server' }; hostApply() }); const e5 = await p.$('#hostBlock'); await e5.scrollIntoViewIfNeeded(); await e5.screenshot({ path: process.env.SHOT4 + '-host.png' }); await p.evaluate(() => { tgSet.botHost = 'cloudflare'; hostApply(); showTab('tg') }) }
      if (process.env.SHOT5 && width < 500) { const fs = require('fs'); const bot = fs.readFileSync(__dirname + '/../tools/tg-bot/worker.js', 'utf8'), menu = fs.readFileSync(__dirname + '/../tools/tg-bot/apex.sh', 'utf8'); await p.evaluate(([bot, menu]) => { showTab('help'); $('newsBox').open = true; nwCache.bot = { list: nwParse(bot.split('\n').filter(l => l.startsWith('// ')).map(l => l.slice(3))), cur: '' }; nwCache.menu = { list: nwParse((menu.match(/^CHANGES='([\s\S]*?)'$/m) || [])[1].split('\n')), cur: (menu.match(/^APEX_VER="(.+?)"/m) || [])[1] } }, [bot, menu]); for (const [pp, kk] of [['bot', ''], ['menu', ''], ['pult', 'u']]) { await p.evaluate(([a, b]) => { nwProd = a; nwKindSel = b; return nwRender() }, [pp, kk]); const e = await p.$('#newsBox'); await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: process.env.SHOT5 + '-' + pp + '.png' }) } await p.evaluate(() => { nwProd = 'pult'; nwKindSel = ''; nwRender(); $('newsBox').open = false; showTab('tg') }) }
    }
    // 2.40: бот в пульте, лучшее время, расписание, «неделя к неделе»
    {
      const r = await p.evaluate(() => {
        btData = { at: Date.now(), host: 'свой сервер', users: 12, stop: 1, q: [{ id: 5, uid: 7, name: '@ivan', text: 'не работает <b>', at: Date.now() - 6e4, kind: 'text' }, { id: 6, uid: 8, name: 'Петя', text: 'спасибо', at: Date.now(), ans: 'бот' }], stats: { d: { install: 3, _miss: 1 } }, fb: [{ ok: true }], cmp: [{ name: 'Германия', at: Date.now() }], polls: { p: { q: 'Как VPN?', o: [['Хорошо', 3], ['Плохо', 1]] } }, refs: [['7', 2]], remind: [1], broadcast: { id: 'b1', ok: 10, fail: 1, done: true }, ulist: [{ id: 7, name: 'Иван <b>', un: 'ivan', first: Date.now(), last: Date.now() }, { id: 8, name: 'Пётр', first: 1, last: 1 }], block: [8], stopl: [] }
        btRender(); tgState = { ...(tgState || {}), views: [1, 2, 3, 4].map(i => ({ id: String(i), text: 'пост', views: i * 10, at: '2026-11-1' + i + 'T0' + i + ':00' })), log: [{ kind: 'Техработы', text: 'Германия — шли 40 минут', at: Date.now(), ok: true }] }
        renderBest(); renderMarkHist(); renderWeekCmp(); $('schedList').innerHTML = schedRow({ name: 'Германия', state: 'slow', from: '20:00', to: '23:00' })
        const uN = document.querySelectorAll('#btUList .btq').length, uX = document.querySelector('#btUList b').innerHTML.includes('<b>'); $('btUF').value = 'block'; btUsersRender(); const uB = document.querySelectorAll('#btUList .btq').length; $('btUF').value = ''; btUsersRender()
        return { uN, uX, uB, q: document.querySelectorAll('#btQ .btq').length, xss: !!document.querySelector('#btQ b:not(.btqh b)') && document.querySelector('#btQ p').innerHTML.includes('<b>'), sum: document.querySelectorAll('#btSum div').length, best: document.querySelectorAll('#tgBest .besth i').length, hist: document.querySelectorAll('#markHist .tglog').length, sched: document.querySelectorAll('#schedList .sched').length, feat: document.querySelectorAll('#bcFeatList [data-feat], #grpFeat [data-feat]').length }
      })
      if (r.q !== 1) bad(W, 'бот в пульте: «только без ответа» показывает ' + r.q)
      if (r.uN !== 2 || r.uX || r.uB !== 1) bad(W, 'пользователи бота в пульте: ' + JSON.stringify([r.uN, r.uX, r.uB]))
      if (r.xss) bad(W, 'бот в пульте: текст вопроса не экранирован')
      if (r.sum < 6) bad(W, 'бот в пульте: нет итогов статистики')
      if (r.best !== 24) bad(W, '«Когда читают чаще»: нет графика по часам')
      if (r.hist !== 1) bad(W, 'история техработ пустая')
      if (r.sched !== 1) bad(W, 'расписание пометок не рисуется')
      if (r.feat < 26) bad(W, 'функций бота в пульте меньше 26: ' + r.feat)
      const pf = await p.evaluate(() => { pfOff = new Set(['sched', 'botq']); pfApply(); showTab('servers'); const a = getComputedStyle($('schedBlock')).display, b = getComputedStyle($('btBlock')).display, n = document.querySelectorAll('#pfList [data-pf]').length; pfOff = new Set(); pfApply(); return { a, b, n, back: getComputedStyle($('schedBlock')).display } })
      const mb = await p.evaluate(async () => { tgSet = { ...(tgSet || {}), bots: [{ slot: 2, id: 'en', name: 'English' }] }; botSelRender(); const pills = document.querySelectorAll('#botSel [data-bslot]').length; curBot = botList()[1]; const path = botCfgPath() + ' ' + botFilePath(); botSelRender(); const vis = !document.querySelector('.botx[data-slot="2"]').hidden && document.querySelector('.botx[data-slot="3"]').hidden; curBot = botList()[0]; tgSet.bots = []; botSelRender(); return { pills, path, vis } })
      if (mb.pills !== 2 || mb.path !== 'docs/tg/bot-en.json docs/stats/bot2.enc.json' || !mb.vis) bad(W, 'несколько ботов в пульте: ' + JSON.stringify(mb))
      if (pf.a !== 'none' || pf.b !== 'none' || pf.back === 'none' || pf.n < 20) bad(W, 'функции пульта: выключение не прячет блоки ' + JSON.stringify(pf))
      const t = await p.evaluate(() => { tplRender(); const n = document.querySelectorAll('[data-tplf]').length; $('bcWelcome').value = ''; document.querySelector('[data-tplf="bcWelcome"][data-tpli="1"]').click(); return { n, v: $('bcWelcome').value, opts: $('bcTopicTpl').options.length } })
      if (t.n < 20 || !/Правила/.test(t.v) || t.opts < 7) bad(W, 'шаблоны: кнопок ' + t.n + ', тем ' + t.opts + ', подстановка «' + t.v.slice(0, 20) + '»')
    }
    // 2.39: переключатели автопостов подряд — каждое сохранение берёт свежий settings.json, ни одно не теряется
    {
      let store = { version: true, video: false }, gets = 0
      await p.route('https://api.github.com/**/contents/docs/tg/settings.json*', rt => {
        if (rt.request().method() === 'PUT') { store = JSON.parse(Buffer.from(JSON.parse(rt.request().postData()).content, 'base64').toString()); return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: 'set' + Date.now() } }) }) }
        gets++; rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'set', content: Buffer.from(JSON.stringify(store)).toString('base64') }) })
      })
      await p.evaluate(() => showTab('tg'))
      for (const id of ['tgAutoVideo', 'tgAutoMaint']) { await p.evaluate(id => { const x = $(id); x.checked = id === 'tgAutoVideo'; x.dispatchEvent(new Event('change')) }, id); await p.waitForTimeout(400) }
      if (store.video !== true || store.maint !== false) bad(W, 'автопосты: второе сохранение затёрло первое — ' + JSON.stringify(store))
      if (gets < 2) bad(W, 'автопосты: настройки перед сохранением не перечитываются')
      await p.unroute('https://api.github.com/**/contents/docs/tg/settings.json*')
    }
    // 2.34: настройки бота → секреты GitHub
    {
      const put = []
      await p.route(/api\.github\.com\/.*\/actions\/secrets/, rt => {
        const u = rt.request().url(), m = rt.request().method()
        if (u.includes('public-key')) return rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key_id: 'k1', key: Buffer.alloc(32, 7).toString('base64') }) })
        if (m === 'PUT') { put.push(u.split('/').pop()); return rt.fulfill({ status: 201, body: '' }) }
        rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ secrets: [{ name: 'TG_BOT_TOKEN', updated_at: '2026-11-13T10:00:00Z' }] }) })
      })
      await p.evaluate(async () => { window.sealedBox = { seal: m => new Uint8Array(m.length + 48) }; naclReady = Promise.resolve(); await bsRender() })
      if (!(await p.$eval('#bsList', e => e.textContent)).includes('задан')) bad(W, 'настройки бота: список секретов не показан')
      await p.fill('#bsTok', 'плохой'); await p.click('#bsSave'); await p.waitForTimeout(300)
      if (put.length) bad(W, 'настройки бота: сохранился неправильный токен')
      await p.fill('#bsTok', '123456789:AAEexampleexampleexampleexample12'); await p.click('#bsKeyGen'); await p.fill('#bsChat', '@apex_client_news')
      await p.click('#bsSave'); await p.waitForFunction(() => /Сохранено:/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 }).catch(async () => bad(W, 'настройки бота не сохранились: ' + await p.textContent('#toast')))
      if (put.sort().join() !== 'BOT_WORKER_KEY,TG_BOT_TOKEN,TG_CHAT') bad(W, 'настройки бота: сохранены ' + put.join())
      if (await p.inputValue('#bsTok')) bad(W, 'настройки бота: токен остался в поле')
      await p.unroute(/api\.github\.com\/.*\/actions\/secrets/)
    }
    // 2.33: тексты бота
    {
      const r = await p.evaluate(async () => { await bcLoad(); const n0 = document.querySelectorAll('#bcTopics .bct').length; $('bcAdd').click(); const last = document.querySelector('#bcTopics .bct:last-child'); last.querySelector('[data-f="title"]').value = '🎁 Акции'; last.querySelector('[data-f="words"]').value = 'Акция, скидка'; last.querySelector('[data-f="text"]').value = 'Скоро'; const c = bcCollect(); last.querySelector('[data-mv="-1"]').click(); const moved = bcCollect().topics[n0 - 1].title; return { n0, n: c.topics.length, words: c.topics[c.topics.length - 1].words, moved } })
      if (!r.n0) bad(W, 'тексты бота не загрузились'); if (r.n !== r.n0 + 1 || r.words.join() !== 'акция,скидка' || r.moved !== '🎁 Акции') bad(W, 'редактор текстов бота: ' + JSON.stringify(r))
      await p.click('#bcSave'); await p.waitForFunction(() => /бот подхватит/.test(document.querySelector('#toast').textContent), null, { timeout: 8000 }).catch(() => bad(W, 'тексты бота не сохранились'))
      await p.evaluate(() => bcLoad())
    }
    // 2.25: список приложений для «Проверки сети»
    {
      const r = await p.evaluate(() => { const old = $('netApps').value; $('netApps').value = 'YouTube | https://www.youtube.com\nVK Видео | https://vkvideo.ru'; const c = collectApp(); let err = ''; $('netApps').value = 'плохо'; try { collectApp() } catch (e) { err = e.message } $('netApps').value = ''; const empty = collectApp(); $('netApps').value = old; return { n: (c.netCheck || []).length, err, emptyKey: 'netCheck' in empty } })
      if (r.n !== 2) bad(W, 'Проверка сети: список приложений не собрался'); if (!r.err.includes('Проверка сети')) bad(W, 'Проверка сети: неверная строка не найдена'); if (r.emptyKey) bad(W, 'Проверка сети: пустой список попал в app.json')
    }
    // 2.24: «Пользователи» — зашифрованная статистика из панели
    {
      const enc = await p.evaluate(async () => {
        const data = { at: Date.now(), total: 420, status: { ACTIVE: 380 }, online: { now: 55, day: 210, week: 350 }, appsWeek: [['APEX CLIENT', 300], ['Happ', 80]], versions: [['3.21.1', 200], ['3.21.0', 100]], apexWeek: 300, apexDay: 90, days: [{ d: '2026-11-13', apexWeek: 280, onlineDay: 200 }, { d: '2026-11-14', apexWeek: 300, onlineDay: 210 }] }
        const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', te.encode('apex-users:testkey123456')), 'AES-GCM', false, ['encrypt'])
        const iv = crypto.getRandomValues(new Uint8Array(12))
        return { v: 1, i: b2s(iv), c: b2s(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(data)))) }
      })
      await p.route('https://api.github.com/**/contents/docs/stats/users.enc.json*', rt => rt.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'u', content: Buffer.from(JSON.stringify(enc)).toString('base64') }) }))
      await p.evaluate(async () => { store('apex_admin_users', null); await renderUsers() })
      if (!(await p.isVisible('#usersSetup').catch(() => false)) && !(await p.$eval('#usersSetup', e => !e.hidden))) bad(W, 'Пользователи: нет настройки без ключа')
      await p.evaluate(async () => { await usSaveKey('testkey123456'); await renderUsers() })
      const sum = await p.$eval('#usersSum', e => e.textContent)
      if (!sum.includes('420') || !sum.includes('55')) bad(W, 'Пользователи: не расшифровались цифры: ' + sum.slice(0, 80))
      if (!(await p.$eval('#usersVer', e => e.textContent)).includes('3.21.1')) bad(W, 'Пользователи: нет версий')
      await p.evaluate(async () => { await usSaveKey('wrongkey99999'); await renderUsers() })
      if (!(await p.$eval('#usersNote', e => e.textContent)).includes('Ключ не подходит')) bad(W, 'Пользователи: неверный ключ не распознан')
      await p.evaluate(() => store('apex_admin_users', null))
    }
    if (process.env.SHOT) { await p.evaluate(() => { $('tgText').value = 'Техработы сегодня\nС 22:00 до 23:00 сервер Германия недоступен'; $('tgCard').checked = $('tgBDl').checked = $('tgBHow').checked = true; tgPreview(); document.querySelector('section[data-tab=tg] .block:nth-of-type(4)')?.scrollIntoView() }); await p.screenshot({ path: process.env.SHOT + '-' + width + '.png', fullPage: true }) }
    await p.unroute('https://api.telegram.org/**')
    await p.evaluate(() => showTab('history')); await p.waitForTimeout(600)
    if (!(await p.$$('#journal > div')).length) bad(W, 'журнал изменений пустой')
    await p.click('#cmpGo'); await p.waitForTimeout(400); if (!(await p.innerHTML('#cmpOut'))) bad(W, 'сравнение сохранений ничего не показало')
    await edges(p, W + ' → история')
    await p.evaluate(() => showTab('checks')); await p.evaluate(() => { banners.unshift(newBanner({ text: 'Ссылка', url: 'http://плохая' })); renderBanners(); changed() })
    await p.click('#linkCheck'); await p.waitForTimeout(1500); if (!(await p.textContent('#linkList')).includes('неправильная')) bad(W, 'проверка ссылок не нашла плохую ссылку')
    await p.evaluate(() => { banners.shift(); renderBanners(); changed(); showTab('home') })
    await p.keyboard.press('?'); if (!(await p.isVisible('#keysDlg'))) bad(W, '«?» не показывает горячие клавиши'); else await p.click('#keysOk')
    await p.keyboard.press('2'); if (await p.evaluate(() => curTab === 'home')) bad(W, 'клавиша 2 не переключает вкладку')
    await p.evaluate(() => { showTab('home'); openBig() }); if (!(await p.$$('#bigIn .card')).length) bad(W, 'большой экран пустой'); await p.evaluate(() => closeBig())
    await p.evaluate(() => { $('myC1').value = '#ff0000'; $('myC1').dispatchEvent(new Event('input')) })
    if ((await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--go1').trim())) !== '#ff0000') bad(W, 'свои цвета не применились')
    await p.evaluate(() => $('myCOff').click())
    // 2.16: сортировка перетаскиванием (блоки визитки) и праздничное оформление
    await p.evaluate(() => showTab('site')); await p.waitForTimeout(200)
    await p.evaluate(() => $('sects').children[1].scrollIntoView({ block: 'center' })); await p.waitForTimeout(100)
    const first = await p.evaluate(() => sects[0].id), g = await p.$('#sects .sect:first-child .grip'), gb = await g.boundingBox(), third = await (await p.$('#sects .sect:nth-child(3)')).boundingBox()
    await p.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await p.mouse.down()
    for (let k = 1; k <= 12; k++) { await p.mouse.move(gb.x + gb.width / 2, gb.y + (third.y + third.height * .75 - gb.y) * k / 12); await p.waitForTimeout(30) }
    await p.mouse.up(); await p.waitForTimeout(250)
    if (await p.evaluate(f => sects[0].id === f || sects.findIndex(x => x.id === f) !== 2, first)) bad(W, 'перетаскивание блоков визитки не поменяло порядок: ' + await p.evaluate(() => sects.map(x => x.id).join(',')))
    await p.evaluate(() => { $('sectsReset').click(); $('sHoliday').value = 'march8' }); if ((await p.evaluate(() => collectSite().show.holiday)) !== 'march8') bad(W, 'праздничное оформление не попадает в настройки визитки')
    await p.evaluate(() => { fillSite(files[SITE]?.data) })
    // 2.18: перетаскивание баннеров и вкладок меню
    await p.evaluate(() => { banners.unshift(newBanner({ text: 'Б-первый' }), newBanner({ text: 'Б-второй' })); renderBanners(); changed(); showTab('banner') }); await p.waitForTimeout(200)
    await dragRow(p, '#banners > .item', 0, 1)
    if (!(await p.evaluate(() => banners[0].text === 'Б-второй' && banners[1].text === 'Б-первый'))) bad(W, 'перетаскивание баннеров не работает: ' + await p.evaluate(() => banners.slice(0, 2).map(b => b.text).join(',')))
    await p.evaluate(() => { banners = banners.filter(b => !b.text.startsWith('Б-')); renderBanners(); changed() })
    if (width > 760) {
      await p.click('#navEdit'); await p.waitForTimeout(200)
      const sel = '#nav .ngrp[data-g="users"] > button', before = await p.$$eval(sel, b => b.map(x => x.dataset.id))
      await dragRow(p, sel, 0, 2)
      const after = await p.$$eval(sel, b => b.map(x => x.dataset.id))
      if (after[2] !== before[0]) bad(W, 'перетаскивание вкладок меню не работает: ' + after.join(','))
      await p.evaluate(() => { localStorage.removeItem('apex_admin_nav'); $('nav').classList.remove('editing'); renderNav() })
    }
    // 2.17: праздник одной кнопкой, виды визитки
    await p.evaluate(() => showTab('banner')); await p.click('#holBtn'); await p.click('#holKinds [data-hk="march8"]'); await p.click('#holOk'); await p.waitForTimeout(500)
    if (!(await p.evaluate(() => banners.some(b => b.name.includes('8 Марта') && b.to > Date.now()) && $('sHoliday').value === 'auto'))) bad(W, '«Праздник одной кнопкой» не добавил баннер или оформление')
    await p.evaluate(() => { banners = banners.filter(b => !b.name.includes('8 Марта')); renderBanners(); changed(); showTab('site') }); await p.waitForTimeout(300)
    await p.fill('#presetName', 'Проверка'); await p.click('#presetAdd'); await p.waitForTimeout(400)
    if (!(await p.textContent('#presetList')).includes('Проверка')) bad(W, 'вид визитки не сохранился')
    await edges(p, W + ' → визитка с видами')
    await p.evaluate(() => showTab('banner')); await p.click('#oldVerBtn'); await p.waitForTimeout(300)
    if (!(await p.evaluate(() => banners[0]?.maxCode > 0))) bad(W, 'баннер для старых версий без ограничения версии')
    await p.evaluate(() => { banners.shift(); renderBanners(); changed(); showTab('home') })
    // Обзор: карточка «Состояние»
    if (!(await p.$$('#ciList li')).length) bad(W, 'пустая карточка «Состояние»')
    if (await p.isVisible('#ciwarn')) bad(W, 'красная полоса при зелёных сборках')
    // Справка: поиск, развернуть, переход на вкладку
    await p.evaluate(() => showTab('help')); await p.fill('#hq', 'техработы'); await p.waitForTimeout(100)
    if (!(await p.$$('section[data-tab=help] mark.hit')).length) bad(W, 'поиск по справке ничего не находит')
    await p.fill('#hq', 'ъъъъ'); if (await p.isHidden('#hNo')) bad(W, 'поиск по справке: нет сообщения «ничего не нашлось»')
    await p.fill('#hq', ''); await p.click('#hOpen')
    if (await p.evaluate(() => [...document.querySelectorAll('section[data-tab=help] details')].some(d => !d.open))) bad(W, '«Развернуть всё» не раскрыло разделы')
    await edges(p, W + ' → справка раскрыта')
    await p.click('[data-open=servers], [data-open=update]'); if (await p.evaluate(() => curTab === 'help')) bad(W, 'кнопка «Открыть вкладку» не переключает')
    await p.close()
    // Упавшая проверка → красная полоса
    globalThis.CI_FAIL = true
    const f = await b.newPage({ viewport: { width, height: 900 }, bypassCSP: true }); watch(f, W + ' (сборка упала)'); await github(f)
    await f.goto('http://localhost:8199/admin/'); await f.fill('#token', 'github_pat_test'); await f.fill('#newPin', 'apex-test-pass'); await f.click('#loginBtn'); await f.waitForTimeout(1500)
    if (await f.isHidden('#ciwarn')) bad(W, 'нет красной полосы, когда проверка упала')
    globalThis.CI_FAIL = false; await f.close()
    // Приглашение: без подписки и с подпиской
    for (const u of ['/invite/', '/invite/#https%3A%2F%2Fsub.knownhosts.xyz%2Ftest']) {
      const q = await b.newPage({ viewport: { width, height: 900 } }); const Q = 'Приглашение ' + width + (u.includes('#') ? ' (с подпиской)' : '')
      watch(q, Q); await github(q); await q.route(/cdnjs/, rt => rt.abort())
      await q.goto('http://localhost:8199' + u); await q.waitForTimeout(600); await edges(q, Q); await q.close()
    }
  }
  await b.close(); srv.close()
  console.log(problems.length ? `\nНайдено проблем: ${problems.length}` : '\n✓ Пульт и приглашение — без ошибок')
  process.exit(problems.length ? 1 : 0)
})()
