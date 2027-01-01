import next from "./.open-next/worker.js";
import { createHash, timingSafeEqual } from "node:crypto";

function digest(value) {
  return createHash("sha256").update(value).digest();
}

function matches(value, expected) {
  return !!expected && timingSafeEqual(digest(value), digest(expected));
}

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

function login(failed = false) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Sign in | Mousetrap</title>
    <link rel="icon" href="/mousetrap.png">
    <style>body{background:#edf1f6;color:#172d50;font:16px system-ui;margin:0;display:grid;place-items:center;min-height:100vh}
    form{background:white;padding:32px;border-radius:12px;width:min(320px,75vw);box-shadow:0 4px 24px #172d5014}
    h1{display:flex;align-items:center;gap:10px;font-size:24px;margin:0 0 24px}input,button{width:100%;box-sizing:border-box;padding:12px;font:inherit;border-radius:6px;margin-top:10px}
    input{border:1px solid #bcc9d9}button{background:#1f3864;color:white;border:0;cursor:pointer}</style>
    <form method="post" action="/login"><h1><img src="/mousetrap.png" alt="" width="36" height="36">Mousetrap</h1>
    <label>Web password<input name="password" type="password" autocomplete="current-password" required></label>
    ${failed ? "<p>Check the password and try again.</p>" : ""}
    <button>Sign in</button></form></html>`, {
    status: failed ? 401 : 200,
    headers: { ...headers, "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/mousetrap.png" && request.method === "GET") {
      return env.ASSETS.fetch(request);
    }
    const agent = path === "/api/mcp" || (path === "/api/pdf" && request.method === "GET" && request.headers.has("authorization"));
    if (agent) {
      if (!matches(request.headers.get("authorization") ?? "", `Bearer ${env.MCP_KEY}`) || !env.MCP_KEY) {
        return new Response("Unauthorized", { status: 401, headers: { ...headers, "WWW-Authenticate": "Bearer" } });
      }
      if (request.headers.has("origin") && request.headers.get("origin") !== url.origin) {
        return new Response("Forbidden", { status: 403, headers });
      }
      const forwarded = new Request(request);
      forwarded.headers.set("x-mousetrap-origin", url.origin);
      return next.fetch(forwarded, env, ctx);
    }
    if (!env.WEB_KEY) return new Response("Login unavailable", { status: 503, headers });
    if (request.method === "POST" && request.headers.get("origin") !== url.origin) {
      return new Response("Forbidden", { status: 403, headers });
    }
    const secure = url.protocol === "https:" ? "Secure; " : "";
    const cookie = `Path=/; ${secure}HttpOnly; SameSite=Strict`;
    if (path === "/login" && request.method === "POST") {
      const password = (await request.formData()).get("password");
      if (typeof password !== "string" || !matches(password, env.WEB_KEY)) return login(true);
      const session = digest("web:" + env.WEB_KEY).toString("hex");
      return new Response(null, { status: 303, headers: { ...headers, Location: "/",
        "Set-Cookie": `mousetrap=${session}; ${cookie}; Max-Age=28800` } });
    }
    if (path === "/logout" && request.method === "POST") {
      return new Response(null, { status: 303, headers: { ...headers, Location: "/",
        "Set-Cookie": `mousetrap=; ${cookie}; Max-Age=0` } });
    }
    const session = request.headers.get("cookie")?.match(/(?:^|;\s*)mousetrap=([^;]+)/)?.[1];
    if (!session || !matches(session, digest("web:" + env.WEB_KEY).toString("hex"))) {
      if (path === "/" && request.method === "GET") return login();
      return new Response("Sign in at /", { status: 401, headers });
    }
    return next.fetch(request, env, ctx);
  },
};
