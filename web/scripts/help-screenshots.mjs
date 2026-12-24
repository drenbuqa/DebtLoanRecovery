/**
 * Retakes the pictures used by the help panel: public/help/*.jpg (computer) and
 * public/help/phone/*.jpg (phone). Each picture is cropped to the part that matters,
 * with a ring around the control to use; the ring numbers match the steps in src/lib/help.ts.
 * Run it again when a screen changes:
 *
 *   node scripts/help-screenshots.mjs                all pictures
 *   node scripts/help-screenshots.mjs cases-new      only these
 *   DEVICE=phone node scripts/help-screenshots.mjs   only one of computer / phone
 *
 * ONLY against a local test copy with made-up data: the pictures are committed to
 * the repository and seen by every user, so they must never show a real client.
 * Needs the web on localhost:3001 (with its API on a scratch database) and Google Chrome.
 */

import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = "http://localhost:3001";
const PASSWORD = process.env.HELP_PASSWORD ?? "admin123"; // password of the seed users
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "help");

const OFFICER = "r.gashi";
const ADMIN = "admin";

const DEVICES = {
  computer: { width: 1280, height: 800, scale: 1.25, mobile: false, dir: "" },
  phone: { width: 390, height: 844, scale: 2, mobile: true, dir: "phone" },
};

// ── Steps run inside the page ────────────────────────────────────────────────

const HELPERS = `(() => {
  const visible = (el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const norm = (t) => (t ?? "").replace(/\\s+/g, " ").trim();
  // The window or bottom sheet on top, if one is open
  const scope = () => [...document.querySelectorAll(".modal-panel, .m-sheet")].filter(visible).pop() ?? document;

  /** "Text" of a button or tab · "main:Text" (not the side menu) · "has:part" · "field:Label" · "box:Heading" · "card:Heading" · "css:selector" */
  window.__el = (spec) => {
    const m = /^(css|field|box|card|has|main):(.*)$/.exec(spec);
    const kind = m ? m[1] : "text", value = m ? m[2] : spec;
    let root = kind === "main" ? document.getElementById("main-scroll") : scope();
    const all = (sel) => [...root.querySelectorAll(sel)].filter(visible);
    if (kind === "css") return all(value)[0];
    if (kind === "field") return all("label").find((e) => norm(e.textContent).startsWith(value))?.parentElement;
    if (kind === "box" || kind === "card") {
      const title = all("h1,h2,h3,p,span,div,dt").find((e) => !e.querySelector("div,p,h2,h3") && norm(e.textContent) === value);
      return kind === "box" ? title?.parentElement : title?.closest("[class*='rounded-xl'],[class*='rounded-2xl']");
    }
    const find = () => {
    const controls = all("button, a, [role=button], input, textarea");
    const names = (e) => [norm(e.textContent), e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("placeholder")];
    if (kind === "has") return controls.find((e) => names(e).some((n) => n && n.includes(value)));
    return controls.find((e) => names(e).includes(value))
      // a tab with a count after its name, e.g. "Vonesat 3"
      ?? controls.find((e) => norm(e.textContent).startsWith(value) && /^\\s*\\d+$/.test(norm(e.textContent).slice(value.length)));
    };
    const found = find();
    if (found || root === document || kind === "main") return found;
    root = document;
    return find();
  };
  window.__click = (spec) => { const el = __el(spec); if (!el) throw new Error("not found: " + spec); el.click(); };
  window.__set = (spec, value) => {
    const el = __el(spec);
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
    el.focus();
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  /** marks: [[number (0 = no number), spec, spec…]]; several specs under one number share a ring. */
  window.__mark = (marks) => {
    const missing = [];
    const groups = marks.map(([n, ...specs]) => ({ n, els: specs.map((s) => { const e = __el(s); if (!e) missing.push(s); return e; }).filter(Boolean) }))
      .filter((g) => g.els.length);
    const first = groups[0]?.els[0];
    if (first) {
      const f = first.getBoundingClientRect();
      if (f.top < 60 || f.bottom > innerHeight - 90 || f.left < 0 || f.right > innerWidth) first.scrollIntoView({ block: "center", inline: "nearest" });
    }
    for (const g of groups) for (const el of g.els) {
      for (let e = el, i = 0; e && i < 3; e = e.parentElement, i++) {
        if (getComputedStyle(e).opacity === "0") e.style.opacity = "1";
      }
    }
    const layer = document.createElement("div");
    layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647";
    const boxes = groups.map(({ n, els }) => {
      const rs = els.map((e) => e.getBoundingClientRect());
      const x = Math.max(3, Math.min(...rs.map((r) => r.left)) - 5), y = Math.max(3, Math.min(...rs.map((r) => r.top)) - 5);
      const r = Math.min(innerWidth - 3, Math.max(...rs.map((r) => r.right)) + 5), b = Math.min(innerHeight - 3, Math.max(...rs.map((r) => r.bottom)) + 5);
      const ring = document.createElement("div");
      ring.style.cssText = "position:fixed;box-sizing:border-box;border:3px solid #e11d48;border-radius:12px;box-shadow:0 0 0 3px rgba(255,255,255,.9);"
        + "left:" + x + "px;top:" + y + "px;width:" + (r - x) + "px;height:" + (b - y) + "px";
      layer.appendChild(ring);
      if (n) {
        const badge = document.createElement("div");
        badge.textContent = n;
        badge.style.cssText = "position:fixed;width:24px;height:24px;border-radius:12px;background:#e11d48;color:#fff;font:700 14px/24px system-ui;text-align:center;box-shadow:0 0 0 2px #fff;"
          + "left:" + Math.max(2, x - 11) + "px;top:" + Math.max(2, y - 11) + "px";
        layer.appendChild(badge);
      }
      return { x, y, r, b };
    });
    document.body.appendChild(layer);
    const sheet = scope();
    const panel = sheet === document ? null : sheet.getBoundingClientRect();
    return { missing, boxes, panel: panel && { x: panel.left, y: panel.top, r: panel.right, b: panel.bottom } };
  };
  document.head.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none!important}</style>");
})()`;

// ── The pictures ─────────────────────────────────────────────────────────────
// marks: what to ring. crop: how much to keep around the rings, in pixels [top, right, bottom, left];
// "panel" keeps the open window. `phone` overrides anything that differs on a phone.

const click = (spec) => `__click(${JSON.stringify(spec)})`;
const set = (spec, value) => `__set(${JSON.stringify(spec)}, ${JSON.stringify(value)})`;
const MORE = "css:button:has(> svg.lucide-ellipsis)";
const TRASH = "css:tbody button:has(svg[class*='lucide-trash'])";
const PENCIL = "css:tbody button:has(svg[class*='lucide-pen'])";

const LOG = (result) => [click("Regjistro Aktivitet"), click("Zgjidhni llojin…"), click("Telefono Huamarresin"), click("Zgjidhni rezultatin…"), click(result)];
const PHONE_LOG = (result) => [click("Aktivitet"), ...LOG(result).slice(1)];

const SHOTS = [
  // Shared
  { name: "search", user: OFFICER, path: "/dashboard", steps: [set("css:[data-global-search]", "be")], marks: [[1, "css:[data-global-search]"]], crop: [20, 120, 420, 420],
    phone: { steps: [click("Kërko klient"), set("has:Kërko emër", "be")], marks: [[1, "has:Kërko emër"]], crop: [60, 20, 460, 20] } },
  { name: "notifications", user: OFFICER, path: "/dashboard", steps: [click("Njoftimet")], marks: [[0, "Njoftimet"]], crop: [20, 20, 440, 420],
    phone: { steps: [], crop: [20, 20, 120, 320] } },
  { name: "menu", user: OFFICER, path: "/dashboard", marks: [[0, "css:aside nav"]], crop: [70, 260, 20, 10],
    phone: { marks: [[0, "css:.mobile-bottom-nav"]], crop: [120, 0, 0, 0] } },

  // Ballina
  { name: "dashboard-officer", user: OFFICER, path: "/dashboard", marks: [[1, "card:Ndjekje Sot"], [2, "card:Premtime me Vonesë"], [3, "card:Premtime Afër Skadencës"]], crop: [60, 20, 20, 20],
    phone: { marks: [[1, "box:Ndjekje Sot"], [2, "has:Me vonesë"], [3, "has:Brenda 7"]], crop: [20, 0, 110, 0] } },
  { name: "dashboard-admin", user: ADMIN, path: "/dashboard", marks: [[0, "card:Premtime me Vonesë"]], crop: [300, 700, 40, 20],
    phone: { marks: [[0, "has:Me vonesë", "Pagesat"]], crop: [230, 0, 110, 0] } },

  // Klientët
  { name: "cases-tabs", user: OFFICER, path: "/cases", marks: [[0, "Të gjitha", "Joaktive"]], crop: [60, 40, 260, 40],
    phone: { marks: [[0, "Të gjitha", "Vonesat"]], crop: [60, 0, 300, 0] } },
  { name: "cases-filter", user: OFFICER, path: "/cases", marks: [[1, "has:Ky muaj", "has:Statusi"], [2, "Excel"]], crop: [90, 40, 200, 40],
    phone: { crop: [120, 0, 220, 0] } },
  { name: "cases-new", user: ADMIN, path: "/cases", marks: [[1, "Klient i Ri"]], crop: [40, 40, 140, 520],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "cases-new-form", user: ADMIN, path: "/cases", height: 1100, steps: [click("Klient i Ri")],
    marks: [[2, "field:Numri Letërnjoftimit", "Kërko"], [3, "field:Numri i Kredisë", "field:Borgji Aktual"], [4, "has:Detaje Shtesë"], [5, "Regjistro Klientin"]], crop: "panel" },

  // Faqja e klientit
  { name: "case-buttons", user: OFFICER, path: "case", marks: [[0, "Regjistro Aktivitet", "Regjistro Pagesën", MORE]], crop: [50, 20, 160, 360],
    phone: { marks: [[0, "Aktivitet", "Telefono"], [0, "Veprime"]], crop: [20, 0, 60, 0] } },
  { name: "log-button", user: OFFICER, path: "case", marks: [[1, "Regjistro Aktivitet"]], crop: [50, 260, 130, 520],
    phone: { marks: [[1, "Aktivitet"]], crop: [150, 0, 80, 0] } },
  { name: "log-form", user: OFFICER, path: "case", height: 1000, steps: LOG("Kontaktuar — Pa Premtim"),
    marks: [[2, "field:Lloji i Aktivitetit", "field:Rezultati"], [3, "field:Ndjekja e Radhës"], [4, "field:Shënime"], [6, "Regjistro Aktivitet"]], crop: "panel",
    phone: { height: 1000, steps: PHONE_LOG("Kontaktuar — Pa Premtim") } },
  { name: "promise-form", user: OFFICER, path: "case", height: 1000, steps: LOG("Kontaktuar — Me Premtim"),
    marks: [[2, "field:Rezultati"], [3, "field:Shuma e Premtimit", "field:Data e Premtimit"], [4, "field:Shënime", "Regjistro Aktivitet"]], crop: "panel",
    phone: { height: 1000, steps: PHONE_LOG("Kontaktuar — Me Premtim") } },
  { name: "payment-button", user: OFFICER, path: "case", marks: [[1, "Regjistro Pagesën"]], crop: [50, 200, 130, 520],
    phone: { marks: [[1, "Pagesë"]], crop: [150, 0, 80, 0] } },
  { name: "payment-form", user: OFFICER, path: "case", height: 1000, steps: [click("Regjistro Pagesën")],
    marks: [[2, "field:Shuma", "field:Data e Pagesës"], [3, "box:Pagesa e Ardhshme (Premtim)"], [4, "Regjistro Pagesën"]], crop: "panel",
    phone: { height: 1000, steps: [click("Pagesë")] } },
  { name: "agreement-menu", user: OFFICER, path: "case", steps: [click(MORE)], marks: [[1, MORE], [1, "Krijo Marrëveshje"]], crop: [40, 30, 40, 200],
    phone: { steps: [click("Veprime")], marks: [[1, "Krijo Marrëveshje"]], crop: [90, 0, 120, 0] } },
  { name: "agreement-form", user: OFFICER, path: "case", height: 900, steps: [click(MORE), click("Krijo Marrëveshje")],
    marks: [[2, "field:Shuma Totale", "field:Data e Fillimit"], [3, "Krijo Marrëveshje"]], crop: "panel",
    phone: { steps: [click("Veprime"), click("Krijo Marrëveshje")] } },
  { name: "installments", user: OFFICER, path: "case", query: "?tab=Marrëveshjet", marks: [[1, "main:Marrëveshjet"], [2, "Paguaj Këst"]], crop: [30, 40, 90, 260],
    phone: { crop: [30, 0, 60, 0] } },
  { name: "status-menu", user: OFFICER, path: "case", steps: [click(MORE)], marks: [[1, MORE], [1, "Ndrysho Statusin / Fazën"]], crop: [40, 30, 60, 200],
    phone: { steps: [click("Veprime")], marks: [[1, "Ndrysho Statusin / Fazën"]], crop: [90, 0, 120, 0] } },
  { name: "status-form", user: OFFICER, path: "case", steps: [click(MORE), click("Ndrysho Statusin / Fazën")],
    marks: [[2, "field:Statusi i Klientit"], [3, "Përditëso"]], crop: "panel", phone: { steps: [click("Veprime"), click("Ndrysho Statusin / Fazën")] } },
  { name: "case-legal", user: OFFICER, path: "case", steps: [click("main:Juridike")], marks: [[1, "main:Juridike"], [1, "has:Regjistro Procedim"]], crop: [40, 20, 200, 260],
    phone: { marks: [[1, "main:Juridike"]], crop: [40, 0, 300, 0] } },
  { name: "case-documents", user: OFFICER, path: "case", steps: [click("Dokumenta")], marks: [[1, "main:Dokumenta"], [1, "has:Ngarko"]], crop: [40, 20, 120, 400],
    phone: { crop: [40, 0, 180, 0] } },
  { name: "case-history", user: OFFICER, path: "case", steps: [click("main:Aktivitete")], marks: [[1, "main:Aktivitete"], [2, "Excel"]], crop: [40, 20, 160, 260],
    phone: { crop: [30, 0, 260, 0] } },
  { name: "case-payments-delete", user: ADMIN, path: "case", steps: [click("main:Pagesa")], marks: [[1, "main:Pagesa"], [2, TRASH]], crop: [40, 30, 80, 200],
    phone: { marks: [[1, "main:Pagesa"], [2, "Fshi pagesën"]], crop: [30, 0, 80, 0] } },

  // Lists
  { name: "activities-filters", user: OFFICER, path: "/activities", marks: [[0, "css:input[placeholder*='shënim']"], [0, "Të gjitha", "Premtime"], [0, "has:Periudha"]], crop: [60, 40, 200, 40],
    phone: { marks: [[0, "css:input[placeholder*='shënim']"], [0, "has:Periudha", "has:Lloji"]], crop: [40, 0, 260, 0] } },
  { name: "activities-new", user: OFFICER, path: "/activities", marks: [[1, "Regjistro Aktivitet"]], crop: [40, 30, 160, 560],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "payments-new", user: OFFICER, path: "/payments", marks: [[1, "Regjistro Pagesë"]], crop: [40, 30, 200, 620],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "payments-edit", user: ADMIN, path: "/payments", marks: [[1, PENCIL, TRASH]], crop: [90, 30, 140, 620],
    phone: { marks: [[0, "Veprime për pagesën"]], crop: [90, 0, 200, 0] } },
  { name: "agreements-tabs", user: OFFICER, path: "/agreements", marks: [[0, "Të gjitha", "E Përfunduar"]], crop: [60, 300, 260, 40],
    phone: { crop: [80, 0, 260, 0] } },
  { name: "agreements-new", user: OFFICER, path: "/agreements", marks: [[1, "Marrëveshje e Re"]], crop: [40, 30, 160, 560],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "legal-tabs", user: ADMIN, path: "/legal", marks: [[0, "Iniciuar", "Mbyllur"]], crop: [60, 300, 240, 40],
    phone: { marks: [[0, "Iniciuar", "Vendim"]], crop: [80, 0, 260, 0] } },
  { name: "legal-new", user: ADMIN, path: "/legal", marks: [[1, "Procedim i Ri"]], crop: [40, 30, 160, 560],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "legal-edit", user: ADMIN, path: "/legal", steps: [click("Të gjitha")], marks: [[1, PENCIL]], crop: [90, 30, 110, 760],
    phone: { marks: [[1, "css:#main-scroll button:has(svg[class*='lucide-pen'])"]], crop: [60, 0, 180, 0] } },

  // Reports and charts
  { name: "reports-pick", user: OFFICER, path: "/reports", marks: [[1, "css:#main-scroll .cursor-pointer"]], crop: [70, 420, 250, 30],
    phone: { marks: [[1, "has:Klientët e Mi"]], crop: [60, 0, 320, 0] } },
  { name: "reports-run", user: OFFICER, path: "/reports", height: 900, steps: [click("css:#main-scroll .cursor-pointer")], marks: [[2, "field:Nga", "field:Deri"], [3, "Ekzekuto Raportin"]], crop: "panel",
    phone: { steps: [click("has:Klientët e Mi")] } },
  { name: "analytics", user: OFFICER, path: "/analytics", marks: [[0, "card:Klientët me datë të kaluar"]], crop: [20, 20, 20, 20] },
  { name: "performance", user: OFFICER, path: "/performance", marks: [[1, "has:Ky muaj"]], crop: [40, 700, 300, 40],
    phone: { crop: [80, 0, 420, 0] } },
  { name: "monitoring", user: ADMIN, path: "/monitoring", marks: [[1, "css:input[placeholder*='Kërko oficer']"], [2, "has:Rinor Gashi"]], crop: [80, 40, 40, 40],
    phone: { marks: [[1, "css:input[placeholder*='Kërko oficer']"], [2, "has:Arlinda Hoxha"]], crop: [60, 0, 60, 0] } },

  // Staff
  { name: "leave-button", user: OFFICER, path: "/leave", marks: [[1, "Kërko Pushim"]], crop: [90, 30, 120, 620],
    phone: { crop: [140, 0, 140, 0] } },
  { name: "leave-form", user: OFFICER, path: "/leave", height: 1000, steps: [click("Kërko Pushim")],
    marks: [[2, "has:Pushim Vjetor", "has:Pushim pa Pagë"], [3, "Ditë të plota", "field:Data e Mbarimit"], [4, "Dërgo Kërkesën"]], crop: "panel" },
  { name: "leave-admin", user: ADMIN, path: "/leave/admin", marks: [[1, "Shqyrto"]], crop: [90, 30, 110, 700],
    phone: { crop: [190, 0, 60, 0] } },
  { name: "leave-balance", user: ADMIN, path: "/leave/admin", steps: [click("Stafi")], marks: [[1, "Stafi"], [1, "has:Menaxho"]], crop: [40, 30, 100, 40],
    phone: { marks: [[1, "Stafi"], [1, "Menaxho bilancin"]], crop: [40, 0, 140, 0] } },
  { name: "guides", user: ADMIN, path: "/hr", marks: [[1, "Shto Dokument"]], crop: [30, 30, 240, 660],
    phone: { crop: [400, 0, 20, 0] } },

  // Administration
  { name: "import-steps", user: ADMIN, path: "/import", marks: [[1, "has:Import Klientësh", "Historiku"], [2, "has:dlr-import-template"], [3, "css:#main-scroll .border-dashed"]], crop: [20, 20, 20, 20] },
  { name: "import-delete", user: ADMIN, path: "/import", steps: [click("has:Ndryshime të Pjesshme"), click("Fshi Pagesa")], marks: [[1, "has:Ndryshime të Pjesshme"], [1, "Fshi Pagesa"]], crop: [20, 60, 60, 60],
    phone: { crop: [20, 0, 40, 0] } },
  { name: "users-new", user: ADMIN, path: "/admin/users", marks: [[1, "Përdorues i Ri"]], crop: [40, 30, 160, 620],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "users-actions", user: ADMIN, path: "/admin/users", marks: [[1, "Rivendos fjalëkalimin"], [2, "Ndrysho përdoruesin"], [3, "Çaktivizo"]], crop: [50, 30, 80, 620],
    phone: { marks: [[0, "has:Veprime për"]], crop: [60, 0, 120, 0] } },
  { name: "offices-new", user: ADMIN, path: "/admin/reference", marks: [[1, "Shto Zyrë"]], crop: [40, 30, 200, 620],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "banks", user: ADMIN, path: "/institutions", marks: [[1, "Shto Institucion"]], crop: [40, 30, 200, 620],
    phone: { crop: [400, 0, 20, 0] } },
  { name: "mfa", user: OFFICER, path: "/admin/system", marks: [[1, "Aktivizo"]], crop: [90, 40, 40, 640],
    phone: { crop: [120, 0, 40, 0] } },
];

// ── Chrome over its debugging protocol ───────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), "dlr-help-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "about:blank"]);
const endpoint = await new Promise((resolve, reject) => {
  let log = "";
  chrome.stderr.on("data", (d) => { log += d; const m = log.match(/DevTools listening on (ws:\S+)/); if (m) resolve(m[1]); });
  chrome.on("exit", () => reject(new Error("Chrome did not start: " + log)));
});

const socket = new WebSocket(endpoint);
await new Promise((r) => socket.addEventListener("open", r, { once: true }));
let nextId = 0;
const waiting = new Map();
socket.addEventListener("message", (e) => {
  const msg = JSON.parse(e.data);
  const w = waiting.get(msg.id);
  if (!w) return;
  waiting.delete(msg.id);
  if (msg.error) w.reject(new Error(msg.error.message)); else w.resolve(msg.result);
});
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = ++nextId;
  waiting.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params, sessionId }));
});

/** A separate signed-in browser tab for each user. */
const tabs = new Map();
async function tabFor(username) {
  if (tabs.has(username)) return tabs.get(username);
  const { browserContextId } = await send("Target.createBrowserContext");
  const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const viewport = (d, height) => send("Emulation.setDeviceMetricsOverride", { width: d.width, height: height ?? d.height, deviceScaleFactor: d.scale, mobile: d.mobile }, sessionId);
  const open = async (url) => {
    await send("Page.navigate", { url }, sessionId);
    await sleep(2500);
    for (let i = 0; i < 30; i++) {
      const busy = await run(`document.readyState !== "complete" || !!document.querySelector(".animate-spin, .animate-pulse") || document.body.innerText.includes("Duke ngarkuar")`);
      if (!busy) break;
      await sleep(500);
    }
    await run(HELPERS);
  };
  await send("Page.enable", {}, sessionId);
  await viewport(DEVICES.computer);

  await open(`${WEB}/login`);
  await run(`(() => { __set("css:input[type=text]", ${JSON.stringify(username)}); __set("css:input[type=password]", ${JSON.stringify(PASSWORD)}); })()`);
  await sleep(300);
  await run(`document.querySelector('button[type=submit]').click()`);
  await sleep(4000);
  if ((await run("location.pathname")) === "/login") throw new Error(`Could not sign in as ${username}`);

  const tab = { sessionId, run, open, viewport };
  tabs.set(username, tab);
  return tab;
}

/** The officer's client that has an active agreement (so the agreement tab is not empty). */
async function caseWithAgreement() {
  const tab = await tabFor(OFFICER);
  await tab.viewport(DEVICES.computer);
  await tab.open(`${WEB}/agreements`);
  await tab.run(`__click("Aktive")`);
  await sleep(1500);
  await tab.run(`document.querySelector("tbody tr").click()`);
  await sleep(2500);
  return tab.run("location.pathname");
}

/** The part of the screen to keep. */
function clipFor(crop, { boxes, panel }, view) {
  if (crop === "panel" && panel) return { x: panel.x, y: panel.y, width: panel.r - panel.x, height: panel.b - panel.y };
  const [top, right, bottom, left] = Array.isArray(crop) ? crop : [80, 40, 80, 40];
  const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - left);
  const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - top);
  const r = view.mobile ? view.width : Math.min(view.width, Math.max(...boxes.map((b) => b.r)) + right);
  const b = Math.min(view.height, Math.max(...boxes.map((b) => b.b)) + bottom);
  return { x: view.mobile ? 0 : x, y, width: r - (view.mobile ? 0 : x), height: b - y };
}

const only = process.argv.slice(2);
const devices = Object.entries(DEVICES).filter(([name]) => !process.env.DEVICE || name === process.env.DEVICE);
let failed = 0;
let casePath;

for (const [device, base] of devices) {
  mkdirSync(join(OUT, base.dir), { recursive: true });
  for (const entry of SHOTS.filter((s) => !only.length || only.includes(s.name))) {
    const shot = device === "phone" ? { ...entry, ...entry.phone } : entry;
    try {
      let path = shot.path;
      if (path === "case") path = casePath ??= await caseWithAgreement();
      const tab = await tabFor(shot.user);
      const view = { ...base, height: shot.height ?? base.height };
      await tab.viewport(view);
      await tab.open(WEB + path + (shot.query ?? ""));
      for (const step of shot.steps ?? []) { await tab.run(step); await sleep(900); }
      await sleep(1500); // let charts and sheets finish moving
      const found = await tab.run(`__mark(${JSON.stringify(shot.marks)})`);
      if (!found.boxes.length) throw new Error("nothing to ring: " + found.missing.join(", "));
      await sleep(200);
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 78, clip: { ...clipFor(shot.crop, found, view), scale: 1 } }, tab.sessionId);
      writeFileSync(join(OUT, base.dir, `${shot.name}.jpg`), Buffer.from(data, "base64"));
      console.log("ok  ", device, shot.name, found.missing.length ? `(missing: ${found.missing.join(", ")})` : "");
    } catch (e) {
      failed++;
      console.log("FAIL", device, shot.name, e.message.split("\n")[0]);
    }
    await sleep(3000); // the API allows only so many requests per minute
  }
}

socket.close();
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
