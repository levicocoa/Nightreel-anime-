import fs from "node:fs";
import { JSDOM } from "jsdom";
const html = fs.readFileSync("www/index.html", "utf8");
const dom = new JSDOM(html, { runScripts: "dangerously", url: "http://localhost/", pretendToBeVisual: true,
  beforeParse(w) {
    w.fetch = async () => ({ ok: true, json: async () => ({ results: [], page: 1, total_pages: 1, episodes: [] }) });
    w.scrollTo = () => {};
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    w.ResizeObserver = class { observe(){} disconnect(){} unobserve(){} };
    w.IntersectionObserver = class { observe(){} disconnect(){} unobserve(){} };
  } });
const w = dom.window, d = w.document;
await new Promise(r => setTimeout(r, 600));
const acct = d.getElementById("v-acct");
console.log("v-acct children:", acct.children.length);
console.log("rows:", d.querySelectorAll("#v-acct .srow").length);
console.log("h4:", [...d.querySelectorAll("#v-acct h4")].map(h=>h.textContent.trim()));
console.log("--- all inputs in page ---");
console.log([...d.querySelectorAll("#v-acct input")].map(i=>i.type+":"+(i.dataset.k||i.getAttribute("data-k")||"?")).join(", ") || "(none)");
console.log("--- first 600 chars of v-acct ---");
console.log(acct.innerHTML.slice(0,600));
