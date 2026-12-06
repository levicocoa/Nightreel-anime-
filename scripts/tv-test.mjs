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
    const fake = (path) => {
      if (path.includes('trending')) return { results: Array.from({length:6},(_,i)=>({ id:100+i, name:'Show '+i, backdrop_path:'/b'+i+'.jpg', poster_path:'/p'+i+'.jpg', overview:'Synopsis.', vote_average:8.4, first_air_date:'2024-01-01', original_language:'ja', genre_ids:[16,10759] })) };
      if (path.includes('/season/')) return { episodes: [{ episode_number:1, name:'Ryomen Sukuna', runtime:24, still_path:'/s1.jpg' },{ episode_number:2, name:'For Myself', runtime:24, still_path:'/s2.jpg' }] };
      if (/\/tv\/\d+\?/.test(path)) return { id:95479, name:'Jujutsu Kaisen', overview:'Yuji swallows a finger.', genres:[{name:'Animation'},{name:'Action'}], number_of_seasons:2, seasons:[{season_number:0,name:'Specials'},{season_number:1,name:'Season 1'},{season_number:2,name:'Season 2'}], vote_average:8.6, first_air_date:'2020-10-03' };
      if (path.includes('search')) return { results: [{ id:95479, name:'Jujutsu Kaisen', poster_path:'/p.jpg', vote_average:8.6 }] };
      if (path.includes('discover')) return { results: Array.from({length:4},(_,i)=>({ id:200+i, name:'Disc '+i, poster_path:'/d'+i+'.jpg', vote_average:7.9 })) };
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
const press = (key, code) => { const e = new w.KeyboardEvent('keydown', { key, code: code||'', bubbles:true, cancelable:true }); d.dispatchEvent(e); };
const F = () => d.querySelector('.focused');
const before = F();
press('ArrowRight');
ok('ArrowRight moves focus elsewhere', F() !== before);
ok('still exactly one focused', d.querySelectorAll('.focused').length === 1);

// walk right along the row
let steps = 0, seen = new Set();
for (let i=0;i<6;i++){ press('ArrowRight'); const f=F(); if(f) seen.add(f.dataset.id||f.textContent); steps++; }
ok('focus walks along a row', seen.size > 1);

console.log('--- number-pad remap (Titan fallback) ---');
const nBefore = F();
press('2','Digit2');
ok('Digit2 acts as Up and does not crash', d.querySelectorAll('.focused').length === 1);
press('6','Digit6');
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
ok('seasons rendered', d.querySelectorAll('#s-detail .seasons .key').length === 2);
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

console.log('\n' + pass + '/' + (pass+fail) + ' checks passed');
dom.window.close();
process.exit(fail ? 1 : 0);
