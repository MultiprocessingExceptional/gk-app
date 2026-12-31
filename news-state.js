// Remembers which headlines were read, and which are new in each category.
(() => {
  const CATS = ["All", "National", "International", "Schemes", "Appointments", "Awards", "Sports", "Science and tech", "Summits", "Books", "Initiatives", "Hindi"];
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  let items = get("news", null)?.items || [], read = new Set(get("gk_read", [])), seen = get("gk_seen", null);
  const subs = new Set(), emit = () => subs.forEach(f => f());
  const inCat = (x, c) => c === "All" ? !x.cats.includes("Hindi") : x.cats.includes(c);

  // First run: treat what is already there as old, so only later headlines get a bubble.
  const baseline = () => {
    if (seen || !items.length) return;
    seen = Object.fromEntries(CATS.map(c => [c, items.filter(x => inCat(x, c)).map(x => x.link)]));
    put("gk_seen", seen);
  };
  baseline();

  const api = window.gkNews = {
    subscribe(f) { subs.add(f); f(); return () => { subs.delete(f); }; },
    update(list) { items = list; baseline(); emit(); },
    isRead: link => read.has(link),
    open(link) {
      if (read.has(link)) return;
      read.add(link);
      read = new Set([...read].slice(-3000));
      put("gk_read", [...read]);
      emit();
    },
    // Unread first; each group keeps its newest-first order.
    sort: list => [...list].sort((a, b) => read.has(a.link) - read.has(b.link)),
    count(c) {
      if (!seen) return 0;
      const old = new Set(seen[c]);
      return items.filter(x => inCat(x, c) && !old.has(x.link) && !read.has(x.link)).length;
    },
    see(c, list) {
      if (!seen) return;
      const old = new Set(seen[c]), before = old.size;
      list.filter(x => inCat(x, c)).forEach(x => old.add(x.link));
      if (old.size === before) return;
      seen[c] = [...old].slice(-2000);
      put("gk_seen", seen);
      emit();
    }
  };

  const base = location.hostname.endsWith("github.io")
    ? `https://raw.githubusercontent.com/${location.hostname.split(".")[0]}/${location.pathname.split("/")[1]}/main/` : "";
  const check = () => fetch(base + "news.json", { cache: "no-store" })
    .then(r => r.ok ? r.json() : null).then(j => { if (j) api.update(j.items); }).catch(() => {});
  check();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
  setInterval(() => { if (!document.hidden) check(); }, 15 * 60 * 1000);
})();
