(() => {
  "use strict";

  const DIR = "../assets/private/";
  const SK = "k";
  const $ = (id) => document.getElementById(id);
  const form = $("f");
  if (!form) return;

  const gate = $("gate"), content = $("content"), input = $("k"), msg = $("msg"), go = $("go"), goT = $("go-t");
  const lang = document.documentElement.lang === "en" ? "en" : "es";
  const T = form.dataset;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const baseTitle = document.title;

  let man = null;       // parametros publicos
  let gen = 0;          // contador para descartar cargas viejas
  let abortCtl = null;  // aborta la descarga del video
  let posterURL = null, videoURL = null;

  const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const b64e = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

  function setMsg(t) { msg.textContent = t || ""; }
  function setBusy(b) {
    go.disabled = b;
    input.readOnly = b;
    go.setAttribute("aria-busy", b ? "true" : "false");
    goT.textContent = b ? T.busy : T.go;
    const old = go.querySelector(".spin");
    if (b && !old) { const s = document.createElement("span"); s.className = "spin"; s.setAttribute("aria-hidden", "true"); go.insertBefore(s, goT); }
    if (!b && old) old.remove();
  }

  async function loadManifest() {
    if (man) return man;
    const r = await fetch(DIR + "m.json");
    if (!r.ok) throw new Error("net");
    man = await r.json();
    return man;
  }

  async function deriveRaw(pass) {
    const m = await loadManifest();
    const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: b64d(m.salt), iterations: m.it }, base, 256);
    return new Uint8Array(bits);
  }

  function importKey(raw) { return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]); }

  // Devuelve los datos o lanza Error("bad") / Error("net")
  async function openData(key) {
    const m = await loadManifest();
    let buf;
    try {
      const r = await fetch(DIR + "a.bin");
      if (!r.ok) throw new Error("net");
      buf = await r.arrayBuffer();
    } catch (e) { throw new Error("net"); }
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(m.a.iv) }, key, buf);
      return JSON.parse(dec.decode(plain));
    } catch (e) { throw new Error("bad"); }
  }

  /* ---------- render (solo textContent) ---------- */
  function render(data) {
    const t = data[lang];
    content.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t[el.dataset.t] || ""; });
    const req = $("req"); req.replaceChildren();
    (t.req_parrafos || []).forEach((p) => { const e = document.createElement("p"); e.textContent = p; req.appendChild(e); });
    const lista = $("lista"); lista.replaceChildren();
    (t.lista || []).forEach((txt, i) => {
      const row = document.createElement("div"); row.className = "first-badge";
      const n = document.createElement("span"); n.className = "first-number"; n.textContent = String(i + 1);
      const d = document.createElement("div"); d.className = "text-sm text-slate-200 leading-relaxed"; d.textContent = txt;
      row.append(n, d); lista.appendChild(row);
    });
    document.title = t.titulo + " | Orugga";
  }

  /* ---------- video ---------- */
  function setProgress(frac, label) {
    const pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
    $("pfill").style.width = pct + "%";
    $("pbar").setAttribute("aria-valuenow", String(pct));
    $("pbar").setAttribute("aria-label", label);
    $("ptxt").textContent = label + " " + pct + " %";
  }

  function freeMedia() {
    if (abortCtl) { abortCtl.abort(); abortCtl = null; }
    const v = $("v");
    v.pause();
    v.removeAttribute("src");
    v.removeAttribute("poster");
    v.controls = false;
    v.load();
    if (videoURL) { URL.revokeObjectURL(videoURL); videoURL = null; }
    if (posterURL) { URL.revokeObjectURL(posterURL); posterURL = null; }
  }

  async function loadVideo(key, data, my) {
    const t = data[lang], v = $("v"), verr = $("verr");
    verr.hidden = true; verr.textContent = "";
    $("prog").hidden = false;
    posterURL = URL.createObjectURL(new Blob([b64d(data.poster)], { type: "image/jpeg" }));
    v.poster = posterURL;
    setProgress(0, t.video_cargando);
    const m = await loadManifest();
    const total = m.b.n;
    abortCtl = new AbortController();
    try {
      const r = await fetch(DIR + "b.bin", { signal: abortCtl.signal });
      if (!r.ok || !r.body) throw new Error("net");
      const all = new Uint8Array(total);
      const rd = r.body.getReader();
      let got = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        if (got + value.length > total) throw new Error("net");
        all.set(value, got); got += value.length;
        if (my !== gen) return;
        setProgress(got / total, t.video_cargando);
      }
      if (got !== total) throw new Error("net");
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(m.b.iv) }, key, all);
      if (my !== gen) return;
      videoURL = URL.createObjectURL(new Blob([plain], { type: "video/mp4" }));
      v.src = videoURL;
      v.controls = true;
      $("prog").hidden = true;
    } catch (e) {
      if (my !== gen || (e && e.name === "AbortError")) return;
      $("prog").hidden = true;
      verr.textContent = t.video_error;
      verr.hidden = false;
    } finally { abortCtl = null; }
  }

  /* ---------- flujo ---------- */
  async function unlock(raw, fromStorage) {
    const my = ++gen;
    try {
      const key = await importKey(raw);
      const data = await openData(key);
      if (my !== gen) return;
      try { sessionStorage.setItem(SK, b64e(raw)); } catch (e) { /* sin almacenamiento */ }
      gate.hidden = true;
      content.hidden = false;
      render(data);
      window.scrollTo(0, 0);
      loadVideo(key, data, my);
    } catch (e) {
      if (my !== gen) return;
      if (e.message === "bad") { try { sessionStorage.removeItem(SK); } catch (x) {} }
      if (!fromStorage) setMsg(e.message === "bad" ? T.bad : T.net);
      throw e;
    }
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const pass = input.value.trim().toLowerCase();
    if (!pass) { setMsg(T.bad); input.focus(); return; }
    setMsg(""); setBusy(true);
    try {
      const raw = await deriveRaw(pass);
      await unlock(raw, false);
      input.value = "";
    } catch (e) {
      if (e.message !== "bad") setMsg(T.net);
      input.focus();
    } finally { setBusy(false); }
  });

  $("eye").addEventListener("click", () => {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    $("eye").setAttribute("aria-pressed", show ? "true" : "false");
    $("eye").setAttribute("aria-label", show ? T.hide : T.show);
    $("eye-on").hidden = show; $("eye-off").hidden = !show;
    input.focus();
  });

  $("out").addEventListener("click", () => {
    gen++;
    freeMedia();
    try { sessionStorage.removeItem(SK); } catch (e) {}
    content.querySelectorAll("[data-t]").forEach((el) => { el.textContent = ""; });
    $("req").replaceChildren(); $("lista").replaceChildren();
    content.hidden = true; gate.hidden = false;
    document.title = baseTitle;
    input.value = ""; setMsg("");
    window.scrollTo(0, 0);
    input.focus();
  });

  window.addEventListener("pagehide", () => { gen++; freeMedia(); });

  // Arranque
  if (!(window.crypto && crypto.subtle && window.isSecureContext)) {
    form.querySelectorAll("input,button").forEach((e) => { e.disabled = true; });
    msg.textContent = T.nocrypto;
    return;
  }
  let saved = null;
  try { saved = sessionStorage.getItem(SK); } catch (e) {}
  if (saved) {
    setBusy(true);
    unlock(b64d(saved), true).catch((e) => { if (e.message !== "bad") setMsg(T.net); }).finally(() => setBusy(false));
  }
})();
