(() => {
  "use strict";

  /* ---------- Configurazione invio form ----------
     endpoint: URL di una Web App Google Apps Script con doPost(e) che legge
               e.parameter.{servizio,nome,cognome,email,messaggio}.
     email:    usata come fallback (mailto) se endpoint è vuoto.
     Se entrambi sono vuoti, si apre WhatsApp con il messaggio già compilato.
     whatsapp: numero in formato internazionale, solo cifre (39 = Italia). */
  const CONFIG = {
    endpoint: "",
    email: "",
    whatsapp: "393707023996"
  };

  const $ = (s, ctx = document) => ctx.querySelector(s);
  const $$ = (s, ctx = document) => [...ctx.querySelectorAll(s)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.addEventListener("load", () => document.body.classList.add("is-loaded"));
  $("#year").textContent = new Date().getFullYear();

  /* ---------- Nav: stato scroll, hide on scroll down, progress ---------- */
  const nav = $("#nav");
  const progress = $(".progress");
  let lastY = 0;
  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    nav.classList.toggle("is-scrolled", y > 40);
    if (!nav.classList.contains("is-open")) {
      nav.classList.toggle("is-hidden", y > lastY && y > 400);
    }
    lastY = y;
    ticking = false;
  };
  window.addEventListener("scroll", () => {
    if (!ticking) { requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  onScroll();

  /* ---------- Menu mobile ---------- */
  const toggle = $(".nav__toggle");
  const setMenu = (open) => {
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Chiudi menu" : "Apri menu");
    document.body.style.overflow = open ? "hidden" : "";
  };
  toggle.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
  $$(".nav__menu a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$(".reveal");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    reveals.forEach((el) => el.classList.add("is-in"));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const siblings = [...el.parentElement.children].filter((c) => c.classList.contains("reveal"));
        el.style.transitionDelay = `${Math.min(siblings.indexOf(el), 4) * 90}ms`;
        el.classList.add("is-in");
        io.unobserve(el);
      });
    }, { threshold: 0.15, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach((el) => io.observe(el));
  }

  /* ---------- Sticky CTA mobile: visibile dopo l'hero, nascosta sul form ---------- */
  const sticky = $(".sticky-cta");
  const hero = $(".hero");
  const contact = $("#contatti");
  if ("IntersectionObserver" in window) {
    const state = { hero: true, contact: false };
    const update = () => sticky.classList.toggle("is-visible", !state.hero && !state.contact);
    new IntersectionObserver(([e]) => { state.hero = e.isIntersecting; update(); }).observe(hero);
    new IntersectionObserver(([e]) => { state.contact = e.isIntersecting; update(); }, { threshold: 0.1 }).observe(contact);
  }

  /* ---------- Bottoni percorso: preseleziona e porta al form ---------- */
  const form = $("#leadForm");
  $$("[data-plan]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const radio = form.querySelector(`input[name="servizio"][value="${btn.dataset.plan}"]`);
      if (radio) radio.checked = true;
      contact.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
      setTimeout(() => $("#nome").focus({ preventScroll: true }), reduceMotion ? 0 : 700);
    });
  });

  /* ---------- Form ---------- */
  const status = $("#formStatus");
  const submitBtn = $("#submitBtn");
  const setStatus = (msg, type) => {
    status.textContent = msg;
    status.className = `form__status${type ? ` is-${type}` : ""}`;
  };

  const validate = () => {
    let ok = true;
    $$(".field", form).forEach((f) => {
      const input = f.querySelector("input");
      if (!input) return;
      const bad = !input.checkValidity();
      f.classList.toggle("is-invalid", bad);
      if (bad) ok = false;
    });
    if (!form.querySelector('input[name="servizio"]:checked')) ok = false;
    if (!form.privacy.checked) ok = false;
    return ok;
  };

  /* ---------- Meta Pixel: evento Lead (parte solo se c'è il consenso, cioè se fbq è caricato).
     Nessun dato personale (nome/email) viene inviato a Meta. ---------- */
  const trackLead = (d, method) => {
    if (typeof window.fbq === "function") {
      window.fbq("track", "Lead", { content_name: d.servizio, content_category: method });
    }
  };

  /* Evento Contact: clic sul link WhatsApp diretto ("Preferisci scrivermi?"). */
  $$('a[href^="https://wa.me/"]').forEach((a) => a.addEventListener("click", () => {
    if (typeof window.fbq === "function") window.fbq("track", "Contact", { content_category: "whatsapp" });
  }));

  const buildText = (d) =>
    `Ciao Martina! Vorrei informazioni sul percorso ${d.servizio}.\n` +
    `Nome: ${d.nome} ${d.cognome}\nEmail: ${d.email}` +
    (d.messaggio ? `\nNote: ${d.messaggio}` : "");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!validate()) {
      setStatus("Compila i campi obbligatori e scegli un percorso.", "err");
      form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    delete data.privacy;
    submitBtn.disabled = true;
    submitBtn.textContent = "Invio in corso…";
    setStatus("");

    try {
      if (CONFIG.endpoint) {
        // no-cors: Apps Script non espone header CORS; la risposta è opaca.
        await fetch(CONFIG.endpoint, { method: "POST", mode: "no-cors", body: new URLSearchParams(data) });
        trackLead(data, "form");
        setStatus("Richiesta inviata! Ti ricontatto al più presto 💪", "ok");
        form.reset();
      } else if (CONFIG.email) {
        trackLead(data, "email");
        const subject = encodeURIComponent(`Richiesta info percorso ${data.servizio}`);
        window.location.href = `mailto:${CONFIG.email}?subject=${subject}&body=${encodeURIComponent(buildText(data))}`;
        setStatus("Si sta aprendo la tua app di posta per completare l'invio.", "ok");
      } else {
        trackLead(data, "whatsapp");
        window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(buildText(data))}`, "_blank", "noopener");
        setStatus("Si sta aprendo WhatsApp con il messaggio già pronto: premi invio per mandarlo.", "ok");
      }
    } catch (err) {
      setStatus("Qualcosa è andato storto. Riprova o scrivimi su WhatsApp.", "err");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Invia richiesta";
    }
  });

  form.addEventListener("input", (e) => {
    const f = e.target.closest(".field");
    if (f && f.classList.contains("is-invalid")) f.classList.toggle("is-invalid", !e.target.checkValidity());
  });

  /* ---------- Cookie banner / consenso Meta Pixel ----------
     Il pixel si carica solo con consenso esplicito (window.loadMetaPixel, in <head>).
     Scelta salvata per 6 mesi; rifiuto e chiusura con la X hanno lo stesso effetto. */
  const banner = $("#cookieBanner");
  const KEY = window.SF_CONSENT_KEY || "sf_consent";
  const MAX_AGE = window.SF_CONSENT_MAX_AGE || 180 * 24 * 60 * 60 * 1000;

  const readConsent = () => {
    try {
      const c = JSON.parse(localStorage.getItem(KEY) || "null");
      return c && Date.now() - c.t < MAX_AGE ? c : null;
    } catch (_) { return null; }
  };
  const saveConsent = (marketing) => {
    try { localStorage.setItem(KEY, JSON.stringify({ marketing, t: Date.now() })); } catch (_) { /* storage non disponibile */ }
  };
  const showBanner = () => { banner.hidden = false; banner.querySelector('[data-consent="accept"]').focus({ preventScroll: true }); };
  const hideBanner = () => { banner.hidden = true; };

  $$("[data-consent]", banner).forEach((btn) => {
    btn.addEventListener("click", () => {
      const accepted = btn.dataset.consent === "accept";
      const hadPixel = typeof window.fbq === "function";
      saveConsent(accepted);
      hideBanner();
      if (accepted) {
        window.loadMetaPixel && window.loadMetaPixel();
      } else if (hadPixel) {
        // Revoca dopo un consenso precedente: ricarico per scaricare il pixel dalla pagina.
        window.location.reload();
      }
    });
  });
  $("#cookieSettings").addEventListener("click", showBanner);

  if (!readConsent()) showBanner();
})();
