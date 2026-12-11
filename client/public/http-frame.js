/* Sender for the HTTP client tool. Loaded only by /http-frame.html. */
(function () {
  "use strict";
  // Only the page that embeds this frame, on this site, may use it.
  if (window.parent === window) return;
  var site = location.origin;
  var running = {};

  function reply(msg, transfer) {
    window.parent.postMessage(msg, site, transfer || []);
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || event.origin !== site) return;
    var m = event.data || {};
    // The page asks once it's listening: the first "ready" can arrive before that.
    if (m.type === "ping") return reply({ type: "ready" });
    if (m.type === "cancel" && running[m.id]) {
      running[m.id].abort("aborted");
      return;
    }
    if (m.type !== "send") return;
    send(m);
  });

  function send(m) {
    var ctrl = new AbortController();
    running[m.id] = ctrl;
    var timedOut = false;
    var timer = m.timeoutMs > 0 ? setTimeout(function () { timedOut = true; ctrl.abort("timeout"); }, m.timeoutMs) : 0;
    var body;
    if (m.multipart) {
      body = new FormData();
      m.multipart.forEach(function (p) {
        if (p[1] instanceof Blob) body.append(p[0], p[1], p[2] || "file");
        else body.append(p[0], p[1]);
      });
    } else if (m.body !== undefined && m.body !== null) body = m.body;
    var start = performance.now();
    var init = {
      method: m.method,
      headers: m.headers,
      body: body,
      redirect: m.follow ? "follow" : "manual",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: ctrl.signal,
    };
    fetch(m.url, init)
      .then(function (res) {
        var ttfb = performance.now() - start;
        var headers = [];
        res.headers.forEach(function (v, k) { headers.push([k, v]); });
        return res.arrayBuffer().then(function (buf) {
          reply({
            type: "response",
            id: m.id,
            status: res.status,
            statusText: res.statusText,
            url: res.url,
            redirected: res.redirected,
            kind: res.type,
            headers: headers,
            body: buf,
            ms: performance.now() - start,
            ttfb: ttfb,
          }, [buf]);
        });
      })
      .catch(function (err) {
        var kind = timedOut ? "timeout" : ctrl.signal.aborted ? "aborted" : "network";
        reply({ type: "error", id: m.id, kind: kind, message: String((err && err.message) || err), ms: performance.now() - start });
      })
      .finally(function () {
        clearTimeout(timer);
        delete running[m.id];
      });
  }

  reply({ type: "ready" });
})();
