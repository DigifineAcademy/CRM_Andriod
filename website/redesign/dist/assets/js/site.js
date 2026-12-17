/* Digifine Academy — site behaviour. No dependencies. */
(function () {
  "use strict";
  var CFG = window.DIGIFINE || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- Attribution: first touch, 90 days (same keys the CRM expects) ---------- */
  var KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "keyword", "gclid", "gbraid", "wbraid", "fbclid", "click_id"];
  var q = new URLSearchParams(location.search);
  KEYS.forEach(function (k) {
    if (q.get(k) && !stored(k)) try { localStorage.setItem("dfa_" + k, JSON.stringify({ v: q.get(k), t: Date.now() })); } catch (e) {}
  });
  try { if (!sessionStorage.getItem("dfa_landing")) sessionStorage.setItem("dfa_landing", location.href); } catch (e) {}
  function stored(k) { try { var x = JSON.parse(localStorage.getItem("dfa_" + k)); return x && Date.now() - x.t < 90 * 864e5 ? x.v : null; } catch (e) { return null; } }
  function cookie(n) { var m = document.cookie.match("(^|;)\\s*" + n + "=([^;]+)"); return m ? m[2] : null; }

  /* ---------- Analytics hook (GA4 / Meta pixel if present) ---------- */
  function track(event, params) {
    params = params || {};
    if (window.gtag) window.gtag("event", event, params);
    if (window.fbq && event === "generate_lead") window.fbq("track", "Lead", params);
    if (window.dataLayer) window.dataLayer.push(Object.assign({ event: event }, params));
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[href^='tel:'], a[href*='wa.me']");
    if (a) track(a.href.indexOf("tel:") === 0 ? "click_call" : "click_whatsapp", { location: a.dataset.loc || "page" });
  });

  /* ---------- Header ---------- */
  var header = $(".header");
  var onScroll = function () { if (header) header.classList.toggle("scrolled", scrollY > 8); };
  addEventListener("scroll", onScroll, { passive: true }); onScroll();
  var burger = $(".burger"), nav = $(".nav");
  if (burger) burger.addEventListener("click", function () {
    var open = nav.classList.toggle("open");
    burger.setAttribute("aria-expanded", open);
    document.body.style.overflow = open ? "hidden" : "";
  });
  $$(".has-mega > button").forEach(function (b) {
    b.addEventListener("click", function () {
      var p = b.parentElement, o = p.classList.toggle("open");
      b.setAttribute("aria-expanded", o);
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { $$(".has-mega.open").forEach(function (m) { m.classList.remove("open"); }); closeModal(); }
  });

  /* ---------- Reveal on scroll + counters ---------- */
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add("in");
        var c = en.target.querySelector("[data-count]") || (en.target.dataset.count ? en.target : null);
        if (c && !c.dataset.done) countUp(c);
        io.unobserve(en.target);
      });
    }, { threshold: .15, rootMargin: "0px 0px -40px 0px" });
    $$(".reveal").forEach(function (el) { io.observe(el); });
  } else $$(".reveal").forEach(function (el) { el.classList.add("in"); });
  function countUp(el) {
    el.dataset.done = 1;
    var end = parseFloat(el.dataset.count), suf = el.dataset.suffix || "", t0 = null, dur = 1400, dec = end % 1 ? 1 : 0;
    function f(t) { t0 = t0 || t; var p = Math.min(1, (t - t0) / dur), v = end * (1 - Math.pow(1 - p, 3)); el.textContent = (dec ? v.toFixed(1) : Math.round(v).toLocaleString("en-IN")) + suf; if (p < 1) requestAnimationFrame(f); }
    requestAnimationFrame(f);
  }

  /* ---------- Horizontal scrollers (placed students) ---------- */
  $$("[data-scroll]").forEach(function (b) {
    b.addEventListener("click", function () {
      var sc = b.closest("section").querySelector("[data-scroller]");
      if (sc) sc.scrollBy({ left: parseInt(b.dataset.scroll, 10) * sc.clientWidth * 0.8, behavior: "smooth" });
    });
  });

  /* ---------- Program filters ---------- */
  $$("[data-filter-group]").forEach(function (g) {
    var btns = $$(".filter", g), list = document.getElementById(g.dataset.filterGroup);
    btns.forEach(function (b) {
      b.addEventListener("click", function () {
        btns.forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
        $$("[data-track]", list).forEach(function (c) { c.hidden = b.dataset.f !== "all" && c.dataset.track !== b.dataset.f; });
      });
    });
  });

  /* ---------- Enquiry forms ---------- */
  function waUrl(text) { return "https://wa.me/" + CFG.whatsapp + "?text=" + encodeURIComponent(text); }
  function cleanPhone(v) { return String(v || "").replace(/[^\d]/g, "").replace(/^(91|0)(?=\d{10}$)/, ""); }

  $$("form.enquiry").forEach(function (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = $(".form-msg", form); if (msg) { msg.className = "form-msg"; msg.textContent = ""; }
      var f = new FormData(form), body = {};
      f.forEach(function (v, k) { body[k] = typeof v === "string" ? v.trim() : v; });
      var phone = cleanPhone(body.phone);
      if (!body.name || body.name.length < 2) return fail("Please enter your name.");
      if (!/^[6-9]\d{9}$/.test(phone)) return fail("Please enter a valid 10-digit mobile number.");
      if (form.querySelector("[name=consent]") && !body.consent) return fail("Please tick the consent box so our counsellor can contact you.");
      body.phone = "+91" + phone;
      body.consent = !!body.consent;
      // Campus decides which CRM organization receives the lead
      var campus = (CFG.campuses || {})[body.campus] || null;
      if (campus) { body.org = campus.org; body.branch = campus.branch; }
      if (body.mode === "Online") body.mode = "ONLINE"; else if (body.mode === "Classroom") body.mode = "OFFLINE"; else delete body.mode;
      KEYS.forEach(function (k) { var v = stored(k); if (v) body[k] = v; });
      body.fbp = cookie("_fbp"); body.fbc = cookie("_fbc");
      try { body.landing_page = sessionStorage.getItem("dfa_landing") || location.href; } catch (e) { body.landing_page = location.href; }
      body.source = "website";
      body.message = [body.message, body.campus ? "Campus: " + body.campus : null, "Form: " + (form.dataset.form || "enquiry") + " on " + location.pathname].filter(Boolean).join("\n");
      delete body.campus;

      var btn = $("button[type=submit]", form), label = btn.innerHTML;
      btn.disabled = true; btn.innerHTML = "Sending…";

      var done = function (viaWhatsApp) {
        track("generate_lead", { form: form.dataset.form || "enquiry", course: body.course || "" });
        try { sessionStorage.setItem("dfa_lead", JSON.stringify({ name: body.name.split(" ")[0], course: body.course || "" })); } catch (e) {}
        if (form.dataset.redirect !== "no" && !viaWhatsApp) { location.href = CFG.thankYou || "/thank-you.html"; return; }
        form.innerHTML = '<div class="form-done"><div class="tick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M5 12l5 5L20 7"/></svg></div><h3>Thank you, ' + escapeHtml(body.name.split(" ")[0]) + '!</h3><p class="muted">A Digifine counsellor will call you shortly' + (viaWhatsApp ? " — we've also opened WhatsApp so you can chat with us right away." : ".") + '</p></div>';
      };

      if (!CFG.endpoint) return whatsappFallback();
      fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); done(false); })
        .catch(whatsappFallback);

      // If the website backend is down, the lead still reaches the team on WhatsApp.
      function whatsappFallback() {
        var text = "Hi Digifine Academy, I'd like to know more.\nName: " + body.name + "\nMobile: " + body.phone + (body.course ? "\nProgram: " + body.course : "") + (body.city ? "\nCity: " + body.city : "");
        window.open(waUrl(text), "_blank", "noopener");
        done(true);
      }
      function fail(t) { if (msg) { msg.className = "form-msg err"; msg.textContent = t; } else alert(t); }
    });
  });
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // Personalise the thank-you page
  var ty = $("[data-thanks-name]");
  if (ty) try { var L = JSON.parse(sessionStorage.getItem("dfa_lead")); if (L && L.name) ty.textContent = ", " + L.name; } catch (e) {}

  /* ---------- Program finder quiz ---------- */
  var quiz = $("#quiz");
  if (quiz) {
    var answers = {}, qs = $$(".q", quiz), bar = $(".quiz-progress i", quiz), i = 0;
    var show = function (n) { qs.forEach(function (x, k) { x.classList.toggle("active", k === n); }); bar.style.width = Math.round(n / (qs.length - 1) * 100) + "%"; };
    $$(".opt", quiz).forEach(function (o) {
      o.addEventListener("click", function () {
        var qEl = o.closest(".q");
        $$(".opt", qEl).forEach(function (x) { x.classList.remove("sel"); });
        o.classList.add("sel");
        answers[qEl.dataset.key] = o.dataset.v;
        setTimeout(function () { i = Math.min(i + 1, qs.length - 1); if (i === qs.length - 1) result(); show(i); }, 260);
      });
    });
    $$("[data-quiz-back]", quiz).forEach(function (b) { b.addEventListener("click", function () { i = 0; answers = {}; $$(".opt", quiz).forEach(function (x) { x.classList.remove("sel"); }); show(0); }); });
    function result() {
      var R = CFG.quiz || {}, key = answers.interest || "marketing", r = R[key] || R.marketing;
      if (answers.stage === "working" && r.alt) r = Object.assign({}, r, r.alt);
      $("[data-r-title]", quiz).textContent = r.title;
      $("[data-r-why]", quiz).textContent = r.why;
      $("[data-r-link]", quiz).href = r.url;
      var sel = $("select[name=course]", quiz); if (sel) sel.value = r.course;
      track("quiz_complete", { interest: key, stage: answers.stage || "" });
    }
    show(0);
  }

  /* ---------- Modal (brochure / counselling) ---------- */
  var modal = $("#lead-modal"), lastFocus;
  function openModal(opts) {
    if (!modal) return;
    opts = opts || {};
    lastFocus = document.activeElement;
    if (opts.title) $("[data-modal-title]", modal).textContent = opts.title;
    var sel = $("select[name=course]", modal); if (sel && opts.course) sel.value = opts.course;
    var ft = $("input[name=form_type]", modal); if (ft) ft.value = opts.kind || "counselling";
    $("form", modal).dataset.form = opts.kind || "modal";
    modal.classList.add("open"); modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    setTimeout(function () { var f = $("input[name=name]", modal); if (f) f.focus(); }, 200);
    try { sessionStorage.setItem("dfa_modal_seen", "1"); } catch (e) {}
    track("open_form", { kind: opts.kind || "modal" });
  }
  function closeModal() {
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open"); modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-open-modal]");
    if (t) { e.preventDefault(); openModal({ kind: t.dataset.openModal, title: t.dataset.title, course: t.dataset.course }); return; }
    if (e.target === modal || e.target.closest(".modal-x")) closeModal();
  });

  // Gentle, once-per-session prompts: desktop exit intent, or after 40s of reading on any device.
  var seen = function () { try { return sessionStorage.getItem("dfa_modal_seen") || sessionStorage.getItem("dfa_lead"); } catch (e) { return true; } };
  if (modal && !document.body.dataset.noPopup) {
    document.addEventListener("mouseout", function (e) {
      if (!e.relatedTarget && e.clientY < 8 && !seen() && scrollY > 400) openModal({ kind: "exit_brochure", title: "Before you go — get the brochure & fee details" });
    });
    setTimeout(function () { if (!seen() && !document.querySelector(".modal.open") && scrollY > 600) openModal({ kind: "timed_counselling", title: "Not sure which program fits? Talk to a counsellor — free." }); }, 40000);
  }

  /* ---------- WhatsApp tooltip ---------- */
  var tip = $(".fab-tip");
  if (tip) { setTimeout(function () { tip.classList.add("show"); }, 6000); setTimeout(function () { tip.classList.remove("show"); }, 14000); }
})();

/* ---------- Hero videos: click-to-play, loads nothing until pressed ---------- */
(function () {
  function track(name, p) { try { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: name }, p || {})); } catch (e) {} }
  document.querySelectorAll("[data-video]").forEach(function (box) {
    var frame = box.querySelector(".hvid-frame"), play = box.querySelector(".hvid-play");
    function startReel() { box.classList.remove("reel"); void box.offsetWidth; box.classList.add("reel", "playing"); }
    play.addEventListener("click", function () {
      var yt = box.dataset.yt, mp4 = box.dataset.mp4;
      track("video_play", { video: box.dataset.title, kind: yt ? "youtube" : mp4 ? "mp4" : "highlights" });
      if (yt) {
        var f = document.createElement("iframe");
        f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(yt) + "?autoplay=1&rel=0&modestbranding=1";
        f.title = box.dataset.title; f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; f.allowFullscreen = true;
        frame.appendChild(f); box.classList.add("playing");
      } else if (mp4) {
        var v = document.createElement("video");
        v.src = mp4; v.controls = true; v.autoplay = true; v.playsInline = true;
        frame.appendChild(v); box.classList.add("playing");
      } else startReel();
    });
    var r = box.querySelector("[data-replay]"); if (r) r.addEventListener("click", startReel);
  });
})();

/* ---------- Next-batch countdown + curriculum stage highlight ---------- */
(function () {
  document.querySelectorAll("[data-countdown]").forEach(function (el) {
    var end = new Date(el.dataset.countdown + "T09:00:00+05:30").getTime();
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function tick() {
      var s = Math.floor((end - Date.now()) / 1000);
      if (s <= 0) { el.hidden = true; return; }
      el.hidden = false;
      el.querySelector("[data-d]").textContent = pad(Math.floor(s / 86400));
      el.querySelector("[data-h]").textContent = pad(Math.floor(s % 86400 / 3600));
      el.querySelector("[data-m]").textContent = pad(Math.floor(s % 3600 / 60));
      el.querySelector("[data-s]").textContent = pad(s % 60);
      setTimeout(tick, 1000);
    }
    tick();
  });
  var links = document.querySelectorAll(".stage-nav a"), stages = document.querySelectorAll(".stage");
  if (links.length) {
    var raf = 0;
    var mark = function () {
      raf = 0; var cur = 0;
      stages.forEach(function (st, k) { if (st.getBoundingClientRect().top < window.innerHeight * 0.45) cur = k; });
      links.forEach(function (a, k) { a.classList.toggle("on", k === cur); });
    };
    addEventListener("scroll", function () { if (!raf) raf = requestAnimationFrame(mark); }, { passive: true });
    mark();
  }
})();
