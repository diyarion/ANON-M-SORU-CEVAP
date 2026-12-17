const express = require('express'), http = require('http'), { Server } = require('socket.io');
const app = express(), server = http.createServer(app), io = new Server(server);
app.use(express.static('public'));

const rooms = new Map();
const MIN_PLAYERS = 3, MAX_PLAYERS = 15;

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const clamp = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v) || a));
function newCode() {
  const c = 'ABCDEFGHJKLMNPRSTUVYZ23456789'; let r;
  do { r = Array.from({ length: 4 }, () => c[Math.random() * c.length | 0]).join(''); } while (rooms.has(r));
  return r;
}

// Odanın herkese açık görünümü (kim ne yazdı bilgisi ASLA burada yok)
const pub = r => ({
  code: r.code, host: r.host, phase: r.phase, set: r.set,
  left: Math.max(0, r.end - Date.now()), total: r.total, cur: r.cur,
  players: [...r.players.values()].map(p => ({ id: p.id, name: p.name, on: p.on, done: p.done }))
});
const sync = r => io.to(r.code).emit('room', pub(r));
const sendQueue = (r, p) => io.to(p.sid).emit('queue', (r.queues[p.id] || []).slice(p.n));

function setTimer(r, sec) {
  clearTimeout(r.timer);
  r.total = sec * 1000; r.end = Date.now() + r.total;
  const ph = r.phase;
  r.timer = setTimeout(() => { if (r.phase === ph) advance(r); }, r.total + 300);
}

function startWrite(r) {
  r.phase = 'write'; r.questions = []; r.answers = {}; r.queues = {}; r.cur = null;
  r.players.forEach(p => { p.done = false; p.n = 0; });
  setTimer(r, r.set.write); sync(r);
}

function startAnswer(r) {
  r.phase = 'answer'; r.queues = {}; let max = 0;
  r.players.forEach(p => {
    // Herkese kendi sorusu hariç, kendine özel karışık sıra
  const q = shuffle(r.questions).map(x => ({ id: x.id, text: x.text }));
    r.queues[p.id] = q; p.n = 0; p.done = q.length === 0; max = Math.max(max, q.length);
  });
  if (!max) return startReveal(r);
  setTimer(r, r.set.answer * max); sync(r);
  r.players.forEach(p => p.on && sendQueue(r, p));
}

function startReveal(r) {
  clearTimeout(r.timer); r.end = 0; r.total = 0; r.phase = 'reveal';
  r.order = shuffle(r.questions); r.i = -1; nextReveal(r);
}

function nextReveal(r) {
  r.i++;
  if (r.i >= r.order.length) { r.phase = 'end'; r.cur = null; return sync(r); }
  const q = r.order[r.i];
  r.cur = { i: r.i, total: r.order.length, q: q.text, a: shuffle((r.answers[q.id] || []).map(x => x.text)) };
  sync(r);
}

function advance(r) {
  clearTimeout(r.timer);
  if (r.phase === 'write') startAnswer(r); else if (r.phase === 'answer') startReveal(r);
}

// Çevrimiçi herkes bitirdiyse hemen ilerle (çıkanlar beklenmez)
function check(r) {
  if (r.phase !== 'write' && r.phase !== 'answer') return sync(r);
  const act = [...r.players.values()].filter(p => p.on);
  if (act.length && act.every(p => p.done)) advance(r); else sync(r);
}

function drop(s, hard) {
  const { code, uid } = s.data || {}; const r = rooms.get(code); if (!r) return;
  const p = r.players.get(uid); if (!p || p.sid !== s.id) return;
  if (hard || r.phase === 'lobby') r.players.delete(uid); else p.on = false;
  const online = [...r.players.values()].filter(x => x.on);
  if (!online.length) {
    clearTimeout(r.timer);
    setTimeout(() => { if (![...r.players.values()].some(x => x.on)) rooms.delete(code); }, 60000);
    return;
  }
  if (!r.players.get(r.host)?.on) r.host = online[0].id;
  check(r);
}

io.on('connection', s => {
  const enter = (r, p) => {
    s.data = { code: r.code, uid: p.id }; s.join(r.code); p.on = true; p.sid = s.id;
    sync(r); if (r.phase === 'answer') sendQueue(r, p);
  };
  const add = (r, uid, name) => { const p = { id: uid, name, on: true, done: false, n: 0, sid: s.id }; r.players.set(uid, p); return p; };
  const ctx = () => { const r = rooms.get(s.data?.code); return r ? [r, r.players.get(s.data.uid)] : []; };

  s.on('create', ({ name, uid }, ack) => {
    name = clean(name, 16); if (!name || !uid) return ack({ ok: 0, err: 'İsim gerekli' });
    const r = { code: newCode(), host: uid, phase: 'lobby', set: { write: 120, answer: 45 }, players: new Map(),
      end: 0, total: 0, questions: [], answers: {}, queues: {}, cur: null };
    rooms.set(r.code, r); enter(r, add(r, uid, name)); ack({ ok: 1, code: r.code });
  });

  s.on('join', ({ name, code, uid }, ack) => {
    const r = rooms.get(String(code || '').toUpperCase().trim());
    if (!r) return ack({ ok: 0, err: 'Oda bulunamadı' });
    const old = r.players.get(uid);
    if (old) { enter(r, old); return ack({ ok: 1, code: r.code }); } // yeniden bağlanma
    name = clean(name, 16);
    if (!name) return ack({ ok: 0, err: 'İsim gerekli' });
    if (r.phase !== 'lobby') return ack({ ok: 0, err: 'Oyun çoktan başladı' });
    if (r.players.size >= MAX_PLAYERS) return ack({ ok: 0, err: 'Oda dolu' });
    if ([...r.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase())) return ack({ ok: 0, err: 'Bu isim odada kullanılıyor' });
    enter(r, add(r, uid, name)); ack({ ok: 1, code: r.code });
  });

  s.on('settings', ({ write, answer }) => {
    const [r] = ctx(); if (!r || r.phase !== 'lobby' || r.host !== s.data.uid) return;
    r.set = { write: clamp(write, 30, 300), answer: clamp(answer, 15, 180) }; sync(r);
  });

  s.on('start', () => {
    const [r] = ctx(); if (!r || r.phase !== 'lobby' || r.host !== s.data.uid) return;
    if ([...r.players.values()].filter(p => p.on).length < MIN_PLAYERS) return;
    startWrite(r);
  });

  s.on('q', ({ text }) => {
    const [r, p] = ctx(); text = clean(text, 200);
    if (!r || !p || r.phase !== 'write' || p.done || !text) return;
    r.questions.push({ id: r.questions.length + 1, by: p.id, text }); p.done = true; check(r);
  });

  s.on('a', ({ id, text }) => {
    const [r, p] = ctx(); if (!r || !p || r.phase !== 'answer') return;
    const item = (r.queues[p.id] || [])[p.n]; if (!item || item.id !== id) return;
    text = clean(text, 300);
    if (text) (r.answers[id] = r.answers[id] || []).push({ by: p.id, text }); // 'by' sadece sunucuda, istemciye gitmez
    p.n++; if (p.n >= r.queues[p.id].length) p.done = true; check(r);
  });

  s.on('next', () => { const [r] = ctx(); if (r && r.phase === 'reveal' && r.host === s.data.uid) nextReveal(r); });

  s.on('again', () => {
    const [r] = ctx(); if (!r || r.phase !== 'end' || r.host !== s.data.uid) return;
    r.phase = 'lobby'; r.questions = []; r.answers = {}; r.cur = null; r.players.forEach(p => { p.done = false; });
    r.players.forEach((p, id) => { if (!p.on) r.players.delete(id); }); sync(r);
  });

  s.on('leave', () => { drop(s, true); s.leave(s.data?.code); s.data = {}; });
  s.on('disconnect', () => drop(s, false));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Oyun hazır → http://localhost:${PORT}`));
