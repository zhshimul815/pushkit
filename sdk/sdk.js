/* PushKit SDK — zero dependencies. https://github.com/pushkit/pushkit
 *
 * Features: a floating bell subscribe widget (bottom-left or
 * bottom-right) whose card hands off to the browser's OWN permission
 * prompt — PushKit draws no fake permission UI; only the widget texts
 * are customisable (owner overrides + built-in bn/hi/es/pt), prompt A/B
 * variant, migration re-subscription (returning subscribers from another
 * provider are silently re-subscribed under this site's VAPID key when
 * permission is already granted), daily visit ping (powers win-back
 * audiences and the 180-day list cleaning), tagging, page-view trigger,
 * opt-in funnel events, subscriber timezone capture, and reader topics
 * (owner-defined topic tags the reader picks in the widget).
 */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script) return;
  var siteId = script.getAttribute("data-site-id");
  if (!siteId) return;
  var base = new URL(script.src).origin;
  var tags = {};
  try { tags = JSON.parse(localStorage.getItem("pushkit:tags") || "{}"); } catch {}
  var cfgCache = null;

  var I18N = {
    bn: { title: "আপডেট পান", body: "পুশ নোটিফিকেশনে সাবস্ক্রাইব করুন।", allow: "অনুমতি দিন", deny: "এখন নয়" },
    hi: { title: "अपडेट पाएं", body: "पुश नोटिफिकेशन के लिए सब्सक्राइब करें।", allow: "अनुमति दें", deny: "अभी नहीं" },
    es: { title: "Recibe novedades", body: "Suscríbete a las notificaciones push.", allow: "Permitir", deny: "Ahora no" },
    pt: { title: "Receba novidades", body: "Assine as notificações push.", allow: "Permitir", deny: "Agora não" },
  };

  window.PushKit = {
    tag: function (key, value) {
      tags[key] = String(value);
      try { localStorage.setItem("pushkit:tags", JSON.stringify(tags)); } catch {}
      var sub = window.PushKit._sub;
      if (sub) postTags(sub);
    },
    subscribe: function () { return subscribe(); },
    _sub: null,
  };

  function b64ToUint8(base64) {
    var pad = "=".repeat((4 - (base64.length % 4)) % 4);
    var raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function bufToB64(buf) {
    var bytes = new Uint8Array(buf), bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function getConfig() {
    if (cfgCache) return Promise.resolve(cfgCache);
    return fetch(base + "/api/public/config?siteId=" + encodeURIComponent(siteId))
      .then(function (r) { return r.json(); })
      .then(function (cfg) { cfgCache = cfg; return cfg; });
  }
  function getVariant(cfg) {
    if (!cfg.prompt.abEnabled) return null;
    try {
      var v = localStorage.getItem("pushkit:variant");
      if (v === "a" || v === "b") return v;
      v = Math.random() < 0.5 ? "a" : "b";
      localStorage.setItem("pushkit:variant", v);
      return v;
    } catch { return "a"; }
  }
  function promptTexts(cfg) {
    var p = cfg.prompt;
    var lang = (navigator.language || "en").slice(0, 2).toLowerCase();
    var t = (p.texts && p.texts[lang]) || I18N[lang] || null;
    var out = {
      title: (t && t.title) || p.title,
      body: (t && t.body) || p.body,
      allow: (t && t.allow) || p.allowLabel,
      deny: (t && t.deny) || p.denyLabel,
    };
    if (getVariant(cfg) === "b") {
      if (p.bTitle) out.title = p.bTitle;
      if (p.bBody) out.body = p.bBody;
    }
    return out;
  }

  function postTags(sub) {
    fetch(base + "/api/public/tag", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteId: siteId, endpoint: sub.endpoint, tags: tags }),
    }).catch(function () {});
  }

  var shownFired = false;
  function funnelEvent(name) {
    if (name === "shown") { if (shownFired) return; shownFired = true; }
    fetch(base + "/api/public/prompt-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteId: siteId, event: name }),
    }).catch(function () {});
  }

  function sendSubscription(sub, cfg) {
    var json = sub.toJSON();
    return fetch(base + "/api/public/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteId: siteId,
        subscription: { endpoint: sub.endpoint, keys: json.keys },
        pageUrl: location.href,
        language: navigator.language,
        tags: tags,
        variant: cfg ? getVariant(cfg) : undefined,
        timezone: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined; } catch { return undefined; } })(),
        tzOffset: -new Date().getTimezoneOffset(),
      }),
    }).then(function (res) {
      if (res && !res.ok) console.error("PushKit: subscribe request failed with status " + res.status);
      return res;
    }).catch(function (err) {
      console.error("PushKit: subscribe request failed", err);
      throw err;
    });
  }

  function visitPing(sub) {
    try {
      var today = new Date().toISOString().slice(0, 10);
      if (localStorage.getItem("pushkit:visit") === today) return;
      localStorage.setItem("pushkit:visit", today);
    } catch {}
    fetch(base + "/api/public/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ siteId: siteId, endpoint: sub.endpoint }),
    }).catch(function () {});
  }

  /* Ensure a subscription under THIS site's VAPID key. If the browser holds
   * a subscription created with a different key (e.g. the previous provider
   * after a migration), it is replaced — with permission already granted
   * this happens silently, without a new prompt. */
  function ensureSubscription(cfg) {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return Promise.resolve(null);
    return navigator.serviceWorker
      .register(script.getAttribute("data-sw-path") || "/sw.js")
      .then(function () { return navigator.serviceWorker.ready; })
      .then(function (reg) {
        return reg.pushManager.getSubscription().then(function (existing) {
          if (existing) {
            var key = existing.options && existing.options.applicationServerKey;
            if (key && bufToB64(key) === cfg.vapidPublicKey) return existing;
            return existing.unsubscribe().then(function () { return subscribeNew(reg, cfg); });
          }
          return subscribeNew(reg, cfg);
        });
      })
      .then(function (sub) {
        if (!sub) return null;
        window.PushKit._sub = sub;
        visitPing(sub);
        return sendSubscription(sub, cfg).then(function () { return sub; });
      })
      .catch(function (err) {
        console.error("PushKit: registration/subscription error", err);
        return null;
      });
  }
  function subscribeNew(reg, cfg) {
    return reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: b64ToUint8(cfg.vapidPublicKey),
    });
  }
  function subscribe() {
    return getConfig().then(function (cfg) { return ensureSubscription(cfg); });
  }

  /* Subscribe widget: a floating bell button. Clicking it opens a small
   * card with the site's own title, message and button label; clicking
   * the button starts the subscription, which shows the browser's native
   * permission prompt — its wording and design belong to the browser and
   * cannot (and should not) be restyled. The card can also open once on
   * its own, after an owner-set delay or scroll depth. */
  var BLUE = "#2196f3";
  var BELL_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5S10.5 3.17 10.5 4v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>';

  /* Reader topics: the owner defines topic names per site; readers pick
   * the ones they want. Choices are stored as tags (topic:<name> = 1/0),
   * so the composer's existing tag audience filter sends to a topic. */
  function buildTopicsPanel(cfg, opts) {
    var topics = (cfg.prompt && cfg.prompt.topics) || [];
    var panel = document.createElement("div");
    var heading = document.createElement("div");
    heading.textContent = opts.heading || "Choose your topics";
    heading.setAttribute("style", "font-weight:600;font-size:15px;margin-bottom:4px");
    panel.appendChild(heading);
    var hint = document.createElement("div");
    hint.textContent = "Only get notifications about the topics you pick.";
    hint.setAttribute("style", "font-size:13px;color:#555;margin-bottom:10px");
    panel.appendChild(hint);
    var boxes = {};
    topics.forEach(function (name) {
      var row = document.createElement("label");
      row.setAttribute("style", "display:flex;align-items:center;gap:8px;font-size:14px;padding:5px 0;cursor:pointer;text-align:left");
      var box = document.createElement("input");
      box.type = "checkbox";
      box.checked = tags["topic:" + name] === "1";
      boxes[name] = box;
      var span = document.createElement("span");
      span.textContent = name;
      row.appendChild(box); row.appendChild(span);
      panel.appendChild(row);
    });
    var save = document.createElement("button");
    save.textContent = opts.saveLabel || "Save";
    save.setAttribute("style", "display:block;width:100%;padding:10px;border:0;border-radius:8px;background:" + BLUE + ";color:#fff;font-size:14px;font-weight:600;cursor:pointer;margin-top:10px");
    save.onclick = function () {
      topics.forEach(function (name) { tags["topic:" + name] = boxes[name].checked ? "1" : "0"; });
      try { localStorage.setItem("pushkit:tags", JSON.stringify(tags)); } catch {}
      if (window.PushKit._sub) postTags(window.PushKit._sub);
      if (opts.onDone) opts.onDone();
    };
    panel.appendChild(save);
    return panel;
  }

  /* For already-subscribed readers on sites with topics: the bell opens
   * a preferences panel (topics + unsubscribe) instead of the subscribe
   * card. No notification history is shown — preferences only. */
  function showPrefsWidget(cfg) {
    if (document.getElementById("pushkit-widget")) return;
    var topics = (cfg.prompt && cfg.prompt.topics) || [];
    if (!topics.length) return;
    var side = cfg.prompt.position === "right" ? "right" : "left";
    var wrap = document.createElement("div");
    wrap.id = "pushkit-widget";
    wrap.setAttribute("style", "position:fixed;bottom:16px;" + side + ":16px;z-index:2147483646;font-family:system-ui,sans-serif");
    var card = document.createElement("div");
    card.setAttribute("style", "display:none;width:320px;max-width:calc(100vw - 32px);background:#fff;color:#111;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:20px;margin-bottom:12px");
    var panel = buildTopicsPanel(cfg, {
      heading: "Notification topics",
      saveLabel: "Save preferences",
      onDone: function () { card.style.display = "none"; },
    });
    card.appendChild(panel);
    var unsub = document.createElement("button");
    unsub.textContent = "Unsubscribe";
    unsub.setAttribute("style", "display:block;width:100%;padding:9px;border:1px solid #ddd;border-radius:8px;background:#fff;color:#b3261e;font-size:13.5px;cursor:pointer;margin-top:8px");
    unsub.onclick = function () {
      navigator.serviceWorker.ready
        .then(function (reg) { return reg.pushManager.getSubscription(); })
        .then(function (sub) { return sub ? sub.unsubscribe() : null; })
        .catch(function () {})
        .then(function () { wrap.remove(); });
    };
    card.appendChild(unsub);
    wrap.appendChild(card);
    var bell = document.createElement("button");
    bell.setAttribute("aria-label", "Notification preferences");
    bell.innerHTML = BELL_SVG;
    bell.setAttribute("style", "display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:9999px;border:0;background:" + BLUE + ";color:#fff;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.3);" + (side === "right" ? "margin-left:auto" : ""));
    bell.onclick = function () {
      var opening = card.style.display === "none";
      card.style.display = opening ? "block" : "none";
      if (opening) funnelEvent("shown");
    };
    if (cfg.prompt.bell !== false) wrap.appendChild(bell);
    document.body.appendChild(wrap);
  }

  function showWidget(cfg) {
    if (document.getElementById("pushkit-widget")) return;
    if (!("Notification" in window) || Notification.permission !== "default") return;
    var p = cfg.prompt, t = promptTexts(cfg);
    var side = p.position === "right" ? "right" : "left";

    var wrap = document.createElement("div");
    wrap.id = "pushkit-widget";
    wrap.setAttribute("style", "position:fixed;bottom:16px;" + side + ":16px;z-index:2147483646;font-family:system-ui,sans-serif");

    var card = document.createElement("div");
    card.setAttribute("style", "display:none;width:320px;max-width:calc(100vw - 32px);background:#fff;color:#111;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:20px;margin-bottom:12px;text-align:center");
    var close = document.createElement("button");
    close.setAttribute("aria-label", "Close");
    close.textContent = "\u00d7";
    close.setAttribute("style", "float:right;margin:-8px -8px 0 0;width:28px;height:28px;border:0;background:transparent;color:#888;font-size:18px;cursor:pointer;line-height:1");
    close.onclick = function () {
      card.style.display = "none";
      funnelEvent("dismissed");
      try { localStorage.setItem("pushkit:dismissed", "1"); } catch {}
    };
    card.appendChild(close);
    if (p.iconUrl) {
      var img = document.createElement("img");
      img.src = p.iconUrl; img.alt = "";
      img.setAttribute("style", "width:44px;height:44px;border-radius:10px;margin-bottom:8px");
      card.appendChild(img);
    }
    var title = document.createElement("div");
    title.textContent = t.title;
    title.setAttribute("style", "font-weight:600;font-size:15px");
    var body = document.createElement("div");
    body.textContent = t.body;
    body.setAttribute("style", "font-size:13.5px;color:#555;margin:6px 0 14px");
    var allow = document.createElement("button");
    allow.textContent = t.allow;
    allow.setAttribute("style", "display:block;width:100%;padding:11px;border:0;border-radius:8px;background:" + BLUE + ";color:#fff;font-size:14px;font-weight:600;letter-spacing:.02em;cursor:pointer");
    allow.onclick = function () {
      subscribe().then(function (sub) {
        if (Notification.permission === "granted" && sub && ((cfg.prompt.topics || []).length)) {
          // Subscribed — offer topic choices right inside the card.
          card.innerHTML = "";
          card.style.display = "block";
          card.appendChild(buildTopicsPanel(cfg, {
            heading: "You're subscribed",
            saveLabel: "Done",
            onDone: function () { wrap.remove(); },
          }));
          return;
        }
        card.style.display = "none";
        if (Notification.permission !== "default") wrap.remove();
      });
    };
    card.appendChild(title); card.appendChild(body); card.appendChild(allow);
    wrap.appendChild(card);

    var bell = document.createElement("button");
    bell.setAttribute("aria-label", t.title);
    bell.innerHTML = BELL_SVG;
    bell.setAttribute("style", "display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:9999px;border:0;background:" + BLUE + ";color:#fff;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.3);" + (side === "right" ? "margin-left:auto" : ""));
    bell.onclick = function () {
      card.style.display = card.style.display === "none" ? "block" : "none";
    };
    if (cfg.prompt.bell !== false) wrap.appendChild(bell);
    document.body.appendChild(wrap);
    scheduleAutoOpen(cfg, card);
  }

  /* The site owner can have the card open on its own: after a delay in
   * seconds, or when the reader scrolls past a percentage of the page.
   * It opens at most once — closing it (or subscribing) stops all
   * future automatic openings for that reader; the bell stays for
   * manual opens. */
  function scheduleAutoOpen(cfg, card) {
    var dismissed = false;
    try { dismissed = !!localStorage.getItem("pushkit:dismissed"); } catch {}
    if (dismissed) return;
    var opened = false;
    function open() {
      if (opened) return;
      opened = true;
      if (Notification.permission !== "default") return;
      card.style.display = "block";
      funnelEvent("shown");
    }
    var p = cfg.prompt;
    if (p.pageviews) {
      // Page-view trigger: this load counts as one view (persisted
      // across visits); the card opens on the view that reaches N.
      var views = 0;
      try {
        views = Number(localStorage.getItem("pushkit:views") || 0) + 1;
        localStorage.setItem("pushkit:views", String(views));
      } catch {}
      if (views >= p.pageviews) setTimeout(open, 1000);
    } else if (p.scrollPercent) {
      addEventListener("scroll", function () {
        var max = document.documentElement.scrollHeight - innerHeight;
        if (max > 0 && (scrollY / max) * 100 >= p.scrollPercent) open();
      }, { passive: true });
    } else if (typeof p.delaySeconds === "number") {
      setTimeout(open, Math.max(0, p.delaySeconds) * 1000);
    }
  }

  function init() {
    getConfig()
      .then(function (cfg) {
        if (!cfg || !cfg.prompt) return;
        // Already granted: sync / migrate the subscription and ping the visit.
        if (Notification.permission === "granted") {
          ensureSubscription(cfg).then(function () { showPrefsWidget(cfg); });
          return;
        }
        // Otherwise the bell widget waits for the reader's click.
        if (document.body) showWidget(cfg);
        else document.addEventListener("DOMContentLoaded", function () { showWidget(cfg); });
      })
      .catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
