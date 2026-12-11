// A fake Supabase Storage for the e2e tests: the few calls the bards' songs
// make (lib/song-storage.ts), kept in memory. Started by playwright.config.ts;
// the app reaches it through SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";

const PORT = 3998;
const KEY = "fake-service-key";
const BUCKET = "bardes";

/** Stored files by path in the bucket, and the upload tokens given for paths. */
const files = new Map();
const tokens = new Map();

async function body(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

createServer(async (request, response) => {
  const url = new URL(request.url, `http://localhost:${PORT}`);
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, PUT, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-upsert, range",
    "Access-Control-Expose-Headers": "content-range, content-length",
  };
  const send = (status, value, headers = {}) => {
    response.writeHead(status, { ...cors, "Content-Type": "application/json", ...headers });
    response.end(value === undefined ? undefined : JSON.stringify(value));
  };
  if (request.method === "OPTIONS") return send(204);
  if (url.pathname === "/health") return send(200, "ok");

  const authorized = request.headers.authorization === `Bearer ${KEY}` && request.headers.apikey === KEY;
  const route = (prefix) =>
    url.pathname.startsWith(`/storage/v1${prefix}/${BUCKET}/`)
      ? decodeURIComponent(url.pathname.slice(`/storage/v1${prefix}/${BUCKET}/`.length))
      : null;

  let path;
  if ((path = route("/object/upload/sign")) !== null) {
    if (request.method === "POST") {
      if (!authorized) return send(401, { error: "Unauthorized" });
      const token = randomBytes(12).toString("hex");
      tokens.set(token, path);
      return send(200, { url: `/object/upload/sign/${BUCKET}/${encodeURI(path)}?token=${token}` });
    }
    if (request.method === "PUT") {
      const token = url.searchParams.get("token");
      if (!token || tokens.get(token) !== path) return send(400, { error: "InvalidSignature" });
      tokens.delete(token);
      files.set(path, { data: await body(request), type: request.headers["content-type"] ?? "application/octet-stream" });
      return send(200, { Key: `${BUCKET}/${path}` });
    }
  }

  if ((path = route("/object/public")) !== null && (request.method === "GET" || request.method === "HEAD")) {
    const file = files.get(path);
    if (!file) return send(404, { error: "not_found" });
    const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? "");
    const size = file.data.length;
    let start = 0;
    let end = size - 1;
    if (range) {
      start = Number(range[1]);
      end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    }
    const part = file.data.subarray(start, end + 1);
    response.writeHead(range ? 206 : 200, {
      ...cors,
      "Content-Type": file.type,
      "Content-Length": part.length,
      "Accept-Ranges": "bytes",
      ...(range ? { "Content-Range": `bytes ${start}-${end}/${size}` } : {}),
    });
    return response.end(request.method === "HEAD" ? undefined : part);
  }

  if ((path = route("/object")) !== null && request.method === "DELETE") {
    if (!authorized) return send(401, { error: "Unauthorized" });
    files.delete(path);
    return send(200, { message: "Successfully deleted" });
  }

  send(404, { error: "not_found" });
}).listen(PORT);
