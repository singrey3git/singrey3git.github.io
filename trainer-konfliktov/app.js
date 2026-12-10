(function () {
  'use strict';
  var EDIT = !!window.EDITOR;            // режим редактора текстов (editor.html)
  var KEY = 'tk2-session-v1';
  var LETTERS = ['П', 'М', 'А', 'О', 'С'];
  var TOTAL = 16;
  var screenEl = document.getElementById('screen');
  var S = null; // состояние сессии
  var wheelAnim = null, confettiAnim = null;

  /* ---------- тексты по путям ---------- */
  var ROOTS = { ui: 'UI', marks: 'MARKS', stages: 'STAGES', stepKinds: 'STEP_KINDS', wheelMarks: 'WHEEL_MARKS' };
  function rootOf(path) { var a = path.split('.'); var r = ROOTS[a[0]]; return r ? { obj: window[r], rest: a.slice(1) } : { obj: window.CONTENT, rest: a }; }
  function getP(path) { var r = rootOf(path), o = r.obj; for (var i = 0; i < r.rest.length; i++) { if (o == null) return undefined; o = o[r.rest[i]]; } return o; }
  function setP(path, val) { var r = rootOf(path), o = r.obj; for (var i = 0; i < r.rest.length - 1; i++) o = o[r.rest[i]]; o[r.rest[r.rest.length - 1]] = val; }
  function full(rel) { var top = rel.split('.')[0]; return ROOTS[top] ? rel : S.setup.age + '.' + rel; }
  function resolve(rel) { var f = full(rel), v = getP(f); if (v && typeof v === 'object' && !Array.isArray(v) && ('m' in v || 'f' in v)) { f += '.' + sx(); v = v[sx()]; } return { path: f, val: v == null ? '' : String(v) }; }
  function raw(rel) { return resolve(rel).val; }                 // текст как строка (для атрибутов и вычислений)
  function X(rel) {                                               // текст для вывода на экран
    var r = resolve(rel);
    if (EDIT) return '<span class="ed" contenteditable="true" spellcheck="true" data-p="' + esc(r.path) + '">' + esc(r.val) + '</span>';
    return esc(r.val);
  }
  function U(k) { return X('ui.' + k); }
  function u(k) { return raw('ui.' + k); }

  /* ---------- утилиты ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function C() { return CONTENT[S.setup.age]; }
  function sx() { return S.setup.sex; }
  function load() { if (EDIT) return null; try { var r = localStorage.getItem(KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
  function save() { if (EDIT) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
  function clearSaved() { try { localStorage.removeItem(KEY); } catch (e) { } }
  function today() { var d = new Date(); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear(); }
  function blank4() { return [0, 1, 2, 3].map(function () { return { ans: '', mark: '' }; }); }
  function newSession(setup) {
    return {
      setup: setup, step: 0, hints: false, anIdx: 0,
      a1: blank4(), a2: blank4(),
      an: [0, 1, 2, 3].map(function () { return { guess: '', shown: false, rewrite: '', rmark: '', cons: '' }; }),
      adults: ['', '', ''],
      wheel: { left: CONTENT[setup.age].wheel.map(function (_, i) { return i; }), cur: null, done: [], rot: 0 },
      takeaway: '', comment: ''
    };
  }
  function idx(l) { return LETTERS.indexOf(l); }
  function emo(l) { var m = MARKS[l]; return C().symbols ? m.sym : m.emo; }
  function markName(l) { return C().symbols ? 'marks.' + l + '.young' : 'marks.' + l + '.name'; }
  function markLabel(l) { if (!MARKS[l]) return '—'; return emo(l) + ' ' + raw(markName(l)); }
  function markBtns(sel, attr, bare) {
    return '<div class="marks' + (bare ? ' bare' : '') + '">' + LETTERS.map(function (l, i) {
      var inner = bare ? '<b>' + emo(l) + '</b>' : '<b>' + emo(l) + '</b>' + X(markName(l));
      var t = raw('marks.' + l + '.full');
      return '<button type="button" class="mark m-' + l + (sel === l ? ' sel' : '') + '" ' + attr + '="' + l + '" title="' + esc(t) + ' — клавиша ' + (i + 1) + '" aria-label="' + esc(t) + '" aria-pressed="' + (sel === l) + '">' + inner + '</button>';
    }).join('') + '</div>';
  }
  function legend() { return LETTERS.map(function (l, i) { return (i + 1) + ' — ' + emo(l) + ' ' + raw('marks.' + l + '.full').toLowerCase(); }).join('; '); }
  function score(arr) { var n = 0; for (var i = 0; i < 3; i++) if (arr[i].mark === 'П') n++; return n; }
  function stopOk(arr) { return arr[3].mark === 'С'; }
  function sexWord() { var old = S.setup.age === 'old'; return (sx() === 'f' ? u(old ? 'youngWoman' : 'girl') : u(old ? 'youngMan' : 'boy')).toLowerCase(); }
  function list(rel) { var a = getP(full(rel)) || []; return a.map(function (_, i) { return rel + '.' + i; }); }

  /* ---------- шапка, прогресс, навигация ---------- */
  function renderChrome() {
    var on = !!S;
    document.getElementById('top').classList.toggle('hidden', !on);
    document.getElementById('nav').classList.toggle('hidden', !on);
    if (!on) { document.getElementById('teacher').classList.add('hidden'); return; }
    var st = S.setup;
    document.getElementById('appTitle').innerHTML = U('appTitle');
    document.getElementById('meta').textContent = (st.child || '—') + ' · ' + C().label + ' · ' + sexWord() + (st.teacher ? ' · ' + u('setupTeacher').toLowerCase() + ': ' + st.teacher : '');
    var html = STAGES.map(function (g, gi) {
      var cur = S.step >= g.from && S.step <= g.to;
      var dots = '';
      for (var i = g.from; i <= g.to; i++) dots += '<button class="dot' + (i < S.step ? ' done' : '') + (i === S.step ? ' cur' : '') + '" data-go="' + i + '" title="Экран ' + (i + 1) + '" aria-label="Перейти к экрану ' + (i + 1) + '"></button>';
      return '<div class="stage' + (cur ? ' cur' : '') + '"><div class="stage-label">' + X('stages.' + gi + '.label') + '</div><div class="dots">' + dots + '</div></div>';
    }).join('');
    document.getElementById('progress').innerHTML = html;
    document.getElementById('pos').textContent = 'Экран ' + (S.step + 1) + ' из ' + TOTAL + (S.step === 6 ? ' · ' + u('anTab').toLowerCase() + ' ' + ((S.anIdx || 0) + 1) + ' из 4' : '');
    document.getElementById('back').innerHTML = U('btnBack');
    document.getElementById('next').innerHTML = U('btnNext');
    document.getElementById('hintsBtn').innerHTML = U('btnTeacher');
    document.getElementById('resetBtn').innerHTML = U('btnReset');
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
    var c = C(), h = [];                    // элементы — html (через X/U)
    if (step <= 3 || (step >= 10 && step <= 13)) {
      var k = step <= 3 ? step : step - 10, a = step <= 3 ? 'attempt1.' : 'attempt2.';
      h.push('«' + X(a + sx() + '.title') + '»: ' + X(a + sx() + '.scene') + ' ' + U('hintScene'));
      h.push(U('hintRead'));
      if (c.voice) h.push(U('hintVoice'));
      h.push((step <= 3 ? U('hintMarks1') : U('hintMarks2')) + ' ' + esc(legend()) + '.');
      if (k === 3) h.push(U('hintStep4'));
      if (step <= 3 && k === 0) h.push(U('hintFirst'));
    } else if (step === 4) h = list('position.hint').map(X);
    else if (step === 5) h = list('reactions.hint').map(X);
    else if (step === 6) h = [U('hintAnalysis')].concat(list('analysis.hint').map(X));
    else if (step === 7) h = list('techniques.hint').map(X);
    else if (step === 8) h = list('stop.hint').map(X);
    else if (step === 9) h = [U('hintWheel')].concat(list('wheelHint').map(X));
    else if (step === 14) h = [U('hintResults1'), U('hintResults2')];
    else if (step === 15) h = [U('hintFinal1'), c.takeaway ? U('hintFinalTeen') : U('hintFinalKid')];
    return h;
  }
  function hintsHtml() {
    return '<h4>' + U('hintTitle') + ' ' + (S.step + 1) + '</h4><ul>' + hintsFor(S.step).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul><div class="keys">' + U('hintKeys') + '</div>';
  }
  function renderHints() {
    var box = document.getElementById('teacher');
    if (EDIT) { box.classList.add('hidden'); return; }
    box.classList.toggle('hidden', !S || !S.hints);
    if (!S || !S.hints) return;
    box.innerHTML = hintsHtml();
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
    if (EDIT) html += '<div class="card edhints">' + hintsHtml() + '</div>';
    screenEl.innerHTML = html;
    renderChrome();
    if (s === 9) initWheel();
    if (s === 15 && C().confetti && !EDIT) startConfetti();
    if (window.TK_onRender) window.TK_onRender();
  }

  function renderSetup() {
    var saved = load();
    var teacher = (saved && saved.setup && saved.setup.teacher) || '';
    var resume = '';
    if (saved && saved.setup && saved.setup.age) {
      resume = '<div class="resume"><div><b>' + U('resumeTitle') + '</b> ' + esc(saved.setup.child || '—') + ', ' + esc(CONTENT[saved.setup.age].label) + ', экран ' + (saved.step + 1) + ' из ' + TOTAL + '</div>' +
        '<button class="pbtn" id="resumeBtn">' + U('resumeBtn') + '</button></div>';
    }
    screenEl.innerHTML = '<div class="setup">' + resume + '<div class="card">' +
      '<div class="hero"><img src="img/leoni.png" alt="Leoni"><div><div class="kicker">' + U('setupKicker') + '</div><h1 style="margin:0">' + U('appTitle') + '</h1></div></div>' +
      '<p class="lead">' + U('setupLead') + '</p>' +
      '<div class="grid2"><div><div class="flabel">' + U('setupChild') + '</div><input class="inp" id="fChild" placeholder="' + esc(u('setupChildPh')) + '" autocomplete="off"></div>' +
      '<div><div class="flabel">' + U('setupTeacher') + '</div><input class="inp" id="fTeacher" value="' + esc(teacher) + '" autocomplete="off"></div></div>' +
      '<div class="flabel">' + U('setupAge') + '</div><div class="choice" id="fAge">' +
      ['young', 'mid', 'old'].map(function (a) { return '<button class="opt" data-age="' + a + '"><b>' + esc(CONTENT[a].label) + '</b><span>' + esc(CONTENT[a].short) + '</span></button>'; }).join('') + '</div>' +
      '<div class="flabel">' + U('setupVersion') + '</div><div class="choice" id="fSex" style="grid-template-columns:1fr 1fr">' +
      '<button class="opt" data-sex="m"><b id="lblM">' + esc(u('boy')) + '</b><span>' + U('boyNote') + '</span></button>' +
      '<button class="opt" data-sex="f"><b id="lblF">' + esc(u('girl')) + '</b><span>' + U('girlNote') + '</span></button></div>' +
      '<div style="margin-top:22px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><button class="pbtn" id="startBtn" disabled>' + U('setupStart') + '</button><span class="lead" id="startNote" style="margin:0">' + U('setupChoose') + '</span></div>' +
      '<ul class="howto"><li>' + U('setupHow1') + '</li><li>' + U('setupHow2') + '</li><li>' + U('setupHow3') + '</li></ul>' +
      '</div></div>';
    var age = '', sex = '';
    function upd() {
      document.querySelectorAll('#fAge .opt').forEach(function (b) { b.classList.toggle('sel', b.dataset.age === age); });
      document.querySelectorAll('#fSex .opt').forEach(function (b) { b.classList.toggle('sel', b.dataset.sex === sex); });
      document.getElementById('lblM').textContent = age === 'old' ? u('youngMan') : u('boy');
      document.getElementById('lblF').textContent = age === 'old' ? u('youngWoman') : u('girl');
      var ok = age && sex;
      document.getElementById('startBtn').disabled = !ok;
      document.getElementById('startNote').textContent = ok ? u('setupReady') : u('setupChoose');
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
    var c = C(), a = (n === 1 ? 'attempt1.' : 'attempt2.') + sx() + '.', data = (n === 1 ? S.a1 : S.a2)[k];
    return '<div class="card"><div class="attempt"><div>' +
      '<img class="gif" src="img/' + S.setup.age + '-' + sx() + '.gif" alt="">' +
      '<div class="scene"><b>' + X(a + 'title') + '</b></div></div>' +
      '<div><div class="kicker">' + U(n === 1 ? 'kickerA1' : 'kickerA2') + ' · шаг ' + (k + 1) + ' из 4 · ' + X('stepKinds.' + k) + '</div>' +
      (k === 0 ? '<p class="lead">' + X('instruction') + '</p>' : '') +
      '<div class="who">' + X(a + 'who') + (k > 0 ? ' ' + U('notListening') : ':') + '</div>' +
      '<div class="bubble' + (k === 3 ? ' step4' : '') + '">' + X(a + 'steps.' + k) + '</div>' +
      '<div class="flabel">' + X('answerLabel') + '</div>' +
      '<textarea class="answer" id="ans" data-set="' + n + '" data-k="' + k + '" placeholder="' + esc(u(c.voice ? 'phVoice' : 'phText')) + '">' + esc(data.ans) + '</textarea>' +
      (n === 1 ? '<div class="flabel" style="margin-top:18px"></div>' + markBtns(data.mark, 'data-mark', true)
               : '<div class="flabel">' + U('markLabel') + '<span class="teacher-tag">' + U('teacherTag') + '</span></div>' + markBtns(data.mark, 'data-mark')) +
      '</div></div></div>';
  }

  function scrPosition() {
    var rows = list('position.rows').map(function (r) { return '<div class="w">' + X(r + '.0') + '</div><div class="s">' + X(r + '.1') + '</div>'; }).join('');
    return '<div class="card"><div class="kicker">' + U('kickerPosition') + '</div><h1>' + X('position.title') + '</h1><p style="font-size:1.08em">' + X('position.text') + '</p>' +
      '<div class="compare"><div class="h w">' + U('weak') + '</div><div class="h s">' + U('strong') + '</div>' + rows + '</div></div>';
  }

  function scrReactions() {
    var young = C().symbols;
    var cards = list('reactions.rows').map(function (p) {
      var x = getP(full(p));
      return '<div class="rcard">' + (young ? '<div class="sym">' + x.sym + '</div><div class="lbl" style="margin-top:4px">' + X(p + '.who') + '</div>' : '<div class="kicker">' + x.mark + '</div>') +
        '<h3>' + X(p + '.name') + '</h3><div class="lbl">' + U('looks') + '</div><div>' + X(p + '.looks') + '</div><div class="lbl">' + U('happens') + '</div><div>' + X(p + '.result') + '</div></div>';
    }).join('');
    return '<div class="card"><div class="kicker">' + U('kickerPosition') + '</div><h1>' + X('reactions.title') + '</h1><div class="cards3">' + cards + '</div><div class="caption">' + X('reactions.caption') + '</div></div>';
  }

  function scrAnalysis() {
    var c = C(), a = 'attempt1.' + sx() + '.', cur = S.anIdx || 0;
    var tabs = '<div class="antabs">' + S.a1.map(function (d, i) {
      var an = S.an[i], st = an.shown ? (an.guess === d.mark ? ' ok' : ' df') : '';
      return '<button class="antab' + (i === cur ? ' cur' : '') + st + '" data-antab="' + i + '">' + esc(u('anTab')) + ' ' + (i + 1) + '</button>';
    }).join('') + '</div>';
    var d = S.a1[cur], an = S.an[cur], tm = d.mark, i = cur;
    var cls = an.shown ? (an.guess && an.guess === tm ? ' match' : ' diff') : '';
    var out = '<div class="an' + cls + '" data-i="' + i + '"><div class="q">' + U('anStep') + ' ' + (i + 1) + '. ' + X(a + 'steps.' + i) + '</div>' +
      '<div class="a"><b>' + U('anAnswer') + '</b> ' + (d.ans ? esc(d.ans) : '<span style="color:var(--muted)">' + U('anNoAnswer') + '</span>') + '</div>' +
      '<div class="flabel">' + X('analysis.ask') + '</div>' + markBtns(an.guess, 'data-guess');
    var matchMsg = U(c.symbols ? 'anMatchYoung' : 'anMatchOld'), diffMsg = U(c.symbols ? 'anDiffYoung' : 'anDiffOld');
    if (EDIT) {
      out += '<div style="margin-top:12px"><span class="gbtn">' + U('anReveal') + '</span></div>' +
        '<div class="res match">' + U('anMatch') + ' 💪 … ' + matchMsg + '</div><div class="res diff">' + U('anDiff') + ' … ' + diffMsg + '</div><div class="res diff">' + U('anNoMark') + '</div>';
    } else if (!an.shown) {
      out += '<div style="margin-top:12px"><button class="gbtn" data-reveal="' + i + '"' + (an.guess ? '' : ' disabled style="opacity:.5"') + '>' + U('anReveal') + '</button></div>';
    } else {
      if (!tm) out += '<div class="res diff">' + U('anNoMark') + '</div>' + markBtns('', 'data-setmark');
      else if (an.guess === tm) out += '<div class="res match">' + U('anMatch') + ' ' + esc(markLabel(tm)) + '. ' + matchMsg + '</div>';
      else out += '<div class="res diff">' + U('anDiff') + ' ' + esc(markLabel(tm)) + '. ' + diffMsg + '</div>';
    }
    if (EDIT || an.shown) {
      if (c.consequence) out += '<div class="flabel">' + X('analysis.consequence') + '</div><textarea class="answer" style="min-height:3.5em" data-cons="' + i + '">' + esc(an.cons) + '</textarea>';
      out += '<div class="flabel">' + X('analysis.rewrite') + '</div><textarea class="answer" style="min-height:3.5em" data-rew="' + i + '" placeholder="' + esc(u(c.voice ? 'phRewriteVoice' : 'phRewrite')) + '">' + esc(an.rewrite) + '</textarea>' +
        '<div class="flabel">' + U('anNewMark') + '<span class="teacher-tag">' + U('teacherTag') + '</span></div>' + markBtns(an.rmark, 'data-rmark');
    }
    out += '</div>';
    return '<div class="card"><div class="kicker">' + U('kickerAnalysis') + '</div><h1>' + U(c.symbols ? 'anTitleYoung' : 'anTitle') + '</h1>' +
      '<p class="lead">' + U(c.symbols ? 'anLeadYoung' : 'anLead') + '</p>' + tabs + out + '</div>';
  }

  function scrTech() {
    var cards = list('techniques.rows').map(function (r) { return '<div class="tcard"><h3>' + X(r + '.name') + '</h3><div class="when">' + X(r + '.when') + '</div><div class="ex">' + X(r + '.' + sx()) + '</div></div>'; }).join('');
    return '<div class="card"><div class="kicker">' + U('kickerTech') + '</div><h1>' + X('techniques.title') + '</h1><p class="lead">' + X('techniques.intro') + ' ' + U('techReplica') + ' ' + X('techniques.exampleOn') + '</p>' +
      '<div class="tech">' + cards + '</div><div class="rule">' + X('techniques.rule') + '</div></div>';
  }

  function scrStop() {
    var z = C().stop, body = '';
    if (z.kind === 'light') {
      body = '<div class="light">' + list('stop.rows').map(function (r) { var o = getP(full(r)); return '<div class="lrow ' + o.color + '"><div class="lamp"><i></i>' + X(r + '.name') + '</div><div>' + X(r + '.what') + '</div><div><b>' + X(r + '.todo') + '</b></div></div>'; }).join('') + '</div>';
    } else {
      body = '<div class="ztable"><div class="h l">' + X('stop.left') + '</div><div class="h r">' + X('stop.right') + '</div>' +
        list('stop.rows').map(function (r) { return '<div class="l">' + X(r + '.0') + '</div><div class="r">' + X(r + '.1') + '</div>'; }).join('') + '</div>' +
        '<h2>' + U('stopWhat') + '</h2><ol class="steps">' + list('stop.steps').map(function (s) { return '<li>' + X(s) + '</li>'; }).join('') + '</ol>';
    }
    var adults = '';
    if (z.adults) {
      adults = '<h2>' + U('adultsTitle') + '</h2><p class="lead">' + U('adultsLead') + '</p><div class="adults">' +
        [0, 1, 2].map(function (i) { return '<input data-adult="' + i + '" value="' + esc(S.adults[i]) + '" placeholder="' + esc(u('adultPh')) + ' ' + (i + 1) + '">'; }).join('') + '</div>';
    }
    var hl = HELPLINE ? '<div class="helpline">' + U('helpline') + ' ' + esc(HELPLINE) + '</div>' : '';
    return '<div class="card"><div class="kicker">' + U('kickerStop') + '</div><h1>' + X('stop.title') + '</h1>' + body + '<div class="frame">' + X('stop.frame') + '</div>' + hl + adults + '</div>';
  }

  /* ---------- колесо ---------- */
  var PALETTE = ['#37356f', '#5fb289', '#d4807f', '#e0a466', '#4f4c93', '#3f8f68', '#c4686a'];
  function wheelMarksHtml() { return WHEEL_MARKS.map(function (m, i) { return '<button class="mark" data-wm="' + m.id + '">' + X('wheelMarks.' + i + '.label') + '</button>'; }).join(''); }
  function scrWheel() {
    var w = S.wheel, c = C();
    var cur = w.cur != null ? w.cur : null;
    var res;
    if (cur != null) {
      res = '<div class="kicker">' + U('wheelReplica') + ' ' + (cur + 1) + '</div><div class="bubble">' + X('wheel.' + cur + '.t') + '</div>' +
        '<div class="flabel">' + U(c.voice ? 'wheelHowChild' : 'wheelHow') + '<span class="teacher-tag">' + U('teacherTag') + '</span></div><div class="marks">' + wheelMarksHtml() +
        '</div><div style="margin-top:10px"><button class="tbtn" data-wm="skip">' + U('wheelReturn') + '</button></div>';
    } else if (!w.left.length) {
      res = '<div class="bubble">' + U('wheelAllDone') + '</div><p class="lead">' + U('wheelPressNext') + '</p>';
    } else {
      res = '<p class="lead" style="margin:0">' + U('wheelIntro') + '</p>';
    }
    var done = w.done.length ? '<div class="donelist"><div class="flabel">' + U('wheelDone') + ' ' + w.done.length + ' из ' + c.wheel.length + '</div>' +
      w.done.map(function (d) { var mi = -1; WHEEL_MARKS.forEach(function (x, j) { if (x.id === d.m) mi = j; }); return '<div class="drow"><span>' + X('wheel.' + d.i + '.t') + '</span><span class="chip ' + d.m + '">' + (mi >= 0 ? X('wheelMarks.' + mi + '.label') : '') + '</span></div>'; }).join('') + '</div>' : '';
    var all = '';
    if (EDIT) {
      all = '<h2>Все реплики колеса</h2><ol class="steps">' + c.wheel.map(function (x, i) {
        return '<li>' + X('wheel.' + i + '.t') + ' <span class="chip">' + X('wheel.' + i + '.topic') + '</span> <span class="chip ' + (x.type === 'stop' ? 'stop' : x.type === 'yellow' ? 'part' : '') + '">' + (x.type === 'stop' ? 'стоп-зона' : x.type === 'yellow' ? 'на грани' : 'перепалка') + '</span></li>';
      }).join('') + '</ol><div class="marks">' + wheelMarksHtml() + '</div>';
    }
    return '<div class="card"><div class="kicker">' + U('kickerWheel') + '</div><h1>' + U('wheelTitle') + '</h1><div class="wheelwrap">' +
      '<div><div class="wheelbox"><div class="pointer"></div><canvas id="wheel" width="840" height="840"></canvas></div>' +
      '<div style="text-align:center;margin-top:14px"><button class="pbtn" id="spin"' + (cur != null || !w.left.length ? ' disabled' : '') + '>' + U('wheelSpin') + '</button></div></div>' +
      '<div><div class="wres" id="wres">' + res + '</div>' + done + '</div></div>' + all + '</div>';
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
  function resultCol(arr, a, n) {
    return arr.map(function (d, i) {
      var good = (i < 3 && d.mark === 'П') || (i === 3 && d.mark === 'С');
      var cls = good ? ' p' : (d.mark ? ' x' : '');
      var re = (n === 1 && S.an[i].rewrite) ? '<div class="re"><b>' + U('afterAnalysis') + '</b> ' + esc(S.an[i].rewrite) + (S.an[i].rmark ? ' — ' + esc(markLabel(S.an[i].rmark)) : '') + '</div>' : '';
      return '<div class="ritem' + cls + '"><div class="q">' + (i + 1) + '. ' + X(a + 'steps.' + i) + '</div><div><b>' + esc(markLabel(d.mark)) + '</b> — ' + (d.ans ? esc(d.ans) : '<i>' + U('anNoAnswer') + '</i>') + '</div>' + re + '</div>';
    }).join('');
  }
  function wheelCount() { var cnt = { ok: 0, part: 0, no: 0, stop: 0 }; S.wheel.done.forEach(function (d) { cnt[d.m]++; }); return cnt; }
  function wheelSummary() { var cnt = wheelCount(); return WHEEL_MARKS.map(function (m, i) { return raw('wheelMarks.' + i + '.label').toLowerCase() + ' ' + cnt[m.id]; }).join(', '); }
  function scrResults() {
    var c = C(), n1 = score(S.a1), n2 = score(S.a2), s1 = stopOk(S.a1), s2 = stopOk(S.a2);
    var sc = '<div class="score"><div class="sbox"><div>' + U('scoreConf') + '</div><div class="big">' + n1 + ' → ' + n2 + ' <span style="font-size:.5em">' + U('scoreOf3') + '</span></div></div>' +
      '<div class="sbox"><div>' + U('scoreStop') + '</div><div class="big">' + esc(u(s1 ? 'yes' : 'no')) + ' → ' + esc(u(s2 ? 'yes' : 'no')) + '</div></div>' +
      '<div class="sbox"><div>' + U('scoreWheel') + '</div><div class="big">' + S.wheel.done.length + ' <span style="font-size:.5em">' + U('scoreReplicas') + '</span></div><div style="font-size:.8em">' + esc(wheelSummary()) + '</div></div></div>';
    var take = c.takeaway ? '<div class="flabel">' + U('takeawayLabel') + '</div><textarea class="answer" style="min-height:3.5em" id="takeaway" placeholder="' + esc(u('takeawayPh')) + '">' + esc(S.takeaway) + '</textarea>' : '';
    return '<div class="card"><div class="kicker">' + U('kickerResults') + '</div><h1>' + U('resultsTitle') + '</h1>' + sc +
      '<div class="cols"><div><h2>' + U('colBefore') + '</h2>' + resultCol(S.a1, 'attempt1.' + sx() + '.', 1) + '</div><div><h2>' + U('colAfter') + '</h2>' + resultCol(S.a2, 'attempt2.' + sx() + '.', 2) + '</div></div>' +
      take + '<div class="flabel">' + U('commentLabel') + '<span class="teacher-tag">' + U('commentTag') + '</span></div><textarea class="answer" style="min-height:4em" id="comment" placeholder="' + esc(u('commentPh')) + '">' + esc(S.comment) + '</textarea></div>';
  }
  function finalMsg() {
    var n1 = score(S.a1), n2 = score(S.a2), lines = [];
    if (n2 > n1) lines.push(raw(sx() === 'f' ? 'final.betterF' : 'final.better').replace('{n1}', n1).replace('{n2}', n2));
    else lines.push(raw('final.same'));
    if (stopOk(S.a2)) lines.push(raw('final.stop'));
    return lines;
  }
  function scrFinal() {
    var c = C(), msgs;
    if (EDIT) {
      msgs = '<div class="edgroup"><div class="edlbl">Если во второй попытке стало лучше ({n1} и {n2} подставятся числами):</div><div class="msg">' + X(sx() === 'f' ? 'final.betterF' : 'final.better') + '</div>' +
        '<div class="edlbl">Если не изменилось:</div><div class="msg">' + X('final.same') + '</div>' +
        '<div class="edlbl">Дополнительно, если стоп-зона распознана:</div><div class="lead" style="font-size:1.15em;font-weight:600;color:var(--ink)">' + X('final.stop') + '</div></div>';
    } else {
      msgs = finalMsg().map(function (x, i) { return '<div class="' + (i ? 'lead' : 'msg') + '" style="' + (i ? 'font-size:1.15em;font-weight:600;color:var(--ink)' : '') + '">' + esc(x) + '</div>'; }).join('');
    }
    var parent = '';
    if (EDIT) {
      parent = '<div class="edgroup" style="text-align:left"><h2>В PDF для родителя</h2>' +
        '<p><b>' + U('pdfParents') + '</b> · ' + U('pdfTrained') + '</p><ul>' + list('parent.techniques').map(function (p) { return '<li>' + X(p) + '</li>'; }).join('') + '</ul>' +
        '<p><b>' + U('pdfWhenHelp') + '</b> ' + X('parent.stop') + '</p><p><b>' + U('pdfIfTold') + '</b> ' + X('parent.ifTold') + '</p>' +
        '<p class="lead" style="font-size:.85em">Подписи в PDF: ' + U('pdfDate') + ' · ' + U('pdfTeacher') + ' · ' + U('pdfConf') + ' · ' + U('pdfStop') + ' · ' + U('pdfWheel') + ' · ' + U('pdfStepCol') + ' · ' + U('pdfReplicaCol') + ' · ' + U('pdfAnswerCol') + ' · ' + U('pdfMarkCol') + ' · ' + U('pdfMarksLegend') + '</p></div>';
    }
    return '<div class="card final"><img class="final-logo" src="img/leoni.png" alt="Leoni">' + (c.confetti ? '<div style="font-size:2.4em">🎉</div>' : '') + msgs +
      '<div class="actions"><button class="pbtn" id="pdfBtn">' + U('pdfBtn') + '</button><button class="gbtn" id="newBtn">' + U('btnReset') + '</button></div>' +
      '<p class="lead" style="margin-top:18px;font-size:.8em">' + U('pdfNote') + '</p>' + parent + '</div>';
  }

  /* ---------- PDF ---------- */
  function buildReport() {
    var c = C(), st = S.setup, n1 = score(S.a1), n2 = score(S.a2), a1 = 'attempt1.' + sx() + '.', a2 = 'attempt2.' + sx() + '.';
    function tbl(arr, a, withRe) {
      return '<table><tr><th style="width:8%">' + esc(u('pdfStepCol')) + '</th><th style="width:34%">' + esc(u('pdfReplicaCol')) + '</th><th>' + esc(u('pdfAnswerCol')) + '</th><th style="width:16%">' + esc(u('pdfMarkCol')) + '</th></tr>' + arr.map(function (d, i) {
        var re = withRe && S.an[i].rewrite ? '<br><i>' + esc(u('afterAnalysis')) + '</i> ' + esc(S.an[i].rewrite) + (S.an[i].rmark ? ' (' + esc(markLabel(S.an[i].rmark)) + ')' : '') : '';
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(raw(a + 'steps.' + i)) + '</td><td>' + (d.ans ? esc(d.ans) : '—') + re + '</td><td>' + esc(markLabel(d.mark)) + '</td></tr>';
      }).join('') + '</table>';
    }
    var legendTxt = LETTERS.map(function (l) { return emo(l) + ' — ' + raw('marks.' + l + '.full').toLowerCase(); }).join('; ');
    var adults = c.stop.adults && S.adults.some(Boolean) ? '<h2>' + esc(u('adultsTitle')) + '</h2><p>' + S.adults.filter(Boolean).map(esc).join(', ') + '</p>' : '';
    var take = c.takeaway && S.takeaway ? '<h2>' + esc(u('takeawayLabel')) + '</h2><p class="pr-note">' + esc(S.takeaway) + '</p>' : '';
    var com = S.comment ? '<h2>' + esc(u('commentLabel')) + '</h2><p class="pr-note">' + esc(S.comment) + '</p>' : '';
    document.getElementById('print-root').innerHTML =
      '<div class="pr-brand"><img src="img/leoni.png" alt="Leoni"><span>' + esc(u('appTitle')) + ' · ' + esc(c.label) + '</span></div>' +
      '<h1>' + esc(st.child || '—') + '</h1><p>' + esc(u('pdfDate')) + ' ' + esc(st.date) + (st.teacher ? ' · ' + esc(u('pdfTeacher')) + ' ' + esc(st.teacher) : '') + '</p>' +
      '<div class="pr-score"><div><b>' + esc(u('pdfConf')) + '</b><br>' + n1 + ' → ' + n2 + ' ' + esc(u('scoreOf3')) + '</div><div><b>' + esc(u('pdfStop')) + '</b><br>' + esc(u(stopOk(S.a1) ? 'yes' : 'no')) + ' → ' + esc(u(stopOk(S.a2) ? 'yes' : 'no')) + '</div><div><b>' + esc(u('pdfWheel')) + '</b><br>' + S.wheel.done.length + ' ' + esc(u('scoreReplicas')) + ': ' + esc(wheelSummary()) + '</div></div>' +
      '<h2>' + esc(u('kickerA1')) + ' — ' + esc(raw(a1 + 'title')) + '</h2>' + tbl(S.a1, a1, true) +
      '<h2>' + esc(u('kickerA2')) + ' — ' + esc(raw(a2 + 'title')) + '</h2>' + tbl(S.a2, a2, false) +
      '<p style="font-size:9pt;color:#555">' + esc(u('pdfMarksLegend')) + ' ' + esc(legendTxt) + '.</p>' + adults + take + com +
      '<h2>' + esc(u('pdfParents')) + '</h2><p><b>' + esc(u('pdfTrained')) + '</b></p><ul>' + list('parent.techniques').map(function (p) { return '<li>' + esc(raw(p)) + '</li>'; }).join('') + '</ul>' +
      '<p><b>' + esc(u('pdfWhenHelp')) + '</b> ' + esc(raw('parent.stop')) + '</p><p><b>' + esc(u('pdfIfTold')) + '</b> ' + esc(raw('parent.ifTold')) + '</p>' +
      (HELPLINE ? '<p><b>' + esc(u('helpline')) + '</b> ' + esc(HELPLINE) + '</p>' : '');
  }
  function exportPdf() {
    buildReport();
    var old = document.title;
    document.title = u('appTitle') + ' — ' + (S.setup.child || '') + ' — ' + S.setup.date;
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
  function inEditable(t) { return t && t.closest && t.closest('.ed'); }
  screenEl.addEventListener('click', function (e) {
    if (inEditable(e.target)) return;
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
    else if (b.id === 'newBtn' && !EDIT) resetSession(b);
  });
  screenEl.addEventListener('input', function (e) {
    var t = e.target; if (!S || inEditable(t)) return;
    if (t.id === 'ans') { (t.dataset.set === '1' ? S.a1 : S.a2)[+t.dataset.k].ans = t.value; }
    else if (t.dataset.rew != null) S.an[+t.dataset.rew].rewrite = t.value;
    else if (t.dataset.cons != null) S.an[+t.dataset.cons].cons = t.value;
    else if (t.dataset.adult != null) S.adults[+t.dataset.adult] = t.value;
    else if (t.id === 'takeaway') S.takeaway = t.value;
    else if (t.id === 'comment') S.comment = t.value;
    save();
  });
  document.getElementById('progress').addEventListener('click', function (e) { if (inEditable(e.target)) return; var b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go); });
  document.getElementById('back').onclick = function (e) { if (!inEditable(e.target)) nav(-1); };
  document.getElementById('next').onclick = function (e) { if (!inEditable(e.target)) nav(1); };
  document.getElementById('hintsBtn').onclick = function (e) { if (inEditable(e.target)) return; S.hints = !S.hints; save(); renderChrome(); };
  function resetSession(btn) {
    if (btn.dataset.confirm !== '1') { btn.dataset.confirm = '1'; var t = btn.innerHTML; btn.textContent = u('btnResetConfirm'); setTimeout(function () { btn.dataset.confirm = ''; btn.innerHTML = t; }, 3000); return; }
    stopAnims(); clearSaved(); S = null; render();
  }
  document.getElementById('resetBtn').onclick = function (e) { if (EDIT || inEditable(e.target)) return; resetSession(this); };
  document.addEventListener('keydown', function (e) {
    if (!S) return;
    var t = e.target, tag = (t.tagName || '').toLowerCase(), typing = tag === 'textarea' || tag === 'input' || t.isContentEditable;
    if (EDIT && t.isContentEditable) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); t.blur(); }
      if (e.key === 'Escape') { t.blur(); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); nav(1); return; }
    if (typing || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') nav(1);
    else if (e.key === 'ArrowLeft') nav(-1);
    else if (!EDIT && (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р')) { S.hints = !S.hints; save(); renderChrome(); }
    else if (/^[1-5]$/.test(e.key)) setAttemptMark(LETTERS[+e.key - 1]);
  });

  /* ---------- API для редактора ---------- */
  window.TK = {
    getP: getP, setP: setP,
    view: function (age, sex, step, anIdx) {
      if (!S || S.setup.age !== age || S.setup.sex !== sex) S = newSession({ child: 'Ученик', teacher: '', age: age, sex: sex, date: today() });
      S.step = step; S.anIdx = anIdx || 0; S.hints = true; render();
    },
    setup: function () { S = null; render(); },
    state: function () { return S; },
    rerender: function () { render(); }
  };

  if (!EDIT) render();
})();
