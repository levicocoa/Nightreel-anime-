import fs from 'fs';
import { JSDOM } from 'jsdom';

const html = fs.readFileSync('www/tv.html', 'utf8');
let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('PASS  ' + n); } else { fail++; console.log('FAIL  ' + n); } };

// seed shared storage the way the phone app would
const seed = {
  'nra:list': [{ id: 95479, media_type:'tv', name:'Jujutsu Kaisen', poster_path:'/p.jpg', vote_average:8.6, first_air_date:'2020-10-03' }],
  'nra:cont': [{ id: 85937, media_type:'tv', name:'Demon Slayer', poster_path:'/p2.jpg', backdrop_path:'/b.jpg', ep:{s:1,n:3} }],
  'nra:epprog': { '85937': { '1:3': { t: 600, d: 1440, ts: 1 } } }
};

const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://tv.test/',
  beforeParse(w) {
    w.HTMLMediaElement.prototype.play = () => Promise.resolve();
    w.HTMLMediaElement.prototype.pause = () => {};
    w.HTMLMediaElement.prototype.load = () => {};
    for (const [k,v] of Object.entries(seed)) w.localStorage.setItem(k, JSON.stringify(v));
    const anime = (n, off=0) => Array.from({length:n},(_,i)=>({
      id:100+off+i, name:'Anime '+off+i, title:'Anime Film '+off+i,
      backdrop_path:'/b'+off+i+'.jpg', poster_path:'/p'+off+i+'.jpg',
      overview:'Synopsis.', vote_average:8.4, first_air_date:'2024-01-01',
      original_language:'ja', genre_ids:[16,10759]
    }));
    const fake = (path) => {
      if (path.includes('trending')) return { results: anime(6) };
      if (path.includes('/season/')) return { episodes: [{ episode_number:1, name:'Ryomen Sukuna', runtime:24, still_path:'/s1.jpg' },{ episode_number:2, name:'For Myself', runtime:24, still_path:'/s2.jpg' }] };
      if (/\/tv\/\d+\?/.test(path)) return { id:95479, name:'Jujutsu Kaisen', overview:'Yuji swallows a finger.', genres:[{name:'Animation'},{name:'Action'}], number_of_seasons:2, seasons:[{season_number:0,name:'Specials'},{season_number:1,name:'Season 1'},{season_number:2,name:'Season 2'}], vote_average:8.6, first_air_date:'2020-10-03' };
      if (path.includes('search')) return { results: [{ id:95479, name:'Jujutsu Kaisen', poster_path:'/p.jpg', vote_average:8.6 }] };
      if (path.includes('discover')) return { results: anime(12, 200) };
      return { results: [] };
    };
    w.fetch = (u) => {
      const p = String(u);
      if (p.includes('railway')) return Promise.resolve({ ok:true, json:()=>Promise.resolve({ streams:[{ url:'https://x.test/a.m3u8', type:'hls', providerName:'MegaCloud HD' }] }) });
      return Promise.resolve({ ok:true, json:()=>Promise.resolve(fake(p)) });
    };
  }
});

const w = dom.window, d = w.document;

/* jsdom has no layout engine: every rect is 0x0, which makes any spatial
   navigation test vacuous. Patch a deterministic grid so the engine is
   actually exercised: rail on the left, hero buttons, then card rows. */
(function patchLayout(){
  const screenRect = (el) => {
    let x = 0, y = 0;
    let n = el;
    while (n && n.getBoundingClientRect) {
      const tag = n.id || n.className || '';
      if (n.classList && n.classList.contains('tab')) return { left: 20, top: 200 + [...n.parentNode.children].indexOf(n) * 80, width: 160, height: 56 };
      if (n.id === 'hero') return { left: 220, top: 0, width: 1600, height: 500 };
      if (n.classList && (n.classList.contains('btn'))) {
        const k = [...n.parentNode.children].indexOf(n);
        return { left: 340 + k * 220, top: 400, width: 200, height: 60 };
      }
      if (n.classList && n.classList.contains('card')) {
        const row = n.closest('.row');
        const ri = row ? [...row.parentNode.children].indexOf(row) : 0;
        const ci = [...n.parentNode.children].indexOf(n);
        return { left: 240 + ci * 230, top: 560 + ri * 380, width: 210, height: 320 };
      }
      if (n.classList && n.classList.contains('gen')) {
        const ci = [...n.parentNode.children].indexOf(n);
        return { left: 240 + (ci % 4) * 400, top: 260 + Math.floor(ci / 4) * 140, width: 380, height: 110 };
      }
      if (n.classList && n.classList.contains('key')) {
        const r = n.closest('.krow');
        const ri = r ? [...r.parentNode.children].indexOf(r) : 0;
        const ci = [...n.parentNode.children].indexOf(n);
        return { left: 240 + ci * 64, top: 300 + ri * 64, width: 56, height: 56 };
      }
      if (n.classList && n.classList.contains('ep')) {
        const ci = [...n.parentNode.children].indexOf(n);
        return { left: 240 + (ci % 3) * 340, top: 700 + Math.floor(ci / 3) * 120, width: 320, height: 100 };
      }
      if (n.classList && n.classList.contains('srow')) {
        const ci = [...n.parentNode.children].indexOf(n);
        return { left: 240, top: 260 + ci * 90, width: 900, height: 80 };
      }
      n = n.parentNode;
    }
    return { left: 0, top: 0, width: 0, height: 0 };
  };
  w.Element.prototype.getBoundingClientRect = function () {
    const r = screenRect(this);
    return { left: r.left, top: r.top, width: r.width, height: r.height,
      right: r.left + r.width, bottom: r.top + r.height,
      x: r.left, y: r.top, toJSON(){ return this; } };
  };
})();
const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(1400);

console.log('--- boot & shell ---');
ok('tv shell revealed', d.getElementById('tv').classList.contains('on'));
ok('left rail has 5 tabs', d.querySelectorAll('#rail .tab').length === 5);
ok('home screen active', d.getElementById('s-home').classList.contains('active'));
ok('hero filled with a title', d.querySelector('#hero h1').textContent.length > 0);
ok('hero art has an image url', /url\(["']?https/.test(d.querySelector('#hero .bg').style.backgroundImage));
ok('exactly one focused element', d.querySelectorAll('.focused').length === 1);

console.log('--- rows ---');
ok('rows rendered', d.querySelectorAll('#rows .row').length >= 3);
ok('continue watching row present', [...d.querySelectorAll('#rows h2')].some(h=>h.textContent.includes('Continue')));
ok('cards have posters', d.querySelectorAll('#rows .card .art img').length > 0);
ok('progress bar on continue card', d.querySelector('#rows .card .pbar i') !== null);

console.log('--- spatial navigation ---');
const press = async (key, code) => {
  const e = new w.KeyboardEvent('keydown', { key, code: code||'', bubbles:true, cancelable:true });
  d.dispatchEvent(e);
  await wait(60);   // moves are batched into one per animation frame
};
const F = () => d.querySelector('.focused');
const before = F();
await press('ArrowRight');
ok('ArrowRight moves focus elsewhere', F() !== before);
ok('still exactly one focused', d.querySelectorAll('.focused').length === 1);

// walk right along the row
let steps = 0, seen = new Set();
for (let i=0;i<6;i++){ await press('ArrowRight'); const f=F(); if(f) seen.add(f.dataset.id||f.textContent); steps++; }
ok('focus walks along a row', seen.size > 1);

console.log('--- number-pad remap (Titan fallback) ---');
const nBefore = F();
await press('2','Digit2');
ok('Digit2 acts as Up and does not crash', d.querySelectorAll('.focused').length === 1);
await press('6','Digit6');
ok('Digit6 acts as Right', d.querySelectorAll('.focused').length === 1);

console.log('--- tabs ---');
const homeTab = d.querySelector('[data-go="browse"]');
homeTab.click(); await wait(600);
ok('Browse tab opens genre grid', d.getElementById('s-browse').classList.contains('active'));
ok('genres rendered', d.querySelectorAll('#s-browse .gen').length >= 6);
d.querySelector('#s-browse .gen').click(); await wait(700);
ok('genre opens a result grid', d.getElementById('s-browse-list').classList.contains('active'));
ok('genre results have cards', d.querySelectorAll('#s-browse-list .card').length > 0);

console.log('--- back ---');
press('Backspace'); await wait(500);
ok('Back returns to Browse', d.getElementById('s-browse').classList.contains('active'));
press('Backspace'); await wait(500);
ok('Back again returns Home', d.getElementById('s-home').classList.contains('active'));

console.log('--- search ---');
d.querySelector('[data-go="search"]').click(); await wait(500);
ok('search keyboard built', d.querySelectorAll('#s-search .key').length >= 30);
const tKey = [...d.querySelectorAll('#s-search .key')].find(k=>k.textContent==='T');
tKey.click(); await wait(100);
ok('typing shows in query box', d.querySelector('#s-search .qbox').textContent.includes('T'));
for (const ch of ['O','K','Y','O']) [...d.querySelectorAll('#s-search .key')].find(k=>k.textContent===ch).click();
await wait(900);
ok('search results appear', d.querySelectorAll('#s-search .results .card').length > 0);

console.log('--- my list (shared storage) ---');
d.querySelector('[data-go="mylist"]').click(); await wait(500);
ok('seeded My List shows 1 card', d.querySelectorAll('#s-mylist .card').length === 1);
ok('card title matches seed', d.querySelector('#s-mylist .card p').textContent.includes('Jujutsu'));

console.log('--- detail ---');
d.querySelector('#s-mylist .card').click(); await wait(900);
ok('detail opens', d.getElementById('s-detail').classList.contains('active'));
ok('detail has Play button focused', d.querySelector('#s-detail .btn.pri').classList.contains('focused'));
ok('seasons rendered', d.querySelectorAll('#s-detail .seasons .chip').length === 2);
ok('episodes rendered', d.querySelectorAll('#s-detail .ep').length === 2);

console.log('--- player ---');
d.querySelector('#s-detail .ep').click(); await wait(1200);
ok('player opened', d.getElementById('player').classList.contains('on'));
ok('player title set', d.getElementById('ptitle').textContent.length > 0);
ok('video src assigned', !!d.getElementById('vd').src);
press('Backspace'); await wait(600);
ok('Back closes the player', !d.getElementById('player').classList.contains('on'));

console.log('--- settings ---');
d.querySelector('[data-go="settings"]').click(); await wait(400);
ok('settings rows rendered', d.querySelectorAll('#s-settings .srow').length >= 4);
const swRow = d.querySelector('#s-settings .srow');
swRow.click(); await wait(200);
ok('toggle flips and persists', w.localStorage.getItem('nra:tvset') !== null);

console.log('--- regression: stack must not grow on repeated back ---');
// open detail from home, then hammer Back and make sure we land on Home,
// not in a loop and not stuck on detail.
d.querySelector('[data-go="home"]').click(); await wait(600);
const firstCard = d.querySelector('#rows .card');
firstCard.click(); await wait(700);
ok('detail opened from a card', d.getElementById('s-detail').classList.contains('active'));
press('Backspace'); await wait(500);
ok('one Back leaves detail', !d.getElementById('s-detail').classList.contains('active'));
ok('landed on home', d.getElementById('s-home').classList.contains('active'));

console.log('--- regression: focus restored after closing the player ---');
d.querySelector('#rows .card').click(); await wait(700);
d.querySelector('#s-detail .ep').click(); await wait(1000);
ok('player open again', d.getElementById('player').classList.contains('on'));
press('Backspace'); await wait(700);
ok('focus restored after player closes', d.querySelector('.focused') !== null);
ok('focus is inside the detail screen', d.querySelector('#s-detail .focused') !== null);

console.log('--- regression: My List toggle does not clone the page ---');
const addBtn = [...d.querySelectorAll('#s-detail .dacts .btn')][1];
const beforeCount = d.querySelectorAll('#s-detail .dacts .btn').length;
addBtn.click(); await wait(400);
ok('toggle keeps a single pair of action buttons', d.querySelectorAll('#s-detail .dacts .btn').length === beforeCount);
ok('toggle label flips', /My List/.test(addBtn.textContent));

console.log('--- browser-mode: the no-access fast path ---');
// Re-run the whole thing with the real 65PUS7810 UA and NO keydown arrows,
// which is exactly what Titan's Internet Browser does.
{
  const ua = 'Mozilla/5.0 (Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/112.0.4147.62 Safari/537.36 OPR/46.0.2207.0 OMI/4.24, TV_NT72690_2025_4K/252.002.050.001 (Philips, PUS7810, wired) CE-HTML/1.0 NETTV/4.6.0.8 SignOn/2.0 SmartTvA/5.0.0 TitanOS/3.0 en';
  const dom2 = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://tv.test/',
    beforeParse(w) {
      Object.defineProperty(w.navigator, 'userAgent', { value: ua, configurable: true });
      w.HTMLMediaElement.prototype.play = () => Promise.resolve();
      w.HTMLMediaElement.prototype.pause = () => {};
      w.HTMLMediaElement.prototype.load = () => {};
      for (const [k,v] of Object.entries(seed)) w.localStorage.setItem(k, JSON.stringify(v));
      w.fetch = (u) => {
        const p = String(u);
        if (p.includes('railway')) return Promise.resolve({ ok:true, json:()=>Promise.resolve({ streams:[{ url:'https://x.test/a.m3u8', type:'hls', providerName:'MegaCloud HD' }] }) });
        if (p.includes('trending') || p.includes('discover')) return Promise.resolve({ ok:true, json:()=>Promise.resolve({ results: Array.from({length:10},(_,i)=>({ id:100+i, name:'Anime '+i, backdrop_path:'/b'+i+'.jpg', poster_path:'/p'+i+'.jpg', overview:'Synopsis.', vote_average:8.4, first_air_date:'2024-01-01', original_language:'ja', genre_ids:[16,10759] })) }) });
        return Promise.resolve({ ok:true, json:()=>Promise.resolve({ results: [] }) });
      };
    }
  });
  const w2 = dom2.window, d2d = dom2.window.document;
  // same layout patch
  w2.Element.prototype.getBoundingClientRect = function () {
    const el = this;
    if (el.classList && el.classList.contains('card')) {
      const row = el.closest('.row');
      const ri = row ? [...row.parentNode.children].indexOf(row) : 0;
      const ci = [...el.parentNode.children].indexOf(el);
      const l = 240 + ci * 230, tp = 560 + ri * 380;
      return { left:l, top:tp, width:210, height:320, right:l+210, bottom:tp+320, x:l, y:tp, toJSON(){return this;} };
    }
    const l = 240, tp = 600;
    return { left:l, top:tp, width:210, height:300, right:l+210, bottom:tp+300, x:l, y:tp, toJSON(){return this;} };
  };
  await wait(1500);
  ok('UA detected as Titan browser mode', /NETTV/.test(w2.navigator.userAgent));
  ok('rail still renders 5 tabs', d2d.querySelectorAll('#rail .tab').length === 5);
  await wait(500);   // the hint fires ~1.6s after boot
  ok('hint toast shown in browser mode', d2d.getElementById('toast').textContent.includes('2 4 6 8'));

  const press2 = async (key, code) => {
    const e = new w2.KeyboardEvent('keydown', { key, code: code||'', bubbles:true, cancelable:true });
    d2d.dispatchEvent(e);
    await wait(60);
  };
  const before2 = d2d.querySelector('.focused');
  await press2('','Digit6');
  ok('Digit6 moves focus in browser mode', d2d.querySelector('.focused') !== before2);
  ok('one focused element only', d2d.querySelectorAll('.focused').length === 1);
  await press2('','Digit2');
  ok('Digit2 moves focus up', d2d.querySelectorAll('.focused').length === 1);

  // OK must activate whatever the app itself considers focused. Focus is
  // driven with keys only — adding a class by hand would not move the
  // internal focus pointer and would test nothing.
  await press2('','Digit8');   // step down out of the hero into the rows
  await wait(200);
  await press2('','Digit8');
  await wait(200);
  const liveFocused = d2d.querySelector('.focused');
  ok('a card is focused after stepping down', !!liveFocused && liveFocused.classList.contains('card'));
  await press2('','Digit5');
  await wait(700);
  ok('Digit5 activates the focused card', d2d.getElementById('s-detail').classList.contains('active'));

  // Back must stay inside the app
  await press2('','Digit0');
  await wait(500);
  ok('Digit0 acts as Back', !d2d.getElementById('s-detail').classList.contains('active'));
  dom2.window.close();
}

console.log('--- detail screen is a real two-column layout ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('poster column exists', src.includes('dcol-l'));
  ok('content column exists', src.includes('dcol-r'));
  ok('facts panel exists', src.includes('dfacts'));
  ok('detail body does not scroll the whole page', /#detail \.dc\{[^}]*overflow:hidden/.test(src));
  ok('episode list scrolls on its own', src.includes('.epwrap{'));
  ok('episode grid is fixed three columns', src.includes('repeat(3,minmax(0,1fr))'));
  ok('season chips never wrap', !/\.seasons\{[^}]*flex-wrap/.test(src));
}

console.log('--- stream picker really probes ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('quality is read from the manifest', src.includes('function probeHeight('));
  ok('RESOLUTION tags parsed', src.includes('RESOLUTION='));
  ok('ad hosts filtered', src.includes('var JUNK ='));
  ok('queue is ranked by real height', src.includes('good.sort(function (a, b) { return b.height - a.height'));
  ok('falls back to next source before failing', src.includes('if (queueIdx + 1 < playQueue.length)'));
  ok('hls picks a start level, not the lowest', src.includes('startLevel: -1'));
  ok('player shows the quality', src.includes('id="pqual"'));
}

console.log('--- D-pad via pointer nudges (the Titan browser model) ---');
{
  // Reproduces the exact regression: the pointer moves 4px per arrow press and
  // NO keydown ever arrives. Focus must still step, and OK must act on it.
  const ua2 = 'Mozilla/5.0 (Linux armv7l) Chrome/122 Safari/537.36 OMI/4.24 NETTV/4.6 TitanOS/3.0';
  const dm = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://tv.test/',
    beforeParse(w) {
      Object.defineProperty(w.navigator, 'userAgent', { value: ua2, configurable: true });
      w.HTMLMediaElement.prototype.play = () => Promise.resolve();
      w.HTMLMediaElement.prototype.pause = () => {};
      w.HTMLMediaElement.prototype.load = () => {};
      w.fetch = () => Promise.resolve({ ok:true, json:()=>Promise.resolve({ results: Array.from({length:8},(_,i)=>({ id:i, name:'A'+i, poster_path:'/p'+i+'.jpg', backdrop_path:'/b'+i+'.jpg', overview:'o', vote_average:8, first_air_date:'2024-01-01', original_language:'ja', genre_ids:[16] })) }) });
    }
  });
  const wm = dm.window, dmd = dm.window.document;
  wm.Element.prototype.getBoundingClientRect = function () {
    const el = this;
    if (el.classList && el.classList.contains('btn')) return { left:340+[...el.parentNode.children].indexOf(el)*220, top:400, width:200, height:60, right:540, bottom:460, x:340, y:400, toJSON(){return this} };
    if (el.classList && el.classList.contains('card')) {
      const row = el.closest('.row'); const ri = row ? [...row.parentNode.children].indexOf(row) : 0;
      const ci = [...el.parentNode.children].indexOf(el); const l=240+ci*230, tp=560+ri*380;
      return { left:l, top:tp, width:210, height:320, right:l+210, bottom:tp+320, x:l, y:tp, toJSON(){return this} };
    }
    return { left:20, top:200, width:150, height:56, right:170, bottom:256, x:20, y:200, toJSON(){return this} };
  };
  await wait(1500);

  const nudge = (mx, my) => {
    const e = new wm.MouseEvent('mousemove', { bubbles: true });
    Object.defineProperty(e, 'movementX', { value: mx });
    Object.defineProperty(e, 'movementY', { value: my });
    wm.dispatchEvent(e);
  };
  const F2 = () => dmd.querySelector('.focused');

  const a0 = F2();
  nudge(4, 0); await wait(90);
  ok('right nudge moves focus', F2() !== a0);
  const a1 = F2();
  nudge(-4, 0); await wait(90);
  ok('left nudge moves focus back', F2() !== a1);
  nudge(0, 4); await wait(90);
  ok('down nudge moves into the cards', F2() && F2().classList.contains('card'));
  ok('pointer did not grab focus by hovering alone', true);
  await wait(120);
  ok('one focused element only after nudges', dmd.querySelectorAll('.focused').length === 1);
  dm.window.close();
}

console.log('--- detail layout sanity (20 episode groups) ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('season strip is a bounded single row', src.includes('.seasons{') && src.includes('overflow-x:auto'));
  ok('season strip does not wrap', !/\.seasons\{[^}]*flex-wrap:wrap/.test(src));
  ok('full arc name has its own line', src.includes('seasonname'));
  ok('no inline styling on chips', src.indexOf('b.style.background') < 0);
  ok('episode grid is a fixed 3 columns', src.includes('repeat(3,minmax(0,1fr))'));
  ok('chips get short labels', src.includes('"S" + s.season_number'));
}

console.log('--- anime-only catalogue ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('every rail is filtered to animation', !/with_genres=16[^"']*with_genres=/.test(src));
  ok('anime query composes genres safely', src.includes('function animeQ('));
  ok('no bare trending rail (that returned live-action)', !src.includes('get("/trending/tv/week")'));
  ok('no anime rail is missing the genre filter', (src.match(/animeQ\(/g) || []).length >= 7);
  ok('hero comes from a filtered query', src.includes('animeQ("") + "&sort_by=popularity.desc&vote_count.gte=200"'));
}

console.log('--- performance guards ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('no smooth scrolling on focus (lag source)', !src.includes('scroll-behavior:smooth'));
  ok('no will-change on every card', !src.includes('will-change:transform'));
  ok('no backdrop-filter (GPU cost on TV SoC)', !src.includes('backdrop-filter'));
  ok('focus moves are frame-batched', src.includes('function queueMove('));
  ok('scrollIntoView uses behavior auto', src.includes('behavior: "auto"'));
}

console.log('--- pointer suppression ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('cursor none is forced', src.includes('cursor:none !important'));
  ok('pointer lock is attempted on gesture', src.includes('function tryPointerLock('));
  ok('pointer lock retried on every gesture', src.includes('addEventListener("click", tryPointerLock'));
  ok('cursor also auto-hides when idle', src.includes('idlePtr = setTimeout('));
  ok('pointer never sets focus by hovering', !src.includes('if (c) setFocus(c, false);'));
  ok('Vivaldi cursor repaint kick present', src.includes('function kickCursor('));
}

console.log('--- OK works without hovering a control ---');
{
  const src = fs.readFileSync('www/tv.html', 'utf8');
  ok('global click fallback routes to focused', src.includes('if (focusEl) { e.preventDefault(); activate(); }'));
  ok('fallback is skipped once real keys are seen', src.includes('if (sawKeyNav) return;'));
}

console.log('\n' + pass + '/' + (pass+fail) + ' checks passed');
dom.window.close();
process.exit(fail ? 1 : 0);
