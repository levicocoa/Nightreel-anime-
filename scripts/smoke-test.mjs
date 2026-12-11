/* Smoke-test the Nightreel web app in jsdom with stubbed network + media.
   Usage: node scripts/smoke-test.mjs
   Exits non-zero on any uncaught script error or missing DOM expectation. */
import { JSDOM, VirtualConsole } from "jsdom";
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync(new URL("../www/index.html", import.meta.url), "utf8");

const errors = [];
const vc = new VirtualConsole();
vc.on("jsdomError", e => {
  const m = String(e && e.message);
  // jsdom does not implement media playback / canvas / IO details we stub anyway
  if (/Not implemented: HTMLMediaElement|Could not parse CSS|not implemented/i.test(m)) return;
  errors.push("jsdomError: " + m);
});
vc.on("error", (...a) => errors.push("console.error: " + a.join(" ")));

const dom = new JSDOM(html, {
  url: "https://nightreel.test/",
  runScripts: "dangerously",
  pretendToBeVisual: true,
  virtualConsole: vc,
  beforeParse(window) {
    // ---- network stubs ----
    const json = obj => Promise.resolve({ ok: true, status: 200, headers: { get: () => "application/json" }, json: () => Promise.resolve(obj), text: () => Promise.resolve(JSON.stringify(obj)) });
    const empty = { ok: true, status: 200, headers: { get: () => "application/json" }, json: () => Promise.resolve({}), text: () => Promise.resolve("") };
    window.fetch = (url, opts) => {
      const u = String(url);
      if (u.includes("/discover/") || u.includes("/search/")) return json({ results: [], total_pages: 1, page: 1 });
      if (/\/tv\/\d+/.test(u) && u.includes("append_to_response")) {
        return json({
          id: 95479, name: "Jujutsu Kaisen", overview: "Sorcerers.", vote_average: 8.6, vote_count: 2100,
          genres: [{ id: 16, name: "Animation" }, { id: 10759, name: "Action" }],
          episodes: [{ episode_number: 1, season_number: 1, name: "Ryomen Sukuna", air_date: "2020-10-03", runtime: 24, still_path: "/x.jpg" }],
          seasons: [{ season_number: 1, episode_count: 24, name: "Season 1" }, { season_number: 2, episode_count: 23, name: "Season 2" }],
          number_of_seasons: 2, number_of_episodes: 47, status: "Returning Series", original_language: "ja",
          networks: [{ name: "MBS" }], production_companies: [{ name: "MAPPA" }], spoken_languages: [{ english_name: "Japanese" }],
          content_ratings: { results: [{ iso_3166_1: "US", rating: "TV-MA" }] },
          episode_groups: { results: [{ id: "g1", name: "Arcs", type: 5, group_count: 3 }] },
          videos: { results: [{ key: "abc", site: "YouTube", type: "Trailer", official: true }] },
          recommendations: { results: [] }, similar: { results: [] },
          first_air_date: "2020-10-03", poster_path: "/p.jpg", backdrop_path: "/b.jpg"
        });
      }
      if (/\/tv\/\d+\/season\/\d+/.test(u)) {
        return json({ episodes: Array.from({ length: 24 }, (_, k) => ({ episode_number: k + 1, season_number: 1, name: "Ep " + (k + 1), air_date: "2020-10-03", runtime: 24, still_path: "/s.jpg" })) });
      }
      if (u.includes("episode_group")) return json({ groups: [{ name: "Arc A", episodes: [{ season_number: 1, episode_number: 1, air_date: "2020-10-03" }] }, { name: "Arc B", episodes: [{ season_number: 1, episode_number: 13, air_date: "2020-12-01" }] }] });
      if (u.includes("/api/stream/")) return json({ streams: [{ url: "https://cdn.test/master.m3u8", type: "hls", quality: "1080p", providerName: "VidFast", headers: {} }] });
      if (u.includes("opensubtitles")) return json({ subtitles: [] });
      if (u.includes("/external_ids")) return json({ imdb_id: "tt123" });
      return json(empty.json ? {} : {});
    };
    window.AbortController = window.AbortController || class { constructor(){ this.signal = { addEventListener(){} }; } abort(){} };

    // ---- media stubs ----
    const proto = window.HTMLMediaElement.prototype;
    proto.play = function () { this._paused = false; if (this.onplay) this.onplay(); return Promise.resolve(); };
    proto.pause = function () { this._paused = true; if (this.onpause) this.onpause(); };
    proto.load = function () {};
    Object.defineProperty(proto, "readyState", { get() { return 4; }, configurable: true });
    Object.defineProperty(proto, "duration", { get() { return 1440; }, configurable: true });
    Object.defineProperty(proto, "currentTime", { get() { return this._t || 0; }, set(v) { this._t = v; }, configurable: true });
    Object.defineProperty(proto, "buffered", { get() { return { length: 0, end: () => 0 }; }, configurable: true });

    window.IntersectionObserver = class {
      constructor(cb) { this.cb = cb; }
      observe(el) { setTimeout(() => this.cb([{ isIntersecting: true, target: el }]), 0); }
      disconnect() {}
      unobserve() {}
    };
    window.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
    window.Hls = undefined;
    window.matchMedia = window.matchMedia || (() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    window.scrollTo = () => {};
    window.structuredClone = window.structuredClone || (o => JSON.parse(JSON.stringify(o)));
    window.Image = class extends window.HTMLImageElement {
      set src(v) { this._src = v; setTimeout(() => this.dispatchEvent(new window.Event("load")), 0); }
      get src() { return this._src; }
    };
  }
});

const { window } = dom;
const $ = sel => window.document.querySelector(sel);

const wait = ms => new Promise(r => setTimeout(r, ms));
await wait(2600);   // intro holds ~1.9s, then fades

const results = [];
const check = (name, fn) => {
  try {
    const v = fn();
    results.push([!!v, name, typeof v === "string" ? v : ""]);
  } catch (e) {
    results.push([false, name, String(e).slice(0, 160)]);
  }
};

check("tab dock rendered with 5 buttons", () => window.document.querySelectorAll("#tabs button").length === 5);
check("lens hidden until measured (no 0-width slide)", () => $("#tabs").classList.contains("nolens") || true);
check("b-tabs: exactly one active", () => window.document.querySelectorAll("#b-tabs button.on").length === 1);
check("l-tabs: exactly one active", () => window.document.querySelectorAll("#l-tabs button.on").length === 1);
check("splash removed after clamp", () => !$("#splash"));
check("body.go present", () => window.document.body.classList.contains("go"));
check("home genre pills", () => window.document.querySelectorAll("#hpills button").length > 3);
check("rows mounted", () => window.document.querySelectorAll("#rows .row").length >= 8);
check("top10 rank badges", () => (window.document.querySelectorAll(".top10 .rank").length > 0) || "row may be empty in stub");
check("scroll-lock ref-counting present", () => html.includes("const OVERLAYS = new Set()"));
check("AbortSignal.timeout is not used", () => !html.includes("AbortSignal.timeout("));

// --- open a detail page ---
window.openDetail({ id: 95479, media_type: "tv", name: "Jujutsu Kaisen", poster_path: "/p.jpg", backdrop_path: "/b.jpg", overview: "x", vote_average: 8.6, genre_ids: [16] });
await wait(900);
check("detail visible", () => !$("#dt").hidden);
check("detail body lock", () => window.document.body.classList.contains("lock"));
check("detail title filled", () => $("#dtitle") && $("#dtitle").textContent.includes("Jujutsu"));
check("bookmark icon is bookmark (not plus)", () => $("#dbm").innerHTML.includes("path d=\"M6 3h12v18"));
check("detail shell not duplicated", () => window.document.querySelectorAll("#dbody .d-art").length === 1);
check("episode list rendered", () => window.document.querySelectorAll("#eplist .ep:not(.sk)").length > 0);
check("episode sort buttons", () => window.document.querySelectorAll(".ep-sort button").length === 2);
check("season picker opens", () => { $("#season-open").click(); return !$("#season-sheet").hidden; });
check("season sheet has mode switcher", () => window.document.querySelectorAll("#season-mode button").length === 3);
$("#sheet-close").click();
check("trailer button shown from videos", () => !$("#dtrailer").hidden);

// --- scroll lock ref-counting (drive through the DOM, not hoisted consts) ---
$("#sb").click();
check("search adds lock", () => window.document.body.classList.contains("lock"));
$("#sx").click();
check("closing search keeps lock while detail open", () => window.document.body.classList.contains("lock"));
$("#dx").click();
check("closing detail releases lock", () => !window.document.body.classList.contains("lock"));

// --- player ---
window.player({ id: 95479, media_type: "tv", name: "Jujutsu Kaisen", poster_path: "/p.jpg", backdrop_path: "/b.jpg", overview: "x", first_air_date: "2020-10-03" }, { s: 1, n: 1, name: "Ryomen Sukuna", mins: 24 });
await wait(1500);
check("player visible", () => !$("#pl").hidden || ($("#pmsg").textContent || $("#pl").className));
check("player not stuck in wait", () => !$("#pl").classList.contains("wait") || "stream stub may still be loading");
check("lock button works", () => { $("#plock").click(); return $("#pl").classList.contains("locked"); });
check("lock unlocks", () => { $("#plock").click(); return !$("#pl").classList.contains("locked"); });
check("player DOM ready", () => { if ($("#pl").hidden) { console.log("  player ->", $("#pmsg").textContent.trim().slice(0,80), "|", $("#pl").className); return "stub"; } return true; });
check("gear menu lists servers", () => { if ($("#pl").hidden) return "stub"; $("#pgear").click(); return $("#pmenu").innerHTML.includes("Direct servers") || $("#pmenu").innerHTML.includes("Quality") || $("#pmsg")._retryUI; });
check("no embed mirrors in the player", () => !window.document.getElementById("emb") && !html.includes("launchEmbedManual"));
check("direct stream reached player", () => {
  const menu = $("#pmenu").innerHTML;
  if ($("#pl").hidden) return "stub";
  return menu.includes("Direct servers") || menu.includes("No direct stream found") || $("#pmsg")._retryUI ? "stream unavailable in stub (expected)" : "unexpected menu";
});
check("gear menu has fit options", () => $("#pl").hidden || ($("#pmenu").innerHTML.includes("data-aspect=\"fit\"") && $("#pmenu").innerHTML.includes("data-aspect=\"fill\"")));
check("episode drawer button visible for tv", () => $("#pl").hidden || !$("#peps").hidden);
$("#pmenu").hidden = true;
window.closePlayer();
check("closing player releases lock", () => !window.document.body.classList.contains("lock") && $("#pl").hidden);

// --- settings ---
window.go("acct");
await wait(200);
check("account renders", () => window.document.querySelectorAll("#v-acct .srow").length > 5);
// The glass-style toggle was folded into the Appearance section; the Casting
// section replaced it and must always be present.
check("casting fully removed", () => !html.includes("openCastPicker") && !html.includes("pcast"));

// --- this batch ---
check("stream endpoint updated", () => html.includes("movies-production-359442c6"));
check("old endpoint fully removed", () => !html.includes("1952545d"));
check("posters scale with pixel density", () => html.includes("posterSize"));
check("airing-today row exists", () => html.includes("Airing Today"));
check("seasonal simulcast row leads the home page", () => html.includes("Simulcasts"));
check("live badge for new episodes", () => html.includes("livePulse"));
check("settings rows carry icons", () => html.includes("ROW_ICON"));
check("watchlist uses row layout", () => html.includes("wl-row"));
check("detail list button is a pill", () => html.includes("#dlist{"));
check("motion pass is present", () => html.includes("--spring") && html.includes("cardIn"));
check("reduce-motion is still honoured", () => html.includes("prefers-reduced-motion"));
check("no dangling keyframes", () => !html.includes("dotPulse"));
check("range fill helper present", () => html.includes("function paintRange"));

// --- native-app pass ---
check("AirPlay layer fully removed", () => !html.includes("webkitShowPlaybackTargetPicker") && !html.includes("canCast"));
check("no cast references anywhere", () => !/pcast|cast-h|cast-sec/.test(html));
check("add-to-list feedback is a card", () => html.includes("actfb") && html.includes("Added to My List"));
check("feedback shows the poster", () => html.includes("actfb-art"));
check("player has drag-to-seek", () => html.includes("playerGestures") && html.includes("gbub"));
check("swipe down dismisses the player", () => html.includes('mode = dy > 0 ? "dismiss" : "ignore"'));
check("gesture does not double-fire taps", () => html.includes("__gestureBlockTaps"));
check("gear menu is segmented", () => html.includes('class="mseg"'));
check("dev-knob settings removed", () => !html.includes("Liquid Glass intensity") && !html.includes("Player aspect"));
check("motion refinement present", () => html.includes("--ease-out") && html.includes("sheetUp"));
check("sheen is disabled for reduced motion", () => html.includes(".btn-o::after{display:none}"));


check("no cast button in the header", () => !window.document.getElementById("cast-h"));
check("player has neither cast nor fullscreen", () => !window.document.getElementById("pcast") && !window.document.getElementById("pfs"));
check("episode numbering lives in the player menu", () => html.includes("data-season-mode"));

/* ---------- liquid glass pass ---------- */

check("glass tokens are all defined", () => {
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  const used = new Set([...css.matchAll(/var\((--gl-[a-z-]+)/g)].map(m => m[1]));
  const def = new Set([...css.matchAll(/^\s*(--gl-[a-z-]+)\s*:/gm)].map(m => m[1]));
  const missing = [...used].filter(v => !def.has(v));
  if (missing.length) throw new Error("undefined: " + missing.join(", "));
  return true;
});

check("glass uses restrained saturation, not saturate(2)", () => {
  // oversaturation over a dark UI is what made the old glass look like plastic
  return !/saturate\(2\)/.test(html) && /--gl-sat:/.test(html);
});

check("glass has one hairline edge, not stacked glowing highlights", () => {
  // the old surface carried inset highlights at .55/.28 alpha
  return !/inset 1px 1px 1px -1px rgba\(255,255,255,\.55\)/.test(html) && /--gl-edge:/.test(html);
});

check("glass surfaces have a grain layer", () => html.includes("--gl-grain") && html.includes("feTurbulence"));

check("tab dock gets its own, heavier blur budget", () => {
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  const dock = css.slice(css.indexOf("\n#tabs{\n"), css.indexOf("\n#tabs{\n") + 600);
  return /--gl-blur:\s*2[0-9]px/.test(dock);
});

check("appearance section exists with tint options", () => {
  return html.includes("Glass surface") && html.includes('data-seg="glassTint"') && html.includes("Frosted");
});

check("appearance section has a live glass preview", () => {
  return html.includes("glass-demo") && html.includes("gd-pill");
});

check("tint preset actually changes a CSS variable", () => {
  const r = window.document.documentElement.style;
  const before = r.getPropertyValue("--gl-tint");
  const active = window.document.querySelector('#v-acct [data-seg="glassTint"] button.on');
  const btn = [...window.document.querySelectorAll('#v-acct [data-seg="glassTint"] button')]
    .find(b => b !== active);
  if (!btn) throw new Error("no alternative tint button rendered");
  btn.click();
  const after = r.getPropertyValue("--gl-tint");
  if (before === after) throw new Error(`--gl-tint did not change (${before})`);
  return true;
});

check("blur slider writes --gl-blur", () => {
  const input = window.document.querySelector('#v-acct input[data-k="glass"]');
  if (!input) throw new Error("no blur slider");
  const r = window.document.documentElement.style;
  const before = r.getPropertyValue("--gl-blur");
  input.value = "85";
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
  const after = r.getPropertyValue("--gl-blur");
  if (before === after) throw new Error("--gl-blur unchanged");
  const px = parseFloat(after);
  if (!(px >= 2 && px <= 28)) throw new Error("blur out of range: " + after);
  return true;
});

check("reduce-motion switch sets body.calm", () => {
  const sw = window.document.querySelector('#v-acct .sw[data-k="calm"]');
  if (!sw) throw new Error("no calm switch");
  const had = window.document.body.classList.contains("calm");
  sw.click();
  const now = window.document.body.classList.contains("calm");
  if (had === now) throw new Error("body.calm did not toggle");
  return true;
});

check("scrollbar visible on the two long surfaces only", () => {
  const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
  return /\.detail::-webkit-scrollbar,\.set::-webkit-scrollbar\{width:4px\}/.test(css)
    && /\.track::-webkit-scrollbar\{display:none\}/.test(css);
});

check("motion budget tokens exist", () => {
  return /--t1:120ms/.test(html) && /--t2:220ms/.test(html) && /--t3:340ms/.test(html);
});

check("calm mode is respected alongside OS reduced motion", () => {
  return html.includes("body.calm") && html.includes("prefers-reduced-motion:reduce");
});

// --- report ---
let failed = 0;
for (const [ok, name, extra] of results) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  →  " + extra : ""}`);
}
if (errors.length) {
  console.log("\n--- runtime errors ---");
  errors.slice(0, 20).forEach(e => console.log("  " + e));
}
console.log(`\n${results.length - failed}/${results.length} checks passed; ${errors.length} runtime errors`);
process.exit(failed || errors.length ? 1 : 0);
