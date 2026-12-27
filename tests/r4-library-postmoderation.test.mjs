import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { onRequest } from "../functions/api/r4-library.js";

test("post-moderation publishes one record immediately and keeps a secure review queue", async () => {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../docs/r4-library-schema.sql", import.meta.url), "utf8"));
  // Minimal D1 adapter over real SQLite, with the production schema/constraints.
  const db = {
    prepare(query) {
      const stmt = sql.prepare(query);
      const wrap = (...params) => ({
        bind: (...args) => wrap(...args),
        all: async () => ({ results: stmt.all(...params) }),
        first: async () => stmt.get(...params) || null,
        run: async () => ({ meta: { changes: stmt.run(...params).changes } }),
      });
      return wrap();
    },
    batch: async statements => Promise.all(statements.map(stmt => stmt.run())),
  };
  const env = {
    R4_LIBRARY_DB: db, R4_TURNSTILE_SITE_KEY: "test-key", R4_TURNSTILE_SECRET: "test-secret",
    R4_FIREBASE_ADMIN_UID: "test-admin", R4_FIREBASE_API_KEY: "test-api-key",
  };
  const origin = "https://morningcoffeelabs.no";
  const seconds = Math.floor(Date.now() / 1000);
  const claims = { aud: "mcl-website-8fcca", iss: "https://securetoken.google.com/mcl-website-8fcca",
    sub: env.R4_FIREBASE_ADMIN_UID, exp: seconds + 600, iat: seconds, auth_time: seconds };
  const token = "header." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".signature";
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async (address, options) => {
    const url = new URL(address);
    if (url.hostname === "challenges.cloudflare.com") {
      const success = options.body.get("response") === "verified";
      return Response.json({ success, action: "r4_submit", hostname: new URL(origin).hostname });
    }
    if (url.hostname === "identitytoolkit.googleapis.com") {
      const success = JSON.parse(options.body).idToken === token;
      return Response.json(success ? { users: [{ localId: env.R4_FIREBASE_ADMIN_UID, email: "morningcoffeelabs@gmail.com" }] } : {}, { status: success ? 200 : 401 });
    }
    throw new Error("Unexpected network access in test");
  };
  const call = async (action, body, admin = false, query = {}) => {
    const url = new URL("/api/r4-library", origin);
    url.search = new URLSearchParams({ action, ...query }).toString();
    const headers = { ...(admin ? { Authorization: "Bearer " + token } : {}), ...(body ? { "Content-Type": "application/json", Origin: origin } : {}) };
    const response = await onRequest({ request: new Request(url, { method: body ? "POST" : "GET", headers, ...(body ? { body: JSON.stringify(body) } : {}) }), env });
    return { status: response.status, data: await response.json() };
  };
  const contribution = (title, extra = {}) => ({
    category: "gaming", folder: "QA folder", title, text: "  first line\n  second line",
    signature: "Test alias", language: "en", consent: true, token: "verified", ...extra,
  });
  const pending = async () => (await call("pending", undefined, true)).data.pending;
  const detail = id => call("library", undefined, false, { message: id });
  const list = async () => (await call("library")).data.folders;
  try {
    assert.equal((await call("submit", contribution("no consent", { consent: false }))).status, 400);
    assert.equal((await call("submit", contribution("no verification", { token: "" }))).status, 403);
    assert.equal((await call("pending")).status, 401);
    assert.equal((await call("moderate", { id: crypto.randomUUID(), decision: "approve" })).status, 401);
    assert.deepEqual(await list(), []);

    const created = await call("submit", contribution("Visible immediately"));
    assert.equal(created.status, 201);
    assert.equal(created.data.status, "pending");
    assert.equal(created.data.published, true);
    const { id, folderId } = created.data;
    const initiallyPublic = (await detail(id)).data.message;
    assert.equal(initiallyPublic.text, "  first line\n  second line");
    assert.equal(initiallyPublic.signature, "Test alias");
    assert.equal((await list())[0].messages[0].id, id);
    const folderExport = await call("library", undefined, false, { folder: folderId });
    assert.equal(folderExport.data.folder.messages[0].id, id);
    assert.equal((await pending())[0].id, id);
    assert.equal((await pending())[0].published_at, initiallyPublic.publishedAt);
    assert.equal((await call("submit", contribution("Visible immediately"))).status, 409);
    assert.equal((await call("edit", { id, title: "Updated", text: "Edited", language: "en" }, true)).status, 200);
    assert.equal((await detail(id)).data.message.title, "Updated");
    assert.equal((await pending())[0].title, "Updated");

    assert.equal((await call("moderate", { id, decision: "approve" }, true)).status, 200);
    assert.deepEqual(await pending(), []);
    assert.equal((await detail(id)).data.message.publishedAt, initiallyPublic.publishedAt);
    assert.equal((await list())[0].messages.length, 1);

    const rejected = (await call("submit", contribution("Reject me", { folder: "Temporary folder" }))).data;
    assert.equal((await detail(rejected.id)).status, 200);
    assert.equal((await call("moderate", { id: rejected.id, decision: "reject" }, true)).status, 200);
    assert.equal((await detail(rejected.id)).status, 404);
    assert.equal((await call("library", undefined, false, { folder: rejected.folderId })).status, 404);
    assert.deepEqual(await pending(), []);

    const removed = (await call("submit", contribution("Remove directly", { folderId }))).data;
    assert.equal((await call("moderate", { id: removed.id, decision: "remove" }, true)).status, 200);
    assert.equal((await detail(removed.id)).status, 404);
    assert.deepEqual(await pending(), []);

    const legacy = crypto.randomUUID();
    sql.prepare("INSERT INTO r4_messages (id,folder_key,folder_name,title,title_key,body,language,status) VALUES (?,?,?,?,?,?,?,'pending')")
      .run(legacy, folderId, "QA folder", "Old pending", "old pending", "Legacy text", "en");
    assert.equal((await detail(legacy)).status, 404);
    assert.equal((await pending())[0].id, legacy);
    assert.equal((await pending())[0].published_at, null);
    assert.equal((await call("moderate", { id: legacy, decision: "remove" }, true)).status, 404);
    assert.equal((await call("moderate", { id: legacy, decision: "approve" }, true)).status, 200);
    assert.equal((await detail(legacy)).status, 200);
    assert.deepEqual(await pending(), []);

    const adminPost = (await call("submit", contribution("Administrator", { folderId, token: "" }), true)).data;
    assert.equal(adminPost.status, "published");
    assert.equal(adminPost.published, true);
    assert.equal((await detail(adminPost.id)).status, 200);
    assert.deepEqual(await pending(), []);
    assert.equal((await call("moderate", { id, decision: "remove" }, true)).status, 200);
    assert.equal((await detail(id)).status, 404);
  } finally {
    globalThis.fetch = previousFetch;
    sql.close();
  }
});
