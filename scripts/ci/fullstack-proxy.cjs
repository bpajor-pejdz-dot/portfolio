"use strict";

const http = require("node:http");

http.createServer((incoming, outgoing) => {
  const path = new URL(incoming.url, "http://localhost:9080").pathname;
  if (path === "/__turnstile_fixture") {
    if (incoming.method !== "POST") {
      outgoing.writeHead(405).end();
      return;
    }
    incoming.resume();
    outgoing.writeHead(200, { "content-type": "application/json" }).end('{"success":true}');
    return;
  }
  const port = path.startsWith("/api/") ? 8080 : path === "/mcp" ? 8090 : 3000;
  const upstream = http.request({
    hostname: "127.0.0.1",
    port,
    method: incoming.method,
    path: incoming.url,
    headers: incoming.headers
  }, (response) => {
    outgoing.writeHead(response.statusCode, response.headers);
    response.pipe(outgoing);
  });
  upstream.on("error", () => {
    if (!outgoing.headersSent) outgoing.writeHead(502);
    outgoing.end();
  });
  incoming.pipe(upstream);
}).listen(9080, "127.0.0.1");
