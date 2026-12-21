/**
 * Development-only safety net for the authentication diagnostic page.
 *
 * Plain browser script, shipped inside the page's own HTML so it runs without
 * the app's scripts, stylesheet, layouts, theme or sign-in providers. When the
 * diagnostic page is not actually painted, it draws a standalone panel that
 * says so and why. It opens no connection and never reads a session or token.
 */
export const DIAGNOSTIC_PATH = "/chatroom/dev/secure-auth-test";
export const DIAGNOSTIC_MARKER = "data-secure-auth-diagnostic";

export const DIAGNOSTIC_WATCHDOG_SCRIPT = `(function () {
  var PATH = ${JSON.stringify(DIAGNOSTIC_PATH)};
  var MARK = ${JSON.stringify(DIAGNOSTIC_MARKER)};
  var w = window, d = document;
  if (w.__yzDiagnosticWatchdog || location.pathname !== PATH) return;
  w.__yzDiagnosticWatchdog = true;
  var errors = [], misses = 0, panel = null, timer = null, shown = "";
  function safe(value) {
    return String(value == null ? "unknown error" : value)
      .replace(/eyJ[\\w-]+\\.[\\w-]+\\.[\\w-]*/g, "[redacted]")
      .replace(/[A-Za-z0-9_-]{40,}/g, "[redacted]")
      .slice(0, 200);
  }
  function note(value) {
    var text = safe(value);
    if (errors.indexOf(text) < 0 && errors.length < 3) errors.push(text);
  }
  function onError(event) { note(event && (event.message || (event.error && event.error.message))); }
  function onRejection(event) { note(event && event.reason && (event.reason.message || event.reason)); }
  w.addEventListener("error", onError);
  w.addEventListener("unhandledrejection", onRejection);
  function label(el) {
    var cls = typeof el.className === "string" ? el.className.split(" ")[0] : "";
    return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (cls ? "." + cls : "");
  }
  // Returns "" when the diagnostic page is really painted, else the reason.
  function problem() {
    var nodes = d.querySelectorAll("[" + MARK + "]");
    if (!nodes.length) return "The diagnostic page was never drawn into the document.";
    var reason = "";
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i], rect = el.getBoundingClientRect(), style = getComputedStyle(el);
      if (style.visibility !== "visible") { reason = "The page is hidden (visibility: " + style.visibility + ")."; continue; }
      var hidden = "";
      for (var a = el; a && a.nodeType === 1; a = a.parentElement) {
        var s = getComputedStyle(a);
        if (s.display === "none") hidden = label(a) + " is not displayed";
        else if (parseFloat(s.opacity) === 0) hidden = label(a) + " is fully transparent";
        if (hidden) break;
      }
      if (hidden) { reason = "The page is hidden: " + hidden + "."; continue; }
      if (rect.width < 1 || rect.height < 1) { reason = "The page has no visible size."; continue; }
      var title = el.querySelector("h1");
      if (title && d.elementFromPoint) {
        var box = title.getBoundingClientRect();
        var top = d.elementFromPoint(box.left + Math.min(8, box.width / 2), box.top + box.height / 2);
        if (top && top !== el && !el.contains(top) && box.top >= 0 && box.top < w.innerHeight) {
          reason = "The page is covered by " + label(top) + ".";
          continue;
        }
      }
      return "";
    }
    return reason;
  }
  function line(tag, text, css) {
    var el = d.createElement(tag);
    el.textContent = text;
    el.setAttribute("style", "margin:0 0 12px;" + (css || ""));
    return el;
  }
  function button(text, action) {
    var el = line("button", text, "margin:8px 12px 0 0;padding:8px 14px;border:1px solid #8b93c9;border-radius:6px;background:#2a3166;color:#ffffff;font:inherit;cursor:pointer;");
    el.type = "button";
    el.onclick = action;
    return el;
  }
  function hide() { if (panel) { panel.remove(); panel = null; shown = ""; } }
  function show(reason) {
    hide();
    shown = reason + errors.join();
    panel = d.createElement("div");
    panel.setAttribute("data-secure-auth-fallback", "");
    panel.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;overflow:auto;box-sizing:border-box;padding:32px 24px;background:#101426;color:#f4f5fb;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;visibility:visible;opacity:1;display:block;");
    panel.appendChild(line("p", "Development only · standalone fallback", "font-size:13px;color:#aab1e0;"));
    panel.appendChild(line("h1", "Secure WebSocket authentication test", "font-size:24px;font-weight:700;"));
    panel.appendChild(line("p", "Session: not checked. The diagnostic page did not appear, so no session was read and no connection has been opened."));
    var alert = line("p", "Reason: " + reason, "padding:12px;border:1px solid #c98b8b;border-radius:6px;background:#2b1620;");
    alert.setAttribute("role", "alert");
    panel.appendChild(alert);
    for (var i = 0; i < errors.length; i++) panel.appendChild(line("p", "Page error: " + errors[i]));
    panel.appendChild(line("p", "Details: page parts " + d.body.children.length + ", style sheets " + d.styleSheets.length + ", app scripts " + (d.querySelector("[" + MARK + "='page']") ? "started" : "not confirmed") + ".", "font-size:13px;color:#aab1e0;"));
    panel.appendChild(button("Reload this page", function () { location.reload(); }));
    panel.appendChild(button("Check again", function () { misses = 0; hide(); check(); }));
    d.documentElement.appendChild(panel);
  }
  function stop() {
    hide();
    clearInterval(timer);
    w.removeEventListener("error", onError);
    w.removeEventListener("unhandledrejection", onRejection);
    w.__yzDiagnosticWatchdog = false;
  }
  function check() {
    if (location.pathname !== PATH) return stop();
    var reason;
    // The fallback itself must not count as something covering the page.
    if (panel) panel.style.display = "none";
    try { reason = problem(); } catch (error) { reason = "The page could not be inspected: " + safe(error && error.message); }
    if (panel) panel.style.display = "block";
    if (!reason) { misses = 0; return hide(); }
    misses += 1;
    // Two misses in a row, so a normal first paint never flashes the fallback.
    if (misses >= 2 && shown !== reason + errors.join()) show(reason);
  }
  timer = setInterval(check, 1500);
})();`;
