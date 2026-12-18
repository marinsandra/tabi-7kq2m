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
const back = (to = 'home', m = '', pos = [3.2, 2.8, 10.5, 4.9]) => box(pos[0], pos[1], pos[2], pos[3], 'hit', '', '') .replace('class="abs hit"', `class="abs hit" ${act('back', `data-to="${to}" data-m="${m}"`)}`);
const plate = (p, t) => box(p[0], p[1], p[2], p[3], 'c plate', t);
const sealBtn = (s, label, on, a, id = 'seal', ex = '') =>
  circ(s[0], s[1], s[2], `c lbl ${on ? 'hit' : ''}`, label, 'font-size:4.7cqw;' + ex).replace('class="abs', `id="${id}" ${act(a)} class="abs`) +
  circ(s[0], s[1], s[2] + 1.5, 'dim', '', on ? 'opacity:0' : '').replace('class="abs', `id="${id}dim" class="abs`);
const tbox = (p, t, extra = '') => box(p[0], p[1], p[2], p[3], 'c tbox', `<div id="tb">${t}</div>`, extra);

const LAY = {
  base: { bg: 'bg-base', plate: [17, 7.8, 66, 9.5], panel: [9, 23.5, 82, 33], tbox: [9, 59.5, 82, 17], seal: [49.3, 85.4, 14] },
  m1: { bg: 'bg-m1', plate: [16.1, 10.8, 67, 8.6], tbox: [13, 66, 72, 14], seal: [49.4, 88.3, 13] },
  m2: { bg: 'bg-m2', plate: [20, 7.6, 60, 10], panel: [9, 23, 82, 34], tbox: [9, 60, 82, 17], seal: [49.2, 85.6, 14] },
  m3: { bg: 'bg-m3', plate: [21, 7.4, 59, 9], tbox: [9, 58.6, 81, 16], seal: [49.3, 85.6, 14] },
  m4: { bg: 'bg-m4', plate: [20, 7.6, 60, 10], tbox: [9, 60, 82, 17], seal: [48.8, 85.8, 14] },
  m6: { bg: 'bg-m6', plate: [24, 7.8, 51.7, 6.5], tbox: [12.5, 60.5, 75, 13.5], seal: [49.4, 86.5, 16] },
  m7: { bg: 'bg-m7', plate: [21, 8.4, 57.5, 5.6], tbox: [12, 60.3, 76.5, 14], seal: [49.6, 86.2, 16] },
  m8: { bg: 'bg-m8', plate: [21, 8.4, 57.5, 5.6], tbox: [12, 60.3, 76.5, 14], seal: [49.6, 86.2, 16] },
  m9: { bg: 'bg-m9', plate: [21, 8.4, 57.5, 5.6], tbox: [12, 60.3, 76.5, 14], seal: [49.6, 86.2, 16] },
  m5: { bg: 'bg-m5', plate: [20, 6.0, 60, 10], tbox: [17.7, 65.2, 64.5, 13.2], seal: [49.2, 86.8, 14] },
};

/* ---------- ミッションの中身 ---------- */
const COLORS = [['赤', '#c8372b'], ['白', '#f6f1e6'], ['青', '#2f5fa8'], ['金', '#e0b53a'], ['黄色', '#f4d83c']];
const COLORMAP = Object.fromEntries(COLORS);
const AMOUNTS = [100, 300, 500, 1000, 1500];
const POSES = ['映画のポスター風', '雑誌の表紙風', 'ミュージカルの決めポーズ', 'エアギターでセッション', '灯りを活かしたシルエット風', '2人でジャンプ'];
const DRINKS = ['あたたかい', 'つめたい', 'あまい', 'にがい'];
const CHALLENGES = [
  '目をとじた相手を30歩、\n手を引いて案内する(人の少ない広場で)',
  '通りすがりの人に、\n2人の写真をお願いする',
  '10秒間、目を合わせて笑わない',
  'ハミングで1曲、\n相手に当ててもらう',
  '言葉を使わずに、\n「ありがとう」を伝える',
];
const AREAS = ['鎌倉', '恵比寿', '大宮', '大手町', '秩父', '野方'];
const CARDBACK = ['Once Upon a Time', 'Stardust', 'Tambourine', 'Book of Days', 'キセキ', 'Heaven', 'Theme', 'Young And Beautiful', 'たしかなこと'];
const GENRES = ['ロック', 'ジャズ', 'クラシック', 'オペラ', 'ヘヴィメタル', 'ドリームポップ', 'ボサノヴァ', 'レゲエ', 'ヒップホップ', 'カントリー'];

const MI = {
  1: { lay: 'm1', title: '今日はどこに出かけよう？', text: '誕生日デートスタート！\nまずは行く場所を決めよう！', ask: 'ルーレットをタップしよう！', exp: 'ルーレットで行き先が決まったよ。\nさあ、出発しよう！', photo: 'おめかしして素敵だね😉', one: 'お似合いの二人❤️' },
  2: { lay: 'm2', title: 'お昼は何を食べよう？', text: 'お昼は何を食べようかな？', ask: 'お腹が空いてきたね！\n3枚のなかから1枚、指でこすってね！', exp: '今日のお昼ごはんが決まったよ。\n食べ終わったら、カウンターで2人で1枚。', photo: '食後に、カウンターで2人で1枚', pt: 'お寿司は美味しかったかな〜😏🩷', one: 'お腹が満たされていい笑顔☺️' },
  3: { lay: 'm3', title: 'デデン！街中チャレンジ！', text: 'お腹がいっぱいになったね！\n次はチャレンジミッション', ask: 'カードを引いて\n出た色の写真を9枚撮ろう！\n（ともくん→まりんの順で引くよ）', exp: '引いた色のものを、\n2人でそれぞれ9枚ずつ撮りためよう。\n9枚そろったら、最後に見つけた\nものの前で、2人で1枚。\n今日1日でクリアすればOK！', photo: 'おめでとう！！', one: '今日の旅は楽しんでいるかな？', btn: '挑戦する' },
  4: { lay: 'm4', title: 'プレゼント交換！？🎁', btn: 'レッツ！ショッピング！', pt: 'こういうデートもたまにはいいよね🤭', text: '今日はお祭りがあるみたいだね。\n次のルールに従ってプレゼントしあおう！', ask: '好きな線をタップしてね\n(ともき → まりん の順)', exp: 'あみだで決まった予算で、相手のために1つ選んで買おう。', photo: '買った物と、2人で1枚', one: '贈りものは、気持ちのかたち' },
  5: { lay: 'm5', title: '思い出は写真に残そう！', text: '次は、サイコロだよ！', ask: 'サイコロをタップしよう！', exp: '出た目のポーズで、2人で撮ろう！', photo: '何が選ばれるかな？', one: '撮影大会いつも楽しいよ☺️' },
  6: { lay: 'm6', title: 'ちょっとひと休み☕️', text: 'ガチャを回したら\n相手の飲み物を\n選んであげよう！', ask: 'ガチャをタップして、まわそう\n(ともき → まりん の順)', exp: '条件に合う飲み物は\n見つかるかな？', photo: 'ゆっくり召し上がれ！', btn: '乾杯する', one: 'ひと息つくのも、旅のうち' },
  7: { lay: 'm7', title: 'よ〜く聞いてみよう！', text: 'つまみを押して、\nハッピーバースデーを正しいテンポに合わせよう！', ask: 'ラジオの左右のつまみを\n押して、音を出してね', exp: '右のつまみでテンポが速く、左のつまみで遅くなるよ。ちょうどいいところで、真ん中をタップしてね。\n(静かな場所で。マナーモードはオフにしてね)', photo: '28歳も素敵な一年を過ごそうね！', one: 'ちょうどいいテンポで、一緒に歩いて行こう' },
  8: { lay: 'm8', title: '思い出を再生しよう！', text: 'トレイが開いた！\n中のチャレンジを2人でやってみよう！', ask: '今年も色々2人でやったね\n思い出に残っていることは？？', exp: 'トレイから出たチャレンジを、2人でやってみよう。', photo: '写真を見返す時間も楽しいよね☺️', one: 'ふたりでやれば、なんでも特別' },
  9: { lay: 'm9', title: '今日の音楽を決めよう！', text: '次は何をしよう？\nゆっくり音楽を聴いてみようか。', ask: 'ジュークボックスをタップして、\nジャンルを止めてね', exp: '', photo: 'とびっきりの笑顔で撮ろう！', one: '音楽は、ここからはじまる' },
};
const EXPTXT = {
  1: '誕生日デートスタート！\nまずは行く場所を\n決めよう！\n\nルーレットで行き先が\n決まったよ。\nさあ、出発しよう！',
  2: 'お昼は何を\n食べようかな？\n\n今日のお昼ごはんが\n決まったよ。\n食べ終わったら、\nカウンターで2人で1枚。',
  3: 'お腹がいっぱいに\nなったね！\n\n引いた色のものを、\n2人でそれぞれ9枚ずつ\n撮りためよう。\n9枚そろったら、\n最後に見つけたものの前で、\n2人で1枚。\n今日1日でクリアすればOK！',
  4: '今日はお祭りが\nあるみたいだね。\n\nあみだくじで決まった\nお小遣いの中で\n相手のために\n1つ選んで買おう！',
  5: '次は、サイコロだよ！\n\n出た目のポーズで、\n2人で撮ろう！',
  6: 'ガチャを回したら\n相手の飲み物を\n選んであげよう！\n\n条件に合う飲み物は\n見つかるかな？',
  7: 'つまみを押して、\nハッピーバースデーを\n正しいテンポに\n合わせよう！\n\nちょうどいいところで\n真ん中をタップしてね。\n(静かな場所で。\nマナーモードはオフにしてね)',
  8: 'トレイが開いた！\n\n出てきたチャレンジを、\n2人でやってみよう。',
};
const CLEAR_LABEL = 'クリア';

function resultText(m, d = S.draw[m]) {
  if (!d) return '';
  switch (m) {
    case 1: return `行き先は\n『${d.v}』`;
    case 2: return 'お寿司を楽しもう🍣';
    case 3: return `${WHO[0]}の色：${d.r[0]}\n${WHO[1]}の色：${d.r[1]}`;
    case 4: return `${WHO[0]}の予算：${d.r[0]}円\n${WHO[1]}の予算：${d.r[1]}円`;
    case 5: return Array.isArray(d.n) ? `出た目は ${d.n[0]} と ${d.n[1]}\n①${POSES[d.n[0] - 1]}\n②${POSES[d.n[1] - 1]}` : `出た目は ${d.n}\n『${d.v}』`;
    case 6: return `${WHO[0]}が選ぶ：${d.r[0]}\n${WHO[1]}が選ぶ：${d.r[1]}`;
    case 7: return 'ちょうどいいテンポ！';
    case 8: return 'お家に飾りたい\n結婚式の写真を決めよう！';
    case 9: return '本日はジャズを堪能しましょう';
  }
}
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- ルーティング ---------- */
let view = { name: 'home' };
let cleanup = null;
let hist = []; try { hist = JSON.parse(localStorage.getItem('tabi.hist') || '[]'); if (!Array.isArray(hist)) hist = []; } catch (e) { hist = []; }
function saveHist() { try { localStorage.setItem('tabi.hist', JSON.stringify(hist)); } catch (e) {} }
function go(name, p = {}, isBack = false) {
  if (cleanup) { cleanup(); cleanup = null; }
  if (!isBack && view && view.name && !(view.name === name && view.m === p.m)) { hist.push(view); if (hist.length > 40) hist.shift(); saveHist(); }
  view = { name, ...p }; render();
}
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
/* ろうそくの炎:絵の炎の上に、ゆらゆら揺れる光を重ねる([x, y, 大きさ])*/
const TOP3 = [[7.7, 12.7, 1], [18.9, 17.3, .75], [91.7, 14.4, 1]];
const TOP4 = [[7.6, 12.5, 1], [18.8, 17.0, .75], [91.5, 12.8, 1]];
const FLAMES = {
  'bg-home': [[14.8, 5.6, 1], [26, 9.7, .75]],
  'bg-base': TOP3, 'bg-exp': TOP3, 'bg-m2': TOP3, 'bg-m3': TOP3, 'bg-m4': TOP3, 'bg-m5': [[87.7, 8.6, 1]],
  'bg-m6': [[7.3, 12.7, 1], [18.5, 17.6, .75], [91.6, 13.1, 1]], 'bg-m7': TOP4, 'bg-m8': TOP4, 'bg-m9': TOP4,
  'bg-result': [[9.8, 11.5, 1], [19.6, 17.2, .75], [91.4, 15.6, 1]],
  'bg-book': [[8, 12.4, 1], [19.6, 18.1, .75], [90.9, 14.6, 1]],
  'bg-goal': [[19.1, 6.9, 1], [28.4, 10, .75], [88.6, 8.9, 1]],
};
function flames(bg) {
  return (FLAMES[bg] || []).map(([x, y, k], i) => {
    const w = 2.3 * k, h = 4.4 * k * R * 2.3;
    return box(x - w / 2, y - h / 2, w, h, 'flame', '', `animation-duration:${(1.3 + (i * 0.37) % 1).toFixed(2)}s,${(3.1 + i * .7).toFixed(1)}s;animation-delay:${(i * .43).toFixed(2)}s,${(i * .9).toFixed(1)}s`);
  }).join('');
}
function render() {
  const v = VIEWS[view.name](view);
  stage.style.backgroundImage = `url(assets/${v.bg}.webp)`;
  stage.innerHTML = v.html + flames(v.bg);
  stage.scrollTop = 0;
  if (v.after) { const c = v.after(); cleanup = typeof c === 'function' ? c : null; }
  fitStage(); hydrate();
}
function toast(t, ms = 2600) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; stage.appendChild(d); setTimeout(() => d.remove(), ms);
}
function resume() {
  const c = S.cur; view = {};
  if (c.ph === 'draw') return go('draw', { m: c.m });
  if (c.ph === 'exp' && c.m === 3) { S.huntOn = true; S.cur = { m: 4, ph: 'draw' }; save(); return go('draw', { m: 4 }); }
  if (c.ph === 'exp' && c.m !== 1 && c.m !== 2 && c.m !== 5 && c.m !== 7 && c.m !== 8) return go('exp', { m: c.m });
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

/* 本からもれる光:ごくゆっくり明るさが揺れて、光の粒がふわっと上がる */
function glowLayer() {
  let h = box(0, 8, 100, 52, 'glow-soft', '', '');
  const seed = [[18, 20], [30, 14], [46, 12], [62, 15], [78, 18], [86, 30], [88, 46], [12, 40], [9, 55], [25, 58], [50, 57], [74, 56], [90, 22], [38, 24], [66, 26]];
  seed.forEach(([x, y], i) => { h += box(x, y, 1.6, 0.74, 'spark', '', `animation-delay:${(i * 1.37 % 7).toFixed(1)}s;animation-duration:${(5 + i % 4 * 1.6).toFixed(1)}s`); });
  return h;
}
const isStarted = () => clearedCount() > 0 || S.cur.m > 1 || S.cur.ph !== 'draw' || !!S.draw[1];
VIEWS.home = () => {
  const started = isStarted();
  return {
    bg: 'bg-home',
    html: glowLayer() + box(22, 20, 56, 11, 'hit', '', '').replace('class="abs hit"', `id="title" class="abs hit" ${act('title')}`) +
      circ(49.2, 79.9, 13, 'c lbl hit', started ? 'つづきから' : '旅に出る', 'font-size:5cqw;white-space:nowrap').replace('class="abs', `data-mw=".8" ${act('start')} class="abs`) +
      box(30, 91.3, 36, 4.8, 'c pill hit', '手帳を見る', '').replace('class="abs', `${act('book')} class="abs`),
  };
};

VIEWS.draw = ({ m }) => {
  const C = MI[m], L = LAY[C.lay], d = S.draw[m];
  let h = (m === 5 ? back('book', '', [4.7, 7.6, 10.6, 5.2]) : m === 6 ? back('book', '', [3.9, 3.6, 9.6, 4.5]) : m >= 7 ? back('book', '', [2.4, 4.1, 9.6, 4.5]) : back('book')) + (m === 2 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', C.title, 'margin-top:-2.6cqw') : m === 3 || m === 4 || m === 5 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', C.title, 'white-space:nowrap' + (m === 3 ? ';margin-top:-1.3cqw' : m === 4 || m === 5 ? ';margin-top:-2.6cqw' : '')).replace('class="abs', 'data-mw="' + (m === 5 ? '.84' : '.9') + '" class="abs') : m >= 6 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', m === 9 ? C.title.replace('！', '<span style="margin-left:-.3em">！</span>') : C.title, 'white-space:nowrap' + (m === 6 ? ';margin-top:.5cqw' : m === 9 ? ';margin-top:.8cqw;margin-left:1.3cqw' : '')).replace('class="abs', 'data-mw=".92" class="abs') : plate(L.plate, C.title));
  h += MECH[m].html(L);
  const one = !d && !/\n/.test(C.ask) && C.ask.length <= 17;
  const dy = m === 1 ? 0.6 : m === 2 ? -1.2 : m === 3 && d ? 1.8 : 0;
  h += tbox([L.tbox[0], L.tbox[1] + dy, L.tbox[2], L.tbox[3]], d ? resultText(m) : C.ask, one ? 'font-size:5.4cqw;white-space:nowrap' : m === 8 ? 'font-size:4.5cqw;line-height:1.6;white-space:pre-line' : (d && (m === 1 || m === 2) ? 'font-size:' + (m === 2 ? '7' : '6.6') + 'cqw;line-height:1.5' : (!d ? 'white-space:pre' : d && m === 3 ? 'font-size:4.6cqw' : d && m === 4 ? 'font-size:4.35cqw' : d && m === 5 ? 'font-size:4.4cqw;line-height:1.65' : ''))).replace('class="abs', one ? 'data-mw=".92" class="abs' : 'class="abs');
  h += sealBtn(L.seal, m === 3 ? '挑戦する' : '次へ', !!d, 'nextdraw', 'seal', m === 1 ? 'margin-top:1.3cqw' : m === 2 ? 'margin-top:1.3cqw;margin-left:1.3cqw' : m === 3 ? 'margin-top:1.3cqw;margin-left:1.3cqw' : m === 4 ? 'margin-top:1.3cqw;margin-left:1.3cqw' : m === 5 ? 'margin-top:1.3cqw' : '');
  return { bg: L.bg, html: h, after: d && m !== 9 ? null : () => MECH[m].after(L) };
};
function doneCard(m, L) {
  const p = L.panel || [9, 23.5, 82, 33];
  return box(p[0] + 4, p[1] + 3, p[2] - 8, p[3] - 6, 'c panelbg fade', `<div class="body" style="font-size:6cqw;line-height:1.6;padding:0 4%">${MI[m].text.replace(/\n/g, ' ')}\n\n${resultText(m).replace(/\n/g, '\n')}</div>`);
}
function finishDraw(m, d) {
  S.draw[m] = d; save();
  const tb = $('#tb'); if (tb) { tb.textContent = resultText(m, d); if ((m === 1 || m === 2) && tb.parentElement) { const pe = tb.parentElement; pe.style.fontSize = (m === 2 ? 7 : 6.6) + 'cqw'; pe.style.lineHeight = '1.5'; pe.style.whiteSpace = 'pre-line'; } if (m === 4 && tb.parentElement) tb.parentElement.style.fontSize = '4.35cqw'; if (m === 5 && tb.parentElement) { const pe = tb.parentElement; pe.style.fontSize = '4.4cqw'; pe.style.whiteSpace = 'pre-line'; pe.style.lineHeight = '1.65'; } if (m === 3 && tb.parentElement) { const pe = tb.parentElement; pe.style.fontSize = '4.6cqw'; pe.style.top = (parseFloat(pe.style.top) + 1.8) + '%'; } }
  const dim = $('#sealdim'); if (dim) dim.style.opacity = 0;
  const s = $('#seal'); if (s) s.classList.add('hit', 'glow');
}

VIEWS.exp = ({ m }) => {
  const C = MI[m], d = S.draw[m];
  const long = (C.text + C.exp).length > 70;
  let title = C.title, body, slot, btn;
  if (m === 9) {
    title = 'ご案内状';
    body = '';
    slot = '';
    btn = '会場へ向かう';
  } else { body = EXPTXT[m]; slot = resultText(m); btn = C.btn || (m === 1 ? '出かける！' : '撮りにいく'); }
  const f = '';
  return {
    bg: m === 9 ? 'bg-exp9' : 'bg-exp',
    html: back('draw', m) + (m === 1 ? '' : (m === 4 || m === 6 || m === 7 || m === 8 || m === 9 ? box(20, 7.6, 60, 10, 'c plate', title, 'white-space:nowrap;margin-top:-2.6cqw') : plate([20, 7.6, 60, 10], title)) +
      (m === 9 ? '' : box(17, 25, 66, 32, 'c body', `<div style="font-size:4.4cqw">${body}</div>`).replace('class="abs', 'data-mw=".98" data-mh=".98" class="abs')) +
      box(21, 65.2, 62, 14.5, 'c body', `<div style="line-height:1.55${m === 4 || m === 6 ? ';position:relative;left:-1.3cqw' : ''}">${slot}</div>`)) +
      box(12.3, 85.4, 66.4, 8.1, 'c pill hit ghost', btn, m === 4 ? 'margin-top:1.3cqw' : m === 9 ? 'margin-top:1.3cqw;margin-left:-1.6cqw' : m === 6 ? 'margin-top:1.3cqw;margin-left:-1.6cqw;font-size:4.15cqw' : '').replace('class="abs', `${act('expgo')} class="abs`),
  };
};

VIEWS.photo = ({ m, hunt }) => {
  const C = MI[m], L = LAY.base, has = !!S.cleared[m] || view.has;
  const key = 'm' + m;
  return {
    bg: 'bg-base',
    html: (hunt ? back('hunt') : back(m === 1 || m === 2 || m === 5 || m === 7 || m === 8 ? 'draw' : 'exp', m)) + (m === 1 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', 'お出かけの前に<br>記念撮影しよう！', 'margin-top:-2.6cqw').replace('class="abs', 'data-mh=".56" class="abs') : m === 2 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', '食後に2人でパシャリ📸', 'margin-top:-2.6cqw') : m === 4 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', '買ったものと撮影📸', 'margin-top:-2.6cqw') : m === 5 ? box(20, 7.6, 60, 10, 'c plate', 'ベストフォトを決めよう！', 'margin-top:-2.6cqw;white-space:nowrap').replace('class="abs', 'data-mw=".76" class="abs') : m === 8 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', 'この後も...😏', 'margin-top:-2.6cqw;white-space:nowrap') : m === 7 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', 'お誕生日おめでとう🎉', 'margin-top:-2.6cqw;white-space:nowrap') : m === 3 ? box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', 'ミッションクリア！', 'margin-top:-2.6cqw;white-space:nowrap') : m === 6 ? box(20, 7.6, 60, 10, 'c plate', '乾杯ポーズの写真を撮ろう！', 'margin-top:-2.6cqw;white-space:nowrap').replace('class="abs', 'data-mw=".84" class="abs') : box(L.plate[0], L.plate[1], L.plate[2], L.plate[3], 'c plate', 'ラストピース', 'margin-top:-2.6cqw;white-space:nowrap')) +
      box(24, 23.84, 52, 31.8, 'photo c', `<div class="ph-empty">ここに写真が入るよ</div>`, 'border:0;box-shadow:none;border-radius:1.4cqw').replace('class="abs', `id="ph" data-photo="${key}" class="abs`) +
      box(21.5, 22.6, 57, 34.3, '', '<img src="assets/frame-photo.webp" alt="" draggable="false" style="width:100%;height:100%;display:block">', 'pointer-events:none;z-index:3') +
      box(9, 59.5, 82, 17, 'c tbox', `<div>${C.pt || C.photo}</div>`, 'padding-bottom:9%' + (C.pt ? ';white-space:nowrap' : '')).replace('class="abs', 'data-mw=".92" data-mh=".36" class="abs') +
      box(24, 69.6, 52, 5.4, 'c pill hit', '写真を選ぶ(撮る)', '').replace('class="abs', `${act('pickphoto')} class="abs`) +
      sealBtn(L.seal, '記録する', false, 'clear', 'seal', 'margin-top:2.6cqw;margin-left:1.3cqw'),
    after: async () => { const u = await photoUrl(key); if (u) enableClear(); },
  };
};
function enableClear() { const dim = $('#sealdim'); if (dim) dim.style.opacity = 0; const s = $('#seal'); if (s) s.classList.add('hit', 'glow'); }

VIEWS.result = ({ m }) => {
  const C = MI[m];
  const CB = CARDBACK[m - 1] || 'Book of Days';
  const cbw = [...CB].reduce((t, ch) => t + (/[\x00-\x7f]/.test(ch) ? (ch === ' ' ? 0.35 : 0.62) : 1.05), 0);
  const CBS = Math.min(6.6, +(50 / (cbw + 0.5)).toFixed(2));
  return {
    bg: 'bg-result',
    html: back('book') + box(24, 8.2, 52, 6.4, 'c plate mahog', (m === 1 ? `${(S.draw[1] && S.draw[1].v) || '大手町'}に出発！` : m === 2 ? '次はお散歩を楽しむぞ💨' : m === 4 ? '次もプチ挑戦かな🤣' : m === 5 ? 'アートな写真が撮れたね！' : m === 3 ? '手帳も揃ってきているね！' : m === 6 ? 'いよいよ終盤！' : m === 7 ? 'これからの人生も...' : m === 8 ? '次が最後の記念写真📸' : m === 9 ? '手帳が完成！' : `カード${m}を手に入れた`), 'white-space:nowrap').replace('class="abs', 'data-mw="' + (m === 5 ? '.865' : '.92') + '" class="abs') +
      box(29, 18.5, 43.5, 27.5, 'photo', '', 'transform:rotate(-2.5deg)').replace('class="abs', `data-photo="m${m}" class="abs`) +
      box(10, 60, 80, 9, 'c body', `<div ${m === 9 ? 'id="m9one" ' : ''}style="font-size:3.9cqw;line-height:1.4;white-space:nowrap">${m === 9 ? 'そして' : C.one}</div>`, m === 7 || m === 8 ? 'margin-top:-1.3cqw' : '').replace('class="abs', 'data-mw=".98" class="abs') +
      box(7.1, 75.9, 29, 8.2, 'c pill hit ghost', '手帳を見る', '').replace('class="abs', `${act('book')} class="abs`) +
      box(29, 18.5, 43.5, 27.5, 'cardback', '<span style="writing-mode:vertical-rl;transform:rotate(' + (/^[\x00-\x7f]+$/.test(CB) ? 180 : 0) + 'deg);white-space:nowrap;font-family:Georgia,\'Times New Roman\',serif;font-style:italic;font-weight:700;letter-spacing:.08em;font-size:' + CBS + 'cqw;color:#6a3d0e;text-shadow:0 1px 0 #ffe9a8">' + CB + '</span>', 'transform:rotate(-2.5deg) rotateY(180deg);backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:2.4cqw;border:2px solid #fff3b8;background:linear-gradient(135deg,#f6d77a,#c9993a 55%,#f1cf6e);box-shadow:0 4px 12px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;pointer-events:none') +
      (m === 9 ? circ(63.2, 79.9, 11, 'c lbl', '次へ', 'font-size:4.7cqw;opacity:.45').replace('class="abs', 'id="m9next" class="abs') : circ(63.2, 79.9, 11, 'c lbl hit glow', '次へ', 'font-size:4.7cqw').replace('class="abs', `${act('nextresult', `data-m="${m}"`)} class="abs`)),
    after: () => {
      cardFlip();
      if (m !== 9) return;
      const go = (e) => {
        const one = $('#m9one'), nx = $('#m9next');
        if (!one || !nx) { stage.removeEventListener('click', go); return; }
        if (e.target.closest && e.target.closest('[data-act]')) return;
        stage.removeEventListener('click', go);
        one.textContent = C.one; nx.style.opacity = ''; nx.classList.add('hit', 'glow');
        nx.setAttribute('data-act', 'nextresult'); nx.setAttribute('data-m', '9'); fitAll();
      };
      setTimeout(() => stage.addEventListener('click', go), 350);
    },
  };
};
/* 結果のカード:左右になぞるとくるっと回って、戻ってくる */
function cardFlip() {
  const ph = stage.querySelector('.photo[data-photo]'), bk = stage.querySelector('.cardback');
  if (!ph || !bk) return;
  const base = 'rotate(-2.5deg)'; let th = 0, raf = 0, sx = 0, st = 0, t0 = 0, drag = false;
  ph.style.backfaceVisibility = ph.style.webkitBackfaceVisibility = 'hidden';
  ph.style.touchAction = 'none'; ph.style.cursor = 'grab';
  const set = (v) => { th = v; ph.style.transform = `perspective(${stage.clientWidth * 1.6}px) ${base} rotateY(${v}deg)`; bk.style.transform = `perspective(${stage.clientWidth * 1.6}px) ${base} rotateY(${v + 180}deg)`; };
  const anim = (to, dur) => { cancelAnimationFrame(raf); const from = th, t = performance.now(); const step = (n) => { const p = Math.min(1, (n - t) / dur), e = 1 - Math.pow(1 - p, 3); set(from + (to - from) * e); if (p < 1) raf = requestAnimationFrame(step); else set(to % 360 === 0 ? 0 : to); }; raf = requestAnimationFrame(step); };
  set(0);
  ph.addEventListener('pointerdown', (e) => { drag = true; sx = e.clientX; st = th; t0 = performance.now(); cancelAnimationFrame(raf); ph.setPointerCapture(e.pointerId); });
  ph.addEventListener('pointermove', (e) => { if (drag) set(st + (e.clientX - sx) * 0.9); });
  const end = (e) => {
    if (!drag) return; drag = false;
    const dx = e.clientX - sx, v = Math.abs(dx) / Math.max(1, performance.now() - t0);
    if (Math.abs(dx) < 6) return anim(0, 300);
    const dir = dx > 0 ? 1 : -1;
    // ある程度なぞった/はじいたら、1回転して戻る。少しなら元にもどる。
    if (Math.abs(th) > 50 || v > 0.6) anim(Math.round(th / 360 + dir * 0.6) * 360 || dir * 360, 900);
    else anim(0, 420);
  };
  ph.addEventListener('pointerup', end); ph.addEventListener('pointercancel', end);
}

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
  let h = back('book');
  h += '<div id="rec" class="abs" style="left:50%;top:35.5%;width:87%;aspect-ratio:1;transform:translate(-50%,-50%);pointer-events:none;z-index:1"></div>';
  h += box(9, 60, 82, 10, 'c body', '<div style="font-size:4.2cqw;line-height:1.6">28歳も素敵な音楽に囲まれて\n一緒に過ごそう！</div>', 'margin-top:3.5cqw');
  h += box(27, 90.5, 46, 4.8, 'c pill hit', '手帳にもどる', '').replace('class="abs', `${act('book')} class="abs`);
  return { bg: 'bg-goal', html: h, after: () => {
    try { if (window.__rec) { window.__rec.destroy(); window.__rec = null; } } catch (e) {}
    const el = $('#rec'); if (!el || !window.lottie) return;
    fetch('assets/record-flip.json').then((r) => r.json()).then((d) => {
      const el2 = $('#rec'); if (!el2) return;
      window.__rec = lottie.loadAnimation({ container: el2, renderer: 'svg', loop: true, autoplay: true, animationData: d });
    }).catch(() => {});
  } };
};

VIEWS.hunt = () => {
  const dr = S.draw[3] ? S.draw[3].r : ['?', '?'];
  let h = back('book') + box(LAY.base.plate[0], LAY.base.plate[1], LAY.base.plate[2], LAY.base.plate[3], 'c plate', '色さがし', 'margin-top:-2.6cqw');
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
  h += tbox(LAY.base.tbox, ok ? '2人とも9枚そろったよ！\n最後に見つけたものの前で、\n2人で1枚。' : '見つけた色の写真をまとめよう！\n\n2人とも9枚集められるかな？');
  h += sealBtn(LAY.base.seal, '最後の\n1枚へ', ok, 'huntfinal', 'seal', 'margin-top:3cqw;margin-left:.5cqw');
  return { bg: 'bg-base', html: h };
};

/* ---------- 抽選の仕掛け ---------- */
const MECH = {};

/* M1 ルーレット */
const AREAS8 = ['鎌倉', '恵比寿', '大宮', '大手町', '秩父', '野方', '横浜', '上野'];
MECH[1] = {
  html: () => {
    const labels = AREAS8.map((a, i) => { const th = i * 45, r = th <= 180 ? -90 : 90, dark = i % 2 === 0; return `<div style="position:absolute;inset:0;transform:rotate(${th}deg)"><div style="position:absolute;left:50%;top:21%;transform:translate(-50%,-50%) rotate(${r}deg);white-space:nowrap;font-size:4.6cqw;letter-spacing:.12em;font-weight:700;${dark ? 'color:#4a2a0c;text-shadow:0 1px 0 rgba(255,240,200,.6)' : 'color:#f6dc98;text-shadow:0 1px 2px #2a1004'}">${a}</div></div>`; }).join('');
    return box(14.9, 26.65, 70, 0, '', `<div id="wheel" style="position:relative;width:100%;aspect-ratio:1;border-radius:50%;background:url(assets/wheel.webp) center/100% 100% no-repeat${S.draw[1] ? ';transform:rotate(225deg)' : ''}">${labels}</div>`, 'height:auto') +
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
const FOIL = new Image(); FOIL.src = 'assets/foil.webp';
MECH[2] = {
  html: () => {
    const names = shuffle(['お寿司', 'すき焼き', 'うなぎ']);
    window.__m2 = names;
    let h = '';
    for (let i = 0; i < 3; i++) {
      const x = 13 + i * 25.5, rot = [-2.5, 1.5, -1][i];
      h += box(x, 29, 22, 19, 'c', `<div style="width:100%;height:100%;border:2.5px solid #5a3510;border-radius:2cqw;background:#ecd29b;color:#3a2210;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;font-family:'MenuFont','Hiragino Mincho ProN','Yu Mincho',serif;font-size:8cqw;font-weight:400;letter-spacing:.12em;box-shadow:0 4px 10px rgba(0,0,0,.55)">${names[i]}</div>`, `z-index:1;transform:rotate(${rot}deg)`);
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
      g.drawImage(FOIL, 0, 0, cv.width, cv.height);
            let down = false, n = 0;
      const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height]; };
      const scratch = (e) => {
        if (!down || finished) return; if (chosen >= 0 && chosen !== i) return;
        if (chosen < 0) { chosen = i; const others = shuffle(['すき焼き', 'うなぎ']); const lab = ['お寿司', ...others]; const order = [i, ...[0, 1, 2].filter((k) => k !== i)]; order.forEach((k, j) => { names[k] = lab[j]; const cell = $('#sc' + k).parentElement.previousElementSibling.firstElementChild; cell.textContent = lab[j]; }); } const [x, y] = pos(e);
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
      el.innerHTML = `<div class="gcard" style="--r:${f[2]}deg"><div class="gwho">${WHO[who]}</div><div class="gname">${c}</div></div>`;
      const n = got.length, snap = got.map((g) => g.c);
      setTimeout(() => {
        if (view.name !== 'draw' || view.m !== 3) return;
        if (n === 1) $('#tb').textContent = `${WHO[0]}の色は『${c}』！\n次は ${WHO[1]} が1枚、タップしてね`;
        else finishDraw(3, { r: snap });
      }, 600);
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
      poly.setAttribute('fill', 'none'); poly.setAttribute('stroke', who ? '#b8240f' : '#f58a0a'); poly.setAttribute('stroke-width', '1.1'); poly.setAttribute('stroke-linecap', 'round'); poly.setAttribute('stroke-linejoin', 'round'); poly.style.filter = who ? 'drop-shadow(0 0 1px #ff6a3a) drop-shadow(0 0 3px rgba(255,90,40,.75))' : 'drop-shadow(0 0 1px #ffd45a) drop-shadow(0 0 3px rgba(255,170,30,.8))';
      svg.appendChild(poly);
      for (let k = 1; k <= pts.length; k++) { poly.setAttribute('points', pts.slice(0, k).map((p) => `${p[0]},${Y(p[1])}`).join(' ')); await wait(k === 1 ? 50 : 280); }
      const amt = ends[end]; got.push({ s: i, v: amt });
      const tag = document.createElement('div'); tag.className = 'abs tag pop'; tag.style.cssText = `left:calc(${LX[end]}% - 6.5cqw);width:13cqw;top:${LB + 0.3 + who * 2.5}%;text-align:center;z-index:4;font-size:3cqw;padding:.2% 0;${who ? 'background:#f5cfc4;border-color:#b8240f' : 'background:#fde0b0;border-color:#e87f06'}`; tag.textContent = `${amt}円`; stage.appendChild(tag);
      busy = false;
      if (got.length === 1) $('#tb').textContent = `${WHO[0]}の予算は ${amt}円！\n次は ${WHO[1]} が、別の線をタップしてね`;
      else finishDraw(4, { r: got.map((g) => g.v) });
    }; });
  },
};

/* M5 サイコロ */
const dieSVG = (n) => {
  const P = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[28, 28], [50, 50], [72, 72]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] }[n];
  return `<svg viewBox="0 0 100 100" style="width:100%;height:100%;filter:drop-shadow(0 .6cqw .9cqw rgba(0,0,0,.6))"><defs><linearGradient id="dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f9bd62"/><stop offset=".55" stop-color="#e79a38"/><stop offset="1" stop-color="#c47419"/></linearGradient><radialGradient id="dp" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#7a3a0c"/><stop offset="1" stop-color="#2b1204"/></radialGradient></defs><rect x="4" y="4" width="92" height="92" rx="20" fill="url(#dg)" stroke="#4a210a" stroke-width="2.4"/><rect x="9" y="9" width="82" height="82" rx="16" fill="none" stroke="#ffd98a" stroke-opacity=".75" stroke-width="1.6"/>${P.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="7.6" fill="url(#dp)" stroke="#f5b95a" stroke-opacity=".7" stroke-width="1.1"/>`).join('')}</svg>`;
};
MECH[5] = {
  html: () => {
    const d = S.draw[5], nn = d && Array.isArray(d.n) ? d.n : null;
    const img = (f) => `<img src="assets/${f}" style="width:100%;height:100%;display:block" draggable="false">`;
    return box(31, 26.6, 38, 20.8, '', img('cup-a.webp'), `z-index:2;pointer-events:none;opacity:${d ? 0 : 1}`).replace('class="abs', 'id="cupa" class="abs') +
      box(35, 21.2, 40, 21, '', img('cup-c.webp'), `z-index:2;pointer-events:none;opacity:${d ? 1 : 0}`).replace('class="abs', 'id="cupc" class="abs') +
      [0, 1].map((k) => box(k ? 51 : 36.5, k ? 46.4 : 43.4, 13, 6, '', nn ? dieSVG(nn[k]) : '', `z-index:3;pointer-events:none;opacity:${nn ? 1 : 0};transform:rotate(${k ? 9 : -12}deg)`).replace('class="abs', `id="d${k}" class="abs`)).join('') +
      box(10, 18, 80, 42, 'hit', '', 'z-index:4').replace('class="abs', 'id="dtap" class="abs');
  },
  after: () => {
    let on = false; const r6 = () => 1 + Math.floor(Math.random() * 6);
    $('#dtap').onclick = async () => {
      if (on || S.draw[5]) return; on = true;
      const a = $('#cupa'), c = $('#cupc'), d0 = $('#d0'), d1 = $('#d1');
      a.classList.add('cupshake'); await wait(1000); a.classList.remove('cupshake');
      const n = [r6(), r6()];
      a.style.transition = 'opacity .2s'; a.style.opacity = 0;
      c.style.opacity = 1; c.classList.add('cupin');
      [d0, d1].forEach((d, k) => { d.innerHTML = dieSVG(r6()); d.style.opacity = 1; d.classList.add('diedrop'); d.style.animationDelay = (k * 0.08) + 's'; });
      for (let k = 0; k < 12; k++) { d0.innerHTML = dieSVG(r6()); d1.innerHTML = dieSVG(r6()); await wait(70 + k * 14); }
      d0.innerHTML = dieSVG(n[0]); d1.innerHTML = dieSVG(n[1]);
      finishDraw(5, { n, v: POSES[n[0] - 1] + ' / ' + POSES[n[1] - 1] });
    };
  },
};

/* M6・M8 の共通(2回引く) */
function pullPanel(m, items, area, fxHtml, fx, tip) {
  return {
    html: () => (typeof fxHtml === 'function' ? fxHtml() : fxHtml) + box(area[0], area[1], area[2], area[3], 'hit', '', 'z-index:4').replace('class="abs', 'id="pull" class="abs'),
    after: () => {
      const it = shuffle(items); const got = []; let busy = false;
      $('#pull').onclick = async () => {
        if (busy || got.length >= 2) return; busy = true;
        const who = got.length; const v = it[who]; got.push(v);
        await fx(who, v);
        busy = false;
        if (got.length === 1) { $('#tb').textContent = `${WHO[0]}：${v.replace(/\n/g, '')}\n次は ${WHO[1]} が${tip}`; }
        else { $('#pull').style.pointerEvents = 'none'; finishDraw(m, { r: got }); }
      };
    },
  };
}
const CAPCOL = ['#4f7fc4', '#d2402c'];
const capsule = (id, x, y, w) => circ(x, y, w / 2, '', '<img src="assets/cap-blue.webp" style="width:100%;height:100%;display:block;filter:drop-shadow(0 .8cqw 1cqw rgba(0,0,0,.5))" draggable="false">', 'opacity:0;z-index:3;pointer-events:none;background:none;border:0;box-shadow:none').replace('class="abs', `id="${id}" class="abs`);
MECH[6] = pullPanel(6, DRINKS, [20, 17, 72, 41],
  box(24, 20, 50, 20, '', '', 'z-index:2;pointer-events:none;border-radius:50%;opacity:0;background:radial-gradient(circle,rgba(255,220,130,.75),rgba(255,180,60,0) 70%);mix-blend-mode:screen').replace('class="abs', 'id="gl" class="abs') + capsule('cap', 50.1, 52.7, 11.6),
  async (who) => {
    const gl = $('#gl'), cap = $('#cap');
    cap.style.opacity = 0; cap.classList.remove('capdrop');
    gl.classList.remove('glowfx'); void gl.offsetWidth; gl.classList.add('glowfx'); await wait(1300);
    cap.querySelector('img').src = who ? 'assets/cap-red.webp' : 'assets/cap-blue.webp'; cap.style.opacity = 1; void cap.offsetWidth; cap.classList.add('capdrop'); await wait(900);
  }, '、まわしてね');
MECH[8] = {
  html: () => {
    const d = S.draw[8];
    return (d ? '' : '<img id="m8c" src="assets/m8-closed.webp" alt="" draggable="false" class="abs" style="left:5.87%;top:22.48%;width:89.2%;height:31.69%;z-index:2;pointer-events:none;transition:transform .6s ease-in,opacity .6s ease-in">') +
      `<div id="m8cd" class="abs" style="left:30.4%;top:43.1%;width:39.4%;aspect-ratio:1;transform:translateY(-50%) scaleY(.417);z-index:1;pointer-events:none;opacity:${d ? 1 : 0}"><img src="assets/cd-disc.webp" alt="" draggable="false" style="width:100%;height:100%;display:block"></div>` +
      box(30.5, 37.5, 40.5, 11.5, '', '', 'z-index:2;pointer-events:none;border-radius:50%;opacity:0;background:radial-gradient(ellipse,rgba(255,225,140,.85),rgba(255,190,70,0) 70%);mix-blend-mode:screen').replace('class="abs', 'id="gl" class="abs') +
      (d ? '' : circ(50.2, 35.9, 6.2, 'hit knob glow', '', 'z-index:4;border-radius:50%').replace('class="abs', 'id="m8k" class="abs'));
  },
  after: () => {
    const k = $('#m8k'); if (!k) return; let busy = false;
    k.onclick = async () => {
      if (busy) return; busy = true;
      const gl = $('#gl'), c = $('#m8c'), cd = $('#m8cd');
      k.classList.remove('glow'); k.style.pointerEvents = 'none';
      gl.classList.remove('glowfx'); void gl.offsetWidth; gl.classList.add('glowfx');
      if (c) { c.style.transform = 'translateY(-3%) scale(1.04)'; c.style.opacity = 0; await wait(650); c.remove(); }
      const im = cd.firstElementChild; cd.style.opacity = 1; im.classList.remove('cdin'); void im.offsetWidth; im.classList.add('cdin'); await wait(950);
      finishDraw(8, { ok: 1 });
    };
  },
};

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
const HUB = [49.9, 38.8];
MECH[7] = {
  html: () => {
    const d = S.draw[7]; const ang0 = d ? -6 : 105;
    const knob = (x) => circ(x, 48.5, 4.6, 'hit knob' + (d ? '' : ' glow'), '', 'z-index:4;border-radius:50%;touch-action:none').replace('class="abs', 'data-k="1" class="abs');
    return box(HUB[0], HUB[1], 0, 0, '', `<div id="needle" style="position:absolute;left:-1.3cqw;top:-17.5cqw;width:2.6cqw;height:17.5cqw;transform-origin:50% 100%;transform:rotate(${ang0}deg);transition:transform .14s;background:linear-gradient(90deg,#2e1206,#6b3512 50%,#2e1206);clip-path:polygon(50% 0,100% 100%,0 100%);filter:drop-shadow(0 .5cqw .6cqw rgba(0,0,0,.45))"></div><div style="position:absolute;left:-2.1cqw;top:-2.1cqw;width:4.2cqw;height:4.2cqw;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fbe7a8,#b98320 70%);border:.3cqw solid #5a3510"></div>`, 'z-index:3;pointer-events:none').replace('class="abs', 'id="hub" class="abs') +
      circ(HUB[0], HUB[1] + .4, 6.6, 'hit knob', '', 'z-index:5;border-radius:50%').replace('class="abs', 'id="dial" class="abs') +
      knob(25.2).replace('data-k="1"', 'data-k="-1"') + knob(73.3).replace('data-k="1"', 'data-k="1"');
  },
  after: () => {
    const dial = $('#dial'), needle = $('#needle'); let ang = 105, started = false, finished = false;
    const STEP = 6, LO = 50, HI = 180;
    const setBpm = (b) => { Tempo.bpm = Math.max(LO, Math.min(HI, b)); ang = -135 + 270 * (Tempo.bpm - LO) / (HI - LO); needle.style.transform = `rotate(${ang}deg)`; };
    setBpm(LO + 130 * (105 + 135) / 270);
    const knobs = [...document.querySelectorAll('[data-k]')];
    const tb = (t) => { const e = $('#tb'); if (e) e.textContent = t; };
    const press = (dir) => {
      if (finished) return;
      if (!started) { started = true; Tempo.start(); knobs.forEach((k) => k.classList.remove('glow')); dial.classList.add('glow'); tb('右で はやく、左で おそく。\nちょうどいいところで\n真ん中をタップ！'); }
      setBpm(Tempo.bpm + dir * STEP);
    };
    knobs.forEach((k) => {
      const dir = +k.dataset.k; let t1 = null, t2 = null;
      const stop = () => { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; };
      k.onpointerdown = (e) => { e.preventDefault(); stop(); press(dir); t1 = setTimeout(() => { t2 = setInterval(() => press(dir), 110); }, 380); };
      k.onpointerup = k.onpointercancel = k.onpointerleave = stop;
    });
    dial.onclick = () => {
      if (finished) return;
      if (!started) { tb('まず、左右のつまみを\n押して、音を出してね'); return; }
      if (Math.abs(Tempo.bpm - TARGET) <= TOL) { finished = true; Tempo.stop(); finishDraw(7, { ok: 1 }); }
      else { tb(Tempo.bpm > TARGET ? 'ちょっとはやいかも。\nもう少しおそく…' : 'ちょっとおそいかも。\nもう少しはやく…'); }
    };
    return () => Tempo.stop();
  },
};

/* M9 ジュークボックス */
const REEL_G = ['ポップス', 'ロック', 'クラシック', 'ボサノバ', 'R&B', '演歌', 'ヒップホップ', 'ジャズ'];
const G_IJ = REEL_G.indexOf('ジャズ'), G_CYC = 9;
MECH[9] = {
  html: () => {
    const rows = Array.from({ length: G_CYC }, () => REEL_G).flat().map((g) => `<div style="height:4.8cqw;line-height:4.8cqw;text-align:center;font-size:3.6cqw;font-weight:700;letter-spacing:.1em;color:#5a3512;white-space:nowrap">${g}</div>`).join('');
    return box(30.75, 37.9, 38.5, 4.44, '', `<div id="reel" style="position:absolute;left:0;top:0;width:100%;will-change:transform">${rows}</div><div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(#e6cf9a 0%,rgba(230,207,154,0) 22%,rgba(230,207,154,0) 78%,#e6cf9a 100%)"></div>`, 'z-index:3;pointer-events:none;overflow:hidden;border-radius:1.2cqw;background:linear-gradient(#ead5a2,#f7e8c0 50%,#ead5a2);box-shadow:inset 0 .4cqw 1cqw rgba(60,30,5,.45),0 0 0 .35cqw #b98a2d').replace('class="abs', 'id="band" class="abs') +
      box(28, 25, 44, 8, '', '', 'z-index:2;pointer-events:none;opacity:0;border-radius:50%;background:radial-gradient(ellipse,rgba(255,225,140,.9),rgba(255,190,70,0) 70%);mix-blend-mode:screen').replace('class="abs', 'id="gl" class="abs') +
      box(15, 20, 70, 37, 'hit', '', 'z-index:4').replace('class="abs', 'id="jb" class="abs');
  },
  after: () => {
    const reel = $('#reel'), band = $('#band'), L = REEL_G.length;
    const rowH = () => reel.firstElementChild.getBoundingClientRect().height;
    const setPos = (p) => { const h = rowH(); reel.style.transform = `translateY(${band.getBoundingClientRect().height / 2 - h / 2 - p * h}px)`; };
    const done = !!S.draw[9]; let pos = L * 3 + G_IJ, raf = 0, tapped = false;
    if (done) { setPos(pos); return; }
    pos = L * 2 + Math.floor(Math.random() * L); setPos(pos);
    let last = performance.now(); const V = 3.4;
    const tick = (now) => {
      if (tapped) return;
      pos += V * Math.min(.05, (now - last) / 1000); last = now;
      if (pos > L * 6) pos -= L * 3;
      setPos(pos); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    $('#jb').onclick = async () => {
      if (tapped) return; tapped = true; cancelAnimationFrame(raf);
      const gl = $('#gl'); gl.classList.add('glowfx');
      let k = Math.ceil(pos) + 5; while (k % L !== G_IJ) k++;
      const from = pos, D = k - from, T = 2400, t0 = performance.now();
      await new Promise((res) => { const step = (now) => { const t = Math.min(1, (now - t0) / T); pos = from + D * (1 - (1 - t) * (1 - t)); setPos(pos); if (t < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
      const row = reel.children[Math.round(pos)]; if (row) row.classList.add('pop');
      await wait(700);
      finishDraw(9, { v: 'ジャズ' });
    };
    return () => cancelAnimationFrame(raf);
  },
};

/* ---------- 操作 ---------- */
let busyPhoto = false;
const ACT = {
  title() { ACT._t = (ACT._t || []).filter((t) => Date.now() - t < 4000); ACT._t.push(Date.now()); if (ACT._t.length >= 7) { ACT._t = []; askReset(); } },
  start() { if (OPENING_ON && !isStarted() && !matchMedia('(prefers-reduced-motion: reduce)').matches) playOpening(); else resume(); },
  book() { go('book'); },
  goal() { go('goal'); },
  hunt() { go('hunt'); },
  back(d) { let prev; while ((prev = hist.pop()) && prev.name === view.name && prev.m === view.m); saveHist(); if (prev) { const { name, ...rest } = prev; go(name, rest, true); } else {
    const m = view.m; let to = d.to || 'home', mm = d.m ? +d.m : undefined;
    if (view.name === 'photo') { to = m <= 2 || m === 5 || m === 7 || m === 8 ? 'draw' : 'exp'; mm = m; }
    else if (view.name === 'exp') { to = 'draw'; mm = m; }
    else if (view.name === 'result') { to = 'photo'; mm = m; }
    else if (view.name === 'draw' && m > 1) { to = 'result'; mm = m - 1; }
    go(to, mm ? { m: mm } : {}, true);
  } },
  nextdraw() { if (!S.draw[view.m]) return; if (view.m === 1 || view.m === 2 || view.m === 5 || view.m === 7 || view.m === 8) { S.cur = { m: view.m, ph: 'photo' }; save(); return go('photo', { m: view.m }); } if (view.m === 3) return ACT.expgo(); S.cur = { m: view.m, ph: 'exp' }; save(); go('exp', { m: view.m }); },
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

function askReset() {
  if ($('#rstdlg')) return;
  const d = document.createElement('div'); d.id = 'rstdlg';
  d.style.cssText = 'position:absolute;inset:0;z-index:80;background:rgba(10,5,2,.72);display:flex;align-items:center;justify-content:center';
  d.innerHTML = '<div style="width:78%;background:#f3e3bd;border:2px solid #8a5a22;border-radius:3cqw;padding:5cqw 4cqw;text-align:center;color:#3b2310;font-size:4.2cqw;line-height:1.7;font-family:inherit">最初からやり直しますか？<br><span style="font-size:3.4cqw">(撮った写真も消えます)</span><div style="display:flex;gap:3cqw;margin-top:4cqw"><button id="rno" style="flex:1;padding:2.6cqw 0;font-size:4cqw;font-family:inherit;border:1px solid #8a5a22;border-radius:2cqw;background:#e6d2a3;color:#3b2310">やめる</button><button id="ryes" style="flex:1;padding:2.6cqw 0;font-size:4cqw;font-family:inherit;border:1px solid #6e1c10;border-radius:2cqw;background:#a8362a;color:#fff">やり直す</button></div></div>';
  stage.appendChild(d);
  $('#rno').onclick = () => d.remove();
  $('#ryes').onclick = () => { d.remove(); resetAll(); };
}
async function resetAll() {
  try { await idb.clear(); } catch (e) {}
  Object.keys(urls).forEach((k) => delete urls[k]);
  S = fresh(); save(); hist.length = 0; saveHist(); go('home'); toast('はじめの状態にもどしたよ');
}


const OPENING_ON = false; // 本が開くアニメーション(いまはオフ)
/* ---------- 旅のはじまり:ベルトが外れて、本が開く ---------- */
if (OPENING_ON) ['open-closed', 'open-strap', 'open-cover', 'open-spread'].forEach((n) => { const i = new Image(); i.src = `assets/${n}.webp`; });
let opening = false;
function playOpening() {
  if (opening) return; opening = true;
  const app = $('#app'), r = stage.getBoundingClientRect();
  const ov = document.createElement('div');
  ov.style.cssText = `position:absolute;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;overflow:hidden;perspective:${r.width * 2.2}px;z-index:40`;
  const full = 'left:0;top:0;width:100%;height:100%;pointer-events:none;';
  ov.innerHTML =
    `<div class="o-plain" style="position:absolute;${full}background:url(assets/bg-plain.webp) center/100% 100%;opacity:0"></div>` +
    `<img class="o-spread" src="assets/open-spread.webp" draggable="false" style="position:absolute;left:3.2%;top:41.2%;width:136.3%;height:52.4%;pointer-events:none;opacity:0;transform:translate(-50%,-50%) scale(1.386)">` +
    `<img class="o-closed" src="assets/open-closed.webp" draggable="false" style="position:absolute;${full}">` +
    `<img class="o-cover" src="assets/open-cover.webp" draggable="false" style="position:absolute;${full}transform-origin:2% 50%;backface-visibility:hidden">` +
    `<img class="o-strap" src="assets/open-strap.webp" draggable="false" style="position:absolute;${full}transform-origin:97% 43%">`;
  app.appendChild(ov);
  const q = (c) => ov.querySelector(c);
  const A = (el, kf, o) => el.animate(kf, { fill: 'both', easing: 'ease-in-out', ...o });
  const cleanupAll = () => { clearTimeout(t1); ov.remove(); opening = false; };
  A(q('.o-plain'), [{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
  A(q('.o-strap'), [{ transform: 'none', opacity: 1 }, { transform: 'rotate(-12deg) translate(1.5%,-1.5%)', opacity: 1, offset: .3 }, { transform: 'rotate(38deg) translate(12%,34%)', opacity: 0 }], { duration: 650, delay: 150, easing: 'ease-in' });
  A(q('.o-cover'), [{ transform: 'rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'rotateY(-100deg)', filter: 'brightness(.55)' }], { duration: 900, delay: 650 });
  A(q('.o-closed'), [{ opacity: 1 }, { opacity: 0 }], { duration: 400, delay: 700 });
  A(q('.o-spread'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 650 });
  A(q('.o-spread'), [
    { left: '3.2%', top: '41.2%', transform: 'translate(-50%,-50%) scale(1.386)' },
    { left: '50%', top: '44%', transform: 'translate(-50%,-50%) scale(.76)' },
  ], { duration: 750, delay: 1550, composite: 'replace' });
  const t1 = setTimeout(() => {
    resume();
    A(q('.o-plain'), [{ opacity: 1 }, { opacity: 0 }], { duration: 650 });
    A(q('.o-spread'), [{ transform: 'translate(-50%,-50%) scale(.76)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(2.6)', opacity: 0 }], { duration: 700, composite: 'replace' }).onfinish = cleanupAll;
  }, 2450);
  ov.onclick = () => { if (ov.isConnected) { resume(); cleanupAll(); } };
  window.__ov = ov;
}

/* ---------- 起動 ---------- */
try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__tabi = { playOpening, go, S: () => S, resetAll, MI, putPhoto, save };
go('home');
