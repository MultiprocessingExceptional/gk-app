// Turns on notifications and shows the text to save as the PUSH_CONFIG secret on GitHub.
(() => {
  const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  let box;
  const close = () => { box?.remove(); box = null; };
  const button = (text, onclick, cls) => el("button", { type: "button", textContent: text, onclick, className: cls || "gk-link" });
  function screen(note, ...kids) {
    if (!box) document.body.append(box = el("div", { id: "gk-push" }));
    box.replaceChildren(el("div", { className: "gk-card" }, el("h2", { textContent: "News notifications" }),
      el("p", { textContent: note }), ...kids, button("Close", close)));
  }
  async function setup() {
    try {
      if (await Notification.requestPermission() !== "granted")
        return screen("Notifications are blocked. Allow them for this app in your phone or browser settings, then try again.", button("Try again", setup, "gk-main"));
      screen("Setting up...");
      const reg = await navigator.serviceWorker.ready;
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
      const { d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
      const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
      const text = JSON.stringify({ publicKey: b64(raw), privateKey: d, subscription });
      const area = el("textarea", { value: text, readOnly: true, rows: 6 });
      area.setAttribute("aria-label", "Notification setup text");
      const copy = button("Copy", async () => {
        try { await navigator.clipboard.writeText(text); } catch { area.select(); document.execCommand("copy"); }
        copy.textContent = "Copied";
      }, "gk-main");
      screen("Last step: save this text on GitHub as a secret named PUSH_CONFIG. Keep it private.", area, copy);
    } catch (e) {
      screen("Could not turn on notifications: " + e.message, button("Try again", setup, "gk-main"));
    }
  }
  window.gkPush = async () => {
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window))
      return screen("This browser does not support notifications. On iPhone, add GK to the home screen and open it from there.");
    screen("Checking...");
    const sub = Notification.permission === "granted" && await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    sub ? screen("Notifications are on for this device. Set up again only if they stopped arriving; you will need to update the secret.", button("Set up again", setup, "gk-main"))
      : screen("Get an alert when new headlines arrive, using your device's notification sound.", button("Turn on notifications", setup, "gk-main"));
  };
})();
