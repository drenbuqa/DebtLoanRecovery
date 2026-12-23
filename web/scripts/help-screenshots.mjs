/**
 * Retakes the pictures used by the help panel (public/help/*.jpg).
 * Run it again when a screen changes:
 *
 *   node scripts/help-screenshots.mjs            all pictures
 *   node scripts/help-screenshots.mjs cases case only these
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

// ── Steps run inside the page ────────────────────────────────────────────────

const HELPERS = `
  window.__find = (text) => [...document.querySelectorAll("button, a")]
    .filter((el) => el.offsetParent && el.textContent.trim() === text).pop();
  window.__click = (text) => { const el = __find(text); if (!el) throw new Error("no button: " + text); el.click(); };
  window.__set = (el, value) => {
    const proto = el.tagName === "SELECT" ? HTMLSelectElement : el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  };
`;

/** name → who is signed in, which page, and what to click before the picture. */
const SHOTS = [
  { name: "search", user: OFFICER, path: "/dashboard", steps: [`(() => { const i = document.querySelector("[data-global-search]"); i.focus(); __set(i, "be"); })()`] },
  { name: "dashboard-officer", user: OFFICER, path: "/dashboard" },
  { name: "dashboard-admin", user: ADMIN, path: "/dashboard" },
  { name: "cases", user: OFFICER, path: "/cases" },
  { name: "case", user: OFFICER, path: "case:agreement" },
  { name: "log-activity", user: OFFICER, path: "case:agreement", steps: [`__click("Regjistro Aktivitet")`, `__click("Zgjidhni llojin…")`, `__click("Telefono Huamarresin")`, `__click("Zgjidhni rezultatin…")`, `__click("Kontaktuar — Me Premtim")`] },
  { name: "add-payment", user: OFFICER, path: "case:agreement", steps: [`__click("Regjistro Pagesën")`] },
  { name: "installments", user: OFFICER, path: "case:agreement", query: "?tab=Marrëveshjet" },
  { name: "activities", user: OFFICER, path: "/activities" },
  { name: "payments", user: OFFICER, path: "/payments" },
  { name: "agreements", user: OFFICER, path: "/agreements" },
  { name: "legal", user: ADMIN, path: "/legal", steps: [`__click("Të gjitha")`] },
  { name: "reports", user: OFFICER, path: "/reports" },
  { name: "analytics", user: OFFICER, path: "/analytics" },
  { name: "performance", user: OFFICER, path: "/performance" },
  { name: "monitoring", user: ADMIN, path: "/monitoring" },
  { name: "leave", user: OFFICER, path: "/leave" },
  { name: "leave-admin", user: ADMIN, path: "/leave/admin" },
  { name: "import", user: ADMIN, path: "/import" },
  { name: "users", user: ADMIN, path: "/admin/users" },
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
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1.25, mobile: false }, sessionId);

  await open(`${WEB}/login`);
  await run(`(() => { __set(document.querySelector('input[type=text]'), ${JSON.stringify(username)}); __set(document.querySelector('input[type=password]'), ${JSON.stringify(PASSWORD)}); })()`);
  await sleep(300);
  await run(`document.querySelector('button[type=submit]').click()`);
  await sleep(4000);
  if ((await run("location.pathname")) === "/login") throw new Error(`Could not sign in as ${username}`);

  const tab = { sessionId, run, open };
  tabs.set(username, tab);
  return tab;
}

/** The officer's client that has an active agreement (so the agreement tab is not empty). */
async function caseWithAgreement(tab) {
  await tab.open(`${WEB}/agreements`);
  await tab.run(`__click("Aktive")`);
  await sleep(1500);
  await tab.run(`document.querySelector("tbody tr").click()`);
  await sleep(2500);
  return tab.run("location.pathname");
}

const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
let failed = 0;
let casePath;

for (const shot of SHOTS.filter((s) => !only.length || only.includes(s.name))) {
  try {
    const tab = await tabFor(shot.user);
    let path = shot.path;
    if (path === "case:agreement") path = casePath ??= await caseWithAgreement(tab);
    await tab.open(WEB + path + (shot.query ?? ""));
    for (const step of shot.steps ?? []) { await tab.run(step); await sleep(900); }
    await sleep(1500); // let charts finish drawing
    await tab.run(`document.head.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none!important}</style>")`);
    const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 72 }, tab.sessionId);
    writeFileSync(join(OUT, `${shot.name}.jpg`), Buffer.from(data, "base64"));
    console.log("ok  ", shot.name);
  } catch (e) {
    failed++;
    console.log("FAIL", shot.name, e.message.split("\n")[0]);
  }
  await sleep(3000); // the API allows only so many requests per minute
}

socket.close();
chrome.kill();
await sleep(500);
rmSync(profile, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
