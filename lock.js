(() => {
  "use strict";
  const KEY = "gk_lock", FAIL = "gk_fail";
  // PBKDF2 hash of the recovery code, so the digits are not written here.
  const RECOVERY = "acee658915ac4da9571a4a81a469499399d4d5be1cf528ac4bc146d9f0b3d0e2";
  const get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
  async function hash(secret, salt) {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveBits"]);
    return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 200000, salt: new TextEncoder().encode(salt) }, k, 256));
  }
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  let box;

  function screen(title, note, ...kids) {
    const root = document.getElementById("root");
    if (root) root.inert = true;
    document.body.classList.add("gk-locked");
    if (!box) document.body.append(box = el("div", { id: "gk-lock" }));
    const msg = el("p", { className: "gk-msg" });
    msg.setAttribute("role", "alert");
    box.replaceChildren(el("div", { className: "gk-card" },
      el("img", { src: "./icon.png", alt: "", width: 72, height: 72 }),
      el("h2", { textContent: title }), el("p", { textContent: note || "" }), ...kids, msg));
    return msg;
  }
  function close() {
    box && box.remove(); box = null;
    document.body.classList.remove("gk-locked");
    const root = document.getElementById("root");
    if (root) root.inert = false;
  }
  const button = (text, onClick, cls) => el("button", { type: "button", textContent: text, onclick: onClick, className: cls || "gk-link" });

  function passwordInput(label, submit) {
    const input = el("input", { type: "password", placeholder: label, autocomplete: "off" });
    input.setAttribute("aria-label", label);
    const form = el("form", {}, input, el("button", { type: "submit", textContent: "Continue", className: "gk-main" }));
    form.onsubmit = e => { e.preventDefault(); submit(input.value); input.value = ""; };
    setTimeout(() => input.focus());
    return form;
  }

  // 3x3 pattern: drag across the dots, or tap them one by one and press Continue.
  function patternInput(submit) {
    let path = [], drawing = false, moved = false;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 300 300");
    const line = document.createElementNS(svg.namespaceURI, "polyline");
    svg.append(line);
    const grid = el("div", { className: "gk-grid" });
    const dots = [...Array(9)].map((_, i) => {
      const d = button("", e => { if (e.detail === 0) add(i); }, "gk-dot");
      d.setAttribute("aria-label", "Dot " + (i + 1));
      d.dataset.i = i; grid.append(d); return d;
    });
    const draw = () => {
      line.setAttribute("points", path.map(i => `${50 + (i % 3) * 100},${50 + Math.floor(i / 3) * 100}`).join(" "));
      dots.forEach((d, i) => d.classList.toggle("on", path.includes(i)));
    };
    const add = i => { if (!path.includes(i)) { path.push(i); draw(); } };
    const reset = () => { path = []; draw(); };
    const done = () => { const v = path.join(""); reset(); submit(v); };
    const at = e => { const n = document.elementFromPoint(e.clientX, e.clientY); return n && n.classList.contains("gk-dot") ? +n.dataset.i : null; };
    grid.onpointerdown = e => { drawing = true; moved = false; if (grid.hasPointerCapture(e.pointerId)) grid.releasePointerCapture(e.pointerId); const i = at(e); if (i !== null) add(i); };
    grid.onpointermove = e => { if (!drawing) return; const i = at(e); if (i !== null && !path.includes(i)) { if (path.length) moved = true; add(i); } };
    grid.onpointerup = grid.onpointercancel = () => { if (drawing && moved) done(); drawing = false; };
    grid.prepend(svg);
    return el("div", {}, grid, button("Continue", done, "gk-main"), button("Clear", reset));
  }

  const input = (type, submit) => type === "pattern" ? patternInput(submit) : passwordInput("Password", submit);

  // Checks a secret, pausing for 30 seconds after every 5 wrong tries.
  let busy = false;
  async function check(value, salt, expected, msg, ok) {
    if (busy) return;
    const f = get(FAIL) || { n: 0, until: 0 };
    const wait = Math.ceil((f.until - Date.now()) / 1000);
    if (wait > 0) return void (msg.textContent = `Too many tries. Wait ${wait} seconds.`);
    busy = true;
    try {
      if (await hash(value, salt) === expected) { localStorage.removeItem(FAIL); return ok(); }
      f.n++;
      if (f.n % 5 === 0) f.until = Date.now() + 30000;
      put(FAIL, f);
      msg.textContent = f.n % 5 === 0 ? "Too many tries. Wait 30 seconds." : "That is not correct. Try again.";
    } finally { busy = false; }
  }

  function choose(cancel) {
    const kids = [button("Use a password", () => create("password", cancel), "gk-main"),
      button("Use a pattern", () => create("pattern", cancel), "gk-main")];
    if (cancel) kids.push(button("Cancel", cancel));
    screen("Protect GK", "Choose how you want to unlock the app.", ...kids);
  }

  function create(type, cancel, first) {
    const note = first ? "Enter it once more to confirm." : type === "pattern" ? "Join at least 4 dots." : "Use at least 4 characters.";
    const msg = screen(first ? "Confirm " + type : "New " + type, note,
      input(type, async v => {
        if (v.length < 4) return void (msg.textContent = note);
        if (!first) return create(type, cancel, v);
        if (v !== first) return void (msg.textContent = "They do not match. Try again, or go back.");
        const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
        try { put(KEY, { type, salt, hash: await hash(v, salt) }); localStorage.removeItem(FAIL); close(); }
        catch { msg.textContent = "Could not save. Turn off private browsing and try again."; }
      }), button("Back", () => choose(cancel)));
  }

  function recover(back) {
    const msg = screen("Recovery", "Enter the recovery code to set a new lock.",
      passwordInput("Recovery code", v => check(v, "gk-recovery", RECOVERY, msg, () => choose())),
      button("Back", back));
  }

  function ask(title, ok, cancel) {
    const lock = get(KEY);
    if (!lock) return choose();
    const msg = screen(title, lock.type === "pattern" ? "Draw your pattern." : "Enter your password.",
      input(lock.type, v => check(v, lock.salt, lock.hash, msg, ok)),
      button("Forgot? Use recovery code", () => recover(() => ask(title, ok, cancel))),
      ...(cancel ? [button("Cancel", cancel)] : []));
  }

  const lockNow = () => ask("Unlock GK", close);

  window.gkLockSettings = () => screen("Lock settings", "",
    button("Change password or pattern", () => ask("Current lock", () => choose(close), close), "gk-main"),
    button("Lock now", lockNow, "gk-main"),
    button("Close", close));

  // Lock again after a minute in the background.
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 60000 && get(KEY)) lockNow();
  });

  get(KEY) ? lockNow() : choose();
})();
