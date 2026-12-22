/* Regression test for TMDB multi-season / story-arc resolution.
   Usage: node scripts/season-groups-test.mjs   (needs jsdom installed) */
import { JSDOM, VirtualConsole } from "jsdom";
import fs from "node:fs";

const html = fs.readFileSync(new URL("../www/index.html", import.meta.url), "utf8");
const vc = new VirtualConsole();
vc.on("jsdomError", () => {});

let routes = {};
const J = o => Promise.resolve({ ok: true, status: 200, headers: { get: () => "application/json" }, json: () => Promise.resolve(o), text: () => Promise.resolve("{}") });

const dom = new JSDOM(html, {
  url: "https://t.test/", runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc,
  beforeParse(w) {
    w.fetch = u => {
      const clean = String(u).replace("https://api.themoviedb.org/3", "");
      for (const [re, fn] of Object.entries(routes)) if (new RegExp(re).test(clean)) return J(fn(clean));
      return J({ results: [], total_pages: 1 });
    };
    const p = w.HTMLMediaElement.prototype; p.play = () => Promise.resolve(); p.pause = () => {}; p.load = () => {};
    Object.defineProperty(p, "readyState", { get: () => 0, configurable: true });
    w.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} unobserve() {} };
    w.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} };
    w.scrollTo = () => {};
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  }
});
const w = dom.window;
await new Promise(r => setTimeout(r, 400));

routes["episode_group"] = () => ({ groups: [
  { name: "Arc One", episodes: [{ season_number: 1, episode_number: 1, air_date: "2020-10-03" }, { season_number: 1, episode_number: 2, air_date: "2020-10-10" }] },
  { name: "Arc Two", episodes: [{ season_number: 1, episode_number: 3, air_date: "2021-01-15" }] }
]});
routes["/season/1"] = () => ({ episodes: Array.from({ length: 36 }, (_, k) => {
  const d = new Date(Date.UTC(2020, 0, 1));
  d.setUTCDate(d.getUTCDate() + k * 7 + (k >= 18 ? 120 : 0));
  return { episode_number: k + 1, season_number: 1, air_date: d.toISOString().slice(0, 10), name: "Ep " + (k + 1) };
}) });

const A = { id: 95479, seasons: [{ season_number: 1, episode_count: 24, name: "Season 1" }], episode_groups: { results: [{ id: "g1", name: "Arcs", type: 5, group_count: 3 }] } };
const B = { id: 2, seasons: [{ season_number: 1, episode_count: 24 }, { season_number: 2, episode_count: 23 }, { season_number: 3, episode_count: 12 }, { season_number: 4, episode_count: 10 }], episode_groups: { results: [{ id: "g1", name: "Arcs", type: 5, group_count: 3 }] } };
const C = { id: 4, seasons: [{ season_number: 1, episode_count: 36, name: "Part 1" }], episode_groups: { results: [] } };

const run = async (mode, d) => {
  w.eval(`S.seasonMode = ${JSON.stringify(mode)}; GROUP_CACHE.clear();`);
  const g = await w.resolveSeasonGroups({ id: d.id }, d);
  return g.map(x => `${x.title}(${x.eps.length})`).join(", ");
};

const cases = [
  ["Jujutsu Kaisen-style single season → story arcs", await run("auto", A), "Arc One(2), Arc Two(1)"],
  ["forced arcs mode", await run("arcs", A), "Arc One(2), Arc Two(1)"],
  ["forced TMDB mode keeps canonical season", await run("tmdb", A), "Season 1(24)"],
  ["already-correct multi-season show keeps TMDB seasons", await run("auto", B), "Season 1(24), Season 2(23), Season 3(12), Season 4(10)"],
  ["36-episode monolith splits on 120-day hiatus", await run("auto", C), "Season 1 · Part 1(18), Season 1 · Part 2(18)"],
];

let failed = 0;
for (const [label, got, want] of cases) {
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `\n      got:  ${got}\n      want: ${want}`}`);
}
process.exit(failed ? 1 : 0);
