// Online play for the GitHub version. No server of our own is needed: PeerJS (js/peerjs.js) introduces the players,
// then every player's browser talks straight to the others.
//  - A room is a 5 letter code. Whoever gets there first "holds the door" and tells newcomers who is inside.
//  - If that player leaves, someone else takes over the door by themselves. Nobody gets kicked.
// net.js does the actual game syncing and only sees window.claude.use('room'), 'user' and 'db' from this file.
'use strict';
(() => {
  if (window.claude && window.claude.use) return; // inside Claude the game already has its own rooms
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', MAX = 8, PRE = 'nolift-v4-', OPT = window.PEEROPT || {};
  const rnd = (n, a) => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => a[v % a.length]).join('');
  const LOW = 'abcdefghijkmnpqrstuvwxyz23456789', clean = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
  const okId = s => typeof s == 'string' && /^[a-z0-9]{12}$/.test(s);
  let by = store.get('nolift-id'); if (!okId(by)) store.set('nolift-id', by = rnd(12, LOW));
  const uid = rnd(12, LOW), fromLink = clean((location.hash.match(/room=(\w+)/) || [])[1]);
  let lastT = null, same_ = 0, code = fromLink.length == 5 ? fromLink : rnd(5, ABC), me = null, door = null, up = false, status = 'Connecting', gen = 0, busy = false, full = false, seq = 0, mine = {}, dirty = 0, lastSend = 0;
  const M = new Map(), peersH = [], connH = [];  // M: id -> { conns, info, seen, seq, door }
  const calls = new Map(), ears = new Map(), mutes = new Set();
  const wrap = (peer, b, presence) => ({ peer, by: b, isMe: peer == uid, sameTab: peer == uid, kind: 'viewer', presence });
  const list = () => [wrap(uid, by, mine), ...[...M.values()].filter(m => m.info).map(m => m.info)];
  const fire = (joined, left, updated) => { const c = { peers: list(), joined, left, updated }; for (const h of peersH) try { h(c); } catch (e) { console.error(e); } };
  const say = (s, on = up) => { status = s; if (on != up) { up = on; for (const h of connH) h(up); } draw(); };

  // ---------- one line to every other player ----------
  const wire = (c, id) => {
    let m = M.get(id); if (!m) { if (M.size >= MAX - 1) { c.on('open', () => { c.send({ full: 1 }); setTimeout(() => c.close(), 400); }); return; } M.set(id, m = { conns: new Set(), info: null, seen: performance.now(), seq: -1, door: false, rtt: 0, et: 0, ea: 0 }); }
    m.conns.add(c); c.on('open', () => { m.seen = performance.now(); dirty = 2; lastT = null; if (Voice.on) Voice.call(id); });
    c.on('data', d => { if (M.get(id) !== m || !d || typeof d != 'object') return; m.seen = performance.now(); if (d.full) { full = true; say('That room is full'); return; } m.door = !!d.o; if (d.bye) return drop(id); { const n = performance.now(); if (Number.isFinite(+d.t)) { m.et = +d.t; m.ea = n; } const e = d.e && d.e[uid]; if (Array.isArray(e)) { const r = n - e[0] - e[1]; if (r >= 0 && r < 5000) m.rtt = m.rtt ? m.rtt + (r - m.rtt) * (r < m.rtt ? .5 : .1) : r; } } const q = +d.q; if (!(q > m.seq) || !d.s || typeof d.s != 'object') return; m.seq = q; if (d.k && m.info) d.s.t = m.info.presence.t; const first = !m.info; m.info = wrap(id, okId(d.b) ? d.b : id, d.s); first ? fire([m.info], [], []) : fire([], [], [m.info]); if (first) draw(); });
    const off = () => { m.conns.delete(c); if (!m.conns.size && M.get(id) === m) drop(id); }; c.on('close', off); c.on('error', off);
  };
  const drop = id => { const m = M.get(id); if (!m) return; M.delete(id); calls.get(id)?.close(); calls.delete(id); ears.get(id)?.remove(); ears.delete(id); for (const c of m.conns) try { c.close(); } catch { } if (m.info) fire([], [m.info], []); draw(); };
  const dial = id => { if (id == uid || M.has(id) || !me || !me.open) return; wire(me.connect('nl-' + id, { reliable: false, serialization: 'json' }), id); };
  const send = () => { const now = performance.now(); if (dirty < 1 && now - lastSend < 900) return; if (now - lastSend < 30) return; dirty = 0; lastSend = now; const e = {}; for (const [id, m] of M) if (m.ea) e[id] = [m.et, Math.round(now - m.ea)]; const same = mine.t === lastT && ++same_ < 12, msg = { q: seq++, b: by, o: door ? 1 : 0, t: Math.round(now), e, s: mine }; if (same && mine.t) { msg.k = 1; msg.s = { ...mine, t: null }; } else { lastT = mine.t; same_ = 0; }
    for (const [id, m] of M) { if (now - m.seen > 9000) { drop(id); continue; } for (const c of m.conns) if (c.open) { if ((c.dataChannel?.bufferedAmount || 0) < 60000) try { c.send(msg); } catch { } break; } } };
  setInterval(send, 25);

  // ---------- voice. Each person who turns their mic on calls everyone else, one way ----------
  const Voice = window.Voice = { on: false, wait: false, talking: false, stream: null,
    async toggle() { if (this.wait) return; if (this.on) { this.on = false; this.talking = false; for (const c of calls.values()) c.close(); calls.clear(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.show(); return; }
      if (!navigator.mediaDevices?.getUserMedia) return this.fail('This browser can\'t use a mic here'); this.wait = true; this.show(); try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) { this.wait = false; return this.fail(e.name == 'NotAllowedError' ? 'Your browser blocked the mic. Allow it next to the address bar' : 'No microphone found'); }
      this.wait = false; this.on = true; for (const id of M.keys()) this.call(id); this.meter(); this.show(); },
    fail(t) { this.on = this.wait = false; if (typeof Party != 'undefined') Party.say('', t); this.show(); },
    show() { if (typeof Net != 'undefined') Net.tick(1); if (typeof state != 'undefined') { if (state == 'menu') UI.net(); else Hud.pop(this.wait ? 'Waiting for the mic' : this.on ? 'Mic on' : 'Mic off', 0, 0); } },
    call(id) { if (!this.stream || !me?.open || calls.has(id)) return; const c = me.call('nl-' + id, this.stream); if (!c) return; calls.set(id, c); const off = () => { if (calls.get(id) === c) calls.delete(id); }; c.on('close', off); c.on('error', off); },
    hear(c) { const id = String(c.peer).replace(/^nl-/, ''); if (!M.has(id)) { c.close(); return; } c.answer(); c.on('stream', s => { let a = ears.get(id); if (!a) { a = document.createElement('audio'); a.autoplay = true; a.dataset.p = id; document.body.append(a); ears.set(id, a); } a.srcObject = s; a.muted = mutes.has(id); a.play().catch(() => addEventListener('pointerdown', () => a.play(), { once: true })); }); },
    mute(id, on) { on ? mutes.add(id) : mutes.delete(id); const a = ears.get(id); if (a) a.muted = on; },
    meter() { try { const x = new AudioContext(), n = x.createAnalyser(), d = new Float32Array(n.fftSize = 512), s = this.stream; x.createMediaStreamSource(s).connect(n); let hold = 0; const t = setInterval(() => { if (this.stream !== s) { clearInterval(t); x.close(); return; } n.getFloatTimeDomainData(d); let e = 0; for (const v of d) e += v * v; if (Math.sqrt(e / d.length) > .012) hold = 5; else hold--; const k = hold > 0; if (k != this.talking) { this.talking = k; Net.tick(1); } }, 90); } catch { } } };

  // ---------- the door ----------
  const knock = g => new Promise(done => { let over = false; const end = r => { if (over) return; over = true; clearTimeout(t); me.off('error', bad); try { c.close(); } catch { } done(r); }, bad = e => { if (e.type == 'peer-unavailable' && String(e.message).includes(PRE + code)) end('empty'); }, c = me.connect(PRE + code, { reliable: true, serialization: 'json', metadata: uid }), t = setTimeout(() => end('quiet'), 9000); me.on('error', bad);
    c.on('data', d => { if (g != gen) return end('old'); for (const id of (Array.isArray(d?.in) ? d.in : []).slice(0, MAX)) if (okId(id)) dial(id); end('in'); }); });
  const hold = g => new Promise(done => { const d = new Peer(PRE + code, OPT); let r = false; const end = v => { if (!r) { r = true; done(v); } }; setTimeout(() => { if (!r) d.destroy(); end(false); }, 9000);
    d.on('open', () => { if (g != gen || r) { d.destroy(); return end(false); } door = d; dirty = 2; end(true); });
    d.on('connection', c => c.on('open', () => { c.send({ in: [uid, ...[...M].filter(([, m]) => m.info).map(([id]) => id)] }); setTimeout(() => c.close(), 5000); }));
    d.on('disconnected', () => { if (!d.destroyed) setTimeout(() => { if (!d.destroyed && d.disconnected) try { d.reconnect(); } catch { } }, 1500); });
    d.on('error', e => { if (['unavailable-id', 'invalid-id'].includes(e.type) || !r) { d.destroy(); if (door == d) door = null; end(false); } }); });
  const settle = async () => { if (busy || full || !me || !me.open || door && !door.destroyed) return; if ([...M.values()].some(m => m.door)) return; busy = true; const g = gen;
    try { const r = await knock(g); if (g == gen) { if (r == 'in') say('Connected', true); else if (r == 'empty' && await hold(g) && g == gen) say('Connected', true); else if (g == gen && !up) say('Still looking for the room'); } } finally { busy = false; } };
  setInterval(settle, 2500);

  const start = () => { if (typeof Peer == 'undefined') return say('Online play could not load'); me = new Peer('nl-' + uid, OPT);
    me.on('open', () => { say('Connected to the network', up); settle(); });
    me.on('connection', c => { const id = String(c.peer).replace(/^nl-/, ''); if (okId(id) && id != uid && c.metadata != 'x') wire(c, id); else c.close(); });
    me.on('call', c => Voice.hear(c)); me.on('disconnected', () => { if (!me.destroyed) setTimeout(() => { if (!me.destroyed && me.disconnected) try { me.reconnect(); } catch { } }, 2000); });
    me.on('error', e => { if (e.type == 'browser-incompatible') return say('This browser can\'t do online play'); if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type) && !M.size) say('Can\'t reach the network. Trying again', false); if (me.destroyed) setTimeout(start, 4000); }); };
  const leave = () => { gen++; for (const m of M.values()) for (const c of m.conns) if (c.open) try { c.send({ bye: 1 }); } catch { } const ids = [...M.keys()]; setTimeout(() => ids.forEach(id => drop(id)), 60); if (door) { door.destroy(); door = null; } full = false; };
  const enter = v => { v = clean(v); if (v.length != 5 || v == code) return v == code; if (typeof Net != 'undefined' && Net.live) Net.leave(); leave(); if (typeof Party != 'undefined') Party.fresh(); code = v; hash(); say('Joining', false); setTimeout(settle, 300); return true; };
  const hash = () => { try { history.replaceState(null, '', '#room=' + code); } catch { } };
  addEventListener('hashchange', () => { const v = clean((location.hash.match(/room=(\w+)/) || [])[1]); if (v.length == 5) enter(v); });
  addEventListener('pagehide', () => { leave(); me?.destroy(); }); addEventListener('pageshow', e => { if (e.persisted) location.reload(); });

  // ---------- what net.js uses ----------
  const room = { presence: async p => { for (const k in p) p[k] === null ? delete mine[k] : mine[k] = p[k]; dirty = 1; }, onPeers: h => { peersH.push(h); setTimeout(() => h({ peers: list(), joined: list(), left: [], updated: [] }), 0); return () => { }; }, peers: list, onConnection: h => { connH.push(h); setTimeout(() => h(up), 0); }, connected: () => up };
  const nm = i => { let h = 7; for (const c of String(i)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'Player' + (10 + h % 90); };
  const user = { id: async () => by, me: async () => ({ name: nm(by) }), can: async () => true, profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: nm(i) }])) };
  // the leaderboard on GitHub lives in this browser: you, and every friend you have played with
  const rd = () => store.get('nolift-board', {}) || {}, subs = [], snap = () => ({ docs: Object.entries(rd()).map(([id, v]) => ({ id, exists: true, data: () => v })) });
  const db = { collection: () => ({ orderBy() { return this; }, limit() { return this; }, onSnapshot(f) { subs.push(f); setTimeout(() => f(snap()), 0); } }), doc: p => ({ set: async v => { const d = rd(); d[p.split('/')[1]] = v; store.set('nolift-board', d); subs.forEach(f => f(snap())); } }) };
  window.claude = { use: async n => ({ room, user, db })[n] || null };

  // ---------- the room box on the Friends screen ----------
  let box; const $1 = q => box.querySelector(q);
  function draw() { if (!box) return; $1('b').textContent = code; $1('.st').textContent = full ? 'That room is full. It holds ' + MAX + ' players.' : up ? 'Send the link or read out the code.' : status + '.'; }
  const build = () => { const at = document.querySelector('#who2'); if (!at) return; document.querySelector('#shr')?.remove(); const css = document.createElement('style'); css.textContent = '#rm{margin:8px 0 14px}#rm .rc{display:flex;align-items:center;gap:12px;flex-wrap:wrap}#rm b{font:italic 800 40px/1 "Barlow Condensed",sans-serif;letter-spacing:.06em;user-select:text}#rm form{display:flex;gap:8px;margin-top:9px}#rm input{flex:1;min-width:0;text-transform:uppercase;letter-spacing:.08em}#rm input::placeholder{text-transform:none;letter-spacing:0}#rm button{font:600 16px/1 "Barlow Condensed",sans-serif;color:inherit;background:#ffffff1c;border:0;padding:0 16px;min-height:40px;border-radius:5px;cursor:pointer}#rm button:hover{background:#ffffff30}#rm .st{margin:5px 0 0;font-size:14px;opacity:.75}'; document.head.append(css);
    box = document.createElement('div'); box.id = 'rm'; box.innerHTML = '<div class="rc"><b aria-label="Room code"></b><button type="button">Copy invite link</button></div><p class="st" aria-live="polite"></p><form><input maxlength="5" autocomplete="off" spellcheck="false" aria-label="Friend\'s room code" placeholder="Join a code"><button>Join</button></form>'; at.before(box); const inp = $1('input'); inp.className = 'rmi'; const n = document.querySelector('#nick'); if (n) { const s = getComputedStyle(n); for (const k of ['font', 'color', 'background', 'border', 'borderRadius', 'padding', 'height']) inp.style[k] = s[k]; inp.style.height = '40px'; inp.style.fontSize = '18px'; }
    const cb = $1('.rc button'); cb.onclick = async () => { const u = location.href.split('#')[0] + '#room=' + code; let ok = true; try { await navigator.clipboard.writeText(u); } catch { ok = false; } if (ok) { cb.textContent = 'Link copied'; setTimeout(() => cb.textContent = 'Copy invite link', 1800); } else prompt('Copy this link', u); };
    $1('form').onsubmit = e => { e.preventDefault(); if (enter(inp.value)) { inp.value = ''; inp.blur(); } else { $1('.st').textContent = 'Room codes have 5 letters or numbers.'; } }; draw(); };
  addEventListener('load', () => { build(); hash(); start(); if (fromLink.length == 5) { const t = setInterval(() => { if (typeof state != 'undefined' && state == 'menu' && document.body.classList.contains('ready')) { clearInterval(t); UI.tab('friends'); } }, 200); } });
  window.Online = { get code() { return code; }, get up() { return up; }, get door() { return !!door; }, ping(id) { return Math.round(M.get(id)?.rtt || 0); }, solo() { enter(rnd(5, ABC)); }, get size() { return [...M.values()].filter(m => m.info).length + 1; }, enter };
})();
