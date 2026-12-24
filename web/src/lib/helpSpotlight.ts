/** "Trego në faqe": finds a control on the current page and puts a ring around it. */

const visible = (el: Element) => {
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
};

const norm = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();

/** spec: the text of a button or tab · "has:part of it" · "css:selector". The help panel itself is skipped. */
function findOne(spec: string): HTMLElement | undefined {
  const all = (selector: string) =>
    [...document.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.closest("[data-help-panel]") && visible(el));
  if (spec.startsWith("css:")) return all(spec.slice(4))[0];
  const partial = spec.startsWith("has:");
  const value = partial ? spec.slice(4) : spec;
  // The page's own tab before the menu link with the same name
  const inMenu = (el: HTMLElement) => (el.closest("aside, nav.mobile-bottom-nav, .mobile-bottom-nav") ? 1 : 0);
  const controls = all("button, a, [role=button], input").sort((a, b) => inMenu(a) - inMenu(b));
  const names = (el: HTMLElement) =>
    [norm(el.textContent), el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("placeholder")];
  if (partial) return controls.find((el) => names(el).some((n) => n?.includes(value)));
  return controls.find((el) => names(el).includes(value))
    // a tab with a count after its name, e.g. "Vonesat 3"
    ?? controls.find((el) => norm(el.textContent).startsWith(value) && /^\s*\d+$/.test(norm(el.textContent).slice(value.length)));
}

/** The first of `specs` that is on the page. */
export function findControl(specs: string[]): HTMLElement | undefined {
  for (const spec of specs) {
    const el = findOne(spec);
    if (el) return el;
  }
}

/** Dims the page around the control. It goes away on the next click or key, or after a few seconds. */
export function spotlight(el: HTMLElement) {
  const at = el.getBoundingClientRect();
  if (at.top < 60 || at.bottom > innerHeight - 90 || at.left < 0 || at.right > innerWidth) el.scrollIntoView({ block: "center", inline: "nearest" });
  const ring = document.createElement("div");
  ring.style.cssText =
    "position:fixed;z-index:9500;pointer-events:none;box-sizing:border-box;border:3px solid #e11d48;border-radius:14px;"
    + "box-shadow:0 0 0 3px #fff,0 0 0 9999px rgba(17,24,39,.5);transition:opacity .2s";
  document.body.appendChild(ring);

  // The page may still be scrolling or loading, so the ring follows the control
  let frame = 0;
  const follow = () => {
    const r = el.getBoundingClientRect();
    ring.style.left = `${r.left - 6}px`;
    ring.style.top = `${r.top - 6}px`;
    ring.style.width = `${r.width + 12}px`;
    ring.style.height = `${r.height + 12}px`;
    frame = requestAnimationFrame(follow);
  };
  follow();

  const stop = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    document.removeEventListener("click", stop, true);
    document.removeEventListener("keydown", stop, true);
    ring.remove();
  };
  const timer = window.setTimeout(stop, 6000);
  // Wait a moment so the click that asked for the ring does not remove it
  window.setTimeout(() => {
    document.addEventListener("click", stop, true);
    document.addEventListener("keydown", stop, true);
  }, 100);
}
