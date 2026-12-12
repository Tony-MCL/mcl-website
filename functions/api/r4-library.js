// Public catalogue and moderated contributions. Only this API uses D1.
const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });
const fail = (code, status) => json({ error: code }, status);
const clean = (value) => typeof value === "string" ? value.trim() : "";
const normalize = (value) => value.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
const languages = new Set(["ar","zh","cs","da","de","en","es","fi","fr","el","hi","id","it","ja","ko","nl","no","pl","pt","ro","ru","sv","th","tr","uk","vi","other"]);
async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function admin(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!env.R4_ADMIN_KEY || !header.startsWith("Bearer ") || header.length > 512) return false;
  const a = await digest(header.slice(7)), b = await digest(env.R4_ADMIN_KEY);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function verify(token, env, url) {
  if (!env.R4_TURNSTILE_SECRET || !token || token.length > 2048) return false;
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.R4_TURNSTILE_SECRET, response: token }),
  });
  const result = await response.json();
  return response.ok && result.success === true && result.action === "r4_submit" && result.hostname === url.hostname;
}
async function folderHash(name) {
  return Array.from(await digest(normalize(name)), n => n.toString(16).padStart(2, "0")).join("");
}
async function knownFolders(db) {
  const { results } = await db.prepare("SELECT folder_key, folder_name FROM r4_messages GROUP BY folder_key, folder_name ORDER BY MIN(created_at), folder_key").all();
  return results;
}
function validMessage(title, body, language) {
  return title && title.length <= 120 && body && body.length <= 4000 && languages.has(language);
}
function publicMessage(row) {
  return { id: row.id, title: row.title, text: row.body, language: row.language };
}
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "library";
  const db = env.R4_LIBRARY_DB;
  if (!db) return fail("not_configured", 503);
  try {
    if (request.method === "GET" && action === "library") {
      const { results } = await db.prepare("SELECT id, folder_key, folder_name, title, body, language FROM r4_messages WHERE status = 'published' ORDER BY created_at, id").all();
      const groups = new Map();
      for (const row of results) {
        if (!groups.has(row.folder_key)) groups.set(row.folder_key, { id: row.folder_key, name: row.folder_name, messages: [] });
        groups.get(row.folder_key).messages.push(publicMessage(row));
      }
      const folders = [...groups.values()].sort((a,b) => a.name.localeCompare(b.name));
      const messageId = url.searchParams.get("message");
      const folderId = url.searchParams.get("folder");
      if (messageId) {
        const row = results.find(r => r.id === messageId);
        return row ? json({ version: 1, type: "message", message: publicMessage(row) }) : fail("not_found", 404);
      }
      if (folderId) {
        const folder = groups.get(folderId);
        return folder ? json({ version: 1, type: "folder", folder }) : fail("not_found", 404);
      }
      return json({ version: 1, folders, siteKey: env.R4_TURNSTILE_SITE_KEY || "" });
    }
    if (request.method === "GET" && action === "pending") {
      if (!await admin(request, env)) return fail("unauthorized", 401);
      const { results } = await db.prepare("SELECT id, folder_name, title, body, language, created_at FROM r4_messages WHERE status = 'pending' ORDER BY created_at, id").all();
      return json({ pending: results });
    }
    if (request.method !== "POST") return fail("not_found", 404);
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return fail("invalid_origin", 403);
    if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) return fail("invalid_request", 415);
    if (Number(request.headers.get("Content-Length") || 0) > 24000) return fail("invalid_request", 413);
    let data;
    try {
      const raw = await request.text();
      if (raw.length > 24000) return fail("invalid_request", 413);
      data = JSON.parse(raw);
      if (!data || typeof data !== "object" || Array.isArray(data)) return fail("invalid_request", 400);
    } catch { return fail("invalid_request", 400); }

    if (action === "submit") {
      const folder = clean(data.folder).replace(/\s+/g, " ");
      const title = clean(data.title);
      const body = clean(data.text);
      const language = clean(data.language);
      if (!folder || folder.length > 80 || !title || title.length > 120 || !body || body.length > 4000 || !languages.has(language) || data.consent !== true) return fail("invalid_fields", 400);
      const isAdmin = await admin(request, env);
      if (request.headers.has("Authorization") && !isAdmin) return fail("unauthorized", 401);
      if (!isAdmin) {
        if (!env.R4_TURNSTILE_SECRET || !env.R4_TURNSTILE_SITE_KEY) return fail("not_configured", 503);
        if (!await verify(clean(data.token), env, url)) return fail("verification_failed", 403);
      }
      const known = await knownFolders(db);
      const requestedId = clean(data.folderId);
      const existing = requestedId
        ? known.find(row => row.folder_key === requestedId)
        : known.find(row => normalize(row.folder_name) === normalize(folder));
      if (requestedId && !existing) return fail("not_found", 404);
      let folderKey = existing?.folder_key || await folderHash(folder);
      // A renamed folder retains its ID; its old name may be used by a new folder.
      if (!existing && known.some(row => row.folder_key === folderKey)) folderKey = await folderHash(crypto.randomUUID());
      const id = crypto.randomUUID();
      const status = isAdmin ? "published" : "pending";
      const result = await db.prepare("INSERT OR IGNORE INTO r4_messages (id, folder_key, folder_name, title, title_key, body, language, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, folderKey, existing?.folder_name || folder, title, normalize(title), body, language, status).run();
      if (!result.meta.changes) return fail("duplicate", 409);
      return json({ id, status }, 201);
    }

    if (action === "edit" || action === "rename_folder") {
      if (!await admin(request, env)) return fail("unauthorized", 401);
      if (action === "edit") {
        const id = clean(data.id), title = clean(data.title), body = clean(data.text), language = clean(data.language);
        if (!/^[a-f0-9-]{36}$/.test(id) || !validMessage(title, body, language)) return fail("invalid_fields", 400);
        const result = await db.prepare("UPDATE OR IGNORE r4_messages SET title = ?, title_key = ?, body = ?, language = ? WHERE id = ? AND status = 'published'").bind(title, normalize(title), body, language, id).run();
        if (result.meta.changes) return json({ ok: true });
        const row = await db.prepare("SELECT id FROM r4_messages WHERE id = ? AND status = 'published'").bind(id).first();
        return row ? fail("duplicate", 409) : fail("not_found", 404);
      }
      const id = clean(data.id), name = clean(data.name).replace(/\s+/g, " ");
      if (!/^[a-f0-9]{64}$/.test(id) || !name || name.length > 80) return fail("invalid_fields", 400);
      const known = await knownFolders(db);
      if (!known.some(row => row.folder_key === id)) return fail("not_found", 404);
      if (known.some(row => row.folder_key !== id && normalize(row.folder_name) === normalize(name))) return fail("folder_exists", 409);
      // Keep the ID unchanged and rename pending as well as published messages.
      await db.prepare("UPDATE r4_messages SET folder_name = ? WHERE folder_key = ?").bind(name, id).run();
      return json({ ok: true });
    }

    if (action === "moderate") {
      if (!await admin(request, env)) return fail("unauthorized", 401);
      const id = clean(data.id);
      if (!/^[a-f0-9-]{36}$/.test(id)) return fail("invalid_fields", 400);
      let result;
      if (data.decision === "approve") {
        result = await db.prepare("UPDATE r4_messages SET status = 'published' WHERE id = ? AND status = 'pending'").bind(id).run();
      } else if (data.decision === "reject") {
        result = await db.prepare("DELETE FROM r4_messages WHERE id = ? AND status = 'pending'").bind(id).run();
      } else if (data.decision === "remove") {
        result = await db.prepare("DELETE FROM r4_messages WHERE id = ? AND status = 'published'").bind(id).run();
      } else return fail("invalid_fields", 400);
      return result.meta.changes ? json({ ok: true }) : fail("not_found", 404);
    }
    return fail("not_found", 404);
  } catch (error) {
    console.error("R4 library operation failed", error?.name || "Error");
    return fail("server_error", 500);
  }
}
