import fs from "node:fs";
import { JSDOM } from "jsdom";

const html = fs.readFileSync("www/test.html", "utf8");
const css = /<style>([\s\S]*?)<\/style>/.exec(html)[1];
const show = (n, t) => ({ id: n, name: t, poster_path: `/p${n}.jpg`, backdrop_path: `/b${n}.jpg`,
  first_air_date: "2025-0" + ((n % 8) + 1) + "-01", vote_average: 7 + (n % 20) / 10,
  genre_ids: n % 5 === 0 ? [18] : [16, 1], overview: "Anime about things." });
const tv = k => ({ results: Array.from({ length: 20 }, (_, i) => show(i + k * 100 + 1, "Show " + (i + 1))) });
const movie = () => ({ results: Array.from({ length: 20 }, (_, i) => ({
  id: 900 + i, title: "Film " + (i + 1), poster_path: `/f${i}.jpg`, backdrop_path: `/fb${i}.jpg`,
  release_date: "2024-05-01", vote_average: 8.1, genre_ids: [16], overview: "A film." })) });
const season = { episodes: Array.from({ length: 12 }, (_, i) => ({
  episode_number: i + 1, name: "Ep " + (i + 1), air_date: "2025-01-0" + ((i % 9) + 1),
  runtime: 24, still_path: `/s${i}.jpg`, overview: "Something happens in this episode." })) };

const dom = new JSDOM(html, { runScripts: "dangerously", url: "http://localhost/test.html",
  pretendToBeVisual: true, beforeParse(w) {
    w.fetch = async (u) => {
      u = String(u); let body = tv(1);
      if (u.includes("trending")) body = tv(2);
      else if (u.includes("/discover/movie")) body = movie();
      else if (u.includes("vote_average")) body = tv(3);
      else if (u.includes("/season/")) body = season;
      else if (u.includes("/search/")) body = { results: [{ media_type: "tv", ...show(77, "Found Show") }] };
      return { ok: true, json: async () => body };
    };
    w.scrollTo = () => {};
  } });
const w = dom.window, d = w.document;
const $$ = s => [...d.querySelectorAll(s)], $1 = s => d.querySelector(s);
const click = el => el.dispatchEvent(new w.MouseEvent("click", { bubbles: true }));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errs = []; w.addEventListener("error", e => errs.push(e.message));

let pass = 0, fail = 0;
const t = (n, c, x = "") => { if (c) { pass++; console.log("  ok   " + n); } else { fail++; console.log("  FAIL " + n + (x ? " -> " + x : "")); } };
const shelves = () => $$("#rows .shelf");

await sleep(400);
console.log("\nBOOT");
t("hero painted", /Show \d/.test($1("#hcin h1")?.textContent || ""), $1("#hcin h1")?.textContent);
t("hero backdrop is w1280", ($1("#hart img")?.src || "").includes("/w1280/"));
t("hero dots (4 slides)", $$("#hdots button").length === 4);
t("five rows", shelves().length === 5, shelves().length);
t("season tagged NEW", /NEW/.test(shelves()[1].querySelector("em")?.textContent || ""));
t("genre pills", $$("#hpills button").length === 7);
t("continue-watching is landscape", $$("#rows .card.wide").length === 5);
t("continue cards show a play affordance", $$("#rows .card.wide .play").length === 5);
t("progress fill has width", $$("#rows .card.wide .prog i").every(i => /width:\s*\d+%/.test(i.getAttribute("style") || "")));
t("posters request a real size", $$(".card img").every(i => /\/(w342|w500)\//.test(i.src)));
t("no duplicate titles: continue vs top", (() => {
  const cw = $$("#rows .card.wide b").map(x => x.textContent);
  const rated = [...d.querySelectorAll("#rows .shelf")].find(s => /Top Rated/.test(s.textContent));
  const tb = [...rated.querySelectorAll(".card b")].map(x => x.textContent);
  return cw.every(x => !tb.includes(x));
})());

console.log("\nNAV");
click($1('#tabbar button[data-v="browse"]'));
await sleep(300);
t("browse replaces home", !$1("#v-browse").hidden && $1("#v-home").hidden);
t("browse grid filled", $$("#bgrid .card").length === 20, $$("#bgrid .card").length);
t("browse count", /titles/.test($1("#bcount").textContent), $1("#bcount").textContent);
click($$("#bpills button")[2]); await sleep(250);
t("genre filter sticks", $1("#bpills button.on")?.textContent === "Fantasy");
click($1('#tabbar button[data-v="list"]')); await sleep(200);
t("watchlist shows saved titles", $$("#lgrid .card").length === 2, $$("#lgrid .card").length);
click($$("#lseg button")[1]);
t("continue segment shows in-progress", $$("#lgrid .card").length === 5, $$("#lgrid .card").length);
click($$("#lseg button")[0]);

console.log("\nDETAIL");
click(shelves()[1].querySelector(".card[data-open]"));   // This Season -> a series, not a film
await sleep(350);
t("detail open", !$1("#dt").hidden);
t("detail backdrop w1280", ($1(".d-art img")?.src || "").includes("/w1280/"));
t("episodes from the season endpoint", $$("#eps .ep").length === 12, $$("#eps .ep").length);
t("episode number rendered in the thumb", $$("#eps .n")[0]?.textContent === "1");
t("episode still loaded", $$("#eps .thumb img").length === 12, $$("#eps .thumb img").length);
t("current episode highlighted", $$("#eps .ep")[1]?.classList.contains("now"));
t("season pill reports count", /episodes/.test($1("#epmeta")?.textContent || ""), $1("#epmeta")?.textContent);
t("body locked", d.body.classList.contains("lock"));

console.log("\nSAVE");
click($1("#dbody [data-save]")); await sleep(60);
t("toast visible", $1("#toast").classList.contains("on"));
t("toast wording", /My List/.test($1("#toastt").textContent), $1("#toastt").textContent);
t("toast has poster art", !$1("#toastart").hidden && /w185/.test($1("#toastart").src));
t("toast names the series", ($1("#toasts").textContent || "").length > 2, $1("#toasts").textContent);
t("detail button label follows", /My List/.test($1("#dbody [data-save]").textContent));

console.log("\nPLAYER");
click($1("#dbody [data-play]")); await sleep(200);
t("player open", !$1("#pl").hidden);
t("frame is w1280", ($1("#pl img.frame")?.src || "").includes("/w1280/"));
t("next-up present", !!$1(".nextup"));
click($1("#pl img.frame")); t("tap hides chrome", $1("#pskin").classList.contains("hide"));
click($1("#pl img.frame")); t("tap restores chrome", !$1("#pskin").classList.contains("hide"));
click($1("[data-pclose]")); await sleep(100);
t("player closes and clears", $1("#pl").hidden && $1("#pl").innerHTML === "");
click($1("#dx")); await sleep(80);
t("detail closes", $1("#dt").hidden);
t("scroll unlocked", !d.body.classList.contains("lock"));

console.log("\nSEARCH");
click($1("#sbtn")); await sleep(150);
t("search opens", !$1("#sc").hidden);
$1("#q").value = "show";
$1("#q").dispatchEvent(new w.Event("input", { bubbles: true }));
await sleep(500);
t("results return", $$("#sr .sitem").length >= 1);
click($$("#sr .sitem")[0]); await sleep(300);
t("result opens detail and closes search", $1("#sc").hidden && !$1("#dt").hidden);
click($1("#dx"));

console.log("\nSYSTEM");
t("no undefined CSS custom properties", (() => {
  const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]));
  const def = new Set([...css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map(m => m[1]));
  const miss = [...used].filter(v => !def.has(v) && v !== "--k");
  if (miss.length) console.log("      missing:", miss);
  return miss.length === 0;
})());
t("every animation has keyframes", (() => {
  const names = new Set([...css.matchAll(/animation:\s*([a-zA-Z][\w-]*)/g)].map(m => m[1]));
  const kf = new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]));
  const miss = [...names].filter(n => !["none", "both"].includes(n) && !kf.has(n));
  if (miss.length) console.log("      orphan:", miss);
  return miss.length === 0;
})());
t("accents separated by job", (() => {
  const o = (css.match(/--o\b/g) || []).length, g = (css.match(/--gold\b/g) || []).length, b = (css.match(/--blue\b/g) || []).length;
  return o > g && g > 0 && b > 0;
})());
t("no external scripts", !/<script[^>]+src=/.test(html));
t("reduced motion honoured", /prefers-reduced-motion/.test(css));
t("no runtime errors", errs.length === 0, errs.join(" | "));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
