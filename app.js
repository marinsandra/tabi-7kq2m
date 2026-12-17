'use strict';
/* 音楽を集める旅 — 1ページ・サーバーなし。進み具合は localStorage、写真は IndexedDB(端末の中だけ)に保存 */

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const WHO = ['ともき', 'まりん'];
const R = 0.4615; // 幅% → 高さ% の換算(852/1846)

/* ---------- 保存 ---------- */
const KEY = 'tabi.v1';
const fresh = () => ({ cur: { m: 1, ph: 'draw' }, draw: {}, cleared: {}, huntOn: false, hunt: { 0: [], 1: [] } });
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { S = fresh(); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

const idb = (() => {
  let db;
  const open = () => db ? Promise.resolve(db) : new Promise((res, rej) => {
    const r = indexedDB.open('tabi', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => { db = r.result; res(db); };
    r.onerror = () => rej(r.error);
  });
  const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const q = fn(d.transaction('p', mode).objectStore('p')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
  return { get: (k) => tx('readonly', (s) => s.get(k)), set: (k, v) => tx('readwrite', (s) => s.put(v, k)), del: (k) => tx('readwrite', (s) => s.delete(k)), clear: () => tx('readwrite', (s) => s.clear()) };
})();

const urls = {};
async function photoUrl(k) {
  if (urls[k]) return urls[k];
  try { const b = await idb.get(k); if (!b) return null; return (urls[k] = URL.createObjectURL(b)); } catch (e) { return null; }
}
async function putPhoto(k, blob) {
  await idb.set(k, blob);
  if (urls[k]) { URL.revokeObjectURL(urls[k]); delete urls[k]; }
}
async function hydrate() {
  const els = stage.querySelectorAll('[data-photo]');
  for (const el of els) {
    const u = await photoUrl(el.dataset.photo);
    if (u) { el.style.backgroundImage = `url(${u})`; el.classList.add('has'); const e = el.querySelector('.ph-empty'); if (e) e.remove(); }
  }
}
function loadImg(file) { return new Promise((res, rej) => { const u = URL.createObjectURL(file); const i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = rej; i.src = u; }); }
async function shrink(file, max = 1200) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { bmp = await loadImg(file); }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}
function pickFiles(multiple) {
  return new Promise((res) => {
    const inp = $(multiple ? '#files' : '#file');
    inp.value = '';
    inp.onchange = () => res([...inp.files]);
    inp.click();
  });
}

/* ---------- 画面の部品 ---------- */
const box = (x, y, w, h, cls = '', inner = '', extra = '') => `<div class="abs ${cls}" style="left:${x}%;top:${y}%;width:${w}%;height:${h}%;${extra}">${inner}</div>`;
const circ = (cx, cy, r, cls = '', inner = '', extra = '') => { const hp = 2 * r * R; return box(cx - r, cy - hp / 2, 2 * r, hp, cls, inner, extra); };
const act = (name, data = '') => `data-act="${name}" ${data}`;
const back = (to = 'home', m = '') => box(3.2, 2.8, 10.5, 4.9, 'hit', '', '') .replace('class="abs hit"', `class="abs hit" ${act('back', `data-to="${to}" data-m="${m}"`)}`);
const plate = (p, t) => box(p[0], p[1], p[2], p[3], 'c plate', t);
const sealBtn = (s, label, on, a, id = 'seal') =>
  circ(s[0], s[1], s[2], `c lbl ${on ? 'hit' : ''}`, label, 'font-size:4.7cqw').replace('class="abs', `id="${id}" ${act(a)} class="abs`) +
  circ(s[0], s[1], s[2] + 1.5, 'dim', '', on ? 'opacity:0' : '').replace('class="abs', `id="${id}dim" class="abs`);
const tbox = (p, t, extra = '') => box(p[0], p[1], p[2], p[3], 'c tbox', `<div id="tb">${t}</div>`, extra);

const LAY = {
  base: { bg: 'bg-base', plate: [17, 7.8, 66, 9.5], panel: [9, 23.5, 82, 33], tbox: [9, 59.5, 82, 17], seal: [49.3, 85.4, 14] },
  m1: { bg: 'bg-m1', plate: [16.1, 10.8, 67, 8.6], tbox: [13, 66, 72, 14], seal: [49.4, 88.3, 13] },
  m2: { bg: 'bg-m2', plate: [20, 7.6, 60, 10], panel: [9, 23, 82, 34], tbox: [9, 60, 82, 17], seal: [49.2, 85.6, 14] },
  m3: { bg: 'bg-m3', plate: [21, 7.4, 59, 9], tbox: [9, 58.6, 81, 16], seal: [49.3, 85.6, 14] },
  m4: { bg: 'bg-m4', plate: [20, 7.6, 60, 10], tbox: [9, 60, 82, 17], seal: [48.8, 85.8, 14] },
  m5: { bg: 'bg-m5', plate: [20, 7.6, 60, 10], tbox: [9, 60, 82, 17], seal: [49.5, 85.7, 14] },
};

/* ---------- ミッションの中身 ---------- */
const COLORS = [['赤', '#c8372b'], ['白', '#f6f1e6'], ['青', '#2f5fa8'], ['金', '#e0b53a'], ['黄色', '#f4d83c']];
const COLORMAP = Object.fromEntries(COLORS);
const AMOUNTS = [100, 300, 500, 1000, 1500];
const POSES = ['映画のポスター風', '雑誌の表紙風', 'ミュージカルの決めポーズ', 'エアギターでセッション', 'ロボットとダンサー', '2人でジャンプ'];
const DRINKS = ['あたたかい', 'つめたい', 'あまい', 'にがい'];
const CHALLENGES = [
  '目をとじた相手を30歩、\n手を引いて案内する(人の少ない広場で)',
  '通りすがりの人に、\n2人の写真をお願いする',
  '10秒間、目を合わせて笑わない',
  'ハミングで1曲、\n相手に当ててもらう',
  '言葉を使わずに、\n「ありがとう」を伝える',
];
const AREAS = ['鎌倉', '恵比寿', '大宮', '大手町', '秩父', '野方'];
const GENRES = ['ロック', 'ジャズ', 'クラシック', 'オペラ', 'ヘヴィメタル', 'ドリームポップ', 'ボサノヴァ', 'レゲエ', 'ヒップホップ', 'カントリー'];

const MI = {
  1: { lay: 'm1', title: 'ミッション M1', text: '誕生日デートスタート！\nまずは行く場所を決めよう！', ask: 'ルーレットをタップして、\nまわそう', exp: 'ルーレットで行き先が決まったよ。\nさあ、出発しよう！', photo: '出発の玄関で、2人で1枚', one: 'あなたの音楽年齢は77歳' },
  2: { lay: 'm2', title: 'ミッション M2', text: 'お昼は何を食べようかな？', ask: '3枚のなかから1枚、指でこすってね', exp: '今日のお昼ごはんが決まったよ。\n食べ終わったら、カウンターで2人で1枚。', photo: '食後に、カウンターで2人で1枚', one: '今年聴いた時間は41,869分' },
  3: { lay: 'm3', title: 'ミッション M3', text: 'お腹がいっぱいになったね！\n次はチャレンジミッション', ask: '止めたいところで、カードをタップしてね\n(ともき → まりん の順に1枚ずつ)', exp: '引いた色のものを、\n2人でそれぞれ9枚ずつ撮りためよう。\n9枚そろったら、最後に見つけた\nものの前で、2人で1枚。\n今日1日でクリアすればOK！', photo: '最後に見つけたものの前で、2人で1枚', one: '集めた色で、今日がもっと華やかに', btn: '挑戦する' },
  4: { lay: 'm4', title: 'ミッション M4', text: '今日はお祭りがあるみたいだね。\n次のルールに従ってプレゼントしあおう！', ask: '好きな線をタップしてね\n(ともき → まりん の順)', exp: 'あみだで決まった予算で、相手のために1つ選んで買おう。', photo: '買った物と、2人で1枚', one: '贈りものは、気持ちのかたち' },
  5: { lay: 'm5', title: 'ミッション M5', text: '次は、サイコロだよ！', ask: 'サイコロをタップして、振ってみよう', exp: '出た目のポーズで、2人で撮ろう！', photo: 'そのポーズで、2人で1枚', one: 'ポーズもばっちり。いい笑顔！' },
  6: { lay: 'base', title: 'ミッション M6', text: 'そろそろ一休み。\nガチャを回して、相手の飲み物を選んであげよう！', ask: 'ガチャをタップして、まわそう\n(ともき → まりん の順)', exp: 'キッチンカーで、条件に合う飲み物を、相手のために選ぼう。', photo: '飲み物を持って、2人で1枚', one: 'ひと息つくのも、旅のうち' },
  7: { lay: 'base', title: 'ミッション M7', text: 'ダイヤルを回して、\nハッピーバースデーを正しいテンポに合わせよう！', ask: 'まず「音を出す」を押してね', exp: 'ダイヤルを回すと、曲のテンポが変わるよ。ちょうどいいところで止めてね。\n(静かな場所で。マナーモードはオフにしてね)', photo: '静かな場所で、2人で1枚', one: 'ちょうどいいテンポで、一緒に歩こう' },
  8: { lay: 'base', title: 'ミッション M8', text: 'トレイが開いた！\n中のチャレンジを2人でやってみよう！', ask: 'トレイをタップしてね\n(ともき → まりん の順)', exp: 'トレイから出たチャレンジを、2人でやってみよう。', photo: 'チャレンジのあとに、2人で1枚', one: 'ふたりでやれば、なんでも特別' },
  9: { lay: 'base', title: 'ミッション M9', text: '次は何をしよう？\nゆっくり音楽を聴いてみようか。', ask: 'ジュークボックスをタップしてね', exp: '', photo: 'ビルの入口で、2人で1枚', one: '音楽は、ここからはじまる' },
};
const EXPTXT = {
  1: '誕生日デートスタート！\nまずは行く場所を\n決めよう！\n\nルーレットで行き先が\n決まったよ。\nさあ、出発しよう！',
  2: 'お昼は何を\n食べようかな？\n\n今日のお昼ごはんが\n決まったよ。\n食べ終わったら、\nカウンターで2人で1枚。',
  3: 'お腹がいっぱいに\nなったね！\n\n引いた色のものを、\n2人でそれぞれ9枚ずつ\n撮りためよう。\n9枚そろったら、\n最後に見つけたものの前で、\n2人で1枚。\n今日1日でクリアすればOK！',
  4: '今日はお祭りが\nあるみたいだね。\n次のルールに従って\nプレゼントしあおう！\n\nあみだで決まった予算で、\n相手のために\n1つ選んで買おう。',
  5: '次は、サイコロだよ！\n\n出た目のポーズで、\n2人で撮ろう！',
  6: 'そろそろ一休み。\nガチャを回して、\n相手の飲み物を\n選んであげよう！\n\nキッチンカーで、\n条件に合う飲み物を、\n相手のために選ぼう。',
  7: 'ダイヤルを回して、\nハッピーバースデーを\n正しいテンポに\n合わせよう！\n\nちょうどいいところで\n止めてね。\n(静かな場所で。\nマナーモードはオフにしてね)',
  8: 'トレイが開いた！\n\n出てきたチャレンジを、\n2人でやってみよう。',
};
const CLEAR_LABEL = 'クリア';

function resultText(m, d = S.draw[m]) {
  if (!d) return '';
  switch (m) {
    case 1: return `行き先は\n『${d.v}』`;
    case 2: return `お昼は\n『${d.v}』`;
    case 3: return `${WHO[0]}の色：${d.r[0]}\n${WHO[1]}の色：${d.r[1]}`;
    case 4: return `${WHO[0]}の予算：${d.r[0]}円\n${WHO[1]}の予算：${d.r[1]}円`;
    case 5: return `出た目は ${d.n}\n『${d.v}』`;
    case 6: return `${WHO[0]}が選ぶ：${d.r[0]}\n${WHO[1]}が選ぶ：${d.r[1]}`;
    case 7: return 'ちょうどいいテンポ！';
    case 8: return `${WHO[0]}：${d.r[0].replace(/\n/g, '')}\n${WHO[1]}：${d.r[1].replace(/\n/g, '')}`;
    case 9: return `ジャンルは\n『${d.v}』`;
  }
}
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- ルーティング ---------- */
let view = { name: 'home' };
let cleanup = null;
function go(name, p = {}) { if (cleanup) { cleanup(); cleanup = null; } view = { name, ...p }; render(); }
function fitAll() {
  stage.querySelectorAll('.c.lbl,.c.pill,.c.plate,.c.tbox,.c.body').forEach((el) => {
    const kids = [...el.children]; const txt = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const t = kids.length === 1 && !txt ? kids[0] : el;
    if (!t.textContent.trim()) return;
    if (t.dataset.b === undefined) t.dataset.b = t.style.fontSize || '';
    t.style.fontSize = t.dataset.b;
    const cl = el.classList;
    const [fw, fh] = cl.contains('lbl') ? [.64, .5] : cl.contains('pill') ? [.9, .8] : cl.contains('plate') ? [.76, .72] : cl.contains('tbox') ? [.78, .62] : [.84, .8];
    const W = el.clientWidth * (el.dataset.mw || fw), H = el.clientHeight * (el.dataset.mh || fh);
    const sc = el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
    let px = parseFloat(getComputedStyle(t).fontSize);
    const rg = document.createRange();
    for (let i = 0; i < 40; i++) {
      rg.selectNodeContents(t); const r = rg.getBoundingClientRect();
      if (r.width / sc <= W + .5 && r.height / sc <= H + .5) break;
      px -= .5; if (px < 11) break; t.style.fontSize = px + 'px';
    }
  });
}
let fitQ = 0;
new MutationObserver(() => { cancelAnimationFrame(fitQ); fitQ = requestAnimationFrame(fitAll); }).observe(stage, { childList: true, subtree: true, characterData: true });
function fitStage() {
  const w = innerWidth, h = innerHeight, r = h / w, base = 1846 / 852;
  /* 縦横比が近い画面(iPhone 17 など)は画面いっぱいに。大きく違う画面は比率をたもつ */
  if (Math.abs(r - base) / base < 0.07) { stage.style.width = w + 'px'; stage.style.height = h + 'px'; }
  else { stage.style.width = Math.min(w, h / base) + 'px'; stage.style.height = Math.min(h, w * base) + 'px'; }
  fitAll();
}
addEventListener('resize', fitStage); addEventListener('orientationchange', () => setTimeout(fitStage, 250));
function render() {
  const v = VIEWS[view.name](view);
  stage.style.backgroundImage = `url(assets/${v.bg}.webp)`;
  stage.innerHTML = v.html;
  stage.scrollTop = 0;
  if (v.after) { const c = v.after(); cleanup = typeof c === 'function' ? c : null; }
  fitStage(); hydrate();
}
function toast(t, ms = 2600) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; stage.appendChild(d); setTimeout(() => d.remove(), ms);
}
function resume() {
  const c = S.cur;
  if (c.ph === 'draw') return go('draw', { m: c.m });
  if (c.ph === 'exp') return go('exp', { m: c.m });
  return go('photo', { m: c.m });
}
function advanceAfterResult(m) {
  if (m === 3) return go('book');
  if (m < 9) { S.cur = { m: m + 1, ph: 'draw' }; save(); return go('draw', { m: m + 1 }); }
  go('book');
}
const clearedCount = () => Object.keys(S.cleared).length;

/* ---------- 画面 ---------- */
const VIEWS = {};

VIEWS.home = () => {
  const started = clearedCount() > 0 || S.cur.m > 1 || S.cur.ph !== 'draw' || S.draw[1];
  return {
    bg: 'bg-home',
    html: box(22, 20, 56, 11, 'hit', '', '').replace('class="abs hit"', `id="title" class="abs hit" ${act('title')}`) +
      circ(48.4, 79.9, 13, 'c lbl hit', started ? 'つづきから' : '旅に出る', 'font-size:5.2cqw').replace('class="abs', `data-mw=".8" ${act('start')} class="abs`) +
      box(30, 91.3, 36, 4.8, 'c pill hit', '手帳を見る', '').replace('class="abs', `${act('book')} class="abs`),
  };
};

VIEWS.draw = ({ m }) => {
  const C = MI[m], L = LAY[C.lay], d = S.draw[m];
  let h = back('home') + plate(L.plate, C.title);
  h += d ? doneCard(m, L) : MECH[m].html(L);
  h += tbox(L.tbox, d ? resultText(m) : C.ask);
  h += sealBtn(L.seal, '次へ', !!d, 'nextdraw');
  return { bg: L.bg, html: h, after: d ? null : () => MECH[m].after(L) };
};
function doneCard(m, L) {
  const p = L.panel || [9, 23.5, 82, 33];
  return box(p[0] + 4, p[1] + 3, p[2] - 8, p[3] - 6, 'c panelbg fade', `<div class="body" style="font-size:6cqw;line-height:1.6;padding:0 4%">${MI[m].text.replace(/\n/g, ' ')}\n\n${resultText(m).replace(/\n/g, '\n')}</div>`);
}
function finishDraw(m, d) {
  S.draw[m] = d; save();
  const tb = $('#tb'); if (tb) tb.textContent = resultText(m, d);
  const dim = $('#sealdim'); if (dim) dim.style.opacity = 0;
  const s = $('#seal'); if (s) s.classList.add('hit', 'glow');
}

VIEWS.exp = ({ m }) => {
  const C = MI[m], d = S.draw[m];
  const long = (C.text + C.exp).length > 70;
  let title = C.title, body, slot, btn;
  if (m === 9) {
    title = 'ご案内状';
    body = 'ジャズに決まりました。\n\n今日のボーナスステージへ、\nご案内します。\n\n丸の内\nコットンクラブ';
    slot = '開場 15:30\n開演 16:30';
    btn = '向かう';
  } else { body = EXPTXT[m]; slot = resultText(m); btn = C.btn || '撮りにいく'; }
  const f = '';
  return {
    bg: 'bg-exp',
    html: back('draw', m) + plate([20, 7.6, 60, 10], title) +
      box(17, 25, 66, 32, 'c body', `<div style="font-size:4.4cqw">${body}</div>`).replace('class="abs', 'data-mw=".98" data-mh=".98" class="abs') +
      box(21, 65.2, 62, 14.5, 'c body', `<div style="line-height:1.55">${slot}</div>`) +
      box(12.3, 85.4, 66.4, 8.1, 'c pill hit ghost', btn, '').replace('class="abs', `${act('expgo')} class="abs`),
  };
};

VIEWS.photo = ({ m, hunt }) => {
  const C = MI[m], L = LAY.base, has = !!S.cleared[m] || view.has;
  const key = 'm' + m;
  return {
    bg: 'bg-base',
    html: (hunt ? back('hunt') : back('exp', m)) + plate(L.plate, '2人で1枚、撮ってね') +
      box(13, 25.5, 74, 31, 'photo c', `<div class="ph-empty">ここに写真が入るよ</div>`, '').replace('class="abs', `id="ph" data-photo="${key}" class="abs`) +
      box(9, 59.5, 82, 17, 'c tbox', `<div>${C.photo}</div>`, 'padding-bottom:9%').replace('class="abs', 'data-mh=".36" class="abs') +
      box(24, 69.6, 52, 5.4, 'c pill hit', '写真を選ぶ(撮る)', '').replace('class="abs', `${act('pickphoto')} class="abs`) +
      sealBtn(L.seal, 'この1枚で\nクリア', false, 'clear'),
    after: async () => { const u = await photoUrl(key); if (u) enableClear(); },
  };
};
function enableClear() { const dim = $('#sealdim'); if (dim) dim.style.opacity = 0; const s = $('#seal'); if (s) s.classList.add('hit', 'glow'); }

VIEWS.result = ({ m }) => {
  const C = MI[m];
  return {
    bg: 'bg-result',
    html: back('book') + box(24, 8.2, 52, 6.4, 'c plate mahog', `カード${m}を手に入れた`) +
      box(29, 18.5, 43.5, 27.5, 'photo', '', 'transform:rotate(-2.5deg)').replace('class="abs', `data-photo="m${m}" class="abs`) +
      box(10, 60, 80, 9, 'c body', `<div style="font-size:3.9cqw;line-height:1.4">${C.one}</div>`) +
      box(7.1, 75.9, 29, 8.2, 'c pill hit ghost', '手帳を見る', '').replace('class="abs', `${act('book')} class="abs`) +
      circ(63.2, 79.9, 11, 'c lbl hit glow', '次へ', 'font-size:4.7cqw').replace('class="abs', `${act('nextresult', `data-m="${m}"`)} class="abs`),
  };
};

const BOOKC = [26.8, 50.6, 74.4], BOOKR = [35.8, 50.9, 66.0];
VIEWS.book = () => {
  let h = back('home') + plate([18, 7.4, 65, 10.5], '手帳');
  for (let i = 0; i < 9; i++) {
    const m = i + 1, cx = BOOKC[i % 3], cy = BOOKR[Math.floor(i / 3)], cl = S.cleared[m];
    let inner = '';
    let ex = '';
    if (cl) ex = 'border:1.5px solid #c9993a;border-radius:1.6cqw;';
    else if (m === 3 && S.huntOn) inner = `<span style="font-size:3cqw;color:#7a4f12;line-height:1.3;text-align:center">色さがし<br>${S.hunt[0].length + S.hunt[1].length}/18</span>`;
    else inner = `<span style="font-size:6.5cqw;color:rgba(110,70,20,.45)">${m}</span>`;
    h += box(cx - 9.3, cy - 6.1, 18.6, 12.2, `c thumb ${cl || (m === 3 && S.huntOn) ? 'hit' : ''}`, inner, ex + (cl ? '' : 'background:none;border:none;'))
      .replace('class="abs', `${cl ? `data-photo="m${m}" ` : ''}${act('card', `data-m="${m}"`)} class="abs`);
  }
  const all = clearedCount() === 9;
  if (all) h += box(22, 83.2, 56, 6.2, 'c pill hit glow', 'ゴールを見る', '').replace('class="abs', `${act('goal')} class="abs`);
  else if (S.huntOn && !S.cleared[3]) {
    h += box(12, 83.2, 36, 6.2, 'c pill hit', 'つづき', '').replace('class="abs', `${act('start')} class="abs`);
    h += box(52, 83.2, 36, 6.2, 'c pill hit', '色さがし', '').replace('class="abs', `${act('hunt')} class="abs`);
  } else h += box(28, 83.2, 44, 6.2, 'c pill hit', 'つづき', '').replace('class="abs', `${act('start')} class="abs`);
  return { bg: 'bg-book', html: h };
};

VIEWS.goal = () => {
  const cx = [29, 51, 73], cy = [24.8, 36.5, 48.2];
  let h = back('book');
  for (let i = 0; i < 9; i++) {
    h += box(cx[i % 3] - 9.8, cy[Math.floor(i / 3)] - 5.3, 19.6, 10.6, 'thumb hit', '', 'border:1.5px solid #e0b53a;box-shadow:0 0 8px rgba(255,220,120,.8)')
      .replace('class="abs', `data-photo="m${i + 1}" ${act('card', `data-m="${i + 1}"`)} class="abs`);
  }
  h += box(9, 60, 82, 10, 'c body', '<div style="font-size:4.2cqw;line-height:1.6">生まれてきてくれてありがとう\n君が宝物だよ</div>');
  h += circ(49.5, 82.6, 12, 'c lbl', '誕生日\nおめでとう', '').replace('class="abs', 'data-mw=".8" data-mh=".6" class="abs');
  h += box(27, 90.5, 46, 4.8, 'c pill hit', '手帳にもどる', '').replace('class="abs', `${act('book')} class="abs`);
  return { bg: 'bg-goal', html: h };
};

VIEWS.hunt = () => {
  const dr = S.draw[3] ? S.draw[3].r : ['?', '?'];
  let h = back('book') + plate(LAY.base.plate, '色さがし');
  for (let w = 0; w < 2; w++) {
    const x = w ? 51 : 10, n = S.hunt[w].length;
    h += box(x - 0.5, 23.6, 40, 4.4, 'c lbl', `${WHO[w]}：${dr[w]}　${n}/9`).replace('class="abs', 'data-mw=".98" data-mh=".98" class="abs');
    for (let i = 0; i < 9; i++) {
      const k = S.hunt[w][i];
      h += box(x + (i % 3) * 13.2, 29 + Math.floor(i / 3) * 7.7, 12, 7, 'thumb ' + (k ? 'hit' : ''), '', k ? '' : 'opacity:.35')
        .replace('class="abs', `${k ? `data-photo="${k}" ${act('huntthumb', `data-w="${w}" data-i="${i}"`)}` : ''} class="abs`);
    }
    h += box(x + 1, 52, 37, 5.2, 'c pill hit ' + (n >= 9 ? 'off' : ''), n >= 9 ? 'そろった！' : '写真を足す', '').replace('class="abs', `${act('huntadd', `data-w="${w}"`)} class="abs`);
  }
  const ok = S.hunt[0].length >= 9 && S.hunt[1].length >= 9;
  h += tbox(LAY.base.tbox, ok ? '2人とも9枚そろったよ！\n最後に見つけたものの前で、\n2人で1枚。' : '見つけた色のものを撮って、\n写真を足そう。\n2人とも9枚そろったら、最後の1枚へ！');
  h += sealBtn(LAY.base.seal, '最後の\n1枚へ', ok, 'huntfinal');
  return { bg: 'bg-base', html: h };
};

/* ---------- 抽選の仕掛け ---------- */
const MECH = {};

/* M1 ルーレット */
const AREAS8 = ['鎌倉', '恵比寿', '大宮', '大手町', '秩父', '野方', '横浜', '上野'];
MECH[1] = {
  html: () => {
    const labels = AREAS8.map((a, i) => `<div style="position:absolute;inset:0;transform:rotate(${i * 45}deg)"><div class="tag" style="position:absolute;left:50%;top:15%;transform:translateX(-50%);font-size:3.2cqw">${a}</div></div>`).join('');
    return box(14.9, 26.65, 70, 0, '', `<div id="wheel" style="position:relative;width:100%;aspect-ratio:1;border-radius:50%;background:url(assets/wheel.webp) center/100% 100% no-repeat">${labels}</div>`, 'height:auto') +
      box(12, 25, 76, 36, 'hit', '', 'z-index:4').replace('class="abs', `id="wtap" class="abs`);
  },
  after: () => {
    const w = $('#wheel'); let st = 'idle', a = 0, raf, last;
    const set = (v) => { w.style.transform = `rotate(${v}deg)`; };
    const spin = (t) => { if (st !== 'spin') return; const dt = last ? (t - last) / 1000 : 0; last = t; a += 760 * dt; set(a); raf = requestAnimationFrame(spin); };
    $('#wtap').onclick = () => {
      if (st === 'idle') { st = 'spin'; $('#tb').textContent = '止めたいところで、もう一度タップ！'; last = 0; raf = requestAnimationFrame(spin); }
      else if (st === 'spin') {
        st = 'stop';
        const a0 = a % 360; const base = a - a0;
        const AF = base + 360 * 3 + 225; // 『大手町』(4番目=135°)が上に来る
        const t0 = performance.now(), D = 3000;
        const step = (t) => { const p = Math.min(1, (t - t0) / D); const e = 1 - Math.pow(1 - p, 3); set(a0 + base + (AF - a0 - base) * e); if (p < 1) raf = requestAnimationFrame(step); else { st = 'done'; finishDraw(1, { v: '大手町' }); } };
        raf = requestAnimationFrame(step);
      }
    };
    return () => cancelAnimationFrame(raf);
  },
};

/* M2 スクラッチ */
MECH[2] = {
  html: () => {
    const names = shuffle(['お寿司', 'すき焼き', '鰻']);
    window.__m2 = names;
    let h = '';
    for (let i = 0; i < 3; i++) {
      const x = 13 + i * 25.5, rot = [-2.5, 1.5, -1][i];
      h += box(x, 29, 22, 19, 'c', `<div style="width:100%;height:100%;border:2.5px solid #5a3510;border-radius:2cqw;background:#ecd29b;color:#3a2210;display:flex;align-items:center;justify-content:center;font-size:5cqw;letter-spacing:.04em;box-shadow:0 4px 10px rgba(0,0,0,.55)">${names[i]}</div>`, `z-index:1;transform:rotate(${rot}deg)`);
      h += box(x, 29, 22, 19, 'hit', `<canvas id="sc${i}" style="width:100%;height:100%;border-radius:2cqw;border:2.5px solid #5a3510;box-shadow:0 4px 10px rgba(0,0,0,.55)"></canvas>`, `z-index:2;transform:rotate(${rot}deg)`);
    }
    return h;
  },
  after: () => {
    const names = window.__m2; let chosen = -1, finished = false;
    for (let i = 0; i < 3; i++) {
      const cv = $('#sc' + i), dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const g = cv.getContext('2d');
      const gr = g.createLinearGradient(0, 0, cv.width, cv.height); gr.addColorStop(0, '#d7ac4a'); gr.addColorStop(.5, '#b4822a'); gr.addColorStop(1, '#cfa243');
      g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);
      for (let k = 0; k < 90; k++) { g.strokeStyle = `rgba(255,${215 + Math.random() * 25},${130 + Math.random() * 50},${.18 + Math.random() * .25})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const y = Math.random() * cv.height; g.moveTo(0, y); g.lineTo(cv.width, y + (Math.random() - .5) * 40); g.stroke(); }
      g.fillStyle = 'rgba(60,30,6,.8)'; g.font = `${cv.width * .22}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(['①', '②', '③'][i], cv.width / 2, cv.height / 2);
      let down = false, n = 0;
      const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height]; };
      const scratch = (e) => {
        if (!down || finished) return; if (chosen >= 0 && chosen !== i) return;
        if (chosen < 0) { chosen = i; const others = shuffle(['すき焼き', '鰻']); const lab = ['お寿司', ...others]; const order = [i, ...[0, 1, 2].filter((k) => k !== i)]; order.forEach((k, j) => { names[k] = lab[j]; const cell = $('#sc' + k).parentElement.previousElementSibling.firstElementChild; cell.textContent = lab[j]; }); } const [x, y] = pos(e);
        g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, cv.width * .09, 0, 7); g.fill();
        if (++n % 6 === 0) {
          let c = 0, t = 0; for (let gx = 1; gx < 12; gx++) for (let gy = 1; gy < 12; gy++) { t++; if (g.getImageData(gx * cv.width / 12 | 0, gy * cv.height / 12 | 0, 1, 1).data[3] < 40) c++; }
          if (c / t > .42) done();
        }
      };
      const done = () => {
        if (finished) return; finished = true;
        for (let k = 0; k < 3; k++) { const c = $('#sc' + k); c.style.transition = 'opacity .6s'; c.style.opacity = k === i ? 0 : .18; c.style.pointerEvents = 'none'; }
        finishDraw(2, { v: names[i] });
      };
      cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); scratch(e); });
      cv.addEventListener('pointermove', scratch);
      cv.addEventListener('pointerup', () => { down = false; });
      cv.addEventListener('pointercancel', () => { down = false; });
    }
  },
};

/* M3 カード引き */
const FAN = [[15, 43, -16], [32.5, 40.5, -8], [50, 39, 0], [67.5, 40.5, 8], [85, 43, 16]];
MECH[3] = {
  html: () => FAN.map((f, i) => box(f[0] - 12, f[1] - 9.15, 24, 18.3, 'hit', '', 'z-index:2').replace('class="abs', `id="fc${i}" data-i="${i}" class="abs`)).join(''),
  after: () => {
    const cols = shuffle(COLORS.map((c) => c[0])); const got = [];
    FAN.forEach((f, i) => { $('#fc' + i).onclick = () => {
      if (got.length >= 2 || got.some((g) => g.i === i)) return;
      const who = got.length, c = cols[i]; got.push({ i, c });
      const el = $('#fc' + i); el.classList.remove('hit');
      el.innerHTML = `<div class="colorcard c pop" style="width:100%;height:100%;background:${COLORMAP[c]};flex-direction:column;transform:rotate(${f[2]}deg)"><div style="font-size:3.2cqw">${WHO[who]}</div><div>${c}</div></div>`;
      if (got.length === 1) $('#tb').textContent = `${WHO[0]}の色は『${c}』！\n次は ${WHO[1]} が1枚、タップしてね`;
      else finishDraw(3, { r: got.map((g) => g.c) });
    }; });
  },
};

/* M4 あみだ(横棒の位置は絵に描かれているものと同じ) */
const LX = [24.8, 37.6, 50.2, 62.9, 75.7], LT = 28.9, LB = 49.9;
const PAIR_Y = [[0, 32.8], [2, 32.1], [1, 35.5], [3, 34.2], [0, 38.1], [3, 37.4], [2, 39.5], [1, 41.3], [3, 43.1], [0, 44.5], [2, 45.8]].sort((a, b) => a[1] - b[1]);
MECH[4] = {
  html: () => LX.map((x, i) => box(x - 5.5, 26.5, 11, 26, 'hit', '', 'z-index:2').replace('class="abs', `id="lc${i}" class="abs`)).join('') +
    `<svg id="lsvg" class="abs" viewBox="0 0 100 216.7" style="left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:3"></svg>`,
  after: () => {
    const ends = shuffle(AMOUNTS); const got = []; const svg = $('#lsvg'); const Y = (p) => p * 2.1667; let busy = false;
    const path = (s) => { let c = s; const pts = [[LX[c], LT]]; PAIR_Y.forEach(([pr, y]) => { if (c === pr) { pts.push([LX[c], y], [LX[c + 1], y]); c++; } else if (c === pr + 1) { pts.push([LX[c], y], [LX[c - 1], y]); c--; } }); pts.push([LX[c], LB]); return { pts, end: c }; };
    LX.forEach((x, i) => { $('#lc' + i).onclick = async () => {
      if (busy || got.length >= 2 || got.some((g) => g.s === i)) return; busy = true;
      const { pts, end } = path(i), who = got.length;
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute('fill', 'none'); poly.setAttribute('stroke', who ? '#d8402f' : '#2f6fd0'); poly.setAttribute('stroke-width', '1.1'); poly.setAttribute('stroke-linecap', 'round'); poly.setAttribute('stroke-linejoin', 'round'); poly.style.filter = 'drop-shadow(0 0 1px #fff3c0)';
      svg.appendChild(poly);
      for (let k = 1; k <= pts.length; k++) { poly.setAttribute('points', pts.slice(0, k).map((p) => `${p[0]},${Y(p[1])}`).join(' ')); await wait(k === 1 ? 50 : 280); }
      const amt = ends[end]; got.push({ s: i, v: amt });
      const tag = document.createElement('div'); tag.className = 'abs tag pop'; tag.style.cssText = `left:calc(${LX[end]}% - 6.5cqw);width:13cqw;top:${LB + 1.5 + who * 2.5}%;text-align:center;z-index:4;font-size:3cqw;padding:.2% 0;${who ? 'background:#f3c9c2;border-color:#a8362a' : 'background:#cfe0f5;border-color:#2a5aa0'}`; tag.textContent = `${amt}円`; stage.appendChild(tag);
      busy = false;
      if (got.length === 1) $('#tb').textContent = `${WHO[0]}の予算は ${amt}円！\n次は ${WHO[1]} が、別の線をタップしてね`;
      else finishDraw(4, { r: got.map((g) => g.v) });
    }; });
  },
};

/* M5 サイコロ */
MECH[5] = {
  html: () => box(18, 26, 66, 30, 'hit', '', 'z-index:2').replace('class="abs', `id="dtap" class="abs`) +
    box(41.5, 33.5, 17, 7.8, 'c colorcard parch', '?', 'font-size:6.5cqw;z-index:3;opacity:0;pointer-events:none;transition:opacity .5s').replace('class="abs', `id="dnum" class="abs`),
  after: () => {
    let on = false;
    $('#dtap').onclick = async () => {
      if (on || S.draw[5]) return; on = true;
      const num = $('#dnum'); num.style.opacity = 1; $('#dtap').classList.add('shake');
      const n = 1 + Math.floor(Math.random() * 6);
      for (let k = 0; k < 14; k++) { num.textContent = 1 + Math.floor(Math.random() * 6); await wait(70 + k * 12); }
      $('#dtap').classList.remove('shake'); num.textContent = n; num.classList.add('pop');
      finishDraw(5, { n, v: POSES[n - 1] });
      setTimeout(() => { num.style.opacity = 0; }, 1500);
    };
  },
};

/* M6・M8 の共通(2回引く) */
function pullPanel(m, items, art, tip) {
  return {
    html: (L) => { const p = L.panel; return box(p[0], p[1], p[2], p[3], 'c', art, 'flex-direction:column;gap:2cqw') + box(p[0] + 16, p[1] + 26, p[2] - 32, 5.5, 'c pill hit', 'まわす', '').replace('class="abs', `id="pull" class="abs`); },
    after: () => {
      const it = shuffle(items); const got = []; let busy = false;
      $('#pull').onclick = async () => {
        if (busy || got.length >= 2) return; busy = true;
        const who = got.length; const art = $('#art'); art.classList.add('shake'); await wait(900); art.classList.remove('shake');
        const v = it[who]; got.push(v);
        $('#res').innerHTML = `<span style="font-size:3.4cqw">${WHO[who]}</span><br>${v.replace(/\n/g, '<br>')}`; $('#res').classList.remove('fade'); void $('#res').offsetWidth; $('#res').classList.add('pop');
        busy = false;
        if (got.length === 1) { $('#tb').textContent = `${WHO[0]}：${v.replace(/\n/g, '')}\n次は ${WHO[1]} が${tip}`; $('#pull').textContent = 'もう一度まわす'; }
        else { $('#pull').classList.add('off'); finishDraw(m, { r: got }); }
      };
    },
  };
}
const GACHA_ART = `<div id="art" class="brass c" style="width:34cqw;height:34cqw;border-radius:50%;font-size:6cqw">ガチャ</div><div id="res" data-mw=".96" data-mh=".98" class="c lbl" style="width:100%;font-size:5cqw;min-height:8cqw"></div>`;
const TRAY_ART = `<div id="art" class="brass c" style="width:52cqw;height:22cqw;border-radius:2cqw;font-size:5.4cqw">トレイ</div><div id="res" data-mw=".96" data-mh=".98" class="c lbl" style="width:94%;font-size:3.9cqw;min-height:14cqw;line-height:1.5"></div>`;
MECH[6] = pullPanel(6, DRINKS, GACHA_ART, '、まわしてね');
MECH[8] = pullPanel(8, CHALLENGES, TRAY_ART, '、まわしてね');

/* M7 ダイヤル(誕生日の歌のテンポ合わせ) */
const BIRTHDAY = [[60, .75], [60, .25], [62, 1], [60, 1], [65, 1], [64, 2], [60, .75], [60, .25], [62, 1], [60, 1], [67, 1], [65, 2], [60, .75], [60, .25], [72, 1], [69, 1], [65, 1], [64, 1], [62, 1], [70, .75], [70, .25], [69, 1], [65, 1], [67, 1], [65, 2]];
const Tempo = {
  ctx: null, bpm: 60, i: 0, nextT: 0, timer: null,
  start() {
    if (this.timer) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const AC = window.AudioContext || window.webkitAudioContext; this.ctx = this.ctx || new AC(); this.ctx.resume();
    this.i = 0; this.nextT = this.ctx.currentTime + .1;
    this.timer = setInterval(() => this.tick(), 40);
  },
  tick() {
    while (this.nextT < this.ctx.currentTime + .25) {
      const [n, b] = BIRTHDAY[this.i % BIRTHDAY.length]; const spb = 60 / this.bpm; const f = 440 * Math.pow(2, (n - 69) / 12);
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, this.nextT); g.gain.linearRampToValueAtTime(.35, this.nextT + .02); g.gain.exponentialRampToValueAtTime(.001, this.nextT + Math.max(.18, b * spb * .9));
      o.connect(g); g.connect(this.ctx.destination); o.start(this.nextT); o.stop(this.nextT + b * spb);
      this.nextT += b * spb; this.i++;
      if (this.i % BIRTHDAY.length === 0) this.nextT += spb; // 一周ごとに少しだけ間をあける
    }
  },
  stop() { clearInterval(this.timer); this.timer = null; },
};
const TARGET = 112, TOL = 10;
MECH[7] = {
  html: () => box(30, 24.5, 40, 0, 'c', `<div id="dial" style="position:relative;width:100%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 40% 35%,#f1d58f,#c18a26 45%,#6a420c);border:3px solid #4a2a08;box-shadow:0 5px 12px rgba(0,0,0,.55);touch-action:none">
      <div id="needle" style="position:absolute;left:50%;top:50%;width:6%;height:46%;margin-left:-3%;transform-origin:50% 0;background:linear-gradient(#5a2a0a,#3a1608);border-radius:3cqw;transform:rotate(180deg)"></div>
      <div style="position:absolute;left:50%;top:50%;width:14%;height:14%;margin:-7% 0 0 -7%;border-radius:50%;background:radial-gradient(circle at 35% 30%,#f1d58f,#9a6a1c);border:2px solid #4a2a08"></div></div>`, 'height:auto') +
    box(9, 25, 22, 5, 'c', '<span style="font-size:3.4cqw;color:#f6e3b4;text-shadow:0 1px 2px #000">おそい</span>', '') +
    box(69, 25, 22, 5, 'c', '<span style="font-size:3.4cqw;color:#f6e3b4;text-shadow:0 1px 2px #000">はやい</span>', '') +
    box(18, 47.5, 64, 6.5, 'c pill hit', '音を出す', '').replace('class="abs', `id="snd" class="abs`),
  after: () => {
    const dial = $('#dial'), needle = $('#needle'); let ang = 100, started = false, dragging = false, finished = false;
    const setAng = (a) => { ang = Math.max(-135, Math.min(135, a)); needle.style.transform = `rotate(${180 - ang}deg)`; Tempo.bpm = 50 + 130 * (ang + 135) / 270; };
    setAng(105);
    const fromEvent = (e) => { const b = dial.getBoundingClientRect(); const dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2); setAng(Math.atan2(dx, -dy) * 180 / Math.PI); };
    dial.onpointerdown = (e) => { if (!started || finished) return; dragging = true; dial.setPointerCapture(e.pointerId); fromEvent(e); };
    dial.onpointermove = (e) => { if (dragging) fromEvent(e); };
    dial.onpointerup = dial.onpointercancel = () => { dragging = false; };
    const sndBtn = $('#snd');
    sndBtn.onclick = () => {
      if (finished) return;
      if (!started) { started = true; Tempo.start(); sndBtn.textContent = '止める'; $('#tb').textContent = 'ダイヤルを回して、\nちょうどいいテンポで「止める」を押そう'; return; }
      if (Math.abs(Tempo.bpm - TARGET) <= TOL) { finished = true; Tempo.stop(); sndBtn.classList.add('off'); finishDraw(7, { ok: 1 }); }
      else { $('#tb').textContent = Tempo.bpm > TARGET ? 'ちょっとはやいかも。\nもう少しおそく…' : 'ちょっとおそいかも。\nもう少しはやく…'; }
    };
    return () => Tempo.stop();
  },
};

/* M9 ジュークボックス */
MECH[9] = {
  html: (L) => { const p = L.panel; return box(p[0] + 6, p[1] + 2, p[2] - 12, 24, 'c mahog', `<div id="reel" style="font-size:7cqw;letter-spacing:.06em;text-align:center">${GENRES[0]}</div>`, 'flex-direction:column') + box(p[0] + 16, p[1] + 26.5, p[2] - 32, 5.5, 'c pill hit', 'ボタンを押す', '').replace('class="abs', `id="jb" class="abs`); },
  after: () => {
    let busy = false;
    $('#jb').onclick = async () => {
      if (busy || S.draw[9]) return; busy = true; const reel = $('#reel'); let i = 0;
      for (let k = 0; k < 26; k++) { i = (i + 1) % GENRES.length; reel.textContent = GENRES[i]; await wait(55 + k * 9); }
      while (GENRES[i] !== 'ジャズ') { i = (i + 1) % GENRES.length; reel.textContent = GENRES[i]; await wait(260); }
      reel.classList.add('pop'); $('#jb').classList.add('off'); finishDraw(9, { v: 'ジャズ' });
    };
  },
};

/* ---------- 操作 ---------- */
let busyPhoto = false;
const ACT = {
  title() { ACT._t = (ACT._t || []).filter((t) => Date.now() - t < 4000); ACT._t.push(Date.now()); if (ACT._t.length >= 7) { ACT._t = []; if (confirm('最初からやり直しますか?\n(撮った写真も消えます)')) resetAll(); } },
  start() { resume(); },
  book() { go('book'); },
  goal() { go('goal'); },
  hunt() { go('hunt'); },
  back(d) { const to = d.to || 'home'; go(to, d.m ? { m: +d.m } : {}); },
  nextdraw() { if (!S.draw[view.m]) return; S.cur = { m: view.m, ph: view.m === 9 ? 'exp' : 'exp' }; save(); go('exp', { m: view.m }); },
  expgo() {
    const m = view.m;
    if (m === 3) { S.huntOn = true; S.cur = { m: 4, ph: 'draw' }; save(); toast('色さがしは、手帳の「色さがし」からいつでも進められるよ'); return go('draw', { m: 4 }); }
    S.cur = { m, ph: 'photo' }; save(); go('photo', { m });
  },
  async pickphoto() {
    if (busyPhoto) return; busyPhoto = true;
    try {
      const f = (await pickFiles(false))[0]; if (!f) return;
      const b = await shrink(f); await putPhoto('m' + view.m, b);
      const ph = $('#ph'); const u = await photoUrl('m' + view.m); ph.style.backgroundImage = `url(${u})`; const e = ph.querySelector('.ph-empty'); if (e) e.remove();
      enableClear();
    } catch (e) { toast('写真を保存できませんでした。\nもう一度ためしてね'); }
    finally { busyPhoto = false; }
  },
  async clear() {
    const m = view.m; const u = await photoUrl('m' + m); if (!u) return;
    if (m === 3) { try { await makeCollage(); } catch (e) {} }
    S.cleared[m] = Date.now(); if (m !== 3 || !S.huntOn) {} save();
    if (m === 3) { /* 色さがしからの最後の1枚 */ } else { S.cur = { m, ph: 'photo' }; }
    save(); go('result', { m });
  },
  nextresult(d) { advanceAfterResult(+d.m); },
  async card(d) {
    const m = +d.m;
    if (!S.cleared[m]) { if (m === 3 && S.huntOn) return go('hunt'); return; }
    const u = await photoUrl('m' + m); if (!u) return;
    const md = document.createElement('div'); md.className = 'modal';
    md.innerHTML = `<img id="mimg" src="${u}"><div class="cap">${MI[m].photo}</div>${m === 3 ? `<div class="pill c" data-act="collage" style="padding:1.6cqw 5cqw">9枚のコレクションを見る</div>` : ''}<div class="cap" style="opacity:.6;font-size:3.2cqw">タップで閉じる</div>`;
    md.onclick = async (e) => { const a = e.target.closest('[data-act="collage"]'); if (a) { e.stopPropagation(); const c = await photoUrl('collage'); if (c) { $('#mimg').src = c; a.remove(); } return; } md.remove(); };
    stage.appendChild(md);
  },
  async huntadd(d) {
    const w = +d.w; const have = S.hunt[w].length; if (have >= 9) return;
    if (busyPhoto) return; busyPhoto = true;
    try {
      const files = (await pickFiles(true)).slice(0, 9 - have); if (!files.length) return;
      toast('写真を保存しています…', 4000);
      for (const f of files) {
        const idx = S.hunt[w].length; const k = `h${w}-${idx}`;
        await putPhoto(k, await shrink(f, 900)); S.hunt[w].push(k); save();
      }
      go('hunt');
    } catch (e) { toast('写真を保存できませんでした。\nもう一度ためしてね'); }
    finally { busyPhoto = false; }
  },
  async huntthumb(d) {
    const w = +d.w, i = +d.i, k = S.hunt[w][i]; const u = await photoUrl(k); if (!u) return;
    const md = document.createElement('div'); md.className = 'modal';
    md.innerHTML = `<img src="${u}"><div class="pill c" data-act="del" style="padding:1.6cqw 5cqw">この写真を消す</div><div class="cap" style="opacity:.6;font-size:3.2cqw">タップで閉じる</div>`;
    md.onclick = async (e) => {
      if (e.target.closest('[data-act="del"]')) {
        e.stopPropagation();
        S.hunt[w].splice(i, 1); // 詰め直し
        const keep = []; for (const kk of S.hunt[w].concat([k])) keep.push(kk);
        // キー名を詰める
        const blobs = []; for (const kk of S.hunt[w]) blobs.push(await idb.get(kk));
        for (let j = 0; j < 9; j++) { try { await idb.del(`h${w}-${j}`); } catch (x) {} if (urls[`h${w}-${j}`]) { URL.revokeObjectURL(urls[`h${w}-${j}`]); delete urls[`h${w}-${j}`]; } }
        S.hunt[w] = []; for (let j = 0; j < blobs.length; j++) { await idb.set(`h${w}-${j}`, blobs[j]); S.hunt[w].push(`h${w}-${j}`); }
        save(); md.remove(); go('hunt'); return;
      }
      md.remove();
    };
    stage.appendChild(md);
  },
  huntfinal() { if (S.hunt[0].length < 9 || S.hunt[1].length < 9) return; go('photo', { m: 3, hunt: 1 }); },
};
stage.addEventListener('click', (e) => { const t = e.target.closest('[data-act]'); if (t && ACT[t.dataset.act] && !t.closest('.modal')) ACT[t.dataset.act]({ ...t.dataset }); });

async function makeCollage() {
  const T = 190, G = 10, W = 1200, H = 3 * T + 2 * G + 120;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#2a160a'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f6e3b4'; g.font = '34px serif'; g.textAlign = 'center';
  for (let w = 0; w < 2; w++) {
    const x0 = w ? 630 : 30; g.fillText(`${WHO[w]}の ${S.draw[3] ? S.draw[3].r[w] : ''}`, x0 + (3 * T + 2 * G) / 2, 52);
    for (let i = 0; i < 9; i++) {
      const b = await idb.get(S.hunt[w][i]); if (!b) continue; const bmp = await createImageBitmap(b);
      const s = Math.max(T / bmp.width, T / bmp.height); const sw = T / s, sh = T / s;
      g.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, x0 + (i % 3) * (T + G), 90 + Math.floor(i / 3) * (T + G), T, T);
    }
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85)); await putPhoto('collage', blob);
}

async function resetAll() {
  try { await idb.clear(); } catch (e) {}
  Object.keys(urls).forEach((k) => delete urls[k]);
  S = fresh(); save(); go('home'); toast('はじめの状態にもどしたよ');
}

/* ---------- 起動 ---------- */
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__tabi = { go, S: () => S, resetAll, MI, putPhoto, save };
go('home');
