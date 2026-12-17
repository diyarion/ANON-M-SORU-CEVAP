const s = io(), $ = id => document.getElementById(id);
const esc = t => { const d = document.createElement('div'); d.textContent = t; return d.innerHTML; };
const uid = sessionStorage.uid || (sessionStorage.uid = Math.random().toString(36).slice(2) + Date.now().toString(36));
let R = null, Q = [], end = 0, total = 0, lastKey = '';

const show = id => document.querySelectorAll('.screen').forEach(e => e.classList.toggle('on', e.id === id));
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2500); }

// ---- Giriş ----
$('name').value = localStorage.name || '';
function go(ev, code) {
  const name = $('name').value.trim();
  if (!name) return toast('Önce ismini yaz');
  if (ev === 'join' && !code.trim()) return toast('Oda kodunu yaz');
  localStorage.name = name;
  s.emit(ev, { name, code, uid }, r => { if (!r.ok) return toast(r.err); sessionStorage.code = r.code; });
}
$('create').onclick = () => go('create');
$('join').onclick = () => go('join', $('codeIn').value);
$('codeIn').onkeydown = e => { if (e.key === 'Enter') $('join').click(); };
$('code').onclick = () => { navigator.clipboard?.writeText(R.code); toast('Kod kopyalandı'); };
document.querySelectorAll('.leave').forEach(b => b.onclick = leave);
function leave() { s.emit('leave'); sessionStorage.removeItem('code'); R = null; Q = []; lastKey = ''; render(); }

// Bağlantı koparsa aynı odaya otomatik dön
s.on('connect', () => {
  if (sessionStorage.code && localStorage.name)
    s.emit('join', { name: localStorage.name, code: sessionStorage.code, uid }, r => {
      if (!r.ok) { sessionStorage.removeItem('code'); R = null; render(); }
    });
});
s.on('room', r => { R = r; end = Date.now() + r.left; total = r.total; if (r.phase !== 'answer') Q = []; render(); });
s.on('queue', q => { Q = q; render(); });

// ---- Lobi ----
$('wt').onchange = $('at').onchange = () => s.emit('settings', { write: $('wt').value, answer: $('at').value });
$('start').onclick = () => s.emit('start');
$('again').onclick = () => s.emit('again');
$('next').onclick = () => s.emit('next');

// ---- Soru yazma ----
$('qIn').oninput = () => $('qc').textContent = $('qIn').value.length;
$('qSend').onclick = () => {
  const text = $('qIn').value.trim(); if (!text) return toast('Önce bir soru yaz');
  s.emit('q', { text });
};

// ---- Cevaplama ----
function sendA(text) {
  if (!Q.length) return;
  s.emit('a', { id: Q[0].id, text }); Q.shift(); render();
}
$('aSend').onclick = () => { const t = $('aIn').value.trim(); if (!t) return toast('Cevap boş olamaz, istersen "Atla"'); sendA(t); };
$('aSkip').onclick = () => sendA('');

// ---- Ekran seçimi ----
function chips(el, mark) {
  el.innerHTML = R.players.map(p =>
    `<span class="chip ${p.on ? '' : 'off'} ${mark && p.done && p.on ? 'ok' : ''}">${esc(p.name)}${p.id === R.host ? ' 👑' : ''}${mark && p.done && p.on ? ' ✓' : ''}</span>`).join('');
}

function render() {
  if (!R) { $('code').hidden = true; $('bar').style.opacity = 0; return show('home'); }
  $('code').hidden = false; $('code').textContent = R.code;
  const me = R.players.find(p => p.id === uid) || {}, isHost = R.host === uid;
  let view = 'lobby';
  if (R.phase === 'write') view = me.done ? 'wait' : 'write';
  else if (R.phase === 'answer') view = Q.length ? 'answer' : 'wait';
  else if (R.phase === 'reveal') view = 'reveal';
  else if (R.phase === 'end') view = 'end';

  // Yazı alanları sadece ekran/soru değişince sıfırlansın (başkaları gönderince silinmesin)
  const key = view + (view === 'answer' ? Q[0].id : '') + (R.cur ? R.cur.i : '') + R.phase;
  const fresh = key !== lastKey; lastKey = key;
  show(view);

  if (view === 'lobby') {
    chips($('lobbyChips'), false);
    const n = R.players.filter(p => p.on).length;
    $('lobbyHint').textContent = n < 3 ? `Başlamak için en az 3 kişi gerekli (şu an ${n}). Kodu arkadaşlarına gönder: ${R.code}` : `${n} kişi hazır.`;
    $('setBox').style.display = isHost ? 'grid' : 'none';
    if (document.activeElement !== $('wt')) $('wt').value = R.set.write;
    if (document.activeElement !== $('at')) $('at').value = R.set.answer;
    $('start').style.display = isHost ? '' : 'none'; $('start').disabled = n < 3;
  }
  if (view === 'write' && fresh) { $('qIn').value = ''; $('qc').textContent = 0; $('qIn').focus(); }
  if (view === 'answer') {
    $('aQ').textContent = Q[0].text;
    const all = R.cur ? 0 : (Q.length);
    $('aProg').textContent = `${Q.length} soru kaldı`;
    if (fresh) { $('aIn').value = ''; $('aIn').focus(); }
  }
  if (view === 'wait') {
    $('waitTitle').textContent = R.phase === 'write' ? 'Soruların toplanıyor…' : 'Diğerleri cevaplıyor…';
    chips($('waitChips'), true);
  }
  if (view === 'reveal') {
    const c = R.cur;
    $('rProg').textContent = `Soru ${c.i + 1} / ${c.total}`;
    $('rQ').textContent = c.q;
    if (fresh) $('rA').innerHTML = c.a.length
      ? c.a.map((t, i) => `<div class="note" style="animation-delay:${i * 120}ms">${esc(t)}</div>`).join('')
      : '<div class="none">Kimse cevap yazmadı 😶</div>';
    $('next').style.display = isHost ? '' : 'none';
    $('next').textContent = c.i + 1 >= c.total ? 'Bitir' : 'Sonraki soru';
    $('nextHint').textContent = isHost ? '' : 'Sonraki soruya oda kurucusu geçer.';
    scrollTo({ top: 0, behavior: 'smooth' });
  }
  if (view === 'end') $('again').style.display = isHost ? '' : 'none';
}

// ---- Geri sayım ----
setInterval(() => {
  const bar = $('bar');
  if (!R || !total || (R.phase !== 'write' && R.phase !== 'answer')) { bar.style.opacity = 0; document.querySelectorAll('.tm').forEach(e => e.textContent = ''); return; }
  const left = Math.max(0, end - Date.now()), sec = Math.ceil(left / 1000);
  bar.style.opacity = 1; bar.firstElementChild.style.width = (left / total * 100) + '%';
  bar.classList.toggle('low', sec <= 10);
  const t = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  document.querySelectorAll('.tm').forEach(e => e.textContent = t);
}, 250);

render();
