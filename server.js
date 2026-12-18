// Doodle messenger server for Render.
// Your girlfriend draws on the web page; the ESP32 polls /device/poll and shows the doodle.
// Settings come from Render environment variables:
//   DOODLE_KEY  - secret key; links need ?k=<key>        (required)
//   MY_NAME     - your name shown on the page            (default "Me")
//   NTFY_TOPIC  - ntfy topic for reply push notifications (optional)

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const KEY = process.env.DOODLE_KEY || "";
const MY_NAME = process.env.MY_NAME || "Me";
const NTFY_TOPIC = process.env.NTFY_TOPIC || "";
const REPLIES = ["Heart", "Haha", "Kiss", "Miss you"];
const TAGS = { Heart: "heart", Haha: "joy", Kiss: "kissing_heart", "Miss you": "pleading_face" };
const PAGE = fs.readFileSync(path.join(__dirname, "page.html"), "utf8");

// Kept in memory. Render's free plan has no disk, so a server restart clears it;
// the ESP32 keeps its own copy of the last doodle.
const state = {
  id: "0",          // millisecond timestamp of the latest doodle
  hex: "",          // 2048 hex chars per frame (128x64 pixels), up to 4 frames
  frames: 0,
  ms: 400,          // animation speed, milliseconds per frame
  from: "",
  at: 0,
  seen: true,
  reply: "",
  replyAt: 0,
};

const now = () => Date.now();
const secsAgo = (t) => (t ? Math.floor((now() - t) / 1000) : -1);

function cleanName(s) {
  const out = String(s || "").replace(/[\x00-\x1f"\\<>]/g, "").trim().slice(0, 32);
  return out || "your love";
}

function stateJson() {
  return {
    me: MY_NAME,
    has: !!state.hex,
    from: state.from,
    ago: state.hex ? secsAgo(state.at) : -1,
    seen: state.seen,
    reply: state.reply,
    replyAgo: state.reply ? secsAgo(state.replyAt) : -1,
    rid: state.replyAt ? Math.floor(state.replyAt / 1000) : 0,
    frames: state.hex ? state.frames : 0,
  };
}

function send(res, code, body, type = "application/json") {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(code, { "Content-Type": type + "; charset=utf-8", "Cache-Control": "no-store" });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > 40000) req.destroy();
    });
    req.on("end", () => resolve(new URLSearchParams(data)));
    req.on("error", () => resolve(new URLSearchParams()));
  });
}

async function pushReply(reply) {
  if (!NTFY_TOPIC) return;
  try {
    await fetch(`https://ntfy.sh/${encodeURIComponent(NTFY_TOPIC)}`, {
      method: "POST",
      headers: { Title: `${MY_NAME} replied to your doodle`, Tags: TAGS[reply] || "heart" },
      body: `${MY_NAME} sent you: ${reply}`,
    });
  } catch (e) {
    console.error("ntfy failed:", e.message);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  const q = url.searchParams;

  if (p === "/healthz") return send(res, 200, "ok", "text/plain");
  if (p === "/" && req.method === "GET") return send(res, 200, PAGE, "text/html");

  const body = req.method === "POST" ? await readBody(req) : new URLSearchParams();
  const k = q.get("k") || body.get("k") || "";
  if (!KEY || k !== KEY) return send(res, 403, { error: "key" });

  // ---- Web page API ----
  if (p === "/state") return send(res, 200, stateJson());
  if (p === "/img") return send(res, 200, state.hex, "text/plain");
  if (p === "/draw" && req.method === "POST") {
    const d = (body.get("d") || "").toLowerCase();
    if (!/^(?:[0-9a-f]{2048}){1,4}$/.test(d)) return send(res, 400, { error: "data" });
    state.hex = d;
    state.frames = d.length / 2048;
    state.ms = Math.min(2000, Math.max(100, parseInt(body.get("ms"), 10) || 400));
    state.from = cleanName(body.get("by"));
    state.at = now();
    state.id = String(state.at);
    state.seen = false;
    state.reply = "";
    state.replyAt = 0;
    return send(res, 200, stateJson());
  }

  // ---- ESP32 API ----
  if (p === "/device/poll") {
    const since = q.get("since") || "0";
    if (state.hex && state.id !== since) {
      return send(res, 200, { id: state.id, from: state.from, n: state.frames, ms: state.ms, d: state.hex });
    }
    return send(res, 200, { id: state.id });
  }
  if (p === "/device/seen") {
    if (q.get("id") === state.id) state.seen = true;
    return send(res, 200, { ok: true });
  }
  if (p === "/device/reply") {
    const r = q.get("r") || body.get("r") || "";
    if (!REPLIES.includes(r)) return send(res, 400, { error: "reply" });
    state.reply = r;
    state.replyAt = now();
    state.seen = true;
    pushReply(r);
    return send(res, 200, { ok: true });
  }

  send(res, 404, { error: "not found" });
});

server.listen(PORT, () => console.log(`Doodle server on port ${PORT}`));
