// Packs the built site (dist/) into ONE self-contained HTML file that opens
// by double-click — no server, no install. Every page, image, style and script
// is inside it. Use it to review the design or send it to someone.
//
//   node build.mjs && node preview.mjs   →   Digifine-Website-Preview.html
//
// Forms run in demo mode in the preview: nothing is sent anywhere.
import fs from "node:fs";
import path from "node:path";

const DIST = path.resolve("dist");
const OUT = path.resolve("Digifine-Website-Preview.html");
const read = (p) => fs.readFileSync(path.join(DIST, p), "utf8");

const css = read("assets/css/site.css");
const js = read("assets/js/site.js");

// Pages, in the order they appear in the page picker
const walk = (d) => fs.readdirSync(path.join(DIST, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".html") ? [path.join(d, e.name)] : []));
const files = walk("");
const ORDER = ["index.html", "programs/index.html", "programs/", "placements.html", "about.html", "campuses/", "contact.html", "resources/", "thank-you.html", "privacy.html", "terms.html", "404.html"];
const rank = (f) => { const i = ORDER.findIndex((o) => f === o || (o.endsWith("/") && f.startsWith(o))); return i < 0 ? 99 : i; };
files.sort((a, b) => rank(a) - rank(b) || (a.endsWith("index.html") ? -1 : b.endsWith("index.html") ? 1 : a.localeCompare(b)));

const urlOf = (f) => "/" + f.replace(/index\.html$/, "");
const pages = {};
const used = new Set();
for (const f of files) {
  let h = read(f);
  const title = (h.match(/<title>([^<]*)<\/title>/) || [, f])[1];
  h = h
    .replace('<link rel="stylesheet" href="/assets/css/site.css">', "<style>/*CSS*/</style>")
    .replace(/<script src="\/assets\/js\/site\.js" defer><\/script>/, "<script>/*SHIM*/</script><script>document.addEventListener(\"DOMContentLoaded\",function(){/*JS*/});</script>")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
  for (const m of h.matchAll(/\/assets\/img\/[\w\-./]+\.(?:png|webp|jpg|svg)/g)) used.add(m[0]);
  pages[urlOf(f)] = { title, html: h };
}

const mime = { png: "image/png", webp: "image/webp", jpg: "image/jpeg", svg: "image/svg+xml" };
const img = {};
for (const u of used) {
  const p = path.join(DIST, u);
  if (fs.existsSync(p)) img[u] = `data:${mime[u.split(".").pop()]};base64,${fs.readFileSync(p).toString("base64")}`;
}

// Runs inside each previewed page: keeps navigation inside the preview and fakes form submission.
const shim = `(function(){
  var cfg = window.DIGIFINE || {}; cfg.thankYou = "javascript:void parent.postMessage({go:'/thank-you.html'},'*')"; cfg.endpoint = "/api/enquiry";
  var of = window.fetch;
  window.fetch = function (u) { if (String(u).indexOf("/api/enquiry") > -1) return new Promise(function (r) { setTimeout(function () { r(new Response("{}", { status: 200 })); }, 500); }); return of.apply(this, arguments); };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
    var h = a.getAttribute("href");
    if (h.charAt(0) === "/" && h.charAt(1) !== "/") { e.preventDefault(); parent.postMessage({ go: h }, "*"); }
  }, true);
})();`;

const groups = { "Main pages": [], Programs: [], Campuses: [], Guides: [], Other: [] };
for (const [u, p] of Object.entries(pages)) {
  const g = u.startsWith("/programs/") && u !== "/programs/" ? "Programs" : u.startsWith("/campuses/") && u !== "/campuses/" ? "Campuses" : u.startsWith("/resources/") && u !== "/resources/" ? "Guides" : /thank-you|privacy|terms|404/.test(u) ? "Other" : "Main pages";
  const label = u === "/" ? "Home" : null;
  groups[g].push(`<option value="${u}">${label || p.title.split("|")[0].split(":")[0].trim().replace(/&amp;/g, "&").slice(0, 70)}</option>`);
}
const options = Object.entries(groups).map(([g, o]) => `<optgroup label="${g}">${o.join("")}</optgroup>`).join("");
const safe = (v) => JSON.stringify(v).replace(/</g, "\\u003c");

const out = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Digifine Academy — New Website Preview</title>
<link rel="icon" href="${img["/assets/img/favicon.png"] || ""}">
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#1f1e33;font-family:Manrope,system-ui,sans-serif}
.pv-bar{height:58px;display:flex;align-items:center;gap:14px;padding:0 18px;background:#3A3859;color:#fff;border-bottom:1px solid rgba(255,255,255,.12);font-size:14px}
.pv-bar b{font-weight:800;white-space:nowrap}.pv-bar .sp{flex:1}
.pv-bar select{max-width:340px;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:#2b2a45;color:#fff;font:inherit}
.pv-seg{display:flex;background:#2b2a45;border-radius:10px;padding:3px}.pv-seg button{border:0;background:none;color:#cfd0e6;padding:6px 12px;border-radius:8px;font:inherit;font-weight:700;cursor:pointer}.pv-seg button.on{background:#A8E6EE;color:#3A3859}
.pv-note{color:#b9b8d3;font-size:12.5px;white-space:nowrap}
.pv-stage{height:calc(100% - 58px);display:flex;justify-content:center;align-items:center;overflow:auto}
iframe{border:0;width:100%;height:100%;background:#fff;display:block}
.mobile iframe{width:390px;height:min(844px,calc(100% - 40px));border-radius:34px;box-shadow:0 0 0 10px #111,0 30px 80px rgba(0,0,0,.6)}
@media(max-width:820px){.pv-note,.pv-seg{display:none}.pv-bar b span{display:none}}
</style></head>
<body>
<div class="pv-bar"><b>Digifine Academy <span>· new website preview</span></b><select id="pv-page" aria-label="Page">${options}</select><span class="sp"></span><span class="pv-note">Forms are in demo mode — nothing is sent</span><div class="pv-seg"><button class="on" data-v="desktop">Desktop</button><button data-v="mobile">Mobile</button></div></div>
<div class="pv-stage" id="pv-stage"><iframe id="pv" title="Website preview"></iframe></div>
<script>
var PAGES=${safe(pages)},IMG=${safe(img)},CSS=${safe(css)},JS=${safe(js)},SHIM=${safe(shim)};
var frame=document.getElementById("pv"),sel=document.getElementById("pv-page");
function go(h){
  var p=h.split("#"),u=p[0]||"/",hash=p[1]||"";
  if(!PAGES[u]){u=u.replace(/\\.html$/,"")+".html";if(!PAGES[u])u="/404.html";}
  var html=PAGES[u].html.replace("/*CSS*/",function(){return CSS}).replace("/*SHIM*/",function(){return SHIM}).replace("/*JS*/",function(){return JS})
    .replace(/\\/assets\\/img\\/[\\w\\-./]+\\.(?:png|webp|jpg|svg)/g,function(m){return IMG[m]||m});
  if(hash)html=html.replace("</body>","<script>addEventListener('load',function(){var e=document.getElementById("+JSON.stringify(hash)+");if(e)e.scrollIntoView()})<\\/script></body>");
  frame.srcdoc=html;sel.value=u;history.replaceState(null,"","#"+u+(hash?"#"+hash:""));document.title=PAGES[u].title;
}
addEventListener("message",function(e){if(e.data&&e.data.go)go(e.data.go)});
sel.onchange=function(){go(sel.value)};
document.querySelectorAll(".pv-seg button").forEach(function(b){b.onclick=function(){document.querySelectorAll(".pv-seg button").forEach(function(x){x.classList.toggle("on",x===b)});document.getElementById("pv-stage").classList.toggle("mobile",b.dataset.v==="mobile")}});
go(location.hash.slice(1)||"/");
</script>
</body></html>`;
fs.writeFileSync(OUT, out);
console.log(`Preview: ${path.basename(OUT)} — ${Object.keys(pages).length} pages, ${used.size} images, ${(out.length / 1048576).toFixed(1)} MB`);

// --split <dir>: the same preview as a small folder (shell + one file per page +
// image files) for hosting as a shareable link, e.g. a claude.ai artifact.
const si = process.argv.indexOf("--split");
if (si > -1) {
  const dir = path.resolve(process.argv[si + 1] || "preview-site");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, "p"), { recursive: true });
  const idOf = (u) => u === "/" ? "home" : u.replace(/^\//, "").replace(/\.html$/, "").replace(/\/$/, "").replace(/[^a-z0-9]+/gi, "-");
  const rel = (t) => t.replace(/\/assets\/img\//g, "../assets/img/");
  const ids = {};
  for (const [u, pg] of Object.entries(pages)) {
    ids[u] = idOf(u);
    const html = rel(pg.html.replace("/*CSS*/", () => css).replace("/*SHIM*/", () => shim).replace("/*JS*/", () => js));
    fs.writeFileSync(path.join(dir, "p", ids[u] + ".html"), html);
  }
  for (const u of used) {
    const src = path.join(DIST, u);
    if (!fs.existsSync(src)) continue;
    fs.mkdirSync(path.dirname(path.join(dir, u)), { recursive: true });
    fs.copyFileSync(src, path.join(dir, u));
  }
  const shell = out
    .replace(/<link rel="icon"[^>]*>/, '<link rel="icon" href="assets/img/favicon.png">')
    .replace("<title>Digifine Academy — New Website Preview</title>", '<title>Digifine Academy — New Website Preview</title>\n<meta name="claude:search" content="A clickable preview of the redesigned Digifine Academy website, a lead-generation site for digital marketing, design and tech courses. Pick any page from the menu and switch between desktop and phone views. Forms run in demo mode.">')
    .replace(/<script>\nvar PAGES=[\s\S]*?<\/script>/, () => `<script>
var IDS=${safe(ids)},TITLES=${safe(Object.fromEntries(Object.entries(pages).map(([u, p]) => [u, p.title])))},BY={};for(var k in IDS)BY[IDS[k]]=k;
var frame=document.getElementById("pv"),sel=document.getElementById("pv-page");
function go(h){
  var p=h.split("#"),u=p[0]||"/",hash=p[1]||"";
  if(!IDS[u]){u=u.replace(/\\.html$/,"")+".html";if(!IDS[u])u="/404.html";}
  frame.src="p/"+IDS[u]+".html"+(hash?"#"+hash:"");sel.value=u;document.title=TITLES[u];
  try{history.replaceState(null,"","#"+IDS[u])}catch(e){}
}
addEventListener("message",function(e){if(e.data&&e.data.go)go(e.data.go)});
sel.onchange=function(){go(sel.value)};
document.querySelectorAll(".pv-seg button").forEach(function(b){b.onclick=function(){document.querySelectorAll(".pv-seg button").forEach(function(x){x.classList.toggle("on",x===b)});document.getElementById("pv-stage").classList.toggle("mobile",b.dataset.v==="mobile")}});
go(BY[location.hash.slice(1)]||"/");
</script>`);
  fs.writeFileSync(path.join(dir, "index.html"), shell);
  console.log(`Split preview: ${dir} — ${Object.keys(ids).length} pages, ${used.size} images`);
}
