// 本地静态服务：把 web/dist 的生产构建 + desktop/assets/fonts 的内置字体一起发出来，
// 并给 index.html 打两个补丁（去掉无法访问的字体 CDN，改挂同源内置字体）。
import http from "node:http";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const here = resolve("D:/4e KCC");
const DIST = join(here, "web", "dist");
const FONTS = join(here, "desktop", "assets", "fonts");
const PORT = Number(process.env.PORT || 5280);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".ico": "image/x-icon",
};

const rawHtml = readFileSync(join(DIST, "index.html"), "utf8");
const html = rawHtml
  .split("\n")
  .filter((line) => !line.includes("fontsapi.zeoseven.com"))
  .join("\n")
  .replace("</head>", '    <link rel="stylesheet" href="/fonts/chiron.css" />\n  </head>');

http
  .createServer((req, res) => {
    const url = decodeURIComponent((req.url || "/").split("?")[0]);
    if (url === "/" || url === "/index.html") {
      res.writeHead(200, { "content-type": MIME[".html"], "cache-control": "no-store" });
      res.end(html);
      return;
    }
    let file = null;
    if (url.startsWith("/fonts/")) file = join(FONTS, normalize(url.slice("/fonts/".length)));
    else file = join(DIST, normalize(url));
    if (!file.startsWith(DIST) && !file.startsWith(FONTS)) {
      res.writeHead(403).end("forbidden");
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { "content-type": "text/plain" }).end("not found: " + url);
      return;
    }
    res.writeHead(200, {
      "content-type": MIME[extname(file).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store",
    });
    createReadStream(file).pipe(res);
  })
  .listen(PORT, "127.0.0.1", () => console.log("serving on http://127.0.0.1:" + PORT));
