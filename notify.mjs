// Sends a notification for headlines that were not there before this run.
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
const webpush = createRequire(process.env.WEB_PUSH_DIR + "/")("web-push");
if (!process.env.PUSH_CONFIG) { console.log("PUSH_CONFIG is not set; nothing to send."); process.exit(0); }
let config;
try { config = [JSON.parse(process.env.PUSH_CONFIG)].flat(); }
catch { throw new Error("PUSH_CONFIG is not valid. Copy it again from the app."); }
const read = f => { try { return JSON.parse(readFileSync(f, "utf8")).items; } catch { return []; } };
const oldDir = process.argv[2];
const old = new Set(readdirSync(oldDir).flatMap(f => read(`${oldDir}/${f}`)).map(x => x.link));
const fresh = read("news.json").filter(x => !old.has(x.link));
let message;
if (process.env.TEST === "true") message = { title: "GK test", body: "Notifications are working." };
else if (old.size && fresh.length) {
  const counts = {};
  for (const x of fresh) counts[x.cats[0]] = (counts[x.cats[0]] || 0) + 1;
  message = {
    title: `GK: ${fresh.length} new headline${fresh.length > 1 ? "s" : ""}`,
    body: Object.entries(counts).map(([c, n]) => `${c} ${n}`).join(", ") + "\n" + fresh[0].title
  };
} else { console.log("No new headlines."); process.exit(0); }
for (const { publicKey, privateKey, subscription } of config) {
  try {
    await webpush.sendNotification(subscription, JSON.stringify(message), {
      TTL: 6 * 3600, urgency: "high",
      vapidDetails: { subject: `https://github.com/${process.env.GITHUB_REPOSITORY}`, publicKey, privateKey }
    });
    console.log("Sent.");
  } catch (e) {
    console.log("Failed:", e.statusCode || e.message, [404, 410].includes(e.statusCode) ? "Set up notifications again in the app." : "");
    process.exitCode = 1;
  }
}
