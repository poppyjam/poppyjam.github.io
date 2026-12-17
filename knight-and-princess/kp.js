/* kp.js: the Knight & Princess page.
   - beta email capture -> the kp-beta-join edge function (supabase/functions/kp-beta-join),
     which adds the address to public.beta_signups (source 'knight-and-princess') and sends
     a new signup one welcome email with the TestFlight link.
   - TestFlight / App Store links from the two constants below (the ONLY place they live)
   - scroll reveal + clip playback: videos load + play only while on screen
   Classic script (not a module), matches the rest of the site. */
(function () {
  /* ---------------------------------------------------------------- links
     Public TestFlight link. Placeholder until Ben confirms it's the one to publish;
     swap it here and every "Play now on TestFlight" button follows. Set to "" to hide them. */
  var TESTFLIGHT_URL = "https://testflight.apple.com/join/Yw9TYPxF";
  /* App Store listing. null = the badge shows "Coming soon" (dashed, not a link).
     When the app is live, paste the apps.apple.com URL here. */
  var APP_STORE_URL = null;

  document.documentElement.classList.add("kp-js");
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll("[data-testflight]").forEach(function (a) {
    if (!TESTFLIGHT_URL) { a.remove(); return; }
    a.href = TESTFLIGHT_URL;
    a.target = "_blank";
    a.rel = "noopener";
  });
  document.querySelectorAll("[data-appstore]").forEach(function (a) {
    if (APP_STORE_URL) {
      a.href = APP_STORE_URL;
      a.target = "_blank";
      a.rel = "noopener";
      a.setAttribute("aria-label", "Download on the App Store");
      var l = a.querySelector("[data-appstore-label]");
      if (l) l.textContent = "Download";
    } else {
      a.classList.add("is-soon");
      a.removeAttribute("href");
      a.setAttribute("role", "img");
    }
  });

  /* ---------------------------------------------------------------- beta signup */
  var JOIN_URL = "https://bfbhkjydbnsttgfngnnl.supabase.co/functions/v1/kp-beta-join";
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  function done(form, text) {
    // both forms (hero + footer) flip together: one signup, one page
    document.querySelectorAll("[data-kp-form]").forEach(function (f) {
      f.classList.add("is-done");
      var m = f.querySelector(".kp-form__msg");
      m.className = "kp-form__msg is-ok";
      m.textContent = text;
    });
  }

  document.querySelectorAll("[data-kp-form]").forEach(function (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var input = form.querySelector("input[type=email]");
      var btn = form.querySelector("button[type=submit]");
      var msg = form.querySelector(".kp-form__msg");
      var email = (input.value || "").trim();
      msg.className = "kp-form__msg";
      if (!EMAIL.test(email)) { msg.textContent = "That email doesn't look quite right."; input.focus(); return; }
      if (!JOIN_URL) { msg.textContent = "Couldn't reach the list just now. Try again in a moment?"; return; }
      btn.disabled = true;
      btn.textContent = "Joining…";
      try {
        var r = await fetch(JOIN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.toLowerCase() }),
        });
        // new or already on the list: same happy ending (the function answers 200 for both)
        if (r.ok) {
          done(form, "You're on the list. Figaro will be in touch ✦");
          return;
        }
        if (r.status === 400) {
          btn.disabled = false;
          btn.textContent = "Join the beta";
          msg.textContent = "That email doesn't look quite right.";
          input.focus();
          return;
        }
        throw new Error("http " + r.status);
      } catch (_) {
        btn.disabled = false;
        btn.textContent = "Join the beta";
        msg.textContent = "That didn't go through. Try again?";
      }
    });
  });

  /* ---------------------------------------------------------------- reveal */
  var reveals = document.querySelectorAll(".kp-reveal");
  if (!("IntersectionObserver" in window) || reduce) {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); ro.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    reveals.forEach(function (el) { ro.observe(el); });
  }

  /* ---------------------------------------------------------------- clips
     preload=none + data-src: nothing downloads until a clip is near the viewport.
     Plays while visible, pauses when scrolled away. Reduced motion: posters only,
     tap a clip to play it. */
  var vids = document.querySelectorAll("video[data-src]");
  function load(v) {
    if (v.dataset.loaded) return;
    v.dataset.loaded = "1";
    v.src = v.dataset.src;
  }
  function play(v) {
    load(v);
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }
  if (reduce || !("IntersectionObserver" in window)) {
    vids.forEach(function (v) {
      v.addEventListener("click", function () { v.paused ? play(v) : v.pause(); });
    });
  } else {
    var near = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { load(en.target); near.unobserve(en.target); } });
    }, { rootMargin: "400px 0px" });
    var vis = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.isIntersecting ? play(en.target) : en.target.pause(); });
    }, { threshold: 0.35 });
    vids.forEach(function (v) { near.observe(v); vis.observe(v); });
  }
})();
