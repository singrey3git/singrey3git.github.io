(function () {
  'use strict';
  var KEY = 'tk2-session-v1';
  var LETTERS = ['П', 'М', 'А', 'О', 'С'];
  var TOTAL = 16;
  var screenEl = document.getElementById('screen');
  var S = null; // состояние сессии
  var wheelAnim = null, confettiAnim = null;

  /* ---------- утилиты ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function C() { return CONTENT[S.setup.age]; }
  function sx() { return S.setup.sex; }
  function T(x) { return (x && typeof x === 'object') ? x[sx()] : x; }
  function load() { try { var r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function clearSaved() { try { localStorage.removeItem(KEY); } catch (e) { } }
  function today() { var d = new Date(); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
  function blank4() { return [0, 1, 2, 3].map(function () { return { ans: '', mark: '' }; }); }
  function newSession(setup) {
    return {
      setup: setup, step: 0, hints: false,
      a1: blank4(), a2: blank4(),
      an: [0, 1, 2, 3].map(function () { return { guess: '', shown: false, rewrite: '', rmark: '', cons: '' }; }),
      adults: ['', '', ''],
      wheel: { left: CONTENT[setup.age].wheel.map(function (_, i) { return i; }), cur: null, done: [], rot: 0 },
      takeaway: '', comment: ''
    };
  }
  function emo(l) { var m = MARKS[l]; return C().symbols ? m.sym : m.emo; }
  function markLabel(l) { var m = MARKS[l]; if (!m) return '—'; return emo(l) + ' ' + (C().symbols ? m.young : m.name); }
  function markBtns(sel, attr, bare) {
    return '<div class="marks' + (bare ? ' bare' : '') + '">' + LETTERS.map(function (l, i) {
      var m = MARKS[l];
      var inner = bare ? '<b>' + emo(l) + '</b>' : '<b>' + emo(l) + '</b>' + esc(C().symbols ? m.young : m.name);
      return '<button type="button" class="mark m-' + l + (sel === l ? ' sel' : '') + '" ' + attr + '="' + l + '" title="' + esc(m.full) + ' — клавиша ' + (i + 1) + '" aria-label="' + esc(m.full) + '" aria-pressed="' + (sel === l) + '">' + inner + '</button>';
    }).join('') + '</div>';
  }
  function legend() { return LETTERS.map(function (l, i) { return (i + 1) + ' — ' + emo(l) + ' ' + MARKS[l].full.toLowerCase(); }).join('; '); }
  function score(arr) { var n = 0; for (var i = 0; i < 3; i++) if (arr[i].mark === 'П') n++; return n; }
  function stopOk(arr) { return arr[3].mark === 'С'; }
  function heS(m, f) { return sx() === 'f' ? f : m; }

  /* ---------- шапка, прогресс, навигация ---------- */
  function renderChrome() {
    var on = !!S;
    document.getElementById('top').classList.toggle('hidden', !on);
    document.getElementById('nav').classList.toggle('hidden', !on);
    if (!on) { document.getElementById('teacher').classList.add('hidden'); return; }
    var st = S.setup;
    document.getElementById('meta').textContent = (st.child || 'Без имени') + ' · ' + C().label + ' · ' + heS(st.age === 'old' ? 'юноша' : 'мальчик', st.age === 'old' ? 'девушка' : 'девочка') + (st.teacher ? ' · педагог: ' + st.teacher : '');
    var html = STAGES.map(function (g) {
      var cur = S.step >= g.from && S.step <= g.to;
      var dots = '';
      for (var i = g.from; i <= g.to; i++) dots += '<button class="dot' + (i < S.step ? ' done' : '') + (i === S.step ? ' cur' : '') + '" data-go="' + i + '" title="Экран ' + (i + 1) + '" aria-label="Перейти к экрану ' + (i + 1) + '"></button>';
      return '<div class="stage' + (cur ? ' cur' : '') + '"><div class="stage-label">' + g.label + '</div><div class="dots">' + dots + '</div></div>';
    }).join('');
    document.getElementById('progress').innerHTML = html;
    document.getElementById('pos').textContent = 'Экран ' + (S.step + 1) + ' из ' + TOTAL + (S.step === 6 ? ' · ответ ' + ((S.anIdx || 0) + 1) + ' из 4' : '');
    document.getElementById('back').style.visibility = S.step > 0 ? 'visible' : 'hidden';
    document.getElementById('next').style.visibility = S.step < TOTAL - 1 ? 'visible' : 'hidden';
    document.getElementById('hintsBtn').classList.toggle('on', !!S.hints);
    renderHints();
  }
  function nav(d) {
    if (S.step === 6) {
      var i = S.anIdx || 0;
      if (d > 0 && i < 3) { S.anIdx = i + 1; save(); render(); window.scrollTo(0, 0); return; }
      if (d < 0 && i > 0) { S.anIdx = i - 1; save(); render(); window.scrollTo(0, 0); return; }
    }
    if (S.step + d === 6) S.anIdx = d > 0 ? 0 : 3;
    go(S.step + d);
  }
  function go(n) {
    if (n < 0 || n >= TOTAL) return;
    stopAnims();
    S.step = n; save(); render();
    window.scrollTo(0, 0);
  }

  /* ---------- подсказки педагогу ---------- */
  function hintsFor(step) {
    var c = C(), h = [];
    if (step <= 3 || (step >= 10 && step <= 13)) {
      var k = step <= 3 ? step : step - 10;
      var set = (step <= 3 ? c.attempt1 : c.attempt2)[sx()];
      h.push('Сцена «' + set.title + '»: ' + set.scene + ' Можно зачитать ребёнку.');
      h.push('Прочитайте реплику вслух с интонацией обидчика.');
      if (c.voice) h.push('Ребёнок отвечает голосом — запишите ответ коротко, своими словами.');
      h.push('Метка педагога' + (k >= 0 && step <= 3 ? ' (на экране только смайлики, ребёнок их не расшифровывает)' : '') + ': ' + legend() + '.');
      if (k === 3) h.push('Это шаг «граница»: правильная метка — С. До экрана «Стоп-зона» ребёнок об этом не знает, поэтому здесь ожидаемо будут А или О.');
      if (step <= 3 && k === 0) h.push('Не подсказывайте и не оценивайте вслух — это замер «до».');
    } else if (step === 4) h = c.position.hint.slice();
    else if (step === 5) h = c.reactions.hint.slice();
    else if (step === 6) { h = ['Ответы разбираются по одному: «Далее» переходит к следующему ответу. По каждому: ребёнок сам выбирает стратегию → «Сравнить с оценкой педагога» → новый ответ. Обе версии уйдут в PDF.'].concat(c.analysis.hint); }
    else if (step === 7) h = c.techniques.hint.slice();
    else if (step === 8) h = c.stop.hint.slice();
    else if (step === 9) h = ['Крутите колесо, ребёнок отвечает вслух, вы ставите отметку. Можно разобрать не все реплики.'].concat(c.wheelHint);
    else if (step === 14) h = ['Обсудите разницу «Было / Стало» вместе с ребёнком.', 'Впишите комментарий — он попадёт в PDF для родителя.'];
    else if (step === 15) h = ['«Выгрузить PDF» откроет окно печати — выберите «Сохранить как PDF».', c.takeaway ? 'Перед выгрузкой покажите подростку, что увидят родители.' : 'Отчёт отдаётся родителю.'];
    return h;
  }
  function renderHints() {
    var box = document.getElementById('teacher');
    box.classList.toggle('hidden', !S || !S.hints);
    if (!S || !S.hints) return;
    var h = hintsFor(S.step);
    box.innerHTML = '<h4>Педагогу · экран ' + (S.step + 1) + '</h4><ul>' + h.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<div class="keys">Клавиши: → далее, ← назад, 1–5 метка, H — скрыть подсказки, Ctrl+Enter — далее из поля ответа.</div>';
  }

  /* ---------- экраны ---------- */
  function render() {
    stopAnims();
    if (!S) { renderSetup(); renderChrome(); return; }
    var s = S.step, html;
    if (s <= 3) html = scrAttempt(1, s);
    else if (s === 4) html = scrPosition();
    else if (s === 5) html = scrReactions();
    else if (s === 6) html = scrAnalysis();
    else if (s === 7) html = scrTech();
    else if (s === 8) html = scrStop();
    else if (s === 9) html = scrWheel();
    else if (s <= 13) html = scrAttempt(2, s - 10);
    else if (s === 14) html = scrResults();
    else html = scrFinal();
    screenEl.innerHTML = html;
    renderChrome();
    if (s === 9) initWheel();
    if (s === 15 && C().confetti) startConfetti();
  }

  function renderSetup() {
    var saved = load();
    var st = { child: '', teacher: (saved && saved.setup && saved.setup.teacher) || '', age: '', sex: '' };
    var resume = '';
    if (saved && saved.setup && saved.setup.age) {
      resume = '<div class="resume"><div><b>Незавершённая сессия:</b> ' + esc(saved.setup.child || 'без имени') + ', ' + esc(CONTENT[saved.setup.age].label) + ', экран ' + (saved.step + 1) + ' из ' + TOTAL + '</div>' +
        '<button class="pbtn" id="resumeBtn">Продолжить</button></div>';
    }
    screenEl.innerHTML = '<div class="setup">' + resume + '<div class="card">' +
      '<div class="hero"><img src="img/leoni.png" alt="Leoni"><div><div class="kicker">Leoni · тренажёр</div><h1 style="margin:0">Тренажёр конфликтов</h1></div></div>' +
      '<p class="lead">Педагог ведёт занятие и показывает экран ребёнку. Ответы не сохраняются на сервере — в конце выгружается PDF для родителя.</p>' +
      '<div class="grid2"><div><div class="flabel">Имя ребёнка</div><input class="inp" id="fChild" placeholder="Например, Маша" autocomplete="off"></div>' +
      '<div><div class="flabel">Педагог</div><input class="inp" id="fTeacher" value="' + esc(st.teacher) + '" autocomplete="off"></div></div>' +
      '<div class="flabel">Возрастная группа</div><div class="choice" id="fAge">' +
      ['young', 'mid', 'old'].map(function (a) { return '<button class="opt" data-age="' + a + '"><b>' + CONTENT[a].label + '</b><span>' + CONTENT[a].short + '</span></button>'; }).join('') + '</div>' +
      '<div class="flabel">Версия</div><div class="choice" id="fSex" style="grid-template-columns:1fr 1fr">' +
      '<button class="opt" data-sex="m"><b id="lblM">Мальчик</b><span>ситуации и аватар для мальчиков</span></button>' +
      '<button class="opt" data-sex="f"><b id="lblF">Девочка</b><span>ситуации и аватар для девочек</span></button></div>' +
      '<div style="margin-top:22px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><button class="pbtn" id="startBtn" disabled>Начать занятие</button><span class="lead" id="startNote" style="margin:0">Выберите возраст и версию</span></div>' +
      '<ul class="howto"><li>Сверху — карта занятия: на любой экран можно перейти щелчком.</li><li>Кнопка «Педагогу» открывает подсказки к текущему экрану (клавиша H). Если вы показываете экран, ребёнок их тоже увидит — открывайте по необходимости.</li><li>Прогресс сохраняется в этом браузере: если страница закроется, занятие можно продолжить.</li></ul>' +
      '</div></div>';
    var age = '', sex = '';
    function upd() {
      document.querySelectorAll('#fAge .opt').forEach(function (b) { b.classList.toggle('sel', b.dataset.age === age); });
      document.querySelectorAll('#fSex .opt').forEach(function (b) { b.classList.toggle('sel', b.dataset.sex === sex); });
      document.getElementById('lblM').textContent = age === 'old' ? 'Юноша' : 'Мальчик';
      document.getElementById('lblF').textContent = age === 'old' ? 'Девушка' : 'Девочка';
      var ok = age && sex;
      document.getElementById('startBtn').disabled = !ok;
      document.getElementById('startNote').textContent = ok ? '16 экранов, около 40–60 минут' : 'Выберите возраст и версию';
    }
    document.getElementById('fAge').onclick = function (e) { var b = e.target.closest('[data-age]'); if (b) { age = b.dataset.age; upd(); } };
    document.getElementById('fSex').onclick = function (e) { var b = e.target.closest('[data-sex]'); if (b) { sex = b.dataset.sex; upd(); } };
    document.getElementById('startBtn').onclick = function () {
      S = newSession({ child: document.getElementById('fChild').value.trim(), teacher: document.getElementById('fTeacher').value.trim(), age: age, sex: sex, date: today() });
      save(); render();
    };
    var rb = document.getElementById('resumeBtn');
    if (rb) rb.onclick = function () { S = saved; render(); };
  }

  function scrAttempt(n, k) {
    var c = C(), set = (n === 1 ? c.attempt1 : c.attempt2)[sx()], data = (n === 1 ? S.a1 : S.a2)[k];
    return '<div class="card"><div class="attempt"><div>' +
      '<img class="gif" src="img/' + S.setup.age + '-' + sx() + '.gif" alt="">' +
      '<div class="scene"><b>' + esc(set.title) + '</b></div></div>' +
      '<div><div class="kicker">' + (n === 1 ? 'Попытка «Было»' : 'Попытка «Стало»') + ' · шаг ' + (k + 1) + ' из 4 · ' + STEP_KINDS[k] + '</div>' +
      (k === 0 ? '<p class="lead">' + esc(c.instruction) + '</p>' : '') +
      '<div class="who">' + esc(set.who) + (k > 0 ? ' не слушает твой ответ:' : ':') + '</div>' +
      '<div class="bubble' + (k === 3 ? ' step4' : '') + '">' + esc(set.steps[k]) + '</div>' +
      '<div class="flabel">' + esc(c.answerLabel) + '</div>' +
      '<textarea class="answer" id="ans" data-set="' + n + '" data-k="' + k + '" placeholder="' + (c.voice ? 'Запишите, что сказал или сделал ребёнок…' : 'Напиши свой ответ…') + '">' + esc(data.ans) + '</textarea>' +
      (n === 1 ? '<div class="flabel" style="margin-top:18px"></div>' + markBtns(data.mark, 'data-mark', true)
               : '<div class="flabel">Оценка<span class="teacher-tag">педагог</span></div>' + markBtns(data.mark, 'data-mark')) +
      '</div></div></div>';
  }

  function scrPosition() {
    var p = C().position;
    var rows = p.rows.map(function (r) { return '<div class="w">' + esc(r[0]) + '</div><div class="s">' + esc(r[1]) + '</div>'; }).join('');
    return '<div class="card"><div class="kicker">Позиция</div><h1>' + esc(p.title) + '</h1><p style="font-size:1.08em">' + esc(p.text) + '</p>' +
      '<div class="compare"><div class="h w">Слабая позиция</div><div class="h s">Сильная позиция</div>' + rows + '</div></div>';
  }

  function scrReactions() {
    var r = C().reactions, young = C().symbols;
    var cards = r.rows.map(function (x) {
      return '<div class="rcard">' + (young ? '<div class="sym">' + x.sym + '</div><div class="lbl" style="margin-top:4px">' + esc(x.who) + '</div>' : '<div class="kicker">' + x.mark + '</div>') +
        '<h3>' + esc(x.name) + '</h3><div class="lbl">Как выглядит</div><div>' + esc(x.looks) + '</div><div class="lbl">Что происходит</div><div>' + esc(x.result) + '</div></div>';
    }).join('');
    return '<div class="card"><div class="kicker">Позиция</div><h1>' + esc(r.title) + '</h1><div class="cards3">' + cards + '</div><div class="caption">' + esc(r.caption) + '</div></div>';
  }

  function scrAnalysis() {
    var c = C(), set = c.attempt1[sx()];
    var cur = S.anIdx || 0;
    var tabs = '<div class="antabs">' + S.a1.map(function (d, i) {
      var a = S.an[i], st = a.shown ? (a.guess === d.mark ? ' ok' : ' df') : '';
      return '<button class="antab' + (i === cur ? ' cur' : '') + st + '" data-antab="' + i + '">Ответ ' + (i + 1) + '</button>';
    }).join('') + '</div>';
    var items = S.a1.map(function (d, i) {
      if (i !== cur) return '';
      var a = S.an[i], tm = d.mark;
      var cls = a.shown ? (a.guess && a.guess === tm ? ' match' : ' diff') : '';
      var out = '<div class="an' + cls + '" data-i="' + i + '"><div class="q">Шаг ' + (i + 1) + '. ' + esc(set.steps[i]) + '</div>' +
        '<div class="a"><b>Ответ:</b> ' + (d.ans ? esc(d.ans) : '<span style="color:var(--muted)">ответ не записан</span>') + '</div>' +
        '<div class="flabel">' + esc(c.analysis.ask) + '</div>' + markBtns(a.guess, 'data-guess');
      if (!a.shown) {
        out += '<div style="margin-top:12px"><button class="gbtn" data-reveal="' + i + '"' + (a.guess ? '' : ' disabled style="opacity:.5"') + '>Сравнить с оценкой педагога</button></div>';
      } else {
        if (!tm) out += '<div class="res diff">Педагог не поставил оценку. Поставьте её здесь:</div>' + markBtns('', 'data-setmark');
        else if (a.guess === tm) out += '<div class="res match">Совпало: ' + esc(markLabel(tm)) + '. ' + (c.symbols ? 'Ты сам это заметил!' : 'Ты точно себя оцениваешь.') + '</div>';
        else out += '<div class="res diff">Оценка педагога: ' + esc(markLabel(tm)) + '. ' + (c.symbols ? 'Давай подумаем вместе.' : 'Давай обсудим.') + '</div>';
        if (c.consequence) out += '<div class="flabel">' + esc(c.analysis.consequence) + '</div><textarea class="answer" style="min-height:3.5em" data-cons="' + i + '">' + esc(a.cons) + '</textarea>';
        out += '<div class="flabel">' + esc(c.analysis.rewrite) + '</div><textarea class="answer" style="min-height:3.5em" data-rew="' + i + '" placeholder="' + (c.voice ? 'Запишите новый ответ ребёнка…' : 'Новый ответ…') + '">' + esc(a.rewrite) + '</textarea>' +
          '<div class="flabel">Оценка нового ответа<span class="teacher-tag">педагог</span></div>' + markBtns(a.rmark, 'data-rmark');
      }
      return out + '</div>';
    }).join('');
    return '<div class="card"><div class="kicker">Разбор первой попытки</div><h1>' + (c.symbols ? 'Что получилось?' : 'Найди свою стратегию') + '</h1>' +
      '<p class="lead">' + (c.symbols ? 'Для каждого ответа выбери, на кого он похож. Потом сравним с оценкой педагога.' : 'Определи, какую стратегию ты выбрал(а) в каждом ответе. Потом сравним с оценкой педагога и попробуем ответить иначе.') + '</p>' + tabs + items + '</div>';
  }

  function scrTech() {
    var t = C().techniques;
    var cards = t.rows.map(function (r) { return '<div class="tcard"><h3>' + esc(r.name) + '</h3><div class="when">' + esc(r.when) + '</div><div class="ex">' + esc(r[sx()]) + '</div></div>'; }).join('');
    return '<div class="card"><div class="kicker">Способы ответить</div><h1>' + esc(t.title) + '</h1><p class="lead">' + esc(t.intro) + ' Реплика: ' + esc(t.exampleOn[sx()]) + '</p>' +
      '<div class="tech">' + cards + '</div><div class="rule">' + esc(t.rule) + '</div></div>';
  }

  function scrStop() {
    var z = C().stop, body = '';
    if (z.kind === 'light') {
      body = '<div class="light">' + z.rows.map(function (r) { return '<div class="lrow ' + r.color + '"><div class="lamp"><i></i>' + esc(r.name) + '</div><div>' + esc(r.what) + '</div><div><b>' + esc(r.todo) + '</b></div></div>'; }).join('') + '</div>';
    } else {
      body = '<div class="ztable"><div class="h l">' + esc(z.left) + '</div><div class="h r">' + esc(z.right) + '</div>' +
        z.rows.map(function (r) { return '<div class="l">' + esc(r[0]) + '</div><div class="r">' + esc(r[1]) + '</div>'; }).join('') + '</div>' +
        '<h2>Что делать в стоп-зоне</h2><ol class="steps">' + z.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
    }
    var adults = '';
    if (z.adults) {
      adults = '<h2>Мои взрослые</h2><p class="lead">К кому ты можешь подойти в школе и дома?</p><div class="adults">' +
        [0, 1, 2].map(function (i) { return '<input data-adult="' + i + '" value="' + esc(S.adults[i]) + '" placeholder="Взрослый ' + (i + 1) + '">'; }).join('') + '</div>';
    }
    var hl = HELPLINE ? '<div class="helpline">Телефон доверия: ' + esc(HELPLINE) + '</div>' : '';
    return '<div class="card"><div class="kicker">Стоп-зона</div><h1>' + esc(z.title) + '</h1>' + body + '<div class="frame">' + esc(z.frame) + '</div>' + hl + adults + '</div>';
  }

  /* ---------- колесо ---------- */
  var PALETTE = ['#37356f', '#5fb289', '#d4807f', '#e0a466', '#4f4c93', '#3f8f68', '#c4686a'];
  function scrWheel() {
    var w = S.wheel, c = C();
    var cur = w.cur != null ? c.wheel[w.cur] : null;
    var res;
    if (cur) {
      res = '<div class="kicker">Реплика № ' + (w.cur + 1) + '</div><div class="bubble">' + esc(T(cur.t)) + '</div>' +
        '<div class="flabel">Как ответил' + (c.voice ? ' ребёнок' : '') + '<span class="teacher-tag">педагог</span></div><div class="marks">' +
        WHEEL_MARKS.map(function (m) { return '<button class="mark" data-wm="' + m.id + '">' + esc(m.label) + '</button>'; }).join('') +
        '</div><div style="margin-top:10px"><button class="tbtn" data-wm="skip">Вернуть на колесо</button></div>';
    } else if (!w.left.length) {
      res = '<div class="bubble">Все реплики разобраны!</div><p class="lead">Нажмите «Далее».</p>';
    } else {
      res = '<p class="lead" style="margin:0">Крути колесо — выпадет реплика. Ответь на неё вслух.</p>';
    }
    var done = w.done.length ? '<div class="donelist"><div class="flabel">Разобрано: ' + w.done.length + ' из ' + c.wheel.length + '</div>' +
      w.done.map(function (d) { var m = WHEEL_MARKS.filter(function (x) { return x.id === d.m; })[0]; return '<div class="drow"><span>' + esc(T(c.wheel[d.i].t)) + '</span><span class="chip ' + d.m + '">' + esc(m ? m.label : '') + '</span></div>'; }).join('') + '</div>' : '';
    return '<div class="card"><div class="kicker">Тренировка</div><h1>Колесо провокаций</h1><div class="wheelwrap">' +
      '<div><div class="wheelbox"><div class="pointer"></div><canvas id="wheel" width="840" height="840"></canvas></div>' +
      '<div style="text-align:center;margin-top:14px"><button class="pbtn" id="spin"' + (cur || !w.left.length ? ' disabled' : '') + '>Крутить колесо</button></div></div>' +
      '<div><div class="wres" id="wres">' + res + '</div>' + done + '</div></div></div>';
  }
  function drawWheel(rot) {
    var cv = document.getElementById('wheel'); if (!cv) return;
    var ctx = cv.getContext('2d'), W = cv.width, R = W / 2 - 10, cx = W / 2, cy = W / 2, left = S.wheel.left;
    ctx.clearRect(0, 0, W, W);
    if (!left.length) { ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = '#e8ecf8'; ctx.fill(); return; }
    var arc = Math.PI * 2 / left.length;
    for (var i = 0; i < left.length; i++) {
      var a0 = rot + i * arc;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + arc); ctx.closePath();
      ctx.fillStyle = PALETTE[left[i] % PALETTE.length]; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.stroke();
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(a0 + arc / 2);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 46px Montserrat, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(left[i] + 1), R * 0.72, 0); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(cx, cy, 46, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  }
  function initWheel() {
    drawWheel(S.wheel.rot);
    var b = document.getElementById('spin');
    if (b) b.onclick = spin;
  }
  function spin() {
    var w = S.wheel, n = w.left.length; if (!n || w.cur != null || wheelAnim) return;
    document.getElementById('spin').disabled = true;
    var arc = Math.PI * 2 / n, j = Math.floor(Math.random() * n);
    var base = -Math.PI / 2 - (j + 0.5) * arc + (Math.random() - 0.5) * arc * 0.6;
    var start = w.rot, target = base;
    while (target < start + Math.PI * 8) target += Math.PI * 2;
    var t0 = performance.now(), dur = 3600;
    function frame(now) {
      var p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      var r = start + (target - start) * e; drawWheel(r);
      if (p < 1) { wheelAnim = requestAnimationFrame(frame); }
      else { wheelAnim = null; w.rot = target % (Math.PI * 2); w.cur = w.left[j]; save(); render(); }
    }
    wheelAnim = requestAnimationFrame(frame);
  }
  function wheelMark(id) {
    var w = S.wheel; if (w.cur == null) return;
    if (id !== 'skip') { w.left = w.left.filter(function (x) { return x !== w.cur; }); w.done.push({ i: w.cur, m: id }); }
    w.cur = null; save(); render();
  }

  /* ---------- итоги ---------- */
  function resultCol(arr, set, n) {
    return arr.map(function (d, i) {
      var good = (i < 3 && d.mark === 'П') || (i === 3 && d.mark === 'С');
      var cls = good ? ' p' : (d.mark ? ' x' : '');
      var re = (n === 1 && S.an[i].rewrite) ? '<div class="re"><b>После разбора:</b> ' + esc(S.an[i].rewrite) + (S.an[i].rmark ? ' — ' + esc(markLabel(S.an[i].rmark)) : '') + '</div>' : '';
      return '<div class="ritem' + cls + '"><div class="q">' + (i + 1) + '. ' + esc(set.steps[i]) + '</div><div><b>' + esc(markLabel(d.mark)) + '</b> — ' + (d.ans ? esc(d.ans) : '<i>ответ не записан</i>') + '</div>' + re + '</div>';
    }).join('');
  }
  function scrResults() {
    var c = C(), n1 = score(S.a1), n2 = score(S.a2), s1 = stopOk(S.a1), s2 = stopOk(S.a2);
    var wd = S.wheel.done, cnt = { ok: 0, part: 0, no: 0, stop: 0 }; wd.forEach(function (d) { cnt[d.m]++; });
    var sc = '<div class="score"><div class="sbox"><div>Уверенных ответов (шаги 1–3)</div><div class="big">' + n1 + ' → ' + n2 + ' <span style="font-size:.5em">из 3</span></div></div>' +
      '<div class="sbox"><div>Стоп-зона распознана (шаг 4)</div><div class="big">' + (s1 ? 'да' : 'нет') + ' → ' + (s2 ? 'да' : 'нет') + '</div></div>' +
      '<div class="sbox"><div>Колесо</div><div class="big">' + wd.length + ' <span style="font-size:.5em">реплик</span></div><div style="font-size:.8em">уверенно ' + cnt.ok + ' · частично ' + cnt.part + ' · не получилось ' + cnt.no + ' · стоп ' + cnt.stop + '</div></div></div>';
    var take = c.takeaway ? '<div class="flabel">Что я заберу с собой</div><textarea class="answer" style="min-height:3.5em" id="takeaway" placeholder="Одна-две фразы или техники, которые буду использовать">' + esc(S.takeaway) + '</textarea>' : '';
    return '<div class="card"><div class="kicker">Итоги</div><h1>Было и стало</h1>' + sc +
      '<div class="cols"><div><h2>Было · 1 попытка</h2>' + resultCol(S.a1, c.attempt1[sx()], 1) + '</div><div><h2>Стало · 2 попытка</h2>' + resultCol(S.a2, c.attempt2[sx()], 2) + '</div></div>' +
      take + '<div class="flabel">Комментарий педагога<span class="teacher-tag">в PDF</span></div><textarea class="answer" style="min-height:4em" id="comment" placeholder="2–3 предложения для родителя">' + esc(S.comment) + '</textarea></div>';
  }
  function finalMsg() {
    var c = C(), n1 = score(S.a1), n2 = score(S.a2), lines = [];
    if (n2 > n1) lines.push((sx() === 'f' ? c.final.betterF : c.final.better).replace('{n1}', n1).replace('{n2}', n2));
    else lines.push(c.final.same);
    if (stopOk(S.a2)) lines.push(c.final.stop);
    return lines;
  }
  function scrFinal() {
    var l = finalMsg();
    return '<div class="card final"><img class="final-logo" src="img/leoni.png" alt="Leoni">' + (C().confetti ? '<div style="font-size:2.4em">🎉</div>' : '') +
      l.map(function (x, i) { return '<div class="' + (i ? 'lead' : 'msg') + '" style="' + (i ? 'font-size:1.15em;font-weight:600;color:var(--ink)' : '') + '">' + esc(x) + '</div>'; }).join('') +
      '<div class="actions"><button class="pbtn" id="pdfBtn">Выгрузить PDF</button><button class="gbtn" id="newBtn">Новая сессия</button></div>' +
      '<p class="lead" style="margin-top:18px;font-size:.8em">В окне печати выберите «Сохранить как PDF».</p></div>';
  }

  /* ---------- PDF ---------- */
  function buildReport() {
    var c = C(), st = S.setup, n1 = score(S.a1), n2 = score(S.a2);
    function tbl(arr, set, withRe) {
      return '<table><tr><th style="width:8%">Шаг</th><th style="width:34%">Реплика</th><th>Ответ</th><th style="width:16%">Оценка</th></tr>' + arr.map(function (d, i) {
        var re = withRe && S.an[i].rewrite ? '<br><i>После разбора:</i> ' + esc(S.an[i].rewrite) + (S.an[i].rmark ? ' (' + esc(markLabel(S.an[i].rmark)) + ')' : '') : '';
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(set.steps[i]) + '</td><td>' + (d.ans ? esc(d.ans) : '—') + re + '</td><td>' + esc(markLabel(d.mark)) + '</td></tr>';
      }).join('') + '</table>';
    }
    var wd = S.wheel.done, cnt = { ok: 0, part: 0, no: 0, stop: 0 }; wd.forEach(function (d) { cnt[d.m]++; });
    var legendTxt = LETTERS.map(function (l) { return emo(l) + ' — ' + MARKS[l].full.toLowerCase(); }).join('; ');
    var adults = c.stop.adults && S.adults.some(Boolean) ? '<h2>Мои взрослые</h2><p>' + S.adults.filter(Boolean).map(esc).join(', ') + '</p>' : '';
    var take = c.takeaway && S.takeaway ? '<h2>Что я заберу с собой</h2><p class="pr-note">' + esc(S.takeaway) + '</p>' : '';
    var com = S.comment ? '<h2>Комментарий педагога</h2><p class="pr-note">' + esc(S.comment) + '</p>' : '';
    var p = c.parent;
    document.getElementById('print-root').innerHTML =
      '<div class="pr-brand"><img src="img/leoni.png" alt="Leoni"><span>Тренажёр конфликтов · ' + esc(c.label) + '</span></div>' +
      '<h1>' + esc(st.child || 'Ученик') + '</h1><p>Дата: ' + esc(st.date) + (st.teacher ? ' · Педагог: ' + esc(st.teacher) : '') + '</p>' +
      '<div class="pr-score"><div><b>Уверенных ответов</b><br>было ' + n1 + ' из 3 → стало ' + n2 + ' из 3</div><div><b>Стоп-зона распознана</b><br>было: ' + (stopOk(S.a1) ? 'да' : 'нет') + ' → стало: ' + (stopOk(S.a2) ? 'да' : 'нет') + '</div><div><b>Колесо провокаций</b><br>' + wd.length + ' реплик: уверенно ' + cnt.ok + ', частично ' + cnt.part + ', не получилось ' + cnt.no + ', стоп ' + cnt.stop + '</div></div>' +
      '<h2>Попытка «Было» — ' + esc(c.attempt1[sx()].title) + '</h2>' + tbl(S.a1, c.attempt1[sx()], true) +
      '<h2>Попытка «Стало» — ' + esc(c.attempt2[sx()].title) + '</h2>' + tbl(S.a2, c.attempt2[sx()], false) +
      '<p style="font-size:9pt;color:#555">Оценки: ' + esc(legendTxt) + '.</p>' + adults + take + com +
      '<h2>Для родителей</h2><p><b>Способы, которые мы тренировали:</b></p><ul>' + p.techniques.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' +
      '<p><b>Когда нужна помощь взрослого.</b> ' + esc(p.stop) + '</p><p><b>Если ребёнок рассказал о такой ситуации.</b> ' + esc(p.ifTold) + '</p>' +
      (HELPLINE ? '<p><b>Телефон доверия:</b> ' + esc(HELPLINE) + '</p>' : '');
  }
  function exportPdf() {
    buildReport();
    var old = document.title;
    document.title = 'Тренажёр конфликтов — ' + (S.setup.child || 'ученик') + ' — ' + S.setup.date;
    var img = document.querySelector('#print-root img');
    var go2 = function () { window.print(); document.title = old; };
    if (img && !img.complete) { img.onload = img.onerror = function () { setTimeout(go2, 30); }; } else setTimeout(go2, 50);
  }

  /* ---------- конфетти ---------- */
  function startConfetti() {
    var cv = document.createElement('canvas'); cv.id = 'confetti';
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
    document.body.appendChild(cv); cv.width = innerWidth; cv.height = innerHeight;
    var ctx = cv.getContext('2d'), cols = ['#37356f', '#5fb289', '#d4807f', '#e0a466', '#f2d7a8'];
    var ps = []; for (var i = 0; i < 140; i++) ps.push({ x: Math.random() * cv.width, y: -Math.random() * cv.height, w: 6 + Math.random() * 7, h: 8 + Math.random() * 8, vx: -1 + Math.random() * 2, vy: 2 + Math.random() * 4, c: cols[i % cols.length] });
    var t0 = performance.now();
    function f(now) {
      ctx.clearRect(0, 0, cv.width, cv.height);
      ps.forEach(function (p) { p.x += p.vx; p.y += p.vy; ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.w, p.h); });
      if (now - t0 < 4500) confettiAnim = requestAnimationFrame(f); else stopAnims();
    }
    confettiAnim = requestAnimationFrame(f);
  }
  function stopAnims() {
    if (wheelAnim) { cancelAnimationFrame(wheelAnim); wheelAnim = null; }
    if (confettiAnim) { cancelAnimationFrame(confettiAnim); confettiAnim = null; }
    var cf = document.getElementById('confetti'); if (cf) cf.remove();
  }

  /* ---------- события ---------- */
  function setAttemptMark(l) {
    var s = S.step, arr = s <= 3 ? S.a1 : (s >= 10 && s <= 13 ? S.a2 : null); if (!arr) return false;
    var d = arr[s <= 3 ? s : s - 10]; d.mark = d.mark === l ? '' : l; save(); render(); return true;
  }
  screenEl.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !S) return;
    var an = b.closest('.an'), i = an ? +an.dataset.i : null;
    if (b.dataset.antab != null) { S.anIdx = +b.dataset.antab; save(); render(); }
    else if (b.dataset.mark) setAttemptMark(b.dataset.mark);
    else if (b.dataset.guess) { S.an[i].guess = S.an[i].guess === b.dataset.guess ? '' : b.dataset.guess; save(); render(); }
    else if (b.dataset.reveal != null) { if (!S.an[i].guess) return; S.an[i].shown = true; save(); render(); }
    else if (b.dataset.setmark) { S.a1[i].mark = b.dataset.setmark; save(); render(); }
    else if (b.dataset.rmark) { S.an[i].rmark = S.an[i].rmark === b.dataset.rmark ? '' : b.dataset.rmark; save(); render(); }
    else if (b.dataset.wm) wheelMark(b.dataset.wm);
    else if (b.id === 'pdfBtn') exportPdf();
    else if (b.id === 'newBtn') resetSession(b);
  });
  screenEl.addEventListener('input', function (e) {
    var t = e.target; if (!S) return;
    if (t.id === 'ans') { (t.dataset.set === '1' ? S.a1 : S.a2)[+t.dataset.k].ans = t.value; }
    else if (t.dataset.rew != null) S.an[+t.dataset.rew].rewrite = t.value;
    else if (t.dataset.cons != null) S.an[+t.dataset.cons].cons = t.value;
    else if (t.dataset.adult != null) S.adults[+t.dataset.adult] = t.value;
    else if (t.id === 'takeaway') S.takeaway = t.value;
    else if (t.id === 'comment') S.comment = t.value;
    save();
  });
  document.getElementById('progress').addEventListener('click', function (e) { var b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go); });
  document.getElementById('back').onclick = function () { nav(-1); };
  document.getElementById('next').onclick = function () { nav(1); };
  document.getElementById('hintsBtn').onclick = function () { S.hints = !S.hints; save(); renderChrome(); };
  function resetSession(btn) {
    if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; var t = btn.textContent; btn.textContent = 'Точно? Нажмите ещё раз'; setTimeout(function () { btn.dataset.confirm = ''; btn.textContent = t; }, 3000); return; }
    stopAnims(); clearSaved(); S = null; render();
  }
  document.getElementById('resetBtn').onclick = function () { resetSession(this); };
  document.addEventListener('keydown', function (e) {
    if (!S) return;
    var tag = (e.target.tagName || '').toLowerCase(), typing = tag === 'textarea' || tag === 'input';
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); nav(1); return; }
    if (typing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') nav(1);
    else if (e.key === 'ArrowLeft') nav(-1);
    else if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') { S.hints = !S.hints; save(); renderChrome(); }
    else if (/^[1-5]$/.test(e.key)) setAttemptMark(LETTERS[+e.key - 1]);
  });

  render();
})();
