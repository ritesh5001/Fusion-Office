// Runs at the start of every page in the Windows app's window (see main_windows.go).
(() => {
  if (window.top !== window) return;

  // Lets the website hide what doesn't apply inside the app, such as its own download badge.
  const mark = () => document.documentElement && (document.documentElement.dataset.shell = "windows");
  mark();
  document.addEventListener("DOMContentLoaded", mark);

  // Other websites open in the default browser, not inside the app.
  const external = (href) => {
    try {
      const u = new URL(href, location.href);
      if (u.protocol === "mailto:" || u.protocol === "tel:") return u.href;
      if ((u.protocol === "http:" || u.protocol === "https:") && u.origin !== location.origin) return u.href;
    } catch {}
    return null;
  };
  document.addEventListener(
    "click",
    (e) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!a || e.defaultPrevented || a.hasAttribute("download")) return;
      const href = external(a.href);
      if (href && window.foExternal) {
        e.preventDefault();
        window.foExternal(href);
      }
    },
    true,
  );
  const open = window.open;
  window.open = function (url, ...rest) {
    const href = url == null ? null : external(String(url));
    if (href && window.foExternal) {
      window.foExternal(href);
      return null;
    }
    return open.call(window, url, ...rest);
  };

  // Files opened from Explorer: the website picks them up from window.__foFiles
  // when "fo-files" fires (client/src/lib/tools/handoff.ts).
  document.addEventListener("DOMContentLoaded", async () => {
    let items;
    try {
      const res = await fetch("/__fo/pending", { cache: "no-store" });
      if (!res.ok) return;
      items = await res.json();
    } catch {
      return;
    }
    if (!Array.isArray(items) || items.length === 0) return;
    const files = await Promise.all(
      items.map(async (f) => {
        const blob = await (await fetch(f.url)).blob();
        return new File([blob], f.name, { type: f.type, lastModified: f.lastModified });
      }),
    );
    window.__foFiles = files;
    window.dispatchEvent(new Event("fo-files"));
  });
})();
