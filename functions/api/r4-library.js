// Public catalogue and post-moderated contributions. Only this API uses D1.
const HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: HEADERS });
const fail = (code, status) => json({ error: code }, status);
const clean = (value) => typeof value === "string" ? value.trim() : "";
const normalize = (value) => value.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
// A non-null publication timestamp makes a pending contribution public without removing it from the review queue.
// Older, unpublished pending submissions are deliberately left private until approved.
const PUBLIC_MESSAGES = "(status = 'published' OR (status = 'pending' AND published_at IS NOT NULL))";
const languages = new Set(["ar","zh","cs","da","de","en","es","fi","fr","el","hi","id","it","ja","ko","nl","no","pl","pt","ro","ru","sv","th","tr","uk","vi","other"]);
async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
// Firebase validates the ID token via its own account lookup endpoint.
// Authorization requires a server-configured, exact Firebase UID.
const firebaseProject = "mcl-website-8fcca";
const adminEmail = "morningcoffeelabs@gmail.com";
async function admin(request, env) {
  const header = request.headers.get("Authorization") || "";
  if (!env.R4_FIREBASE_ADMIN_UID || !env.R4_FIREBASE_API_KEY ||
      !header.startsWith("Bearer ") || header.length > 8192) return false;
  const token = header.slice(7);
  try {
    const segments = token.split(".");
    if (segments.length !== 3 || segments.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) return false;
    // Reject obviously wrong project, subject or time before calling Firebase.
    // The decoded claims alone NEVER grant access.
    const payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(segments[1].replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0))));
    const now = Math.floor(Date.now() / 1000);
    if (payload.aud !== firebaseProject || payload.iss !== "https://securetoken.google.com/" + firebaseProject ||
        payload.sub !== env.R4_FIREBASE_ADMIN_UID || !Number.isFinite(payload.exp) || payload.exp <= now ||
        !Number.isFinite(payload.iat) || payload.iat > now + 60 || !Number.isFinite(payload.auth_time) || payload.auth_time > now + 60) return false;
    const endpoint = new URL("https://identitytoolkit.googleapis.com/v1/accounts:lookup");
    endpoint.searchParams.set("key", env.R4_FIREBASE_API_KEY);
    const response = await fetch(endpoint, {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({idToken: token}), signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return false;
    const result = await response.json();
    const account = Array.isArray(result.users) && result.users.length === 1 ? result.users[0] : null;
    if (!account || account.localId !== env.R4_FIREBASE_ADMIN_UID || account.email !== adminEmail || account.disabled === true) return false;
    if (account.validSince && (!Number.isFinite(Number(account.validSince)) || payload.auth_time < Number(account.validSince))) return false;
    return true;
  } catch { return false; }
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
const categories = new Set(["gaming","work","customer-service","everyday","community","ascii-art","other"]);
async function knownFolders(db) {
  const { results } = await db.prepare("SELECT id, category, parent_id, name, name_key FROM r4_folders").all();
  return results;
}
async function resolveFolder(db, category, parentId, requestedId, name) {
  if (requestedId) {
    const folder = await db.prepare("SELECT * FROM r4_folders WHERE id = ? AND category = ? AND parent_id = ?").bind(requestedId, category, parentId).first();
    return folder || null;
  }
  const key = normalize(name);
  const id = await folderHash(crypto.randomUUID());
  await db.prepare("INSERT OR IGNORE INTO r4_folders (id, category, parent_id, name, name_key) VALUES (?, ?, ?, ?, ?)").bind(id, category, parentId, name, key).run();
  return await db.prepare("SELECT * FROM r4_folders WHERE category = ? AND parent_id = ? AND name_key = ?").bind(category, parentId, key).first();
}
function publicFolders(rows, messages) {
  const groups = new Map(rows.map(row => [row.id, { id: row.id, name: row.name, category: row.category, parentId: row.parent_id, messages: [], children: [] }]));
  for (const row of messages) {
    const folder = groups.get(row.folder_key);
    if (folder) folder.messages.push(publicMessage(row));
  }
  for (const folder of groups.values()) {
    if (folder.parentId && folder.messages.length) groups.get(folder.parentId)?.children.push(folder);
  }
  const roots = [...groups.values()].filter(folder => !folder.parentId && (folder.messages.length || folder.children.length));
  for (const root of roots) root.children.sort((a,b) => a.name.localeCompare(b.name));
  return roots.sort((a,b) => a.name.localeCompare(b.name));
}
// Optional public attribution, never an identity or ownership credential.
function validSignature(value) {
  return value === undefined || (typeof value === "string" && value.trim().length <= 60 && !/[\u0000-\u001f\u007f-\u009f]/u.test(value));
}
function validMessage(title, body, language) {
  return title && title.length <= 120 && body.trim() && body.length <= 4000 && languages.has(language);
}
function publicMessage(row) {
  return { id: row.id, title: row.title, text: row.body, language: row.language, publishedAt: row.published_at || row.created_at, signature: row.signature || "" };
}
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const action = url.searchParams.get("action") || "library";
  const db = env.R4_LIBRARY_DB;
  if (!db) return fail("not_configured", 503);
  try {
    if (request.method === "GET" && action === "library") {
      const { results } = await db.prepare(`SELECT id, folder_key, folder_name, title, body, language, created_at, published_at, signature FROM r4_messages WHERE ${PUBLIC_MESSAGES} ORDER BY COALESCE(published_at, created_at), id`).all();
      const folders = publicFolders(await knownFolders(db), results);
      const messageId = url.searchParams.get("message");
      const folderId = url.searchParams.get("folder");
      if (messageId) {
        const row = results.find(r => r.id === messageId);
        return row ? json({ version: 1, type: "message", message: publicMessage(row) }) : fail("not_found", 404);
      }
      if (folderId) {
        const folder = folders.flatMap(root => [root, ...root.children]).find(item => item.id === folderId);
        return folder ? json({ version: 1, type: "folder", folder }) : fail("not_found", 404);
      }
      return json({ version: 1, folders, siteKey: env.R4_TURNSTILE_SITE_KEY || "" });
    }
    if (request.method === "GET" && action === "pending") {
      if (!await admin(request, env)) return fail("unauthorized", 401);
      const { results } = await db.prepare("SELECT m.id, COALESCE(f.name, m.folder_name) AS folder_name, f.category, p.name AS parent_name, m.title, m.body, m.language, m.created_at, m.published_at, m.signature FROM r4_messages m LEFT JOIN r4_folders f ON f.id = m.folder_key LEFT JOIN r4_folders p ON p.id = f.parent_id WHERE m.status = 'pending' ORDER BY m.created_at, m.id").all();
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
      const category = clean(data.category);
      const folder = clean(data.folder).replace(/\s+/g, " ");
      const folderId = clean(data.folderId);
      const subfolder = clean(data.subfolder).replace(/\s+/g, " ");
      const subfolderId = clean(data.subfolderId);
      const title = clean(data.title);
      if (!validSignature(data.signature)) return fail("invalid_signature", 400);
      const signature = clean(data.signature);
      const body = typeof data.text === "string" ? data.text : "";
      const language = clean(data.language);
      if (!categories.has(category) || (!folderId && !folder) || folder.length > 80 || subfolder.length > 80 || !validMessage(title, body, language) || data.consent !== true) return fail("invalid_fields", 400);
      const isAdmin = await admin(request, env);
      if (request.headers.has("Authorization") && !isAdmin) return fail("unauthorized", 401);
      if (!isAdmin) {
        if (!env.R4_TURNSTILE_SECRET || !env.R4_TURNSTILE_SITE_KEY) return fail("not_configured", 503);
        if (!await verify(clean(data.token), env, url)) return fail("verification_failed", 403);
      }
      const root = await resolveFolder(db, category, "", folderId, folder);
      if (!root) return fail("not_found", 404);
      const target = subfolderId || subfolder
        ? await resolveFolder(db, category, root.id, subfolderId, subfolder)
        : root;
      if (!target) return fail("not_found", 404);
      const id = crypto.randomUUID();
      const status = isAdmin ? "published" : "pending";
      const result = await db.prepare("INSERT OR IGNORE INTO r4_messages (id, folder_key, folder_name, title, title_key, body, language, status, published_at, signature) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, target.id, target.name, title, normalize(title), body, language, status, new Date().toISOString(), signature).run();
      if (!result.meta.changes) return fail("duplicate", 409);
      return json({ id, status, published: true, folderId: root.id, targetId: target.id }, 201);
    }

    if (action === "edit" || action === "rename_folder") {
      if (!await admin(request, env)) return fail("unauthorized", 401);
      if (action === "edit") {
        const id = clean(data.id), title = clean(data.title), body = typeof data.text === "string" ? data.text : "", language = clean(data.language);
        if (!/^[a-f0-9-]{36}$/.test(id) || !validMessage(title, body, language)) return fail("invalid_fields", 400);
        if (!validSignature(data.signature)) return fail("invalid_signature", 400);
        const signature = data.signature === undefined ? null : clean(data.signature);
        const result = await db.prepare(`UPDATE OR IGNORE r4_messages SET title = ?, title_key = ?, body = ?, language = ?, signature = COALESCE(?, signature) WHERE id = ? AND ${PUBLIC_MESSAGES}`).bind(title, normalize(title), body, language, signature, id).run();
        if (result.meta.changes) return json({ ok: true });
        const row = await db.prepare(`SELECT id FROM r4_messages WHERE id = ? AND ${PUBLIC_MESSAGES}`).bind(id).first();
        return row ? fail("duplicate", 409) : fail("not_found", 404);
      }
      const id = clean(data.id), name = clean(data.name).replace(/\s+/g, " ");
      if (!/^[a-f0-9]{64}$/.test(id) || !name || name.length > 80) return fail("invalid_fields", 400);
      const known = await knownFolders(db);
      const current = known.find(row => row.id === id);
      if (!current) return fail("not_found", 404);
      const key = normalize(name);
      if (known.some(row => row.id !== id && row.category === current.category && row.parent_id === current.parent_id && row.name_key === key)) return fail("folder_exists", 409);
      // Preserve stable IDs; update folder and redundant legacy message names together.
      await db.batch([
        db.prepare("UPDATE r4_folders SET name = ?, name_key = ? WHERE id = ?").bind(name, key, id),
        db.prepare("UPDATE r4_messages SET folder_name = ? WHERE folder_key = ?").bind(name, id),
      ]);
      return json({ ok: true });
    }

    if (action === "moderate") {
      if (!await admin(request, env)) return fail("unauthorized", 401);
      const id = clean(data.id);
      if (!/^[a-f0-9-]{36}$/.test(id)) return fail("invalid_fields", 400);
      let result;
      if (data.decision === "approve") {
        result = await db.prepare("UPDATE r4_messages SET status = 'published', published_at = COALESCE(published_at, ?) WHERE id = ? AND status = 'pending'").bind(new Date().toISOString(), id).run();
      } else if (data.decision === "reject") {
        result = await db.prepare("DELETE FROM r4_messages WHERE id = ? AND status = 'pending'").bind(id).run();
      } else if (data.decision === "remove") {
        result = await db.prepare(`DELETE FROM r4_messages WHERE id = ? AND ${PUBLIC_MESSAGES}`).bind(id).run();
      } else return fail("invalid_fields", 400);
      return result.meta.changes ? json({ ok: true }) : fail("not_found", 404);
    }
    return fail("not_found", 404);
  } catch (error) {
    console.error("R4 library operation failed", error?.name || "Error");
    return fail("server_error", 500);
  }
}
