/* Eva Music: Style options.
   Every option here has a Classic choice (what Eva already had) and a second choice.
   To add a new option later: add one entry to REG and handle it where it is used. */
(function () {
'use strict';
const X = () => window.__eva;
const NATIVE = !!(window.EvaNative && window.EvaNative.request);
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $ = (s, r) => (r || document).querySelector(s);
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const toast = m => { try { (window.evaX && evaX.toast || X().toast)(m); } catch (e) {} };
const ONOFF = [['off', 'Off'], ['on', 'On']];
const PAIR = a => [['classic', 'Classic'], ['aether', a]];

/* ---------- the list of options ---------- */
const REG = [
  { id: 'mix', g: 'Playback', n: 'Between songs', d: 'Crossfade overlaps the end of a song with the next. Automix also listens to each song (tempo, beats, where the singing is) and blends on the beat. It needs a moment to study each song.', o: [['off', 'Off'], ['fade', 'Crossfade'], ['auto', 'Automix']], def: 'off' },
  { id: 'dial', g: 'Now Playing', n: 'Progress control', d: 'Classic is the wavy bar. Dial is an arc of fine marks with a red needle you can drag.', o: PAIR('Dial'), def: 'classic' },
  { id: 'light', g: 'Now Playing', n: 'Light from the cover', d: 'Four soft lights in the cover\'s colours drift behind the player.', o: ONOFF, def: 'off' },
  { id: 'print', g: 'Now Playing', n: 'Cover as a print', d: 'Turns the cover into a mono print. Tap the cover to cycle. Halftone and dither are drawn over the picture.', o: [['off', 'Original'], ['grain', 'Grain'], ['halftone', 'Halftone'], ['dither', 'Dither']], def: 'off' },
  { id: 'words', g: 'Now Playing', n: 'Words on the cover', d: 'The artist, album, song name and the current line, set across the cover in small capitals.', o: ONOFF, def: 'off' },
  { id: 'lystyle', g: 'Lyrics', n: 'Lyrics look', d: 'Verse sets lyrics as a sung page in a book serif, each line lighting as it is sung. Constellations draws the current line as stars in a night sky.', o: [['classic', 'Classic'], ['verse', 'Verse'], ['stars', 'Stars']], def: 'classic' },
  { id: 'libs', g: 'Lyrics', n: 'Lyrics libraries', d: 'Choose which libraries lyrics may come from. A song skips any library you switch off.', o: PAIR('Choose'), def: 'classic', btn: ['Choose libraries', 'looks-libs'] },
  { id: 'mascot', g: 'Home', n: 'Eva the mascot', d: 'A small animated character at the top of Home. It blinks, bobs to a beat and reacts when you tap it.', o: ONOFF, def: 'off' },
  { id: 'arrange', g: 'Home', n: 'Arrange Home', d: 'Adds an Arrange button at the end of Home to reorder shelves and hide the ones you do not want.', o: ONOFF, def: 'off' },
  { id: 'history', g: 'Home', n: 'History by day', d: 'Adds a History button to Home: everything you played, grouped into Today, Yesterday and earlier days.', o: ONOFF, def: 'off' },
  { id: 'portrait', g: 'Home', n: 'Listening portrait', d: 'Adds a Portrait button: your top artists as a deck to throw aside, a dial of the hours you listen, and ring gauges. Worked out on the phone.', o: ONOFF, def: 'off' },
  { id: 'folders', g: 'Library', n: 'Playlists view', d: 'Classic is the list. Folders shows each playlist as a glass folder with its covers peeking out.', o: PAIR('Folders'), def: 'classic' },
  { id: 'keep', g: 'Library', n: 'Keep animation and kept playlists', d: 'A downloading cover flies to the bottom of the screen and sinks in. Playlists get a Keep button: new songs added to a kept playlist are downloaded for you.', o: ONOFF, def: 'off' },
  { id: 'io', g: 'Library', n: 'Export playlists', d: 'Adds an Export button to every playlist: M3U8 or CSV, sent to the share sheet.', o: ONOFF, def: 'off' },
  { id: 'metal', g: 'Share', n: 'Metal cards', d: 'Your listening engraved on a black or brushed-silver card at 1080 by 1920, ready to share. Appears inside Listening portrait.', o: ONOFF, def: 'off' },
  { id: 'songcard', g: 'Share', n: 'Song card', d: 'Adds "Share as a card" to a song\'s menu: cover, name, artist, length and your plays on a metal card.', o: ONOFF, def: 'off' },
  { id: 'widget', g: 'Look', n: 'Home-screen widget', d: 'Classic is the blurred cover. AETHER style shows the cover going out to black towards the keys. Applies from the next song.', o: PAIR('AETHER'), def: 'classic' },
  { id: 'glass', g: 'Look', n: 'Liquid glass', d: 'Bottom bar, mini player and sheets get a clear glass look with a bright rim and a spring when pressed. Switch it off if your phone feels slower.', o: ONOFF, def: 'off' },
  { id: 'boot', g: 'Look', n: 'Opening animation', d: 'A glass lens ripples open and the Eva mark resolves through it each time the app starts.', o: ONOFF, def: 'off' },
];
const ORDER = ['Playback', 'Now Playing', 'Lyrics', 'Home', 'Library', 'Share', 'Look'];

let CFG = {}; try { CFG = JSON.parse(localStorage.getItem('eva.looks') || '{}'); } catch (e) {}
const reg = id => REG.find(r => r.id === id);
function get(id) {
  if (id === 'mix') { const S = X() && X().S; if (S) return S.automix ? 'auto' : S.crossfade ? 'fade' : 'off'; }
  const v = CFG[id]; return v !== undefined ? v : (reg(id) || {}).def;
}
const on = id => { const v = get(id); return v === 'on' || v === 'aether' || (v !== 'off' && v !== 'classic' && v != null); };
function set(id, v) {
  CFG[id] = v; try { localStorage.setItem('eva.looks', JSON.stringify(CFG)); } catch (e) {}
  if (id === 'mix') { const S = X().S; S.automix = v === 'auto'; S.crossfade = v === 'fade'; X().saveSettings(); }
  apply(id); refreshPage(id);
}
function apply(id) {
  const b = document.body;
  if (!id || id === 'glass') b.classList.toggle('lk-glass', on('glass'));
  if (!id || id === 'widget') { try { EvaNative.setWidgetStyle(get('widget')); } catch (e) {} }
  if (!id || id === 'mix') applyMix();
  if (id && ['light', 'print', 'words', 'lystyle', 'dial'].includes(id)) { try { const x = X(); x.S.cur && document.querySelector('.player.open') ? rebuild() : 0; } catch (e) {} }
  if (id && ['mascot', 'arrange', 'history', 'portrait', 'folders', 'keep', 'io', 'songcard'].includes(id)) { try { X().refreshAll(); } catch (e) {} }
  if (id === 'keep' && on('keep')) setTimeout(topUp, 1200);
}
function rebuild() { try { const x = X(); x.S.player && x.rebuildPlayer(); } catch (e) {} }
function applyMix() { try { const S = X().S; EvaNative.setMix(S.automix ? 'auto' : S.crossfade ? 'fade' : 'off'); } catch (e) {} }

/* ---------- styles ---------- */
const CSS = `
.lk-seg{display:flex;gap:6px;padding:5px;background:var(--s2);border-radius:99px;margin:8px 0 6px}
.lk-seg button{flex:1 1 0;display:flex;align-items:center;justify-content:center;text-align:center;white-space:nowrap;min-width:0;min-height:42px;border:0;border-radius:99px;background:transparent;color:var(--ink-2);font-weight:600;font-size:13.5px;font-family:inherit;cursor:pointer;padding:0 6px}
.lk-seg button.on{background:var(--acc-c,var(--acc));color:var(--on-acc-c,#000)}
.lk-item{padding:14px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))}
.lk-item h3{margin:0;font-size:16px}.lk-item p{margin:4px 0 0;font-size:13.5px;color:var(--ink-2);line-height:1.4}
.lk-gh{font-weight:650;font-size:13px;font-family:inherit;color:var(--ink-2);margin:22px 0 0;letter-spacing:.02em}
.lk-btn{display:inline-flex;align-items:center;justify-content:center;text-align:center;margin-top:8px;min-height:42px;border-radius:12px;border:1px solid var(--acc-c,var(--acc));background:transparent;color:var(--ink);padding:0 14px;font-weight:600;font-size:13.5px;font-family:inherit;cursor:pointer}
/* player */
.lk-mesh{position:absolute;inset:-10% -20% 30% -20%;z-index:0;pointer-events:none;opacity:.85}
.lk-mesh i{position:absolute;width:62%;height:62%;border-radius:50%;filter:blur(46px);animation:lk-orb 22s linear infinite}
.lk-mesh i:nth-child(1){left:0;top:0;background:var(--acc)}
.lk-mesh i:nth-child(2){right:0;top:6%;background:color-mix(in srgb,var(--acc) 55%,#fff);animation-duration:28s;animation-direction:reverse}
.lk-mesh i:nth-child(3){left:18%;top:28%;background:color-mix(in srgb,var(--acc) 60%,#000);animation-duration:34s}
.lk-mesh i:nth-child(4){right:12%;top:30%;background:color-mix(in srgb,var(--acc) 65%,#c0f);animation-duration:40s;animation-direction:reverse}
.paused .lk-mesh i{animation-play-state:paused}
@keyframes lk-orb{from{transform:rotate(0) translateX(8%) rotate(0)}to{transform:rotate(360deg) translateX(8%) rotate(-360deg)}}
.lk-mesh::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 55%,var(--bg))}
.p-art{position:relative}
.lk-words{position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;justify-content:space-between;color:#fff;font:700 10.5px Georgia,serif;letter-spacing:.2em;text-transform:uppercase;text-shadow:0 1px 8px rgba(0,0,0,.6);pointer-events:none;background:linear-gradient(rgba(0,0,0,.35),transparent 30%,transparent 55%,rgba(0,0,0,.55))}
.lk-words b{display:block;font-size:17px;letter-spacing:.14em;line-height:1.2;margin-bottom:6px}
.lk-words span{display:block;opacity:.9;font-size:9.5px;min-height:12px}
.lk-wf{position:absolute;left:0;right:0;top:64px;bottom:42%;z-index:2;background:none;padding:10px 20px}
.lk-p-grain .p-art img,.lk-p-halftone .p-art img,.lk-p-dither .p-art img,.lk-p-grain .wash img.full,.lk-p-halftone .wash img.full,.lk-p-dither .wash img.full,.lk-p-grain .wash .cv img,.lk-p-halftone .wash .cv img,.lk-p-dither .wash .cv img{filter:grayscale(1) contrast(1.35)}
.fullart.lk-p-grain .wash::before,.fullart.lk-p-halftone .wash::before,.fullart.lk-p-dither .wash::before{content:"";position:absolute;inset:0;z-index:1;pointer-events:none}
.fullart.lk-p-grain .wash::before{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");mix-blend-mode:overlay}
.fullart.lk-p-halftone .wash::before{background:radial-gradient(circle,transparent 1.1px,#fff 1.9px) 0 0/5px 5px;mix-blend-mode:screen;opacity:.85}
.fullart.lk-p-dither .wash::before{background:repeating-conic-gradient(rgba(0,0,0,.55) 0 25%,transparent 0 50%) 0 0/4px 4px;mix-blend-mode:multiply}
.lk-p-grain .p-art::after,.lk-p-halftone .p-art::after,.lk-p-dither .p-art::after{content:"";position:absolute;inset:0;pointer-events:none}
.lk-p-grain .p-art::after{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.55'/%3E%3C/svg%3E");mix-blend-mode:overlay}
.lk-p-halftone .p-art::after{background:radial-gradient(circle,transparent 1.1px,#fff 1.9px) 0 0/5px 5px;mix-blend-mode:screen;opacity:.85}
.lk-p-halftone .p-art img{filter:grayscale(1) contrast(1.9) brightness(.85)}
.lk-p-dither .p-art::after{background:repeating-conic-gradient(rgba(0,0,0,.55) 0 25%,transparent 0 50%) 0 0/4px 4px;mix-blend-mode:multiply}
.lk-p-dither .p-art img{filter:grayscale(1) contrast(2.2)}
.lk-verse .ly{font-family:Georgia,'EB Garamond',serif!important;font-weight:700!important;font-size:clamp(25px,7vw,33px)!important;line-height:1.25!important;opacity:.26;transition:opacity .35s,transform .35s,text-shadow .35s;transform-origin:left center}
.lk-verse .ly.near{opacity:.5}
.lk-verse .ly.on{opacity:1;transform:scale(1.03);text-shadow:0 0 22px rgba(255,255,255,.35)}
.lk-verse .ly.wbw.on .w.d{text-shadow:0 0 14px rgba(255,255,255,.8)}
.lk-stars .ly,.lk-stars .ly .w{color:transparent!important;text-shadow:none!important;-webkit-text-fill-color:transparent!important}
.lk-stars .ly small{display:none}
.lk-sky{position:absolute;pointer-events:none;z-index:3}
.lk-stars{background:radial-gradient(120% 80% at 50% 100%,#0b1030,#000 70%)!important}
/* home */
.lk-mas{display:flex;align-items:center;gap:14px;margin:6px 16px 4px;padding:12px 16px;border-radius:24px;background:var(--s1);cursor:pointer;border:0;color:var(--ink);font-family:inherit;width:calc(100% - 32px);text-align:left}
.lk-mas svg{width:78px;height:78px;flex:none;overflow:visible}
.lk-mas b{display:block;font-size:17px}.lk-mas span{font-size:13px;color:var(--ink-2)}
.lk-body{transform-origin:50% 90%;animation:lk-bob 1.9s ease-in-out infinite}
.lk-lids{transform-box:fill-box;transform-origin:center;animation:lk-blink 5s infinite}
.lk-note{transform-box:fill-box;transform-origin:0 100%;animation:lk-wag 1.9s ease-in-out infinite}
.lk-mas.hop .lk-body{animation:lk-hop .6s ease-out}
@keyframes lk-bob{50%{transform:translateY(-4px) scaleY(1.03)}}
@keyframes lk-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes lk-wag{50%{transform:rotate(14deg)}}
@keyframes lk-hop{40%{transform:translateY(-16px) scale(1.06)}}
@media (prefers-reduced-motion:reduce){.lk-body,.lk-lids,.lk-note,.lk-mesh i{animation:none}}
.lk-arr{margin:18px 16px 0;display:flex;gap:10px;flex-wrap:wrap}
.lk-fgrid{display:grid;grid-template-columns:1fr 1fr;gap:18px 14px;padding:10px 16px 140px}
.lk-folder{position:relative;height:150px;cursor:pointer;border:0;background:none;padding:0;text-align:left;color:var(--ink);font-family:inherit;transition:transform .35s cubic-bezier(.3,1.6,.5,1)}
.lk-folder:active{transform:scale(.96) rotate(-1deg)}
.lk-folder .pk{position:absolute;bottom:38px;width:58%;aspect-ratio:1;border-radius:10px;object-fit:cover;background:var(--s2);box-shadow:0 4px 12px rgba(0,0,0,.35);transition:transform .35s}
.lk-folder .pk:nth-child(1){left:4%;transform:rotate(-9deg)}.lk-folder .pk:nth-child(2){left:22%;transform:translateY(-8px)}.lk-folder .pk:nth-child(3){left:38%;transform:rotate(8deg)}
.lk-folder:active .pk{transform:translateY(-14px)}
.lk-folder .fr{position:absolute;left:0;right:0;bottom:0;height:80px;border-radius:18px;padding:12px 14px;background:rgba(200,200,215,.16);border:1px solid rgba(255,255,255,.2);box-shadow:inset 0 1px 0 rgba(255,255,255,.35);display:flex;flex-direction:column;justify-content:flex-end;backdrop-filter:blur(8px)}
.lk-folder .fr b{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lk-folder .fr em{font-style:normal;font-size:12px;color:var(--ink-2)}
/* history + portrait + arrange */
.lk-day{font-weight:650;font-size:13px;font-family:inherit;color:var(--ink-2);margin:20px 0 6px}
.lk-row{display:flex;align-items:center;gap:12px;width:100%;min-height:58px;padding:6px 0;border:0;background:none;color:var(--ink);font-family:inherit;text-align:left;cursor:pointer}
.lk-row img{width:46px;height:46px;border-radius:9px;object-fit:cover;background:var(--s2)}
.lk-row b{display:block;font-size:14.5px}.lk-row span{font-size:12.5px;color:var(--ink-2)}.lk-row time{margin-left:auto;font-size:12px;color:var(--ink-2)}
.lk-deck{position:relative;height:300px;margin:10px auto 0;width:220px}
.lk-dc{position:absolute;inset:0;border-radius:22px;overflow:hidden;background:#111;color:#fff;box-shadow:0 14px 40px rgba(0,0,0,.5);transition:transform .45s cubic-bezier(.3,1.2,.5,1),opacity .45s;cursor:pointer}
.lk-dc img{width:100%;height:100%;object-fit:cover;filter:grayscale(1) contrast(1.1)}
.lk-dc div{position:absolute;left:0;right:0;bottom:0;padding:14px;background:linear-gradient(transparent,#000c);font:700 17px Georgia,serif}
.lk-dc small{display:block;font:500 12px sans-serif;opacity:.75}
.lk-stat{display:flex;gap:10px;justify-content:space-around;margin:18px 0}
.lk-stat div{text-align:center;font-size:12px;color:var(--ink-2)}.lk-stat b{display:block;font-size:20px;color:var(--ink)}
.lk-ar{display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--line,rgba(128,128,128,.2))}
.lk-ar b{flex:1}
.lk-ar button{width:44px;height:44px;border-radius:50%;border:0;background:var(--s2);color:var(--ink);font-size:18px;cursor:pointer}
/* keep animation */
.lk-fly{position:fixed;z-index:99;border-radius:10px;object-fit:cover;pointer-events:none;transition:transform .9s cubic-bezier(.5,0,.3,1),opacity .3s .8s;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.lk-rip{position:fixed;z-index:98;left:50%;bottom:-20px;width:40px;height:40px;margin-left:-20px;border-radius:50%;border:2px solid var(--acc-c,#fff);pointer-events:none;animation:lk-rip .9s ease-out forwards}
@keyframes lk-rip{from{transform:scale(1);opacity:.9}to{transform:scale(22);opacity:0}}
/* glass */
body.lk-glass .nav,body.lk-glass #mini,body.lk-glass .sheet{background:rgba(255,255,255,.09)!important;backdrop-filter:blur(18px) saturate(1.7);-webkit-backdrop-filter:blur(18px) saturate(1.7);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1.5px 0 rgba(255,255,255,.5),inset 0 -1px 0 rgba(0,0,0,.25),0 10px 30px rgba(0,0,0,.28)}
body.lk-glass .nav button{transition:transform .35s cubic-bezier(.3,1.7,.5,1)}body.lk-glass .nav button:active{transform:scale(1.14)}
body.lk-glass #mini:active{transform:scale(1.02)}
/* boot */
.lk-boot{position:fixed;inset:0;z-index:300;background:#000;display:grid;place-items:center;transition:opacity .5s,transform .5s;overflow:hidden}
.lk-boot.out{opacity:0;transform:scale(1.15)}
.lk-boot .rg{position:absolute;left:50%;top:50%;border-radius:50%;border:1.5px solid rgba(255,255,255,.5);width:10px;height:10px;margin:-5px;animation:lk-ring 1.6s ease-out forwards}
.lk-boot .rg:nth-child(2){animation-delay:.25s;border-color:rgba(255,120,120,.5)}.lk-boot .rg:nth-child(3){animation-delay:.5s;border-color:rgba(120,160,255,.5)}
@keyframes lk-ring{to{transform:scale(60);opacity:0}}
.lk-boot .mk{position:relative;font:700 26px Georgia,serif;letter-spacing:.5em;color:#fff;padding-left:.5em;clip-path:inset(0 100% 0 0);animation:lk-rev 1s .35s ease-out forwards;background:repeating-linear-gradient(0deg,#fff 0 2px,#ccc 2px 3px);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}
@keyframes lk-rev{to{clip-path:inset(0 0 0 0)}}
`;
const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

/* ---------- Style options page ---------- */
let pageOv = null;
function pageHtml() {
  const by = {}; REG.forEach(r => (by[r.g] = by[r.g] || []).push(r));
  return `<p class="xsub">Each option has Classic, which is how Eva was before, and a second choice. Switch any of them back at any time.</p>`
    + ORDER.filter(g => by[g]).map(g => `<div class="lk-gh">${g}</div>` + by[g].map(r => {
      const v = get(r.id);
      return `<div class="lk-item" data-id="${r.id}"><h3>${esc(r.n)}</h3><p>${esc(r.d)}</p>
        <div class="lk-seg" role="radiogroup" aria-label="${esc(r.n)}">${r.o.map(([k, l]) => `<button role="radio" aria-checked="${k === v}" class="${k === v ? 'on' : ''}" data-k="${k}">${l}</button>`).join('')}</div>
        ${r.btn && on(r.id) ? `<button class="lk-btn" data-route="${r.btn[1]}">${r.btn[0]}</button>` : ''}</div>`;
    }).join('')).join('')
    + `<p class="xsub" style="margin-top:22px">More options will appear here as they are added.</p>`;
}
function openPage() {
  const u = evaX.ui; pageOv = u.show('', u.head('Style options') + `<div class="xbody">${pageHtml()}</div>`, () => { pageOv = null; });
  pageOv.addEventListener('click', e => {
    const b = e.target.closest('.lk-seg button'); if (b) { set(b.closest('.lk-item').dataset.id, b.dataset.k); return; }
    const r = e.target.closest('[data-route]'); if (r) route(r.dataset.route);
  });
}
function refreshPage() { if (!pageOv || !document.body.contains(pageOv)) return; const bd = $('.xbody', pageOv), y = bd.scrollTop; bd.innerHTML = pageHtml(); bd.scrollTop = y; }
function row() {
  const x = X();
  return `<div class="group-h">Style options</div><button class="set" data-act="x" data-v="looks" data-s="style options look classic glass dial widget automix"><span class="tile t1">${x.ic('palette')}</span><span class="tx"><b>Style options</b><span>Switch features between Classic and new styles</span></span>${x.ic('chev')}</button>`;
}

/* ---------- lyrics libraries ---------- */
let OFFSRC; try { OFFSRC = JSON.parse(localStorage.getItem('eva.lyroff') || '[]'); } catch (e) { OFFSRC = []; }
let SEEN; try { SEEN = JSON.parse(localStorage.getItem('eva.lyrseen') || '[]'); } catch (e) { SEEN = []; }
const srcName = s => ({ apple: 'Apple Music', lrclib: 'LRCLIB', kugou: 'KuGou', musixmatch: 'Musixmatch', netease: 'NetEase', genius: 'Genius', better: 'BetterLyrics' }[s] || String(s).replace(/^./, c => c.toUpperCase()));
function seen(all) { let ch = false; (all || []).forEach(s => { if (!SEEN.includes(s)) { SEEN.push(s); ch = true; } }); if (ch) try { localStorage.setItem('eva.lyrseen', JSON.stringify(SEEN)); } catch (e) {} }
const srcOff = s => on('libs') && OFFSRC.includes(s);
function openLibs() {
  const u = evaX.ui, list = SEEN.length ? SEEN : ['apple', 'lrclib'];
  const draw = () => list.map(s => `<div class="lk-ar"><b>${esc(srcName(s))}</b><button data-s="${esc(s)}" aria-pressed="${!OFFSRC.includes(s)}">${OFFSRC.includes(s) ? '✕' : '✓'}</button></div>`).join('');
  const ov = u.show('', u.head('Lyrics libraries') + `<div class="xbody"><p class="xsub">A library that is switched off is skipped for every song. The list grows as Eva meets libraries.</p><div id="lkl">${draw()}</div></div>`);
  ov.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; const s = b.dataset.s; const i = OFFSRC.indexOf(s); if (i < 0) { if (OFFSRC.length >= list.length - 1) return toast('Keep at least one library on'); OFFSRC.push(s); } else OFFSRC.splice(i, 1); try { localStorage.setItem('eva.lyroff', JSON.stringify(OFFSRC)); } catch (x) {} $('#lkl', ov).innerHTML = draw(); });
}

/* ---------- Now Playing ---------- */
const PN = ['off', 'grain', 'halftone', 'dither'];
function dial(el, pos, dur, playing) {
  if (get('dial') !== 'aether') { if (el.dataset.lk) { el.dataset.lk = ''; el.style.height = ''; } return false; }
  el.dataset.lk = '1'; el.style.height = '120px';
  const W = el.clientWidth || 340, H = 120, m = 8, cx = W / 2, cy = H - 16, rx = (W - 2 * m) / 2, ry = H - 34;
  const p = Math.max(0, Math.min(1, pos / (dur || 1)));
  const pt = (q, k) => { const x = m + (W - 2 * m) * q, u = (x - cx) / rx, y = cy - ry * Math.sqrt(Math.max(0, 1 - u * u)); return [cx + (x - cx) * k, cy - (cy - y) * k]; };
  let s = ''; const N = 64;
  for (let i = 0; i <= N; i++) { const q = i / N, a = pt(q, 1), b = pt(q, i % 8 === 0 ? .82 : .9); s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${q <= p ? 'var(--acc)' : 'var(--track)'}" stroke-width="${i % 8 === 0 ? 2.4 : 1.6}" stroke-linecap="round"/>`; }
  const tip = pt(p, .98);
  el.innerHTML = s + `<line x1="${cx}" y1="${cy}" x2="${tip[0].toFixed(1)}" y2="${tip[1].toFixed(1)}" stroke="#e2403a" stroke-width="2.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="4.5" fill="#e2403a"/>`;
  return true;
}
let sky = null, skyBox = null;
function afterPlayer(pl, t, al) {
  const x = X();
  PN.forEach(n => pl.classList.remove('lk-p-' + n));
  if (get('print') !== 'off') pl.classList.add('lk-p-' + get('print'));
  const w = $('.wash', pl);
  if (on('light') && w) { const m = document.createElement('div'); m.className = 'lk-mesh'; m.innerHTML = '<i></i><i></i><i></i><i></i>'; w.appendChild(m); }
  const art = $('.p-art', pl), full = pl.classList.contains('fullart');
  if (on('words') && ((art && !art.classList.contains('vid')) || full)) {
    const d = document.createElement('div'); d.className = 'lk-words' + (full ? ' lk-wf' : '');
    d.innerHTML = `<div><b>${esc(x.ART[t.ar].name)}</b>${esc(al.title)}</div><div><span id="lkLine"></span><b style="margin:6px 0 0">${esc(t.title)}</b></div>`; (full ? pl : art).appendChild(d);
  }
  const ly = $('#lyrics', pl);
  sky = null;
  if (ly) {
    const m = get('lystyle'); ly.classList.toggle('lk-verse', m === 'verse'); ly.classList.toggle('lk-stars', m === 'stars');
    if (m === 'stars') {
      skyBox = ly; const c = document.createElement('canvas'); c.className = 'lk-sky'; c.style.cssText = 'position:absolute;z-index:3;pointer-events:none'; pl.appendChild(c); sky = c; sizeSky();
    }
  }
}
function sizeSky() {
  if (!sky || !skyBox) return; const pr = skyBox.closest('.player').getBoundingClientRect(), r = skyBox.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 1.5);
  sky.style.left = (r.left - pr.left) + 'px'; sky.style.top = (r.top - pr.top) + 'px'; sky.style.width = r.width + 'px'; sky.style.height = r.height + 'px';
  sky.width = Math.round(r.width * d); sky.height = Math.round(r.height * d); sky._d = d; sky._bg = null;
}
function lyTick() {
  const x = X(), S = x.S; if (!S.cur) return;
  const lines = x.LYRICS, L = lines && lines[S.cur];
  let idx = -1; if (L) { const ep = x.lyPos(); L.forEach((l, i) => { if (ep >= l[0]) idx = i; }); }
  const el = document.getElementById('lkLine'); if (el) { const tx = idx >= 0 ? L[idx][1] : ''; if (el.textContent !== tx) el.textContent = tx; }
  if (sky && document.body.contains(sky)) drawSky(L, idx);
}
function drawSky(L, idx) {
  const c = sky, g = c.getContext('2d'), d = c._d || 1, W = c.width, H = c.height, T = performance.now() / 1000;
  if (!c._st) { c._st = Array.from({ length: 70 }, (_, i) => ({ x: Math.abs(Math.sin(i * 91.7)) * 1, y: Math.abs(Math.sin(i * 17.3 + 2)) * 1, r: .5 + Math.abs(Math.sin(i * 5.1)) * 1.4, p: i })); }
  g.clearRect(0, 0, W, H);
  c._st.forEach(s => { g.globalAlpha = .35 + .35 * Math.sin(T * 1.4 + s.p); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x * W, s.y * H, s.r * d, 0, 7); g.fill(); });
  if (!L || idx < 0) return;
  const words = L[idx][1].split(/\s+/).filter(Boolean); if (!words.length) return;
  const start = L[idx][0], end = idx + 1 < L.length ? L[idx + 1][0] : start + 6, span = Math.min(end - start, 7) * .9, ep = X().lyPos();
  const lit = Math.max(0, Math.min(words.length, ((ep - start) / span) * words.length));
  const n = words.length, pts = words.map((w, i) => { const q = n === 1 ? .5 : i / (n - 1); return [W * (.1 + .8 * q), H * (.42 + .16 * Math.sin(i * 1.9 + idx) )]; });
  g.globalAlpha = 1; g.font = `600 ${Math.round(15 * d)}px Georgia,serif`; g.textAlign = 'center';
  g.lineWidth = 1 * d;
  for (let i = 0; i < n; i++) {
    const on_ = i < lit;
    if (i) { g.strokeStyle = on_ ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
    g.fillStyle = on_ ? '#fff' : 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(pts[i][0], pts[i][1], (on_ ? 4.5 : 3) * d, 0, 7); g.fill();
    if (on_ && i === Math.floor(lit - .01)) { g.globalAlpha = .35; g.beginPath(); g.arc(pts[i][0], pts[i][1], 12 * d, 0, 7); g.fill(); g.globalAlpha = 1; }
    const up = i % 2 === 0; g.fillStyle = on_ ? '#fff' : 'rgba(255,255,255,.45)'; g.fillText(words[i], Math.max(30 * d, Math.min(W - 30 * d, pts[i][0])), pts[i][1] + (up ? -16 : 26) * d);
  }
}
addEventListener('resize', () => setTimeout(sizeSky, 60));
document.addEventListener('click', e => {
  if (get('print') === 'off') return; const a = e.target.closest('.p-art') || e.target.closest('.player.fullart .p-stage'); if (!a || e.target.closest('button')) return;
  const n = PN[(PN.indexOf(get('print')) + 1) % PN.length]; CFG.print = n; try { localStorage.setItem('eva.looks', JSON.stringify(CFG)); } catch (x) {}
  const pl = a.closest('.player'); PN.forEach(k => pl.classList.remove('lk-p-' + k)); if (n !== 'off') pl.classList.add('lk-p-' + n); toast(n === 'off' ? 'Original cover' : 'Print: ' + n); refreshPage();
});

/* ---------- Home ---------- */
const DEF = ['mascot', 'chips', 'viral', 'recent', 'trend', 'tail'];
const SHN = { mascot: 'Eva the mascot', chips: 'Quick tools', viral: 'Trending in Tamil, Hindi and Malayalam', recent: 'Recently played', trend: 'Popular this week', tail: 'More to explore' };
let SH; try { SH = JSON.parse(localStorage.getItem('eva.shelves') || '{}'); } catch (e) { SH = {}; }
SH.order = (SH.order || []).filter(k => DEF.includes(k)); DEF.forEach(k => { if (!SH.order.includes(k)) SH.order.push(k); }); SH.hide = SH.hide || [];
const saveSH = () => { try { localStorage.setItem('eva.shelves', JSON.stringify(SH)); } catch (e) {} };
function shelves(P) {
  if (on('mascot')) P.mascot = mascot();
  const ord = on('arrange') ? SH.order : DEF;
  return ord.filter(k => !(on('arrange') && SH.hide.includes(k))).map(k => P[k] || '').join('')
    + (on('arrange') ? `<div class="lk-arr"><button class="xchip" data-act="x" data-v="arrange">Arrange Home</button></div>` : '');
}
const LINES = ['Hi, I am Eva. What are we playing?', 'Headphones on. Let us go.', 'I pick up the beat from anything.', 'Ask me for a song you half remember.', 'Good music is better when it is loud, a little.'];
function mascot() {
  const h = new Date().getHours(), g = h < 5 ? 'Still up?' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Late night listening?';
  return `<button class="lk-mas" data-act="x" data-v="mascot" aria-label="Eva the mascot. Tap to play something"><svg viewBox="0 0 100 100" aria-hidden="true"><g class="lk-body"><ellipse cx="50" cy="92" rx="26" ry="4" fill="#0004"/><path d="M50 14C26 14 14 34 14 56c0 22 16 34 36 34s36-12 36-34C86 34 74 14 50 14z" fill="var(--acc-c,var(--acc))"/><path d="M14 56c0-26 16-38 36-38" fill="none" stroke="var(--ink)" stroke-width="5" stroke-linecap="round" opacity=".85"/><rect x="6" y="46" width="12" height="22" rx="6" fill="var(--ink)"/><rect x="82" y="46" width="12" height="22" rx="6" fill="var(--ink)"/><g class="lk-lids"><ellipse cx="38" cy="54" rx="6" ry="8" fill="#111"/><ellipse cx="62" cy="54" rx="6" ry="8" fill="#111"/><circle cx="40" cy="51" r="2" fill="#fff"/><circle cx="64" cy="51" r="2" fill="#fff"/></g><path d="M42 70q8 7 16 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/><g class="lk-note"><path d="M84 30v-16l10-3v16" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><circle cx="81" cy="31" r="4" fill="var(--ink)"/><circle cx="91" cy="28" r="4" fill="var(--ink)"/></g></g></svg><div><b>${g}</b><span>${LINES[h % LINES.length]}</span></div></button>`;
}
function mascotTap(el) {
  const b = $('.lk-mas'); if (b) { b.classList.remove('hop'); void b.offsetWidth; b.classList.add('hop'); }
  const x = X(); const id = (x.HISTORY && x.HISTORY[0]) || null;
  toast(LINES[Math.floor(Math.random() * LINES.length)]);
  if (!x.S.cur && id && x.TR[id]) { try { x.playTrack(id, x.HISTORY.slice(0, 20), 'Recently played'); } catch (e) {} }
}
function chips() {
  const x = X(), ic = n => evaX.ui.svg(n, 20, 2); let s = '';
  if (on('history')) s += `<button class="xchip" data-act="x" data-v="history">${ic('mix')}History</button>`;
  if (on('portrait')) s += `<button class="xchip" data-act="x" data-v="portrait">${ic('star')}Portrait</button>`;
  return s;
}
function rows() {
  const r = (i, t, s, v) => `<button class="set" data-act="x" data-v="${v}"><span class="tile t1">${evaX.ui.svg(i, 22, 2)}</span><span class="tx"><b>${t}</b><span>${s}</span></span></button>`;
  return (on('history') ? r('mix', 'History', 'Everything you played, by day', 'history') : '') + (on('portrait') ? r('star', 'Listening portrait', 'Top artists, your hours, ring gauges', 'portrait') : '') + r('palette', 'Style options', 'Classic or new style for each feature', 'looks');
}
function arrange() {
  const u = evaX.ui;
  const draw = () => SH.order.map((k, i) => `<div class="lk-ar" data-k="${k}"><b>${esc(SHN[k])}</b><button data-m="up" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button data-m="dn" aria-label="Move down" ${i < SH.order.length - 1 ? '' : 'disabled'}>↓</button><button data-m="eye" aria-pressed="${!SH.hide.includes(k)}" aria-label="${SH.hide.includes(k) ? 'Show' : 'Hide'}">${SH.hide.includes(k) ? '✕' : '✓'}</button></div>`).join('');
  const ov = u.show('', u.head('Arrange Home') + `<div class="xbody"><p class="xsub">Move shelves up or down. The tick shows or hides one.</p><div id="lka">${draw()}</div><button class="lk-btn" data-m="reset">Reset to default</button></div>`, () => { try { X().refreshAll(); } catch (e) {} });
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (!b) return; const m = b.dataset.m, k = (b.closest('[data-k]') || {}).dataset && b.closest('[data-k]').dataset.k, i = SH.order.indexOf(k);
    if (m === 'up' && i > 0) SH.order.splice(i - 1, 0, SH.order.splice(i, 1)[0]);
    if (m === 'dn' && i < SH.order.length - 1) SH.order.splice(i + 1, 0, SH.order.splice(i, 1)[0]);
    if (m === 'eye') { const j = SH.hide.indexOf(k); j < 0 ? SH.hide.push(k) : SH.hide.splice(j, 1); }
    if (m === 'reset') { SH.order = DEF.slice(); SH.hide = []; }
    saveSH(); $('#lka', ov).innerHTML = draw();
  });
}

/* ---------- Library ---------- */
function folderGrid(pls) {
  return `<div class="lk-fgrid">${pls.map(p => `<button class="lk-folder" data-go="playlist-${p.id}"><img class="pk" src="${esc(p.arts[0] || '')}" alt=""><img class="pk" src="${esc(p.arts[1] || p.arts[0] || '')}" alt=""><img class="pk" src="${esc(p.arts[2] || p.arts[0] || '')}" alt=""><div class="fr"><b>${esc(p.name)}</b><em>${p.n} tracks</em></div></button>`).join('')}</div>`;
}
function plActions(p) {
  if (!p) return '';
  let s = '';
  if (on('keep') && NATIVE) { const k = KEPT.includes(p.id); s += `<button class="lk-btn" data-act="x" data-v="keeppl:${p.id}" aria-pressed="${k}">${k ? 'Kept: new songs download' : 'Keep this playlist'}</button> `; }
  if (on('io')) s += `<button class="lk-btn" data-act="x" data-v="export:${p.id}">Export</button>`;
  return s ? `<div class="gut" style="padding-top:10px">${s}</div>` : '';
}
let KEPT; try { KEPT = JSON.parse(localStorage.getItem('eva.keptpl') || '[]'); } catch (e) { KEPT = []; }
function keepPl(id) {
  const i = KEPT.indexOf(id); i < 0 ? KEPT.push(id) : KEPT.splice(i, 1); try { localStorage.setItem('eva.keptpl', JSON.stringify(KEPT)); } catch (e) {}
  toast(i < 0 ? 'Kept. New songs in this playlist will download' : 'No longer kept'); if (i < 0) topUp(); try { X().refreshAll(); } catch (e) {}
}
function plById(id) { const x = X(); return (x.PLAYLISTS || []).find(p => p.id === id) || (x.LIB.playlists || []).find(p => p.id === id); }
function topUp() {
  if (!NATIVE || !on('keep') || !KEPT.length || !window.evaX || !evaX.dl) return;
  let f = ''; try { f = EvaNative.downloadFolder(); } catch (e) {} if (!f || f === 'null' || f === '{}') return;
  let n = 0;
  KEPT.forEach(pid => { const p = plById(pid); if (!p) return; (p.tracks || []).forEach(t => { const id = t.id || t; if (n >= 5 || !X().TR[id]) return; if (evaX.dlLabel(id) === 'Download' ) { n++; try { evaX.dl(id); } catch (e) {} } }); });
}
function keepFly(id) {
  if (!on('keep') || reduced()) return; const x = X(), t = x.TR[id]; if (!t) return;
  const src = $('.p-art img') || document.querySelector(`img[src]`); const url = x.art(x.ALB[t.al]); if (!url) return;
  const r = $('.p-art') ? $('.p-art').getBoundingClientRect() : { left: innerWidth / 2 - 60, top: innerHeight / 2 - 60, width: 120, height: 120 };
  const im = document.createElement('img'); im.className = 'lk-fly'; im.src = url; im.alt = '';
  Object.assign(im.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.appendChild(im);
  requestAnimationFrame(() => requestAnimationFrame(() => { const s = 56 / r.width; im.style.transform = `translate(${innerWidth / 2 - (r.left + r.width / 2)}px,${innerHeight - 40 - (r.top + r.height / 2)}px) scale(${s})`; im.style.opacity = '0'; }));
  setTimeout(() => { const rp = document.createElement('div'); rp.className = 'lk-rip'; document.body.appendChild(rp); setTimeout(() => rp.remove(), 1000); }, 850);
  setTimeout(() => im.remove(), 1500);
}
const csv = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
function exportPl(id) {
  const x = X(), p = plById(id); if (!p) return toast('Playlist not found');
  const u = evaX.ui, ts = (p.tracks || []).map(t => x.TR[t.id || t]).filter(Boolean);
  if (!ts.length) return toast('This playlist has no songs');
  const ov = u.show('', u.head('Export ' + esc(p.name)) + `<div class="xbody"><p class="xsub">${ts.length} songs. Choose a format, then pick where to send it.</p><button class="xbtn" style="width:100%;min-height:56px;margin-bottom:10px" data-f="m3u8">M3U8 playlist</button><button class="xbtn" style="width:100%;min-height:56px" data-f="csv">CSV spreadsheet</button></div>`);
  ov.addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return; const f = b.dataset.f, nm = (p.name || 'playlist').replace(/[^\w -]/g, '').trim() || 'playlist';
    const link = t => 'https://music.youtube.com/watch?v=' + encodeURIComponent(t.id);
    const body = f === 'm3u8' ? '#EXTM3U\n' + ts.map(t => `#EXTINF:${Math.round(t.dur || 0)},${x.ART[t.ar].name} - ${t.title}\n${link(t)}`).join('\n') + '\n'
      : 'Title,Artist,Album,Seconds,Link\n' + ts.map(t => [t.title, x.ART[t.ar].name, (x.ALB[t.al] || {}).title, Math.round(t.dur || 0), link(t)].map(csv).join(',')).join('\n') + '\n';
    if (NATIVE) { try { EvaNative.shareText(nm + (f === 'm3u8' ? '.m3u8' : '.csv'), f === 'm3u8' ? 'audio/x-mpegurl' : 'text/csv', body); } catch (err) { toast('Could not share the file'); } }
    else toast('Export needs the Android app');
  });
}
function openHistory() {
  const x = X(), u = evaX.ui, H = (x.LIB.history || []).slice().sort((a, b) => (b.played_at || '').localeCompare(a.played_at || ''));
  const day = iso => { const d = new Date(iso), n = new Date(), s = new Date(n.getFullYear(), n.getMonth(), n.getDate()); const diff = Math.round((s - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return diff <= 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }); };
  let last = '', h = '';
  H.forEach((r, i) => { const dy = day(r.played_at); if (dy !== last) { h += `<div class="lk-day">${esc(dy)}</div>`; last = dy; } const tm = new Date(r.played_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    h += `<button class="lk-row" data-i="${i}"><img src="${esc(r.thumbnail_url || '')}" alt=""><div><b>${esc(r.title)}</b><span>${esc(r.artist)}</span></div><time>${tm}</time></button>`; });
  const ov = u.show('', u.head('History') + `<div class="xbody">${h || '<p class="xsub">Songs you play will show up here, grouped by day.</p>'}</div>`);
  ov.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const r = H[+b.dataset.i]; if (x.TR[r.track_id]) { u.close(); x.playTrack(r.track_id, H.map(q => q.track_id).filter(q => x.TR[q]).slice(0, 30), 'History'); } else toast('That song is not loaded yet'); });
}

/* ---------- Portrait and cards ---------- */
function stats() {
  const x = X(), H = x.LIB.history || [], by = {}, hrs = new Array(24).fill(0); let mins = 0;
  H.forEach(r => { const t = x.TR[r.track_id]; const a = r.artist || (t && x.ART[t.ar].name) || ''; by[a] = by[a] || { n: 0, cover: r.thumbnail_url, name: a }; by[a].n++; mins += (r.duration_seconds || 180) / 60; const d = new Date(r.played_at); if (!isNaN(d)) hrs[d.getHours()]++; });
  const top = Object.values(by).sort((a, b) => b.n - a.n).slice(0, 8);
  return { top, hrs, plays: H.length, mins: Math.round(mins), artists: Object.keys(by).length };
}
function openPortrait() {
  const u = evaX.ui, s = stats();
  if (!s.plays) return u.show('', u.head('Listening portrait') + `<div class="xbody"><p class="xsub">Play a few songs and your portrait will fill in.</p></div>`);
  const tot = s.top.reduce((a, b) => a + b.n, 0) || 1, mx = Math.max(...s.hrs, 1);
  const ring = (n, l) => { const f = Math.round(100 * n / s.plays); return `<div style="text-align:center;font-size:11px;color:var(--ink-2)"><svg viewBox="0 0 40 40" width="64" height="64"><circle cx="20" cy="20" r="16" fill="none" stroke="var(--s2)" stroke-width="4"/><circle cx="20" cy="20" r="16" fill="none" stroke="var(--acc-c,var(--acc))" stroke-width="4" stroke-dasharray="${f} 100" pathLength="100" transform="rotate(-90 20 20)" stroke-linecap="round"/><text x="20" y="24" text-anchor="middle" font-size="10" fill="var(--ink)">${f}%</text></svg><div>${esc(l)}</div></div>`; };
  const W = 300, cx = 150, cy = 150, dial_ = s.hrs.map((n, i) => { const a = (i / 24) * Math.PI * 2 - Math.PI / 2, r1 = 50, r2 = 50 + 60 * n / mx; return `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}" stroke="var(--acc-c,var(--acc))" stroke-width="6" stroke-linecap="round" opacity="${n ? 1 : .2}"/>`; }).join('');
  const peak = s.hrs.indexOf(mx);
  const ov = u.show('', u.head('Listening portrait') + `<div class="xbody">
    <div class="lk-deck" id="lkd">${s.top.slice(0, 5).map((a, i) => `<div class="lk-dc" style="transform:translateY(${i * 6}px) scale(${1 - i * .04});z-index:${9 - i}"><img src="${esc(a.cover || '')}" alt=""><div>${esc(a.name)}<small>${a.n} plays</small></div></div>`).join('')}</div>
    <p class="xsub" style="text-align:center">Tap the top card to throw it aside</p>
    <div class="lk-stat"><div><b>${s.plays}</b>plays</div><div><b>${s.mins}</b>minutes</div><div><b>${s.artists}</b>artists</div></div>
    <div class="lk-stat" style="justify-content:space-evenly">${s.top.slice(0, 3).map(a => ring(a.n, a.name)).join('')}</div>
    <h3 style="text-align:center;margin:18px 0 0">Your day</h3><svg viewBox="0 0 300 300" width="100%" style="max-width:300px;display:block;margin:0 auto">${dial_}<text x="150" y="146" text-anchor="middle" font-size="13" fill="var(--ink-2)">Most at</text><text x="150" y="166" text-anchor="middle" font-size="18" font-weight="700" fill="var(--ink)">${peak % 12 || 12}${peak < 12 ? ' am' : ' pm'}</text></svg>
    ${on('metal') ? `<div class="lk-seg" style="margin-top:22px"><button data-card="black">Share black card</button><button data-card="silver">Share silver card</button></div>` : ''}</div>`);
  ov.addEventListener('click', e => {
    const c = e.target.closest('.lk-dc'); if (c && c === $('#lkd .lk-dc:not(.gone)', ov)) { c.classList.add('gone'); c.style.transform = 'translate(260px,-40px) rotate(24deg)'; c.style.opacity = '0'; const d = $('#lkd', ov); setTimeout(() => { c.classList.remove('gone'); c.style.zIndex = 0; c.style.transform = 'scale(.8)'; c.style.opacity = '1'; const all = [...d.children]; d.appendChild(c); all.slice(1).concat(c).forEach((k, i) => { k.style.zIndex = 9 - i; k.style.transform = `translateY(${i * 6}px) scale(${1 - i * .04})`; }); }, 450); return; }
    const b = e.target.closest('[data-card]'); if (b) portraitCard(b.dataset.card, s);
  });
}
function loadImg(u) { return new Promise(r => { if (!u) return r(null); const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = u; }); }
function metal(g, W, H, silver) {
  const b = g.createLinearGradient(0, 0, W, H);
  if (silver) { b.addColorStop(0, '#f4f4f6'); b.addColorStop(.35, '#b8b8c0'); b.addColorStop(.55, '#ececf0'); b.addColorStop(1, '#9b9ba4'); } else { b.addColorStop(0, '#222226'); b.addColorStop(.4, '#050505'); b.addColorStop(.7, '#1d1d20'); b.addColorStop(1, '#000'); }
  g.fillStyle = b; g.fillRect(0, 0, W, H);
  g.globalAlpha = silver ? .1 : .07; g.fillStyle = silver ? '#000' : '#fff'; for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1); g.globalAlpha = 1;
}
function finish(c, name, fallback) {
  let url; try { url = c.toDataURL('image/png'); } catch (e) { if (fallback) return fallback(); return toast('Could not draw the card'); }
  if (NATIVE) { try { EvaNative.shareImage(name, url.split(',')[1]); } catch (e) { toast('Could not share the card'); } } else toast('Sharing cards needs the Android app');
}
async function portraitCard(kind, s) {
  const silver = kind === 'silver', c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d'), ink = silver ? '#111' : '#f2f2f2', mute = silver ? '#444' : '#999';
  const draw = async (withImg) => {
    metal(g, 1080, 1920, silver); g.fillStyle = ink; g.textAlign = 'center';
    g.font = '700 54px Georgia,serif'; g.fillText('EVA MUSIC', 540, 200); g.font = '500 30px sans-serif'; g.fillStyle = mute; g.fillText('YOUR LISTENING', 540, 260);
    const a = s.top[0]; let im = withImg && a ? await loadImg(a.cover) : null;
    g.save(); g.beginPath(); g.roundRect(190, 360, 700, 700, 40); g.clip(); if (im) { g.filter = 'grayscale(1) contrast(1.1)'; g.drawImage(im, 190, 360, 700, 700); g.filter = 'none'; } else { g.fillStyle = silver ? '#8d8d95' : '#222'; g.fillRect(190, 360, 700, 700); } g.restore();
    g.fillStyle = ink; g.font = '700 84px Georgia,serif'; g.fillText((a ? a.name : '').slice(0, 20), 540, 1190); g.fillStyle = mute; g.font = '500 34px sans-serif'; g.fillText('Most played artist', 540, 1245);
    g.fillStyle = ink; g.font = '700 70px Georgia,serif'; [[s.plays, 'plays'], [s.mins, 'minutes'], [s.artists, 'artists']].forEach(([n, l], i) => { g.fillText(String(n), 220 + i * 320, 1420); g.fillStyle = mute; g.font = '500 30px sans-serif'; g.fillText(l, 220 + i * 320, 1465); g.fillStyle = ink; g.font = '700 70px Georgia,serif'; });
    g.font = '500 34px sans-serif'; g.fillStyle = mute; s.top.slice(1, 4).forEach((q, i) => g.fillText((i + 2) + '   ' + q.name.slice(0, 24), 540, 1600 + i * 58));
    g.fillStyle = mute; g.font = '500 28px sans-serif'; g.fillText(new Date().getFullYear() + '', 540, 1840);
  };
  await draw(true); finish(c, 'Eva-card.png', async () => { await draw(false); finish(c, 'Eva-card.png'); });
}
async function songCard(id) {
  const x = X(), t = x.TR[id]; if (!t) return; const al = x.ALB[t.al] || {}, ar = x.ART[t.ar].name, plays = x.PLAYS[id] || 0;
  const silver = !!(CFG.cardSilver); const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const g = c.getContext('2d'), ink = silver ? '#111' : '#f2f2f2', mute = silver ? '#444' : '#9a9a9a';
  const draw = async withImg => {
    metal(g, 1080, 1920, silver); const im = withImg ? await loadImg(x.art(al)) : null;
    g.save(); g.beginPath(); g.roundRect(140, 300, 800, 800, 44); g.clip(); if (im) g.drawImage(im, 140, 300, 800, 800); else { g.fillStyle = '#555'; g.fillRect(140, 300, 800, 800); } g.restore();
    g.textAlign = 'center'; g.fillStyle = ink; g.font = '700 76px Georgia,serif'; g.fillText(t.title.slice(0, 22), 540, 1230); g.fillStyle = mute; g.font = '500 40px sans-serif'; g.fillText(ar.slice(0, 30), 540, 1295);
    const m = Math.floor((t.dur || 0) / 60) + ':' + String(Math.round((t.dur || 0) % 60)).padStart(2, '0'); g.font = '500 34px sans-serif'; g.fillText(m + (al.title ? '   ·   ' + al.title.slice(0, 22) : ''), 540, 1370);
    g.fillStyle = ink; g.font = '700 64px Georgia,serif'; g.fillText(String(plays), 540, 1530); g.fillStyle = mute; g.font = '500 30px sans-serif'; g.fillText(plays === 1 ? 'play by you' : 'plays by you', 540, 1575);
    g.font = '700 40px Georgia,serif'; g.fillStyle = ink; g.fillText('EVA MUSIC', 540, 1790);
  };
  await draw(true); finish(c, 'Eva-song-card.png', async () => { await draw(false); finish(c, 'Eva-song-card.png'); });
}
function songRow(t) { return on('songcard') ? `<button class="menu-row" data-act="x" data-v="card:${t.id}">${X().ic('star')}Share as a card</button>` : ''; }

/* ---------- boot ---------- */
function boot() {
  if (!on('boot') || window.__lkBooted) return; window.__lkBooted = 1;
  const d = document.createElement('div'); d.className = 'lk-boot'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = '<i class="rg"></i><i class="rg"></i><i class="rg"></i><div class="mk">EVA</div>'; document.body.appendChild(d);
  const end = () => { d.classList.add('out'); setTimeout(() => d.remove(), 600); };
  setTimeout(end, reduced() ? 400 : 1900); d.addEventListener('click', end);
}

/* ---------- routes ---------- */
function route(v) {
  if (v === 'looks') { openPage(); return true; }
  if (v === 'looks-libs') { openLibs(); return true; }
  if (v === 'arrange') { arrange(); return true; }
  if (v === 'history') { openHistory(); return true; }
  if (v === 'portrait') { openPortrait(); return true; }
  if (v === 'mascot') { mascotTap(); return true; }
  if (v.indexOf('keeppl:') === 0) { keepPl(v.slice(7)); return true; }
  if (v.indexOf('export:') === 0) { exportPl(v.slice(7)); return true; }
  if (v.indexOf('card:') === 0) { songCard(v.slice(5)); return true; }
  return false;
}

window.evaL = { get, on, set, row, route, page: openPage, dial, afterPlayer, lyTick, shelves, chips, rows, folders: () => get('folders') === 'aether', folderGrid, plActions, keepFly, songRow, seen, srcOff, applyMix, topUp, REG };
apply();
setTimeout(boot, 0);
setTimeout(topUp, 9000);
})();
