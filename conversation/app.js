{
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const app = $('#app');
let L = [], X = [], by = {}, uniq = [];          // 과, 문장, id로 찾기, 겹치는 문장을 뺀 목록

/* ---------- 기록 ---------- */
const KEY = 'jp30', GAP = [0, 2, 4, 8, 16, 32, 64];
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
let P = {}, S = {rate: 1, rep: 1, hide: ['kj'], last: 1, t: 0};
try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); P = v.P || {}; S = {...S, ...v.S}; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({P, S})); } catch {} };
let col = null; const dirty = new Set(); let timer = 0, busy = false;
const lessonOf = id => id.split('-')[0];
function docOf(n) { const o = {}; for (const k in P) if (lessonOf(k) === n) o['n' + k.split('-')[1]] = P[k]; return {p: o}; }
function save(n) {
  keep(); dirty.add(n); clearTimeout(timer); timer = setTimeout(flush, 1200);
}
async function flush() {
  if (!col || busy) return; busy = true;
  while (dirty.size) {
    const n = [...dirty][0]; dirty.delete(n);
    try { await col.doc('u' + n).set(n === 'set' ? {s: S} : docOf(n)); } catch { dirty.add(n); break; }
  }
  busy = false;
}
async function sync() {
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const c = db.collection('data/users/' + id), snap = await c.get();
    if (snap.metadata?.fromCache) return;
    let changed = false; const seen = {};
    for (const d of snap.docs) {
      const v = d.data();
      if (d.id === 'uset') { if (v.s && (v.s.t || 0) > (S.t || 0)) { S = {...S, ...v.s}; changed = true; } continue; }
      const n = d.id.slice(1);
      for (const k in v.p || {}) {
        const i = n + '-' + k.slice(1); seen[i] = v.p[k].t;
        if (!P[i] || P[i].t < v.p[k].t) { P[i] = {...v.p[k]}; changed = true; }
      }
    }
    col = c;
    for (const i in P) if (!(seen[i] >= P[i].t)) dirty.add(lessonOf(i));
    keep(); flush(); $('#sync').textContent = '학습 기록은 내 계정에 저장돼서 휴대폰과 컴퓨터에서 이어져요.';
    if (changed) { applySet(); if (view === 'home' || !C && !Q && !R) draw(); else head(); }
  } catch {}
}
const known = l => uniq.filter(x => x.l === l && P[x.id]?.b >= 1).length, total = l => uniq.filter(x => x.l === l).length;
const due = () => uniq.filter(x => P[x.id] && P[x.id].d <= today());
function rate(id, q) {
  const o = P[id], b = o?.b || 0, nb = q === 0 ? 0 : q === 1 ? Math.max(0, b - 1) : Math.min(6, b + 1);
  P[id] = {b: nb, d: today() + (q === 0 ? 0 : q === 1 ? 1 : GAP[nb]), t: Date.now()}; save(lessonOf(id)); return o;
}
function setting(k, v) { S[k] = v; S.t = Date.now(); save('set'); applySet(); }
function applySet() { for (const k of ['hg', 'kn', 'gl', 'kj', 'ko']) document.body.classList.toggle('x-' + k, S.hide.includes(k)); }

/* ---------- 암호 ---------- */
// data 폴더의 파일은 암호로 만든 열쇠로 잠겨 있다. 암호 자체는 어디에도 적혀 있지 않다.
let key = null;
const bytes = b => Uint8Array.from(atob(b), c => c.charCodeAt(0));
const getJson = f => fetch(`data/${f}.json`).then(r => { if (!r.ok) throw new Error('net'); return r.json(); });
const load = async f => { const o = await getJson(f); return crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes(o.iv)}, key, bytes(o.d)); };
const useKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
async function openWith(raw) {
  key = await useKey(raw);
  const t = await Promise.all(['lessons', 'lines'].map(load));
  [L, X] = t.map(b => JSON.parse(new TextDecoder().decode(b)));
}
async function unlock() {
  try { const k = sessionStorage.getItem(KEY + 'k'); if (k) return await openWith(bytes(k)); } catch {}
  document.body.classList.add('locked');
  app.innerHTML = `<section class="field gate"><div class="wrap"><div class="hang"><i></i><i></i></div><form class="sign" id="gate"><div class="in"><h1>암호를 넣어 주세요</h1><label for="pw" class="dim">암호를 맞게 넣으면 첫 화면이 열려요.</label><input id="pw" type="password" inputmode="numeric" autocomplete="off" required><button class="btn main" id="open">열기</button><p id="pmsg" role="alert"></p></div></form></div><div class="tac"></div></section>`;
  $('#pw').focus();
  await new Promise(done => $('#gate').addEventListener('submit', async e => {
    e.preventDefault(); const b = $('#open'), m = $('#pmsg'); if (b.disabled) return; b.disabled = true; m.textContent = '확인하고 있어요…';
    try {
      const k = await getJson('lock'), base = await crypto.subtle.importKey('raw', new TextEncoder().encode($('#pw').value.trim()), 'PBKDF2', false, ['deriveBits']);
      const raw = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: bytes(k.salt), iterations: k.n}, base, 256);
      await openWith(raw);
      try { sessionStorage.setItem(KEY + 'k', btoa(String.fromCharCode(...new Uint8Array(raw)))); } catch {}
      done();
    } catch (x) { m.textContent = x?.name === 'OperationError' ? '암호가 맞지 않아요. 다시 넣어 주세요.' : '파일을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; b.disabled = false; $('#pw').select(); }
  }));
  document.body.classList.remove('locked');
}

/* ---------- 소리 ---------- */
const A = new Audio(); A.preload = 'auto'; A.preservesPitch = true;
const OFF = .046, packs = {}; let tk = 0, run = 0, lit = [];
const pack = n => packs[n] ??= load('a' + String(n).padStart(2, '0')).catch(e => { delete packs[n]; throw e; });
const clip = async x => x.url ??= URL.createObjectURL(new Blob([(await pack(x.l)).slice(x.a[0], x.a[1])], {type: 'audio/mpeg'}));
const unlit = () => { lit.forEach(e => e[0].classList.remove('on')); lit = []; };
function stop() { tk++; run++; A.pause(); unlit(); $$('.line.play').forEach(e => e.classList.remove('play')); const b = $('#all'); if (b) b.textContent = '전체 듣기'; }
async function play(x, from = 0, to = 0) {
  const me = ++tk; unlit(); let url;
  try { url = await clip(x); } catch { toast('소리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'); return false; }
  if (me !== tk) return false;
  if (A.dataset.id !== x.id) { A.src = url; A.dataset.id = x.id; }
  A.defaultPlaybackRate = A.playbackRate = S.rate;
  if (A.readyState < 1) await new Promise(r => { A.onloadedmetadata = A.onerror = r; });
  if (me !== tk) return false;
  A.currentTime = from ? Math.max(0, from + OFF - .02) : 0;
  lit = $$(`[data-line="${x.id}"] [data-s]`).map(e => [e, +e.dataset.s]).filter(e => !to || e[1] >= from - .001 && e[1] < to);
  return new Promise(done => {
    let over = false; const end = v => { if (over) return; over = true; if (me === tk) setTimeout(() => me === tk && unlit(), 350); done(v); };
    A.onended = () => end(me === tk);
    const tick = () => {
      if (over) return; if (me !== tk) return end(false);
      const t = A.currentTime - OFF; for (const e of lit) if (t >= e[1] - .03) e[0].classList.add('on');
      if (to && t >= to + .02) { A.pause(); return end(true); } requestAnimationFrame(tick);
    };
    A.play().then(tick).catch(() => end(false));
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const span = (x, j) => { const s = x.t[j].filter(u => u[2] != null); return s.length ? [s[0][2], x.e[j]] : null; };
const chunkPlay = (x, j) => { const s = span(x, j); return s && play(x, ...s); };
async function slow(x) {          // 한 조각씩 들려주고 따라 말할 틈을 준다
  const me = run; for (let j = 0; j < x.t.length; j++) { const s = span(x, j); if (!s) continue; await play(x, ...s); if (me !== run) return false; await wait((s[1] - s[0]) / S.rate * 1000 + 550); if (me !== run) return false; }
  return play(x);
}
async function playAll() {
  const xs = X.filter(x => x.l === cur), b = $('#all'); if (b.textContent !== '전체 듣기') return stop();
  stop(); const me = run; b.textContent = '멈추기';
  for (const x of xs) for (let r = 0; r < S.rep; r++) {
    const el = $(`.line[data-line="${x.id}"]`); $$('.line.play').forEach(e => e.classList.remove('play'));
    if (el) { el.classList.add('play'); if (!r) el.scrollIntoView({block: 'center', behavior: 'smooth'}); }
    await play(x); if (me !== run) return; await wait(S.rep > 1 ? x.d / S.rate * 900 : 380); if (me !== run) return;
  }
  stop();
}

/* ---------- 조각 그리기 ---------- */
const hg = t => t.map(([, h, s]) => h === '-' ? `<i class="lg" data-s="${s}"></i>` : !h ? '' : s == null ? esc(h) : `<b data-s="${s}">${esc(h)}</b>`).join('');
const kn = t => t.map(([k, , s]) => s == null ? esc(k) : `<b data-s="${s}">${esc(k)}</b>`).join('');
const noP = t => t.filter(u => u[2] != null);
const ck = (x, j, o = {}) => `<button class="ck${o.hid ? ' hid' : ''}" data-a="${o.a || 'ck'}" data-id="${x.id}" data-j="${j}"${o.x || ''}${o.hid ? ' aria-label="가린 조각 보기"' : ''}><span class="hg">${hg(o.np ? noP(x.t[j]) : x.t[j])}</span><span class="kn" lang="ja">${kn(o.np ? noP(x.t[j]) : x.t[j])}</span><span class="gl">${esc(x.g[j])}</span></button>`;
const cks = (x, f = () => ({}), cls = '') => `<div class="cks ${cls}" data-line="${x.id}">${x.t.map((_, j) => ck(x, j, f(j))).join('')}</div>`;
const say = t => hg(noP(t)).replace(/ data-s="[^"]*"/g, '');
const plain = t => t.map(u => u[0]).join('').replace(/[。、？！…・～]/g, '');
const ko = x => esc(x.ko).replace(/^(\([^)]*\)) /, '<span class="act">$1</span> ');
const who = x => L[x.l - 1].p[x.w];
const hint = (x, j) => x.h[j] ? `<p><b>${({H: '한자 소리', E: '외래어', Y: '연상', G: '짜임'})[x.h[j][0]]}</b> ${esc(x.h[j][1])}</p>` : '';
function dock(x, j) {
  const s = $('#dock'); s.hidden = false;
  $('#dk').innerHTML = `<b>${say(x.t[j])}</b> <span lang="ja">${esc(plain(x.t[j]))}</span> · ${esc(x.g[j])}${hint(x, j)}`;
}
let tt = 0;
function toast(m) { $('#dock').hidden = false; $('#dk').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('#dock').hidden = true, 3500); }
const line = (x, extra = '') => `<article class="line b${x.w}" data-line="${x.id}"><button class="pl" data-a="play" data-id="${x.id}" aria-label="문장 듣기"></button><div class="who"><span>${esc(who(x)[0])}</span><button data-a="slow" data-id="${x.id}">끊어 듣기</button>${extra}</div>${cks(x)}<p class="kj" lang="ja">${esc(x.kj)}</p><p class="ko">${ko(x)}</p>${x.tip ? `<p class="tip">${esc(x.tip)}</p>` : ''}</article>`;

/* ---------- 화면 ---------- */
let view = 'home', cur = 0, tab = '', C = null, Q = null, R = null, query = '';
const TABS = [['listen', '듣기'], ['cards', '지우며 외우기'], ['quiz', '조각 맞추기'], ['role', '역할극']];
function head() { const n = due().length; $('#rvb').textContent = n ? `오늘 복습 ${n}` : '복습';
  $('#les').innerHTML = `<option value="0">단원 고르기</option>` + L.map(l => `<option value="${l.n}">${l.n}과 ${esc(l.t)} (${known(l.n)}/${total(l.n)})</option>`).join(''); $('#les').value = cur; }
function go(v) { stop(); if (location.hash === '#' + v) route(); else location.hash = v; }
function route() {
  stop(); $('#dock').hidden = true; const h = location.hash.slice(1) || 'home', m = h.match(/^u(\d+)-(\w+)$/);
  C = Q = R = null; cur = 0; tab = ''; view = h;
  if (m && L[m[1] - 1] && TABS.some(t => t[0] === m[2])) { cur = +m[1]; tab = m[2]; pack(cur).catch(() => {}); if (S.last !== cur) setting('last', cur); }
  else if (h !== 'review') view = 'home';
  if (tab === 'cards') { const seen = new Set(), all = X.filter(x => x.l === cur && !seen.has(x.c) && seen.add(x.c)), left = all.filter(x => !(P[x.c]?.b >= 1)); startCards((left.length ? left : all).map(x => x.id), 'learn'); C.skip = left.length ? all.length - left.length : 0; }
  if (view === 'review') startCards(due().map(x => x.id), 'review');
  if (tab === 'quiz') startQuiz(); if (tab === 'role') R = {me: null, i: 0};
  draw(); scrollTo(0, 0);
}
function draw() {
  head();
  if (view === 'home') return home();
  if (view === 'review') { app.innerHTML = `<div class="field"><div class="wrap lh" style="padding-bottom:16px"><h1>오늘 복습</h1><p>외운 문장은 2일, 4일, 8일, 16일… 간격을 늘려 다시 물어봐요.</p></div></div><div class="wrap stage" id="stage"></div>`; return cards(); }
  const l = L[cur - 1];
  app.innerHTML = `<div class="field"><div class="wrap lh"><h1>${l.n}과 ${esc(l.t)}</h1><p>${esc(l.s)}</p><nav class="tabs">${TABS.map(([k, t]) => `<button data-a="go" data-v="u${cur}-${k}" aria-current="${k === tab}">${t}</button>`).join('')}</nav></div></div><div id="body"></div>
  <div class="wrap ends">${cur > 1 ? `<button data-a="go" data-v="u${cur - 1}-${tab}">◀ ${cur - 1}과<br>${esc(L[cur - 2].t)}</button>` : ''}${cur < L.length ? `<button data-a="go" data-v="u${cur + 1}-${tab}">${cur + 1}과 ▶<br>${esc(L[cur].t)}</button>` : ''}</div>`;
  if (tab === 'listen') return listen();
  $('#body').innerHTML = '<div class="wrap stage" id="stage"></div>';
  ({cards, quiz, role})[tab]();
}
const seg = (k, list) => `<span class="seg s-${k}" role="group">${list.map(([v, t]) => `<button data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${S[k] === v}">${t}</button>`).join('')}</span>`;
const speed = () => seg('rate', [[.65, '느리게'], [.82, '조금 느리게'], [1, '보통'], [1.2, '조금 빠르게'], [1.4, '빠르게']]);
const shows = () => `<div class="row view"><span>보이기</span>${[['hg', '한글 발음'], ['kn', '가나'], ['gl', '조각 뜻'], ['ko', '문장 뜻'], ['kj', '한자']].map(([k, t]) => `<button data-a="show" data-k="${k}" aria-pressed="${!S.hide.includes(k)}">${t}</button>`).join('')}</div><div class="row view"><span>반복</span>${seg('rep', [[1, '1번'], [2, '2번'], [3, '3번']])}</div>`;

function home() {
  const l = L[S.last - 1], xs = X.filter(x => x.l === l.n), x = xs.find(x => !(P[x.c]?.b >= 1)) || xs[0], n = due().length, k = uniq.filter(x => P[x.id]?.b >= 1).length, w = uniq.filter(x => P[x.id] && !P[x.id].b).length;
  pack(l.n).catch(() => {});
  app.innerHTML = `<section class="field"><div class="wrap" id="hero"><div class="hang"><i></i><i></i></div><div class="sign"><div class="in"><h1>${l.n}과 ${esc(l.t)}</h1><p class="dim" style="margin-top:8px">다음에 외울 문장이에요. 조각을 누르면 소리가 나요.</p>${cks(x, undefined, 'big')}<p class="ko" style="margin-top:10px">${ko(x)}</p>
  <div class="row"><button class="btn main" data-a="play" data-id="${x.id}">문장 듣기</button><button class="btn" data-a="go" data-v="u${l.n}-listen">${l.n}과 배우기</button>${n ? `<button class="btn" data-a="go" data-v="review">오늘 복습 ${n}문장</button>` : ''}</div></div>
  <div class="band"><button data-a="pick" data-v="${l.n > 1 ? l.n - 1 : 30}">◀ ${l.n > 1 ? l.n - 1 : 30}과<br>${esc(L[l.n > 1 ? l.n - 2 : 29].t)}</button><i></i><button data-a="pick" data-v="${l.n < 30 ? l.n + 1 : 1}">${l.n < 30 ? l.n + 1 : 1}과 ▶<br>${esc(L[l.n < 30 ? l.n : 0].t)}</button></div></div></div><div class="tac"></div></section>
  <div class="wrap"><div class="nums"><div><b>${k}</b><span>외운 문장 (모두 ${uniq.length})</span></div><div><b>${w}</b><span>연습 중인 문장</span></div><div><b>${n}</b><span>오늘 복습할 문장</span></div></div></div>
  <section class="sec"><div class="wrap"><h2>30과 노선도</h2><p class="dim">동그라미가 노랗게 찰수록 많이 외운 과예요. 겹치는 문장은 한 번만 외우면 돼요.</p><div class="map">${L.map(l => { const a = known(l.n), b = total(l.n); return `<button class="st${l.n === S.last ? ' now' : ''}" data-a="go" data-v="u${l.n}-listen"><span class="no" style="--p:${b ? a / b * 100 : 0}%"><span>${l.n}</span></span><span><strong>${esc(l.t)}</strong><small>${X.filter(x => x.l === l.n).length}문장</small></span><small>${a}/${b}</small></button>`; }).join('')}</div></div></section>
  <section class="sec" style="background:var(--soft)"><div class="wrap"><h2>한글 발음이 헷갈릴 때</h2><p class="dim">읽으려고 애쓰지 말고 조각을 눌러 먼저 들으세요. 네 가지만 알면 글자도 쉬워져요.</p><div class="rules">${[
    ['노란 막대는 길게', '앞소리를 한 박자 더 끌어요. 길이가 다르면 뜻도 달라져요.', [['1-1', 0], ['1-4', 0], ['1-6', 0]]],
    ['받침 ㅅ·ㄱ·ㅂ은 멈칫', '작은 っ 소리예요. 숨을 탁 막고 한 박자 쉬었다가 다음 소리를 내요.', [['1-7', 1], ['8-1', 1]]],
    ['받침 ㄴ·ㅇ·ㅁ도 한 박자', 'ん 소리예요. 짧게 붙이지 말고 한 글자만큼 울려 줘요.', [['2-1', 0], ['1-12', 0]]],
    ['츠는 쓰와 츠 사이', '혀끝을 윗니 뒤에 붙였다가 바람을 내보내요.', [['9-1', 1], ['4-1', 1]]]
  ].map(([h, p, e]) => `<div><h3>${h}</h3><p>${p}</p><div class="cks">${e.map(([i, j]) => `<span data-line="${i}">${ck(by[i], j)}</span>`).join('')}</div></div>`).join('')}</div></div></section>
  <section class="sec"><div class="wrap"><h2>문장 찾기</h2><label for="q" class="dim">한국어 뜻, 한글 발음, 일본어로 찾을 수 있어요.</label><br><input id="q" type="search" value="${esc(query)}" placeholder="예: 우체국, 스고쿠, 映画" autocomplete="off"><div id="res"></div></div></section>`;
  find();
}
const squash = s => String(s).toLowerCase().replace(/[\s\-~.,?!…。、？！]/g, '');
function find() {
  const k = squash(query), r = $('#res'); if (!r) return; if (!k) { r.innerHTML = ''; return; }
  const m = X.filter(x => x.s.includes(k));
  r.innerHTML = m.length ? `<p class="dim">${m.length}문장${m.length > 30 ? ' 중 30문장만 보여요' : ''}</p>` + m.slice(0, 30).map(x => line(x, `<button data-a="go" data-v="u${x.l}-listen">${x.l}과로 가기</button>`)).join('') : '<p>찾는 문장이 없어요. 더 짧은 낱말로 찾아보세요.</p>';
}
function listen() {
  $('#body').innerHTML = `<div class="bar"><div class="wrap row"><button class="btn main" id="all" data-a="all">전체 듣기</button>${speed()}</div></div><div class="wrap">${shows()}${X.filter(x => x.l === cur).map(x => line(x)).join('')}<div class="row" style="padding-top:22px"><button class="btn main" data-a="go" data-v="u${cur}-cards">이제 지우며 외우기</button></div></div>`;
}

/* ---------- 지우며 외우기 ---------- */
function startCards(q, mode) { C = {q, i: 0, v: 0, open: false, hints: false, mode, n: q.length, done: 0, undo: null, peek: []}; }
const levels = x => { const n = x.t.length; return C.mode === 'review' ? [n] : [...new Set([0, Math.ceil(n / 3), Math.ceil(n * 2 / 3), n])]; };
const order = x => { let s = [...x.id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7); return x.t.map((_, j) => [(s = s * 1103515245 + 12345 | 0) >>> 8, j]).sort((a, b) => a[0] - b[0]).map(a => a[1]); };
function cards() {
  const st = $('#stage');
  if (C.i >= C.q.length) {
    const n = due().length;
    st.innerHTML = C.n ? `<div class="sign"><div class="in"><p class="mean">${C.mode === 'review' ? '오늘 복습을 마쳤어요.' : `${cur}과 ${C.n}문장을 끝까지 말해 봤어요.`}</p><p style="margin-top:10px">${n ? `아직 덜 외운 문장이 ${n}개 있어요.` : '날짜가 되면 ‘오늘 복습’에서 다시 물어볼게요.'}</p><div class="ctl">${C.mode === 'review' ? `<button class="btn main" data-a="go" data-v="u${S.last}-listen">${S.last}과 이어서 배우기</button>` : `<button class="btn main" data-a="go" data-v="u${cur}-quiz">조각 맞추기</button>`}${C.undo ? '<button class="btn" data-a="undo">방금 평가 취소</button>' : ''}<button class="btn" data-a="go" data-v="home">처음 화면</button></div></div></div>`
      : `<div class="sign"><div class="in"><p class="mean">지금 복습할 문장이 없어요.</p><p style="margin-top:10px">‘지우며 외우기’에서 외운 문장이 날짜에 맞춰 여기에 모여요.</p><div class="ctl"><button class="btn main" data-a="go" data-v="u${S.last}-cards">${S.last}과 외우기</button></div></div></div>`;
    return;
  }
  const x = by[C.q[C.i]], lv = levels(x), hid = new Set(C.open ? [] : order(x).slice(0, lv[C.v]).filter(j => !C.peek.includes(j))), last = C.v === lv.length - 1, noGl = C.mode === 'review' && !C.hints && !C.open;
  pack(x.l).catch(() => {});
  const hs = x.h.map((h, j) => h ? `<p><b>${say(x.t[j])}</b> ${esc(h[1])}</p>` : '').join('');
  st.innerHTML = `<div class="sign"><div class="prog"><i style="width:${C.i / C.q.length * 100}%"></i></div><div class="in"><p class="dim">${C.i + 1} / ${C.q.length} · ${C.mode === 'review' ? x.l + '과 · ' : ''}${esc(who(x)[0])}${C.skip && !C.i ? ` · 이미 외운 ${C.skip}문장은 뺐어요` : ''}</p><p class="mean">${ko(x)}</p>${cks(x, j => ({hid: hid.has(j)}), 'big' + (noGl ? ' nogl' : ''))}${C.open || !lv[C.v] ? `<p class="kj" lang="ja" style="margin-top:8px">${esc(x.kj)}</p>` : ''}
  ${lv.length > 1 ? `<div class="steps"><span>보고 듣기</span>${lv.map((_, i) => `<i class="${i <= C.v ? 'f' : ''}"></i>`).join('')}<span>안 보고 말하기</span></div>` : ''}
  ${!lv[C.v] && (hs || x.tip) ? `<div class="hint">${hs}${x.tip ? `<p>${esc(x.tip)}</p>` : ''}</div>` : ''}
  <div class="ctl">${!lv[C.v] ? `<button class="btn" data-a="play" data-id="${x.id}">다시 듣기</button><button class="btn" data-a="slow" data-id="${x.id}">끊어 듣기</button><button class="btn main" id="main" data-a="next">${lv.length > 2 ? '조금 가리고 말하기' : '가리고 말하기'}</button>`
    : !C.open ? `${noGl ? '<button class="btn" data-a="hints">조각 뜻 보기</button>' : ''}<button class="btn main" id="main" data-a="check">말했어요, 소리로 확인</button>`
    : !last ? `<button class="btn" data-a="play" data-id="${x.id}">다시 듣기</button><button class="btn main" id="main" data-a="next">더 가리고 말하기</button>`
    : `<button class="btn" data-a="play" data-id="${x.id}">다시 듣기</button><button class="btn" data-a="slow" data-id="${x.id}">끊어 듣기</button><div class="rate"><button data-a="rate" data-v="0">다시<small>조금 뒤에 또</small></button><button data-a="rate" data-v="1">헷갈려요<small>내일 다시</small></button><button data-a="rate" data-v="2">외웠어요<small>${GAP[Math.min(6, (P[x.c]?.b || 0) + 1)]}일 뒤 복습</small></button></div>`}</div></div></div>
  <div class="ctl">${speed()}${C.undo ? '<button class="btn" data-a="undo">방금 평가 취소</button>' : ''}${C.mode === 'learn' ? '<button class="btn" data-a="skip">건너뛰기</button>' : ''}</div>
  ${!lv[C.v] ? '' : C.open ? '' : '<p class="dim" style="text-align:center;margin-top:12px">소리 내어 말해 보세요. 막히면 가린 칸을 눌러 한 조각만 볼 수 있어요.</p>'}`;
}
function nextCard() { C.i++; C.v = 0; C.open = C.hints = false; C.peek = []; cards(); if (C.mode === 'learn' && C.i < C.q.length) play(by[C.q[C.i]]); }

/* ---------- 조각 맞추기 ---------- */
const shuf = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
function startQuiz() {
  const seen = new Set(), all = X.filter(x => x.l === cur && !seen.has(x.c) && seen.add(x.c)), long = shuf(all.filter(x => x.t.length > 1)), qs = [];
  long.slice(0, 7).forEach(x => qs.push({k: 'order', id: x.id})); shuf(all).slice(0, 4).forEach(x => qs.push({k: 'ear', id: x.id}));
  Q = {qs: shuf(qs), i: 0, miss: [], put: [], bad: 0, pick: null}; prepQ();
}
function prepQ() {
  const q = Q.qs[Q.i]; Q.put = []; Q.bad = 0; Q.pick = null; if (!q) return; const x = by[q.id];
  if (q.k === 'ear') { const o = new Set([x.ko]); shuf(X.filter(y => y.c !== x.c && Math.abs(y.ko.length - x.ko.length) < 9)).some(y => (o.add(y.ko), o.size > 3)); q.o ??= shuf([...o]); }
  else { const mine = new Set(x.t.map(plain)), ex = []; for (const y of shuf(X.filter(y => y.l === cur))) y.t.forEach((t, j) => { const p = plain(t); if (ex.length < 2 && !mine.has(p)) { mine.add(p); ex.push([y.id, j]); } }); q.o ??= shuf([...x.t.map((_, j) => [x.id, j]), ...ex]); }
}
function quiz() {
  const st = $('#stage'), q = Q.qs[Q.i];
  if (!q) {
    const m = [...new Set(Q.miss)];
    st.innerHTML = `<div class="sign"><div class="in"><p class="mean">${Q.qs.length}문제 중 ${Q.qs.length - m.length}문제를 한 번에 맞혔어요.</p><div class="ctl">${m.length ? '<button class="btn main" data-a="fix">틀린 문장 외우기</button>' : `<button class="btn main" data-a="go" data-v="u${cur}-role">역할극 하기</button>`}<button class="btn" data-a="go" data-v="u${cur}-quiz">다시 풀기</button></div></div></div>${m.map(i => line(by[i])).join('')}`; return;
  }
  const x = by[q.id], n = x.t.length, done = q.k === 'order' ? Q.put.length === n : Q.pick === x.ko;
  const next = '<button class="btn main" id="main" data-a="qnext">다음 문제</button>';
  st.innerHTML = `<div class="sign quizing"><div class="prog"><i style="width:${Q.i / Q.qs.length * 100}%"></i></div><div class="in"><p class="dim">${Q.i + 1} / ${Q.qs.length} · ${q.k === 'order' ? '뜻에 맞게 조각을 차례로 누르세요' : '소리를 듣고 뜻을 고르세요'}</p>` + (q.k === 'order'
    ? `<p class="mean">${ko(x)}</p><div class="cks slots" data-line="${x.id}">${Q.put.map(j => ck(x, j)).join('')}</div><div class="cks tiles">${done ? '' : q.o.map(([i, j], z) => Q.used?.has(z) ? '' : ck(by[i], j, {a: 'tile', np: 1, x: ` data-z="${z}"`})).join('')}</div>${done ? `<p class="kj" lang="ja" style="margin-top:12px">${esc(x.kj)}</p>` : ''}<div class="ctl">${done ? `<button class="btn" data-a="play" data-id="${x.id}">다시 듣기</button>${next}` : `<button class="btn" data-a="qear">소리 힌트</button>`}</div>`
    : `<div class="ctl"><button class="btn${done ? '' : ' main'}" data-a="play" data-id="${x.id}">소리 듣기</button><button class="btn" data-a="slow" data-id="${x.id}">끊어 듣기</button></div>${done ? cks(x) : ''}<div class="opts">${q.o.map((o, z) => `<button data-a="opt" data-z="${z}" class="${done && o === x.ko ? 'good' : Q.no?.has(z) ? 'bad' : ''}"${done || Q.no?.has(z) ? ' disabled' : ''}>${esc(o)}</button>`).join('')}</div>${done ? `<div class="ctl">${next}</div>` : ''}`) + '</div></div>';
}

/* ---------- 역할극 ---------- */
function role() {
  const st = $('#stage'), xs = X.filter(x => x.l === cur), l = L[cur - 1];
  if (R.me === null) { st.innerHTML = `<div class="sign"><div class="in"><p class="mean">누구 역할을 할까요?</p><p style="margin-top:8px">상대 대사는 소리로 나와요. 내 차례에는 뜻만 보고 말해 보세요.</p><div class="ctl">${l.p.map((p, i) => `<button class="btn${i ? '' : ' main'}" data-a="me" data-v="${i}">${esc(p[0])}</button>`).join('')}</div></div></div>`; return; }
  st.innerHTML = xs.slice(0, R.i + 1).map((x, i) => i < R.i || x.w !== R.me ? line(x) : `<article class="line turn b${x.w}" data-line="${x.id}"><div class="who" style="grid-column:1/-1">내 차례 · ${esc(who(x)[0])}</div><p class="mean" style="grid-column:1/-1">${ko(x)}</p><div class="cks${R.h ? '' : ' nogl'}" style="grid-column:1/-1">${x.t.map((_, j) => ck(x, j, {hid: true})).join('')}</div><div class="row" style="grid-column:1/-1"><button class="btn main" id="main" data-a="say">말했어요, 소리로 확인</button>${R.h ? '' : '<button class="btn" data-a="rh">조각 뜻 보기</button>'}</div></article>`).join('')
    + (R.i >= xs.length ? `<div class="ctl"><button class="btn main" data-a="me" data-v="${1 - R.me}">역할 바꿔서 하기</button><button class="btn" data-a="me" data-v="${R.me}">같은 역할 다시</button></div>` : `<div class="ctl">${speed()}<button class="btn" data-a="rs">역할 다시 고르기</button></div>`);
}
async function stepRole() {
  const xs = X.filter(x => x.l === cur); role(); const x = xs[R.i], el = $$('#stage .line').pop(); el?.scrollIntoView({block: 'center', behavior: 'smooth'});
  if (!x || x.w === R.me) return; const me = run, r = R; await play(x); if (me !== run || r !== R) return; await wait(300); if (me !== run || r !== R) return; R.i++; R.h = false; stepRole();
}

/* ---------- 누르기 ---------- */
const act = {
  go: d => go(d.v), undock: () => $('#dock').hidden = true,
  pick: d => { stop(); setting('last', +d.v); home(); $('#hero [data-a=pick]:last-child')?.focus({preventScroll: true}); },
  play: d => { stop(); play(by[d.id]); }, slow: d => { stop(); slow(by[d.id]); }, all: playAll,
  ck: (d, e) => { const x = by[d.id], j = +d.j; stop(); if (e.classList.contains('hid')) { if (C) C.peek.push(j); e.classList.remove('hid'); } dock(x, j); chunkPlay(x, j); },
  set: (d, e) => { setting(d.k, +d.v); $$(`[data-a=set][data-k=${d.k}]`).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); A.playbackRate = S.rate; },
  show: (d, e) => { const h = S.hide.includes(d.k) ? S.hide.filter(k => k !== d.k) : [...S.hide, d.k]; setting('hide', h); e.setAttribute('aria-pressed', !h.includes(d.k)); },
  next: () => { stop(); C.v++; C.open = false; C.peek = []; cards(); }, check: () => { stop(); C.open = true; cards(); play(by[C.q[C.i]]); },
  hints: () => { C.hints = true; cards(); }, skip: () => { stop(); nextCard(); },
  rate: d => { stop(); const x = by[C.q[C.i]], q = +d.v; C.undo = {id: x.c, old: rate(x.c, q), i: C.i, len: C.q.length}; if (!q) C.q.push(x.id); head(); nextCard(); },
  undo: () => { stop(); const u = C.undo; if (u.old) P[u.id] = {...u.old, t: Date.now()}; else delete P[u.id]; save(lessonOf(u.id)); C.q.length = u.len; C.i = u.i; C.undo = null; C.open = true; C.peek = []; C.v = levels(by[C.q[C.i]]).length - 1; head(); cards(); },
  tile: (d, e) => {
    const x = by[Q.qs[Q.i].id], t = by[d.id].t[d.j], j = Q.put.length; stop();
    if (plain(t) === plain(x.t[j])) { Q.put.push(j); (Q.used ??= new Set()).add(+d.z); quiz(); if (Q.put.length === x.t.length) play(x); else chunkPlay(x, j); }
    else { if (!Q.miss.includes(x.id)) Q.miss.push(x.id); e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); }
  },
  qear: () => { stop(); play(by[Q.qs[Q.i].id]); },
  opt: d => { const x = by[Q.qs[Q.i].id], o = Q.qs[Q.i].o[d.z]; if (o === x.ko) Q.pick = o; else { (Q.no ??= new Set()).add(+d.z); if (!Q.miss.includes(x.id)) Q.miss.push(x.id); } quiz(); if (o === x.ko) { stop(); play(x); } },
  qnext: () => { stop(); $('#dock').hidden = true; Q.i++; Q.used = Q.no = null; prepQ(); quiz(); if (Q.qs[Q.i]?.k === 'ear') play(by[Q.qs[Q.i].id]); },
  fix: () => { const m = [...new Set(Q.miss)]; Q = null; startCards(m, 'learn'); cards(); play(by[m[0]]); },
  me: d => { stop(); R = {me: +d.v, i: 0, h: false}; stepRole(); }, rh: () => { R.h = true; role(); }, rs: () => { stop(); R = {me: null, i: 0}; role(); },
  say: async () => { stop(); const x = X.filter(x => x.l === cur)[R.i], r = R; R.i++; R.h = false; role(); const me = run; await play(x); if (me !== run || r !== R) return; await wait(350); if (me === run && r === R) stepRole(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act[b.dataset.a](b.dataset, b); });
document.addEventListener('change', e => { if (e.target.id === 'les' && +e.target.value) go(`u${e.target.value}-${tab || 'listen'}`); });
document.addEventListener('input', e => { if (e.target.id === 'q') { query = e.target.value; find(); } });
document.addEventListener('keydown', e => {
  if (e.target.matches('input,button') && (e.key === ' ' || e.key === 'Enter') || e.target.matches('input,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ' || e.key === 'Enter') { const m = $('#main'); if (m) { e.preventDefault(); m.click(); } }
  if (/^[123]$/.test(e.key)) $(`[data-a=rate][data-v="${e.key - 1}"]`)?.click();
  if (e.key === 'r' || e.key === 'R') $('#stage [data-a=play]')?.click();
});
addEventListener('hashchange', () => L.length && route());

/* ---------- 시작 ---------- */
async function start(old) {
  await unlock();
  for (const x of X) { by[x.id] = x; x.s = squash(x.ko + '|' + x.t.flat().map(u => u[1] === '-' ? '' : u[1]).join('') + '|' + x.t.flat().map(u => u[0]).join('') + '|' + x.kj); }
  uniq = X.filter(x => x.c === x.id); if (!L[S.last - 1]) S.last = 1;
  applySet(); query = old?.query || ''; route();
  if (old?.C && C && old.view === view) { C = old.C; draw(); }
  sync();
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({view, query, C}));
hot?.ready ? hot.ready(start) : start(hot?.data);
}
