import fs from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
const html = fs.readFileSync("www/index.html", "utf8");
const vc = new VirtualConsole();
vc.on("jsdomError", e => console.log("JSDOM ERROR:", e.message, "\n", String(e.detail || "").slice(0,400)));
vc.on("error", (...a) => console.log("PAGE ERROR:", ...a.map(x => String(x).slice(0,300))));
const dom = new JSDOM(html, { url:"https://nightreel.test/", runScripts:"dangerously", pretendToBeVisual:true, virtualConsole: vc,
  beforeParse(window) {
    const json = obj => Promise.resolve({ ok:true, status:200, headers:{get:()=> "application/json"}, json:()=>Promise.resolve(obj), text:()=>Promise.resolve("{}") });
    window.fetch = () => json({ results:[], total_pages:1, page:1, episodes:[] });
    const p = window.HTMLMediaElement.prototype;
    p.play=function(){return Promise.resolve();}; p.pause=function(){}; p.load=function(){};
    window.IntersectionObserver = class { constructor(cb){this.cb=cb;} observe(el){setTimeout(()=>this.cb([{isIntersecting:true,target:el}]),0);} disconnect(){} unobserve(){} };
    window.ResizeObserver = class { observe(){} disconnect(){} unobserve(){} };
    window.matchMedia = () => ({ matches:false, addEventListener(){}, removeEventListener(){} });
    window.scrollTo=()=>{}; window.Hls=undefined;
  } });
await new Promise(r => setTimeout(r, 2900));
const d = dom.window.document;
console.log("children of v-acct:", d.getElementById("v-acct").children.length);
console.log("is curView acct?", d.body.dataset.v);
