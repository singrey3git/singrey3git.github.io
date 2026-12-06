// Хранение и живая связь «учитель ↔ ученик».
//  - DemoBackend: всё в этом браузере (localStorage + BroadcastChannel между вкладками);
//  - SupabaseBackend: настоящая база, ученик заходит со своего устройства.
(function (global) {
  'use strict';
  var ALPH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function makeCode() { var s = ''; for (var i = 0; i < 8; i++) s += ALPH[Math.floor(Math.random() * ALPH.length)]; return s; }
  var ERR = {
    room_not_found: 'Урок с такой ссылкой не найден. Проверьте ссылку у учителя.',
    too_big: 'Слишком много данных для сохранения.'
  };
  function nice(e) {
    var m = (e && (e.message || e.msg)) || String(e || '');
    for (var k in ERR) if (m.indexOf(k) >= 0) return new Error(ERR[k]);
    if (/Anonymous sign-ins are disabled/i.test(m)) return new Error('В Supabase не включён анонимный вход (Authentication → Sign In / Providers → Allow anonymous sign-ins).');
    if (/lesson_rooms|lesson_get|lesson_save|schema cache|does not exist/i.test(m)) return new Error('В Supabase ещё не создана таблица уроков: выполните файл supabase.sql в SQL Editor.');
    if (/Failed to fetch|NetworkError/i.test(m)) return new Error('Нет связи с сервером. Проверьте интернет.');
    return new Error(m || 'Что-то пошло не так.');
  }
  function empty() { return { s: {}, t: {} }; }

  /* ================= Демо ================= */
  function DemoBackend() {
    var KEY = 'lessondemo:v1';
    function load() { try { return JSON.parse(localStorage.getItem(KEY)) || { me: null, rooms: {} }; } catch (e) { return { me: null, rooms: {} }; } }
    function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
    function wait(v) { return new Promise(function (r) { setTimeout(function () { r(v); }, 40); }); }
    return {
      mode: 'demo',
      getUser: function () { var d = load(); return wait(d.me ? { id: 'demo', name: d.me } : null); },
      signIn: function (name) { var d = load(); d.me = name.trim(); save(d); return wait({ id: 'demo', name: d.me }); },
      signOut: function () { var d = load(); d.me = null; save(d); return wait(true); },
      listRooms: function () {
        var d = load();
        return wait(Object.keys(d.rooms).map(function (k) { return d.rooms[k]; }).sort(function (a, b) { return b.created_at < a.created_at ? -1 : 1; }));
      },
      createRoom: function (name) {
        var d = load(), code; do { code = makeCode(); } while (d.rooms[code]);
        d.rooms[code] = { code: code, student_name: name, lesson: 'antarktida', state: empty(), priv: {}, created_at: new Date().toISOString() };
        save(d); return wait(d.rooms[code]);
      },
      deleteRoom: function (code) { var d = load(); delete d.rooms[code]; save(d); return wait(true); },
      loadTeacher: function (code) { var r = load().rooms[code]; return r ? wait(r) : Promise.reject(nice('room_not_found')); },
      loadStudent: function (code) {
        var r = load().rooms[code];
        return r ? wait({ code: r.code, student_name: r.student_name, state: r.state }) : Promise.reject(nice('room_not_found'));
      },
      saveStudent: function (code, s) { var d = load(); if (d.rooms[code]) { d.rooms[code].state.s = s; save(d); } return wait(true); },
      saveTeacher: function (code, t, priv) { var d = load(); if (d.rooms[code]) { d.rooms[code].state.t = t; d.rooms[code].priv = priv; save(d); } return wait(true); },
      channel: function (code, role, h) {
        var bc = null, seen = {}, me = role + ':' + Math.random().toString(36).slice(2, 7);
        try { bc = new BroadcastChannel('lesson-' + code); } catch (e) {}
        function onMsg(m) {
          if (!m || m.from === me) return;
          if (m.event === 'ping') { seen[m.role] = Date.now(); return; }
          if (h.on) h.on(m.event, m.payload);
        }
        if (bc) bc.onmessage = function (e) { onMsg(e.data); };
        function ping() {
          if (bc) bc.postMessage({ event: 'ping', role: role, from: me });
          var now = Date.now(), list = Object.keys(seen).filter(function (k) { return now - seen[k] < 6000; });
          if (h.onPresence) h.onPresence(list);
        }
        var t = setInterval(ping, 2000); ping();
        if (h.onStatus) h.onStatus('live');
        return {
          send: function (event, payload) { if (bc) bc.postMessage({ event: event, payload: payload, from: me }); },
          close: function () { clearInterval(t); if (bc) bc.close(); }
        };
      }
    };
  }

  /* ================= Supabase ================= */
  function SupabaseBackend(url, key) {
    var sb = global.supabase.createClient(url, key, { auth: { persistSession: true, storageKey: 'eg-auth' } });
    function ok(r) { if (r.error) throw nice(r.error); return r.data; }
    function toUser(u) { return u ? { id: u.id, name: (u.user_metadata && u.user_metadata.name) || 'Учитель' } : null; }
    return {
      mode: 'supabase',
      getUser: function () { return sb.auth.getSession().then(function (r) { return toUser(r.data && r.data.session && r.data.session.user); }); },
      signIn: function (name) {
        name = name.trim();
        return sb.auth.getSession().then(function (r) {
          var u = r.data && r.data.session && r.data.session.user;
          if (u) return sb.auth.updateUser({ data: { name: name } }).then(function (x) { return toUser(ok(x).user); });
          return sb.auth.signInAnonymously({ options: { data: { name: name } } }).then(function (x) { return toUser(ok(x).user); });
        }).catch(function (e) { throw nice(e); });
      },
      signOut: function () { return sb.auth.signOut(); },
      listRooms: function () {
        return sb.from('lesson_rooms').select('code,student_name,lesson,created_at,updated_at,state').order('created_at', { ascending: false }).then(ok);
      },
      createRoom: function (name) {
        function attempt(n) {
          return sb.from('lesson_rooms').insert({ code: makeCode(), student_name: name, lesson: 'antarktida' }).select().single().then(function (r) {
            if (r.error && r.error.code === '23505' && n < 5) return attempt(n + 1);
            return ok(r);
          });
        }
        return attempt(0);
      },
      deleteRoom: function (code) { return sb.from('lesson_rooms').delete().eq('code', code).then(ok); },
      loadTeacher: function (code) {
        return sb.from('lesson_rooms').select('*').eq('code', code).maybeSingle().then(function (r) { var d = ok(r); if (!d) throw nice('room_not_found'); return d; });
      },
      loadStudent: function (code) {
        return sb.rpc('lesson_get', { p_code: code }).then(function (r) { var d = ok(r); if (!d) throw nice('room_not_found'); return d; });
      },
      saveStudent: function (code, s) { return sb.rpc('lesson_save_student', { p_code: code, p_s: s }).then(ok); },
      saveTeacher: function (code, t, priv) { return sb.rpc('lesson_save_teacher', { p_code: code, p_t: t, p_priv: priv }).then(ok); },
      channel: function (code, role, h) {
        var ch = sb.channel('lesson:' + code, { config: { broadcast: { self: false }, presence: { key: role + ':' + Math.random().toString(36).slice(2, 7) } } });
        ['state', 'live', 'hello'].forEach(function (ev) {
          ch.on('broadcast', { event: ev }, function (m) { if (h.on) h.on(ev, m.payload); });
        });
        ch.on('presence', { event: 'sync' }, function () {
          var st = ch.presenceState(), list = [];
          Object.keys(st).forEach(function (k) { var r = k.split(':')[0]; if (list.indexOf(r) < 0) list.push(r); });
          if (h.onPresence) h.onPresence(list.filter(function (r) { return r !== role; }));
        });
        ch.subscribe(function (status) {
          if (status === 'SUBSCRIBED') ch.track({ role: role, at: Date.now() });
          if (h.onStatus) h.onStatus(status === 'SUBSCRIBED' ? 'live' : status === 'CLOSED' ? 'off' : 'wait');
        });
        return {
          send: function (event, payload) { ch.send({ type: 'broadcast', event: event, payload: payload }); },
          close: function () { sb.removeChannel(ch); }
        };
      }
    };
  }

  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Не удалось загрузить библиотеку Supabase.')); };
      document.head.appendChild(s);
    });
  }

  global.Backend = {
    init: function () {
      var c = global.APP_CONFIG || {}, demo = /[?&]demo=1/.test(location.search);
      if (!demo && c.SUPABASE_URL && c.SUPABASE_KEY) {
        return loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.75.0/dist/umd/supabase.js')
          .then(function () { return SupabaseBackend(c.SUPABASE_URL, c.SUPABASE_KEY); });
      }
      return Promise.resolve(DemoBackend());
    }
  };
})(window);
