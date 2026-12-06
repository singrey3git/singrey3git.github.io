// Урок «Мы играем в Антарктиду»: экраны учителя и ученика, живая связь между ними.
(function () {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => s.toLowerCase().replace(/ё/g, 'е');
const TEXT = window.TEXT, Q = window.Q, NODES = window.NODES;
const ALLQ = [...Q[1], ...Q[2]], QB = {};
ALLQ.forEach(q => QB[q.id] = q);
const partOfQ = id => Q[1].some(q => q.id === id) ? 1 : 2;

/* ---------- текст: слова по отдельности ---------- */
const RX = /[А-Яа-яЁёA-Za-z]+(?:-[А-Яа-яЁё]+)*/g;
const W = {}, P = {};
for (const p of [1, 2]) {
  W[p] = [];
  P[p] = TEXT[p].map(x => {
    if (typeof x !== 'string') return x;
    const segs = []; let last = 0;
    for (const m of x.matchAll(RX)) {
      if (m.index > last) segs.push({ t: x.slice(last, m.index) });
      segs.push({ t: m[0], i: W[p].length }); W[p].push({ w: m[0], n: norm(m[0]) });
      last = m.index + m[0].length;
    }
    if (last < x.length) segs.push({ t: x.slice(last) });
    return { segs };
  });
}
function findPhrase(p, ph) {
  const ws = ph.split(/\s+/), key = ws.map(w => w[0] === '*'), ns = ws.map(w => norm(w.replace('*', ''))), L = W[p];
  for (let j = 0; j + ns.length <= L.length; j++) if (ns.every((n, k) => L[j + k].n === n)) {
    const idx = ns.map((_, k) => j + k); return { idx, key: idx.filter((_, k) => key[k]) };
  }
  console.warn('phrase not found', ph); return { idx: [], key: [] };
}
ALLQ.forEach(q => { if (q.type === 'find') q.g = q.t.map(t => findPhrase(q.part, t)); });
function hash(s) { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function shuf(n, seed) { const a = [...Array(n).keys()]; let s = hash(seed); for (let i = n - 1; i > 0; i--) { s = (s * 1103515245 + 12345) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const MECH = { mc: 'Выбери один ответ', sort: 'Нажми, кто сказал каждую фразу', seq: 'Нажимай карточки по порядку. Нажми ещё раз, чтобы вернуть', pair: 'Нажми предмет слева, потом ответ справа', find: 'Нажми на слово или проведи по словам пальцем, чтобы выделить', pred: 'Сравни с тем, что ты писал' };
const PC = ['#e4672a', '#2a74d4', '#16936a', '#9a4fd0'];
const DURS = [30, 60, 90, 120, 180];

/* ---------- адреса ---------- */
const params = new URLSearchParams(location.search);
const DEMO = params.get('demo') === '1';
function link(q) {
  const u = new URL(location.origin + location.pathname);
  for (const k in q) u.searchParams.set(k, q[k]);
  if (DEMO) u.searchParams.set('demo', '1');
  return u.toString();
}

/* ---------- состояние ---------- */
let B = null, R = null, ch = null, user = null;
const UI = { view: { n: -1, k: 0 }, follow: true, mark: true, peers: [], live: null, toff: 0, err: '', created: null, delArm: null, resetArm: false };
const fillS = s => Object.assign({ view: { n: -1, k: 0 }, max: 0, done: {}, unk: {}, ans: {}, pred: '', pe: { v: null, c: '' }, rev: 0, gotoSeen: null }, s || {});
const fillT = t => Object.assign({ gr: {}, timers: {}, key: {}, reveal: {}, tw: {}, goto: null, rev: 0 }, t || {});
const isT = () => R && R.role === 'teacher';
const A = id => R.s.ans[id] || (R.s.ans[id] = {});
const view = () => isT() ? UI.view : R.s.view;
const vkey = v => v.n + ':' + v.k;

let sTimer = null, tTimer = null;
function chS() {
  R.s.rev = (R.s.rev || 0) + 1;
  if (ch) ch.send('state', { who: 's', data: R.s });
  clearTimeout(sTimer);
  sTimer = setTimeout(() => B.saveStudent(R.code, R.s).catch(showErr), 500);
}
function chT() {
  R.t.rev = (R.t.rev || 0) + 1;
  if (ch) ch.send('state', { who: 't', data: R.t, now: Date.now() });
  clearTimeout(tTimer);
  tTimer = setTimeout(() => B.saveTeacher(R.code, R.t, R.priv).catch(showErr), 500);
}
function showErr(e) { UI.err = (e && e.message) || String(e); render(); }

function onMsg(ev, p) {
  if (!R) return;
  if (ev === 'hello') { if (isT()) ch.send('state', { who: 't', data: R.t, now: Date.now() }); else ch.send('state', { who: 's', data: R.s }); return; }
  if (ev === 'state' && p) {
    if (isT() && p.who === 's' && (p.data.rev || 0) >= (R.s.rev || 0)) { R.s = fillS(p.data); renderSoon(); }
    if (!isT() && p.who === 't' && (p.data.rev || 0) >= (R.t.rev || 0)) { R.t = fillT(p.data); UI.toff = Date.now() - (p.now || Date.now()); applyGoto(); renderSoon(); }
  }
  if (ev === 'live' && isT()) { UI.live = p; drawLive(); }
}
function applyGoto() {
  const g = R.t.goto;
  if (g && g.id !== R.s.gotoSeen) {
    R.s.gotoSeen = g.id; R.s.view = { n: g.n, k: g.k || 0 }; R.s.max = Math.max(R.s.max, g.n);
    chS(); scrollTo(0, 0); toast('Учитель перенёс тебя на другой уровень');
  }
}

let rq = 0, drag = null, pending = false;
function renderSoon() { if (drag) { pending = true; return; } cancelAnimationFrame(rq); rq = requestAnimationFrame(render); }

/* ---------- отрисовка ---------- */
function focusKey() {
  const a = document.activeElement;
  if (!a || !a.dataset || !a.dataset.in) return null;
  return { k: a.dataset.in + '|' + (a.dataset.q || ''), s: a.selectionStart, e: a.selectionEnd };
}
function restoreFocus(f) {
  if (!f) return;
  const el = [...document.querySelectorAll('[data-in]')].find(x => x.dataset.in + '|' + (x.dataset.q || '') === f.k);
  if (el) { el.focus(); try { el.setSelectionRange(f.s, f.e); } catch (e) {} }
}

function render() {
  const f = focusKey();
  document.body.className = isT() ? 'T' : (R ? 'S' : 'H');
  if (!R) { renderHome(); restoreFocus(f); return; }
  if (isT() && UI.follow) UI.view = Object.assign({}, R.s.view);
  const v = view();
  $('#bar').innerHTML = barHTML(v);
  document.documentElement.style.setProperty('--barh', $('#bar').offsetHeight + 'px');
  let h = UI.err ? `<div class="err">${esc(UI.err)}</div>` : '';
  if (v.n < 0) h += mapHTML();
  else {
    const nd = NODES[v.n];
    h += ({ read: readHTML, quiz: quizHTML, oral: oralHTML, pred: predHTML, res: resHTML })[nd.kind](nd, v);
  }
  $('#main').innerHTML = h;
  restoreFocus(f);
  if (v.n < 0) layoutMap();
  tick();
  drawLive();
}

function barHTML(v) {
  const on = UI.peers.includes(isT() ? 'student' : 'teacher');
  if (!isT()) return `<div class="bar-in"><button class="brand" data-act="map">Мы играем в Антарктиду</button><span class="who">${esc(R.name)}</span><span class="sp"></span>${v.n >= 0 ? '<button class="bb" data-act="map">Карта</button>' : ''}<span class="dot ${on ? 'on' : ''}">${on ? 'Учитель на связи' : 'Учитель не на связи'}</span></div>`;
  const sv = R.s.view, nd = NODES[sv.n];
  const loc = sv.n < 0 ? 'на карте' : nd.title + (nd.tasks && nd.tasks.length > 1 ? ` · задание ${sv.k + 1} из ${nd.tasks.length}` : '');
  const diff = vkey(sv) !== vkey(UI.view);
  return `<div class="bar-in"><a class="bb" href="${esc(link({}))}">← Ученики</a><span class="brand">${esc(R.name)}</span><span class="dot ${on ? 'on' : ''}">${on ? 'в сети' : 'не в сети'}</span><span class="loc">Ученик ${esc(loc)}</span><span class="sp"></span>
  <button class="bb ${UI.follow ? 'on' : ''}" data-act="follow" aria-pressed="${UI.follow}">${UI.follow ? 'Следую за учеником' : 'Следовать за учеником'}</button>
  ${!UI.follow && diff ? '<button class="bb" data-act="goto">Перенести ученика сюда</button>' : ''}
  <button class="bb" data-act="copylink">Ссылка ученика</button></div>`;
}

/* карта */
function hereIdx() { const s = R.s; return s.view.n >= 0 ? s.view.n : Math.min(s.max, NODES.length - 1); }
function mapHTML() {
  const s = R.s, here = hereIdx();
  return `<h2>${isT() ? 'Карта урока' : 'Привет, ' + esc(R.name) + '!'}</h2><p class="lead">${isT() ? 'Нажмите на любой уровень, чтобы посмотреть его. Оранжевый кружок — где сейчас ученик.' : 'Это карта нашей экспедиции. Проходи уровни по порядку: новый откроется, когда закончишь предыдущий.'}</p>
  <div class="map" id="map"><svg id="mapsvg" aria-hidden="true"></svg>${NODES.map((nd, i) => {
    const done = s.done[nd.id], open = i <= s.max, st = done ? 'done' : open ? 'open' : 'lock';
    const dis = !isT() && !open;
    return `<button class="node ${st}${i === here ? ' here' : ''}" data-act="open" data-v="${i}" data-ak="node-${i}" ${dis ? 'disabled' : ''}><span class="c">${done ? '✓' : i + 1}</span><b>${esc(nd.title)}</b><small>${esc(nd.sub || '')}</small>${i === here ? `<em>${isT() ? 'ученик здесь' : 'ты здесь'}</em>` : ''}</button>`;
  }).join('')}</div>`;
}
let mapRO = null;
function layoutMap() {
  const map = $('#map'); if (!map) return;
  const go = () => {
    const w = map.clientWidth, cols = w >= 900 ? 5 : w >= 560 ? 3 : 2;
    map.style.gridTemplateColumns = `repeat(${cols},minmax(0,1fr))`;
    const nodes = [...map.querySelectorAll('.node')];
    nodes.forEach((n, i) => { const r = Math.floor(i / cols); let c = i % cols; if (r % 2) c = cols - 1 - c; n.style.gridRow = r + 1; n.style.gridColumn = c + 1; });
    const mr = map.getBoundingClientRect();
    const pts = nodes.map(n => { const r = n.querySelector('.c').getBoundingClientRect(); return [r.left - mr.left + r.width / 2, r.top - mr.top + r.height / 2]; });
    const done = R.s.max;
    let d = '', d2 = '';
    pts.forEach((p, i) => {
      if (!i) return;
      const q = pts[i - 1], seg = Math.abs(q[1] - p[1]) < 5 ? `M${q[0]},${q[1]} L${p[0]},${p[1]}` : `M${q[0]},${q[1]} C${q[0] + (q[0] > mr.width / 2 ? 90 : -90)},${q[1]} ${p[0] + (p[0] > mr.width / 2 ? 90 : -90)},${p[1]} ${p[0]},${p[1]}`;
      if (i <= done) d2 += seg; else d += seg;
    });
    $('#mapsvg').innerHTML = `<path d="${d}" fill="none" stroke="var(--line)" stroke-width="6" stroke-dasharray="2 14" stroke-linecap="round"/><path d="${d2}" fill="none" stroke="var(--ok)" stroke-width="6" stroke-linecap="round" opacity=".55"/>`;
  };
  go();
  if (mapRO) mapRO.disconnect();
  mapRO = new ResizeObserver(() => { if ($('#map')) go(); }); mapRO.observe(map);
}

function lvHead(nd, v, dots) {
  return `<div class="lvh"><button class="btn alt" data-act="map" data-ak="tomap">← Карта</button><div><span class="kick">Уровень ${v.n + 1} из ${NODES.length}</span><h2>${esc(nd.title)}</h2></div>${dots || ''}</div>`;
}

/* чтение */
const twSet = p => { const src = isT() ? R.priv.tw : (R.t.reveal[p] ? R.t.tw : {}); const o = {}; for (const k in src) if (k.split(':')[0] == p) o[k] = src[k]; return o; };
function paras(p, cls, opts) {
  opts = opts || {};
  let fig = 0;
  return P[p].map((x, k) => ({ x, k })).filter(({ x, k }) => !(opts.noImg && x.img) && (!opts.r || (k >= opts.r[0] && k <= opts.r[1]))).map(({ x }) => x.img
    ? `<figure class="${fig++ % 2 ? 'l' : ''}" data-ak="${opts.ak}fig${fig}"><img src="${x.img}" alt="${esc(x.alt)}" loading="lazy"></figure>`
    : `<p>${x.segs.map(s => s.i === undefined ? esc(s.t) : `<span class="w${cls(s.i)}" data-i="${s.i}" data-ak="${opts.ak}${s.i}">${esc(s.t)}</span>`).join('')}</p>`).join('');
}
function readHTML(nd, v) {
  const p = nd.part, tw = twSet(p), u = R.s.unk;
  const mine = Object.keys(u).filter(k => k.split(':')[0] == p);
  const dict = `<div class="dictbar"><b>Словарик</b>${mine.length ? mine.map(k => `<span class="chip">${esc(u[k])}${isT() ? '' : `<button data-act="rmw" data-k="${k}" aria-label="Убрать слово">×</button>`}</span>`).join('') : `<span class="empty">${isT() ? 'Ученик пока не отметил ни одного слова.' : 'Нажми на слово, которое тебе непонятно: оно подсветится и попадёт сюда.'}</span>`}</div>`;
  const rev = !!R.t.reveal[p];
  const tbar = isT() ? `<div class="tbar"><button class="tg ${UI.mark ? 'on' : ''}" data-act="tmark" aria-pressed="${UI.mark}">${UI.mark ? 'Отмечаю свои слова' : 'Отмечать свои слова'}</button><span>${rev ? 'Ученик видит ваши слова (фиолетовые).' : 'Ваши слова фиолетовые. Ученик их не видит, пока вы не покажете.'}</span><span class="sp" style="flex:1"></span><button class="btn vi" data-act="reveal" data-v="${p}">${rev ? 'Скрыть от ученика' : 'Показать ученику мои слова'}</button></div>` : '';
  const cmp = (isT() || rev) ? cmpHTML(p, tw) : '';
  return lvHead(nd, v) + tbar + dict + cmp +
    `<article class="story" data-part="${p}" data-ak="story-${p}">${paras(p, i => (u[p + ':' + i] ? ' u' : '') + (tw[p + ':' + i] ? ' tw' : ''), { ak: 'w' + p + '-' })}</article>
    <div class="qnav"><span></span>${isT() ? '<button class="btn alt" data-act="map">На карту</button>' : `<button class="btn or" data-act="done" data-ak="done">Я прочитал(а) → на карту</button>`}</div>`;
}
function cmpHTML(p, tw) {
  const S = Object.keys(R.s.unk).filter(k => k.split(':')[0] == p), T = Object.keys(tw);
  const both = S.filter(k => tw[k]), oS = S.filter(k => !tw[k]), oT = T.filter(k => !R.s.unk[k]), un = S.length + oT.length;
  const pct = un ? Math.round(both.length / un * 100) : 0;
  const words = (ks, src) => ks.length ? ks.sort((a, b) => a.split(':')[1] - b.split(':')[1]).map(k => esc(src[k])).join(', ') : '—';
  return `<div class="cmp"><div class="cmph"><b>Совпадение: ${pct}%</b><span>совпало ${both.length} из ${un} слов</span></div>
  <div class="cbar">${un ? `<i class="cs" style="flex:${oS.length}"></i><i class="cb" style="flex:${both.length}"></i><i class="ct" style="flex:${oT.length}"></i>` : ''}</div>
  <div class="cols3"><div><h4><i class="cs"></i>Только ученик · ${oS.length}</h4><p>${words(oS, R.s.unk)}</p></div><div><h4><i class="cb"></i>Совпали · ${both.length}</h4><p>${words(both, R.s.unk)}</p></div><div><h4><i class="ct"></i>Только учитель · ${oT.length}</h4><p>${words(oT, tw)}</p></div></div></div>`;
}

/* задания */
function fb(a) { return a.checked ? `<span class="fb ${a.ok ? 'ok' : 'no'}">${esc(a.msg)}</span>` : ''; }
function keyText(q) {
  if (q.type === 'mc') return esc(q.opts[q.a]);
  if (q.type === 'sort') return q.items.map(it => '«' + esc(it[0]) + '» — ' + esc(q.cats[it[1]])).join('; ');
  if (q.type === 'seq') return q.items.map((t, i) => (i + 1) + '. ' + esc(t)).join(' ');
  if (q.type === 'pair') return q.left.map((t, i) => esc(t) + ' — ' + esc(q.right[i])).join('; ');
  if (q.type === 'find') return 'подчёркнут в тексте оранжевым: ' + q.t.map(x => '«' + esc(x.replace(/\*/g, '')) + '»').join(', ');
  return '';
}
function keyBox(q) {
  if (q.type === 'pred') return '';
  const shown = !!R.t.key[q.id];
  if (isT()) return `<div class="key"><span><b>Ответ:</b> ${keyText(q)}</span><button class="btn ${shown ? 'alt' : 'or'}" data-act="showkey" data-q="${q.id}">${shown ? 'Скрыть от ученика' : 'Показать ученику'}</button></div>`;
  return shown ? `<div class="key"><span><b>Учитель показал ответ:</b> ${keyText(q)}</span></div>` : '';
}
function checkRow(q, extra) {
  return `<div class="acts">${isT() ? '' : `<button class="btn" data-act="check" data-q="${q.id}" data-ak="chk-${q.id}">Проверить</button>${extra || ''}`}${fb(A(q.id))}${isT() && A(q.id).first !== undefined ? `<span class="empty">${A(q.id).first ? 'с первой попытки' : 'первая попытка с ошибкой'}</span>` : ''}</div>`;
}
const ak = (act, q, v, r) => `data-act="${act}" data-q="${q}" data-v="${v}"${r !== undefined ? ` data-r="${r}"` : ''} data-ak="${act}-${q}-${v}${r !== undefined ? '-' + r : ''}"`;
function body(q) {
  const a = A(q.id);
  if (q.type === 'mc') {
    return `<div class="opts">${shuf(q.opts.length, q.id).map(i => { let c = a.sel === i ? ' on' : ''; if (a.checked && a.sel === i) c = a.ok ? ' ok' : ' no'; return `<button class="ch${c}" ${ak('mc', q.id, i)}>${esc(q.opts[i])}</button>`; }).join('')}</div>${checkRow(q)}${keyBox(q)}`;
  }
  if (q.type === 'sort') {
    const s = a.sel || [];
    return `<div>${q.items.map((it, r) => `<div class="srow"><q>«${esc(it[0])}»</q><div class="bt">${q.cats.map((c, v) => { let k = s[r] === v ? ' on' : ''; if (a.checked && s[r] === v) k = v === it[1] ? ' ok' : ' no'; return `<button class="ch${k}" ${ak('sort', q.id, v, r)}>${esc(c)}</button>`; }).join('')}</div></div>`).join('')}</div>${checkRow(q)}${keyBox(q)}`;
  }
  if (q.type === 'seq') {
    const s = a.seq || [], o = shuf(q.items.length, q.id).filter(i => !s.includes(i));
    const placed = s.map((i, k) => { const c = a.checked ? (i === k ? ' ok' : ' no') : ''; const b = `<button class="ch${c}" ${ak('seqrm', q.id, k)}>${esc(q.items[i])}</button>`; return q.tower ? b : `<li>${b}</li>`; }).join('');
    const pile = o.length ? `<div class="lbl">${q.tower ? 'Детали для башни' : 'Карточки'}</div><div class="pile">${o.map(i => `<button class="ch" ${ak('seqadd', q.id, i)}>${esc(q.items[i])}</button>`).join('')}</div>` : '';
    return (q.tower ? `${pile}<div class="lbl">Башня</div><div class="tower">${placed}</div>` : `<div class="lbl">Порядок</div><ol class="line">${placed || '<li class="slot">Нажми на первое событие</li>'}</ol>${pile}`) + checkRow(q) + keyBox(q);
  }
  if (q.type === 'pair') {
    const pr = a.pairs || {}, ro = shuf(q.right.length, q.id); let n = 0; const num = {};
    Object.keys(pr).sort((x, y) => x - y).forEach(l => num[l] = ++n);
    const L = q.left.map((t, i) => { const p = pr[i] !== undefined; let c = a.pick === i ? ' pick' : ''; if (a.checked && p) c += pr[i] === i ? ' ok' : ' no'; return `<button class="ch${c}" ${p ? `data-c="${num[i]}" style="--pc:${PC[i % 4]}"` : ''} ${ak('pl', q.id, i)}>${esc(t)}</button>`; }).join('');
    const Rr = ro.map(j => { const l = Object.keys(pr).find(k => pr[k] === j); return `<button class="ch" ${l !== undefined ? `data-c="${num[l]}" style="--pc:${PC[l % 4]}"` : ''} ${ak('pr', q.id, j)}>${esc(q.right[j])}</button>`; }).join('');
    return `<div class="pairs"><div class="col">${L}</div><div class="col">${Rr}</div></div>${checkRow(q)}${keyBox(q)}`;
  }
  if (q.type === 'find') {
    const s = new Set(a.sel || []), showK = isT() || R.t.key[q.id], t = new Set(q.g.flatMap(g => g.key.length ? g.key : g.idx));
    return `<div class="find" data-q="${q.id}">${paras(q.part, i => (s.has(i) ? ' s' : '') + (showK && t.has(i) ? ' t' : ''), { noImg: 1, r: q.r, ak: 'f' + q.id + '-' })}</div>${checkRow(q, `<button class="btn alt" data-act="fclr" data-q="${q.id}">Снять выделение</button>`)}${keyBox(q)}`;
  }
  if (q.type === 'pred') {
    const o = ['Сбылся', 'Частично', 'Не сбылся'], pe = R.s.pe;
    return `<div class="lbl">${isT() ? 'Прогноз ученика' : 'Твой прогноз'}</div><div class="oa"><blockquote>${R.s.pred ? esc(R.s.pred) : 'Прогноз не написан'}</blockquote></div><div class="opts" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:14px">${o.map((x, i) => `<button class="ch${pe.v === i ? ' on' : ''}" data-act="pe" data-v="${i}" data-ak="pe-${i}">${x}</button>`).join('')}</div><div class="lbl">Что оказалось по-другому?</div><textarea data-in="pec" data-ak="pec" placeholder="Например: я думал, что кошка…" ${isT() ? 'readonly' : ''}>${esc(pe.c || '')}</textarea>`;
  }
  return '';
}
function taskStatus(id) { const q = QB[id], a = R.s.ans[id]; if (!a) return ''; if (q.type === 'pred') return R.s.pe.v != null ? 'ok' : ''; return a.checked ? (a.ok ? 'ok' : 'no') : (a.first !== undefined ? (a.ok ? 'ok' : 'no') : ''); }
function taskDone(id) {
  const q = QB[id];
  if (q.type === 'oral') return !!(R.t.gr[id] || {}).v;
  if (q.type === 'pred') return R.s.pe.v != null;
  return (R.s.ans[id] || {}).first !== undefined;
}
const reachable = (nd, j) => nd.tasks.slice(0, j).every(taskDone);
function nodeReady(nd, v) {
  if (nd.kind === 'pred') return !!(R.s.pred || '').trim();
  if (nd.tasks) return taskDone(nd.tasks[v.k]);
  return true;
}
function waitHint(nd, v) {
  if (nd.kind === 'pred') return 'Сначала напиши свой прогноз.';
  const q = QB[nd.tasks[v.k]];
  if (q.type === 'oral') return 'Ответь вслух и дождись оценки учителя.';
  if (q.type === 'pred') return 'Сначала выбери: сбылся прогноз или нет.';
  return 'Сначала ответь и нажми «Проверить».';
}
function dotsHTML(nd, v) {
  if (!nd.tasks || nd.tasks.length < 2) return '';
  return `<div class="dots">${nd.tasks.map((id, j) => `<button class="${j === v.k ? 'cur ' : ''}${taskStatus(id)}" data-act="task" data-v="${j}" data-ak="dot-${j}" aria-label="Задание ${j + 1}" ${!isT() && !reachable(nd, j) ? 'disabled' : ''}>${j + 1}</button>`).join('')}</div>`;
}
function qnav(nd, v) {
  const n = nd.tasks.length, last = v.k >= n - 1, ok = isT() || nodeReady(nd, v), dis = ok ? '' : 'disabled';
  return `<div class="qnav">${v.k > 0 ? `<button class="btn alt" data-act="prev" data-ak="prev">← Назад</button>` : '<span></span>'}${last ? (isT() ? '<button class="btn alt" data-act="map">На карту</button>' : `<button class="btn or" data-act="done" data-ak="done" ${dis}>Уровень пройден → на карту</button>`) : `<button class="btn or" data-act="next" data-ak="next" ${dis}>Следующее задание →</button>`}</div>${ok ? '' : `<p class="wait">${waitHint(nd, v)}</p>`}`;
}
function quizHTML(nd, v) {
  const q = QB[nd.tasks[v.k]];
  return lvHead(nd, v, dotsHTML(nd, v)) + `<div class="qwrap"><section class="card" data-ak="c-${q.id}"><div class="qh"><div><span class="t">${esc(q.q)}</span><span class="m">${MECH[q.type]}</span></div></div>${body(q)}</section></div>` + qnav(nd, v);
}

/* устный ответ */
function tstate(id) {
  const tm = R.t.timers[id] || {}, dur = tm.dur || 60;
  if (!tm.start) return { dur, left: dur, run: false, over: false };
  const now = Date.now() - (isT() ? 0 : UI.toff), end = tm.stop || now, left = Math.max(0, dur - (end - tm.start) / 1000);
  return { dur, left, run: !tm.stop && left > 0, over: left <= 0 };
}
const FACE_L = ['очень плохо', 'плохо', 'скорее плохо', 'так себе', 'скорее хорошо', 'хорошо', 'отлично'];
const FACE_C = ['#e2483d', '#ef6f3a', '#f59a2c', '#f2c230', '#b7cf3c', '#6cc04a', '#22a565'];
function face(n, size) {
  const c = FACE_C[n - 1], k = (n - 4) * 3.2, my = n < 4 ? 34 : 31, ink = '#3b2a1a';
  let eyes = n === 7
    ? '<path d="M13 20q4-5 8 0M27 20q4-5 8 0" fill="none" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round"/>'
    : '<circle cx="17" cy="20" r="2.8" fill="' + ink + '"/><circle cx="31" cy="20" r="2.8" fill="' + ink + '"/>';
  let brows = n === 1 ? '<path d="M11 17l9-4M37 17l-9-4" stroke="' + ink + '" stroke-width="2.6" stroke-linecap="round"/>' : n === 2 ? '<path d="M12 16l7-2.5M36 16l-7-2.5" stroke="' + ink + '" stroke-width="2.4" stroke-linecap="round"/>' : '';
  let mouth = n === 1 ? '<ellipse cx="24" cy="34" rx="7" ry="5.5" fill="' + ink + '"/><path d="M19.5 36.5q4.5-3 9 0" stroke="#f06a6a" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
    : n === 7 ? '<path d="M13 28q11 14 22 0z" fill="' + ink + '"/><path d="M17.5 33.5q6.5 4 13 0" stroke="#f06a6a" stroke-width="2.4" fill="none"/>'
    : n === 4 ? '<path d="M15 32h18" stroke="' + ink + '" stroke-width="2.8" stroke-linecap="round"/>'
    : '<path d="M14 ' + my + 'Q24 ' + (my + k) + ' 34 ' + my + '" fill="none" stroke="' + ink + '" stroke-width="2.8" stroke-linecap="round"/>';
  let tears = n === 1 ? '<path d="M14 23q-2 8-1 17q3 1 4 0q-1-9-3-17zM34 23q2 8 1 17q-3 1-4 0q1-9 3-17z" fill="#4fb3ff"/>' : n === 2 ? '<path d="M33 24q-2.6 5 0 7.5q2.6-2.5 0-7.5z" fill="#4fb3ff"/>' : '';
  let cheeks = n >= 6 ? '<circle cx="11" cy="27" r="3.2" fill="#ff8f8f" opacity=".55"/><circle cx="37" cy="27" r="3.2" fill="#ff8f8f" opacity=".55"/>' : '';
  return '<svg viewBox="0 0 48 48" width="' + (size || 48) + '" height="' + (size || 48) + '" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="' + c + '"/>' + cheeks + brows + eyes + mouth + tears + '</svg>';
}
const C = 2 * Math.PI * 80;
const fmt = s => { s = Math.ceil(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function oralHTML(nd, v) {
  const q = QB[nd.tasks[v.k]], g = R.t.gr[q.id] || {}, tm = R.t.timers[q.id] || {}, dur = tm.dur || 60;
  const scale = `<div class="scale"><div class="sl">${isT() ? 'Оцените ответ' : 'Оценка учителя'}</div><div class="circ${g.v ? ' has' : ''}">${[1, 2, 3, 4, 5, 6, 7].map(n => `<button class="dotb${g.v === n ? ' on' : ''}" data-act="sc" data-q="${q.id}" data-v="${n}" data-ak="sc-${q.id}-${n}" ${isT() ? '' : 'tabindex="-1"'} aria-label="${FACE_L[n - 1]}" title="${FACE_L[n - 1]}">${face(n)}</button>`).join('')}</div><div class="ends"><span>совсем не удовлетворительно</span><span>полностью удовлетворительно</span></div>${g.v ? `<div class="fl">${FACE_L[g.v - 1]}</div>` : ''}</div>`;
  const timer = `<div class="timer" data-timer="${q.id}" data-ak="tm-${q.id}"><svg viewBox="0 0 180 180"><circle cx="90" cy="90" r="80" fill="none" stroke="var(--ice)" stroke-width="12"/><circle class="rg" cx="90" cy="90" r="80" fill="none" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0"/></svg><b class="tt">${fmt(dur)}</b><small></small></div>`;
  const ctl = isT() ? `<div class="tctl"><div class="h">Для учителя</div><div class="durs"><span class="empty" style="align-self:center">Время на ответ:</span>${DURS.map(d => `<button class="${dur === d ? 'on' : ''}" data-act="tdur" data-q="${q.id}" data-v="${d}">${d < 60 ? d + ' с' : (d / 60) + ' мин'}</button>`).join('')}</div>
    <div class="acts" style="margin:0"><button class="btn or" data-act="tstart" data-q="${q.id}">Старт</button><button class="btn alt" data-act="tstop" data-q="${q.id}">Стоп</button><button class="btn alt" data-act="treset" data-q="${q.id}">Сброс</button></div>
    <textarea data-in="tr" data-q="${q.id}" placeholder="Запишите устный ответ ученика…">${esc(g.tr || '')}</textarea>
    <input class="f" data-in="gc" data-q="${q.id}" placeholder="Комментарий (ученик его тоже увидит)" value="${esc(g.c || '')}"></div>`
    : `${g.tr ? `<div class="trs"><b>Учитель записал твой ответ:</b><p>${esc(g.tr)}</p></div>` : ''}${g.c ? `<div class="trs"><b>Комментарий учителя:</b><p>${esc(g.c)}</p></div>` : ''}`;
  return lvHead(nd, v, dotsHTML(nd, v)) + `<div class="qwrap"><section class="card oral" data-ak="c-${q.id}"><div class="oq">${esc(q.q)}</div><p class="empty" style="margin-top:-8px">${isT() ? 'Ученик отвечает вслух. Запустите таймер, запишите ответ и отметьте балл: ученик всё видит сразу.' : 'Отвечай вслух. Учитель запустит таймер и поставит оценку.'}</p><div class="orow">${timer}${scale}</div>${ctl}</section></div>` + qnav(nd, v);
}
function tick() {
  document.querySelectorAll('[data-timer]').forEach(el => {
    const st = tstate(el.dataset.timer);
    el.querySelector('.tt').textContent = fmt(st.left);
    el.querySelector('small').textContent = st.over ? 'время вышло' : st.run ? 'идёт время' : (R.t.timers[el.dataset.timer] || {}).start ? 'пауза' : 'ждём старта';
    el.querySelector('.rg').style.strokeDashoffset = C * (1 - st.left / st.dur);
    el.classList.toggle('over', st.over);
  });
}
setInterval(() => { if (R) tick(); }, 250);

/* прогноз */
function predHTML(nd, v) {
  return lvHead(nd, v) + `<p class="lead">Мальчики закинули на шкаф кучу вещей, а кошка так и не прыгнула.</p><div class="pred card" data-ak="c-pred"><svg viewBox="0 0 120 150" width="120" aria-hidden="true"><rect x="18" y="30" width="84" height="116" rx="6" fill="var(--deep)"/><rect x="26" y="40" width="32" height="98" rx="3" fill="var(--ice)"/><rect x="62" y="40" width="32" height="98" rx="3" fill="var(--ice)"/><path d="M14 30h92l-8-12H22z" fill="var(--or)"/><text x="60" y="16" font-size="30" font-weight="800" text-anchor="middle" fill="var(--or)" font-family="Nunito">?</text></svg><div><h3 style="font-size:22px">Как ты думаешь, где кошка? Чем всё закончится?</h3><p class="empty">${isT() ? 'Ученик пишет прогноз, текст появляется здесь сразу.' : 'Напиши свой прогноз. После второй части ты проверишь, сбылся ли он.'}</p><textarea data-in="pred" data-ak="pred" placeholder="Я думаю, что кошка…" ${isT() ? 'readonly' : ''}>${esc(R.s.pred)}</textarea></div></div>
  <div class="qnav"><span></span>${isT() ? '<button class="btn alt" data-act="map">На карту</button>' : `<button class="btn or" data-act="done" data-ak="done" ${nodeReady(nd, v) ? '' : 'disabled'}>Готово → на карту</button>`}</div>${isT() || nodeReady(nd, v) ? '' : `<p class="wait">${waitHint(nd, v)}</p>`}`;
}

/* итоги */
const closed = () => ALLQ.filter(q => !['oral', 'pred'].includes(q.type));
function resHTML(nd, v) {
  const cl = closed(), first = cl.filter(q => A(q.id).first === true).length, solved = cl.filter(q => A(q.id).ok).length;
  const op = ALLQ.filter(q => q.type === 'oral'), gs = op.map(q => (R.t.gr[q.id] || {}).v).filter(Boolean);
  const avg = gs.length ? (gs.reduce((x, y) => x + y, 0) / gs.length).toFixed(1) : '—', nw = Object.keys(R.s.unk).length;
  const st = q => { const a = A(q.id); if (a.first === undefined) return '<td class="st na">не решено</td>'; return a.first ? '<td class="st ok">с первой попытки</td>' : (a.ok ? '<td class="st no">не с первой попытки</td>' : '<td class="st no">ошибка</td>'); };
  return lvHead(nd, v) + `<div class="res">
  <div class="big"><div class="card"><b>${first} / ${cl.length}</b><span>верно с первой попытки</span><div class="bar2"><i style="width:${cl.length ? first / cl.length * 100 : 0}%"></i></div></div><div class="card"><b>${avg}</b><span>средний балл за устные ответы (из 7), оценено ${gs.length} из ${op.length}</span></div><div class="card"><b>${nw}</b><span>незнакомых слов отмечено</span></div></div>
  <section class="card"><h3>Задания с проверкой</h3><p class="empty">Решено к концу урока: ${solved} из ${cl.length}</p><table class="stack"><thead><tr><th>Часть</th><th>Задание</th><th>Результат</th></tr></thead><tbody>${cl.map(q => `<tr><td data-l="Часть">${partOfQ(q.id)}</td><td data-l="Задание">${esc(q.q)}</td>${st(q).replace('<td', '<td data-l="Результат"')}</tr>`).join('')}</tbody></table></section>
  <section class="card"><h3>Устные ответы</h3>${op.map(q => { const g = R.t.gr[q.id] || {}; return `<div class="oa" style="padding:12px 0;border-top:1px solid var(--line)"><b>${esc(q.q)}</b><blockquote>${g.tr ? esc(g.tr) : '<i>ответ не записан</i>'}</blockquote><p class="empty">Оценка: ${g.v ? `<span style="display:inline-flex;align-items:center;gap:6px;vertical-align:middle">${face(g.v, 26)} ${FACE_L[g.v - 1]} (${g.v} из 7)</span>` : 'не выставлена'}${g.c ? ' · ' + esc(g.c) : ''}</p></div>`; }).join('')}</section>
  <section class="card"><h3>Незнакомые слова</h3>${[1, 2].map(p => `<h4 style="margin:12px 0 8px">Часть ${p}</h4>` + ((isT() || R.t.reveal[p]) ? cmpHTML(p, twSet(p)) : `<p>${Object.keys(R.s.unk).filter(k => k.split(':')[0] == p).map(k => esc(R.s.unk[k])).join(', ') || '—'}</p>`)).join('')}</section>
  <section class="card"><h3>Прогноз</h3><div class="oa"><blockquote>${R.s.pred ? esc(R.s.pred) : '<i>не написан</i>'}</blockquote><p>${R.s.pe.v == null ? 'Ученик не отметил, сбылся ли прогноз.' : 'Ученик считает: ' + ['прогноз сбылся', 'прогноз сбылся частично', 'прогноз не сбылся'][R.s.pe.v] + '.'}${R.s.pe.c ? ' ' + esc(R.s.pe.c) : ''}</p></div></section>
  <div class="acts"><button class="btn or" data-act="copy">Скопировать отчёт</button></div></div>`;
}

/* ---------- проверка ---------- */
function grade(q) {
  const a = A(q.id);
  if (q.type === 'mc') { if (a.sel === undefined) return { ok: false, msg: 'Сначала выбери ответ.', skip: 1 }; const ok = a.sel === q.a; return { ok, msg: ok ? 'Верно!' : 'Неверно. Попробуй ещё раз.' }; }
  if (q.type === 'sort') { const s = a.sel || []; if (q.items.some((_, r) => s[r] == null)) return { ok: false, msg: 'Отметь все фразы.', skip: 1 }; const k = q.items.filter((it, r) => s[r] === it[1]).length, ok = k === q.items.length; return { ok, msg: ok ? 'Верно!' : `Верно ${k} из ${q.items.length}. Исправь красные.` }; }
  if (q.type === 'seq') { const s = a.seq || []; if (s.length < q.items.length) return { ok: false, msg: 'Расставь все карточки.', skip: 1 }; const k = s.filter((i, j) => i === j).length, ok = k === s.length; return { ok, msg: ok ? 'Верно!' : `На своих местах ${k} из ${s.length}. Нажми на красную, чтобы переставить.` }; }
  if (q.type === 'pair') { const pr = a.pairs || {}; if (Object.keys(pr).length < q.left.length) return { ok: false, msg: 'Соедини все пары.', skip: 1 }; const k = q.left.filter((_, i) => pr[i] === i).length, ok = k === q.left.length; return { ok, msg: ok ? 'Верно!' : `Верных пар ${k} из ${q.left.length}. Нажми на предмет, чтобы переделать пару.` }; }
  if (q.type === 'find') {
    const s = new Set(a.sel || []); if (!s.size) return { ok: false, msg: 'Сначала выдели ответ в тексте.', skip: 1 };
    const inG = new Set(q.g.flatMap(g => g.idx));
    const found = q.g.filter(g => g.key.length ? g.key.every(i => s.has(i)) : g.idx.filter(i => s.has(i)).length >= Math.ceil(g.idx.length * .6)).length;
    const extra = [...s].filter(i => !inG.has(i)).length, tot = q.g.reduce((x, g) => x + (g.key.length || g.idx.length), 0), lim = 3 + Math.floor(tot * .2);
    const ok = found === q.g.length && extra <= lim;
    return { ok, msg: ok ? 'Верно!' : `Найдено ${found} из ${q.g.length}.` + (extra > lim ? ` Лишних слов выделено: ${extra}.` : '') };
  }
  return null;
}

/* ---------- действия ---------- */
const STUDENT_ONLY = ['mc', 'sort', 'seqadd', 'seqrm', 'pl', 'pr', 'fclr', 'check', 'pe', 'rmw', 'done'];
function touch(id) { A(id).checked = false; }
function setView(v) {
  if (isT()) { UI.follow = false; UI.view = v; render(); }
  else { R.s.view = v; chS(); render(); }
  scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) {
    const w = e.target.closest('.story .w');
    if (w && R) wordClick(w);
    return;
  }
  if (!R) return homeClick(b);
  const act = b.dataset.act, id = b.dataset.q, v = +b.dataset.v, q = QB[id];
  if (isT() && STUDENT_ONLY.includes(act)) return;
  const cur = view();
  switch (act) {
    case 'map': setView({ n: -1, k: 0 }); return;
    case 'open': if (!isT() && v > R.s.max) return; setView({ n: v, k: 0 }); return;
    case 'task': if (!isT() && !reachable(NODES[cur.n], v)) return; setView({ n: cur.n, k: v }); return;
    case 'next': if (!isT() && !nodeReady(NODES[cur.n], cur)) return; setView({ n: cur.n, k: cur.k + 1 }); return;
    case 'prev': setView({ n: cur.n, k: Math.max(0, cur.k - 1) }); return;
    case 'done': { const nd = NODES[cur.n]; if (!isT() && !nodeReady(nd, cur)) return; R.s.done[nd.id] = true; R.s.max = Math.max(R.s.max, cur.n + 1); setView({ n: -1, k: 0 }); return; }
    case 'follow': UI.follow = !UI.follow; render(); return;
    case 'goto': R.t.goto = { n: UI.view.n, k: UI.view.k, id: Date.now().toString(36) }; chT(); toast('Ученик перенесён'); return;
    case 'copylink': copy(link({ s: R.code }), 'Ссылка ученика скопирована'); return;
    case 'copy': copy(report(), 'Отчёт скопирован'); return;
    case 'tmark': UI.mark = !UI.mark; render(); return;
    case 'reveal': R.t.reveal[v] = !R.t.reveal[v]; syncTW(); chT(); render(); return;
    case 'showkey': R.t.key[id] = !R.t.key[id]; chT(); render(); return;
    case 'sc': if (!isT()) return; { const g = R.t.gr[id] || (R.t.gr[id] = {}); g.v = g.v === v ? null : v; } chT(); render(); return;
    case 'tdur': R.t.timers[id] = { dur: v }; chT(); render(); return;
    case 'tstart': { const tm = R.t.timers[id] || {}, st = tstate(id); R.t.timers[id] = { dur: tm.dur || 60, start: tm.start && tm.stop && !st.over ? Date.now() - (tm.stop - tm.start) : Date.now(), stop: null }; chT(); tick(); return; }
    case 'tstop': { const tm = R.t.timers[id]; if (tm && tm.start && !tm.stop) { tm.stop = Date.now(); chT(); } tick(); return; }
    case 'treset': R.t.timers[id] = { dur: (R.t.timers[id] || {}).dur || 60 }; chT(); tick(); return;
    case 'rmw': delete R.s.unk[b.dataset.k]; chS(); render(); return;
    case 'mc': A(id).sel = v; touch(id); break;
    case 'sort': { const a = A(id); (a.sel = a.sel || [])[+b.dataset.r] = v; touch(id); break; }
    case 'seqadd': { const a = A(id); (a.seq = a.seq || []).push(v); touch(id); break; }
    case 'seqrm': { const a = A(id); a.seq = (a.seq || []).slice(0, v); touch(id); break; }
    case 'pl': { const a = A(id); a.pairs = a.pairs || {}; if (a.pairs[v] !== undefined) { delete a.pairs[v]; a.pick = v; } else a.pick = a.pick === v ? null : v; touch(id); break; }
    case 'pr': { const a = A(id); a.pairs = a.pairs || {}; if (a.pick == null) { const l = Object.keys(a.pairs).find(k => a.pairs[k] === v); if (l !== undefined) { delete a.pairs[l]; a.pick = +l; } } else { for (const k in a.pairs) if (a.pairs[k] === v) delete a.pairs[k]; a.pairs[a.pick] = v; a.pick = null; } touch(id); break; }
    case 'fclr': A(id).sel = []; touch(id); break;
    case 'check': { const r = grade(q), a = A(id); a.checked = true; a.ok = r.ok; a.msg = r.msg; if (!r.skip && a.first === undefined) a.first = r.ok; break; }
    case 'pe': R.s.pe.v = v; break;
    default: return;
  }
  chS(); render();
});
function wordClick(w) {
  const p = w.closest('.story').dataset.part, i = w.dataset.i, k = p + ':' + i;
  if (isT()) {
    if (!UI.mark) return;
    if (R.priv.tw[k]) delete R.priv.tw[k]; else R.priv.tw[k] = W[p][i].w.toLowerCase();
    syncTW(); chT();
  } else {
    if (R.s.unk[k]) delete R.s.unk[k]; else R.s.unk[k] = W[p][i].w.toLowerCase();
    chS();
  }
  render();
}
function syncTW() { R.t.tw = {}; for (const k in R.priv.tw) if (R.t.reveal[k.split(':')[0]]) R.t.tw[k] = R.priv.tw[k]; }

document.addEventListener('input', e => {
  const t = e.target, d = t.dataset && t.dataset.in, id = t.dataset && t.dataset.q;
  if (!d || !R) return;
  if (d === 'pred' && !isT()) { R.s.pred = t.value; chS(); const b = document.querySelector('[data-act=done]'), w = document.querySelector('.wait'), ok = !!t.value.trim(); if (b) b.disabled = !ok; if (w) w.hidden = ok; }
  if (d === 'pec' && !isT()) { R.s.pe.c = t.value; chS(); }
  if ((d === 'tr' || d === 'gc') && isT()) { const g = R.t.gr[id] || (R.t.gr[id] = {}); g[d === 'tr' ? 'tr' : 'c'] = t.value; chT(); }
});

/* выделение протягиванием в «Найди в тексте» */
document.addEventListener('pointerdown', e => {
  const w = e.target.closest('.find .w'); if (!w || !R || isT()) return;
  e.preventDefault();
  const box = w.closest('.find'), id = box.dataset.q, i = +w.dataset.i, base = new Set(A(id).sel || []);
  drag = { box, id, anchor: i, add: !base.has(i), base }; applyDrag(i);
});
function applyDrag(i) {
  const d = drag, s = new Set(d.base), lo = Math.min(d.anchor, i), hi = Math.max(d.anchor, i);
  for (let k = lo; k <= hi; k++) d.add ? s.add(k) : s.delete(k);
  d.box.querySelectorAll('.w').forEach(x => x.classList.toggle('s', s.has(+x.dataset.i)));
  A(d.id).sel = [...s];
}
addEventListener('pointermove', e => {
  if (drag) { const el = document.elementFromPoint(e.clientX, e.clientY); const w = el && el.closest('.w'); if (w && drag.box.contains(w)) applyDrag(+w.dataset.i); }
  if (R && !isT()) { UI.px = e.clientX; UI.py = e.clientY; UI.pin = true; queueLive(); }
});
addEventListener('pointerup', () => {
  if (!drag) return;
  const id = drag.id; drag = null; touch(id); chS();
  const f = document.querySelector('.fb'); if (f) f.remove();
  if (pending) { pending = false; renderSoon(); }
});
document.addEventListener('mouseout', e => { if (!e.relatedTarget && R && !isT()) { UI.pin = false; queueLive(); } });
addEventListener('scroll', () => { if (R && !isT()) queueLive(); }, { passive: true });

/* ---------- живая связь: курсор и прокрутка ученика ---------- */
let liveT = null, liveLast = 0;
function queueLive() {
  if (!ch) return;
  const now = Date.now(), wait = Math.max(0, 100 - (now - liveLast));
  clearTimeout(liveT); liveT = setTimeout(sendLive, wait);
}
function anchorAt(x, y) {
  const el = document.elementFromPoint(x, y), a = el && el.closest('[data-ak]');
  if (!a) return null;
  const r = a.getBoundingClientRect();
  return { a: a.dataset.ak, fx: r.width ? (x - r.left) / r.width : 0, fy: r.height ? (y - r.top) / r.height : 0 };
}
function scanAnchor(y0, dir) {
  const m = $('#main').getBoundingClientRect(), xs = [m.left + m.width * .5, m.left + m.width * .3, m.left + m.width * .7, m.left + 40];
  for (let y = y0, n = 0; n < 30; y += dir * 12, n++) for (const x of xs) { const r = anchorAt(x, y); if (r) return r; }
  return null;
}
function sendLive() {
  liveLast = Date.now();
  const bar = $('#bar').getBoundingClientRect().bottom;
  const pt = UI.pin ? anchorAt(UI.px, UI.py) : null, top = scanAnchor(bar + 6, 1), bot = scanAnchor(innerHeight - 6, -1);
  ch.send('live', { v: vkey(R.s.view), p: pt, top, bot });
}
function locate(an) {
  if (!an) return null;
  const el = document.querySelector(`[data-ak="${CSS.escape(an.a)}"]`); if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + scrollX + an.fx * r.width, y: r.top + scrollY + an.fy * r.height };
}
let followScroll = 0;
function drawLive() {
  const g = $('#ghost'), band = $('#band');
  if (!isT() || !UI.live || UI.live.v !== vkey(UI.view)) { g.style.display = band.style.display = 'none'; return; }
  const L = UI.live, p = locate(L.p);
  if (p) { g.style.display = 'block'; g.style.transform = `translate(${p.x}px,${p.y}px)`; } else g.style.display = 'none';
  const t = locate(L.top), b = locate(L.bot);
  if (t && b && b.y > t.y) {
    const m = $('#main').getBoundingClientRect();
    band.style.display = 'block'; band.style.left = Math.max(2, m.left + scrollX - 2) + 'px'; band.style.top = t.y + 'px'; band.style.height = (b.y - t.y) + 'px';
    const barH = $('#bar').getBoundingClientRect().bottom;
    if (UI.follow && Date.now() - followScroll > 500) {
      const want = t.y - barH - 20;
      if (t.y < scrollY + barH || t.y > scrollY + innerHeight * .6) { followScroll = Date.now(); scrollTo({ top: want, behavior: 'smooth' }); }
    }
  } else band.style.display = 'none';
}
addEventListener('resize', () => { if (isT()) drawLive(); });

/* ---------- отчёт ---------- */
function report() {
  const cl = closed(), L = [];
  L.push(`Урок чтения «Мы играем в Антарктиду» (В. Голявкин). Ученик: ${R.name}`);
  L.push(`Задания с проверкой: верно с первой попытки ${cl.filter(q => A(q.id).first === true).length} из ${cl.length}`);
  cl.forEach(q => { const a = A(q.id); L.push(`- ${q.q}: ${a.first === undefined ? 'не решено' : a.first ? 'с первой попытки' : a.ok ? 'не с первой попытки' : 'ошибка'}`); });
  L.push('', 'Устные ответы (оценка из 7):');
  ALLQ.filter(q => q.type === 'oral').forEach(q => { const g = R.t.gr[q.id] || {}; L.push(`- ${q.q}`, `  Ответ: ${g.tr || 'не записан'}`, `  Оценка: ${g.v ? FACE_L[g.v - 1] + ' (' + g.v + '/7)' : 'не выставлена'}${g.c ? ' (' + g.c + ')' : ''}`); });
  L.push('', `Прогноз: ${R.s.pred || 'не написан'}`, `Сбылся: ${['да', 'частично', 'нет'][R.s.pe.v] || 'не отмечено'}${R.s.pe.c ? ' — ' + R.s.pe.c : ''}`, '');
  [1, 2].forEach(p => {
    const S = Object.keys(R.s.unk).filter(k => k.split(':')[0] == p), T = twSet(p);
    L.push(`Часть ${p}. Незнакомые слова ученика: ${S.map(k => R.s.unk[k]).join(', ') || 'нет'}`);
    if (isT() || R.t.reveal[p]) L.push(`Часть ${p}. Слова учителя: ${Object.values(T).join(', ') || 'нет'}; совпали: ${S.filter(k => T[k]).map(k => R.s.unk[k]).join(', ') || 'нет'}`);
  });
  return L.join('\n');
}
function copy(txt, msg) {
  const done = () => toast(msg);
  const fallback = () => { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} t.remove(); ok ? done() : prompt('Скопируйте:', txt); };
  try { navigator.clipboard.writeText(txt).then(done, fallback); } catch (e) { fallback(); }
}
let toastT = null;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2000); }

/* ---------- кабинет учителя ---------- */
let rooms = null;
function renderHome() {
  $('#bar').innerHTML = `<div class="bar-in"><span class="brand">Мы играем в Антарктиду</span><span class="who">кабинет учителя</span><span class="sp"></span>${B && B.mode === 'demo' ? '<span class="loc">демо-режим</span>' : ''}${user ? `<span class="who">${esc(user.name)}</span><button class="bb" data-act="signout">Выйти</button>` : ''}</div>`;
  let h = UI.err ? `<div class="err">${esc(UI.err)}</div>` : '';
  if (!user) {
    h += `<div class="home"><h2>Урок чтения: «Мы играем в Антарктиду»</h2><p class="lead">Войдите, создайте ссылку для ученика и отправьте её. Вы будете видеть, где он находится, что выделяет и отвечает, и оценивать его устные ответы вживую.</p>
    <form class="card" data-form="signin"><label class="lbl" for="tn">Как вас зовут?</label><div class="newf"><input class="f" id="tn" name="n" required maxlength="60" autocomplete="name" placeholder="Например, Анна Сергеевна"><button class="btn or">Войти</button></div><p class="empty">Вход без пароля. Ваши уроки привязаны к этому браузеру.</p></form></div>`;
  } else {
    const cr = UI.created;
    h += `<div class="home"><h2>Мои ученики</h2>
    <form class="card" data-form="create"><label class="lbl" for="sn">Новый ученик</label><div class="newf"><input class="f" id="sn" name="n" required maxlength="60" placeholder="Имя ученика"><button class="btn or">Создать ссылку</button></div>
    ${cr ? `<div class="share" style="margin-top:14px"><b>Ссылка для ${esc(cr.student_name)} готова. Отправьте её ученику:</b><code>${esc(link({ s: cr.code }))}</code><div class="acts" style="margin:0"><button type="button" class="btn or" data-act="hcopy" data-v="${cr.code}">Скопировать ссылку</button><a class="btn alt" style="text-decoration:none;display:inline-flex;align-items:center" href="${esc(link({ t: cr.code }))}">Открыть урок</a></div></div>` : ''}</form>
    <section class="card">${rooms === null ? '<p class="empty">Загрузка…</p>' : rooms.length ? rooms.map(r => { const s = (r.state && r.state.s) || {}, d = Object.keys(s.done || {}).length; return `<div class="room"><div><b>${esc(r.student_name)}</b><small>создан ${new Date(r.created_at).toLocaleDateString('ru-RU')} · пройдено уровней: ${d} из ${NODES.length - 1}</small></div><div class="acts"><a class="btn" style="text-decoration:none;display:inline-flex;align-items:center" href="${esc(link({ t: r.code }))}">Открыть урок</a><button class="btn alt" data-act="hcopy" data-v="${r.code}">Ссылка ученика</button><button class="btn alt" data-act="hdel" data-v="${r.code}">${UI.delArm === r.code ? 'Точно удалить?' : 'Удалить'}</button></div></div>`; }).join('') : '<p class="empty">Пока нет учеников. Создайте первую ссылку выше.</p>'}</section></div>`;
  }
  $('#main').innerHTML = h;
}
function loadRooms() { B.listRooms().then(r => { rooms = r; render(); }, showErr); }
function homeClick(b) {
  const act = b.dataset.act, v = b.dataset.v;
  if (act === 'hcopy') copy(link({ s: v }), 'Ссылка ученика скопирована');
  if (act === 'signout') B.signOut().then(() => { user = null; rooms = null; render(); });
  if (act === 'hdel') {
    if (UI.delArm !== v) { UI.delArm = v; render(); return; }
    UI.delArm = null; B.deleteRoom(v).then(loadRooms, showErr);
  }
}
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault(); UI.err = '';
  const n = f.elements.n.value.trim(); if (!n) return;
  if (f.dataset.form === 'signin') B.signIn(n).then(u => { user = u; render(); loadRooms(); }, showErr);
  if (f.dataset.form === 'create') B.createRoom(n).then(r => { UI.created = r; f.reset(); loadRooms(); }, showErr);
});

/* ---------- запуск ---------- */
function startRoom(role, d) {
  R = { role, code: d.code, name: d.student_name || 'Ученик', s: fillS(d.state && d.state.s), t: fillT(d.state && d.state.t), priv: Object.assign({ tw: {} }, d.priv || {}) };
  if (role === 'teacher') UI.view = Object.assign({}, R.s.view);
  ch = B.channel(R.code, role === 'teacher' ? 'teacher' : 'student', {
    on: onMsg,
    onPresence: list => { const was = UI.peers.join(); UI.peers = list; if (was !== list.join()) renderSoon(); },
    onStatus: st => { if (st === 'live') setTimeout(() => ch && ch.send('hello', {}), 0); }
  });
  if (!isT()) applyGoto();
  setInterval(() => {
    if (isT()) B.loadTeacher(R.code).then(x => { const s = (x.state && x.state.s) || {}; if ((s.rev || 0) > (R.s.rev || 0)) { R.s = fillS(s); renderSoon(); } }).catch(() => {});
    else B.loadStudent(R.code).then(x => { const t = (x.state && x.state.t) || {}; if ((t.rev || 0) > (R.t.rev || 0)) { R.t = fillT(t); applyGoto(); renderSoon(); } }).catch(() => {});
  }, 15000);
  render();
}
function fail(e) { R = null; $('#bar').innerHTML = '<div class="bar-in"><span class="brand">Мы играем в Антарктиду</span></div>'; $('#main').innerHTML = `<div class="err">${esc(e.message || e)}</div>`; }

Backend.init().then(b => {
  B = b;
  const sc = (params.get('s') || '').toUpperCase(), tc = (params.get('t') || '').toUpperCase();
  if (sc) return B.loadStudent(sc).then(d => startRoom('student', d), fail);
  return B.getUser().then(u => {
    user = u;
    if (tc) { if (!u) { UI.err = 'Войдите тем же именем в этом браузере, чтобы открыть урок.'; render(); return; } return B.loadTeacher(tc).then(d => startRoom('teacher', d), fail); }
    render(); if (u) loadRooms();
  });
}).catch(fail);
})();
