# R4 Community Message Library

This feature uses Cloudflare Pages Functions and a dedicated D1 database. It does not change the existing Firebase project or mobile app.

## Cloudflare setup (required before merging or testing)

1. Open Workers & Pages > D1 and create a database, e.g. r4-library.
2. In the D1 console, run the complete SQL in docs/r4-library-schema.sql.
3. Open the existing MCL Pages project > Settings > Bindings. Add a D1 database binding named R4_LIBRARY_DB and select the database. Configure production; for previews use a separate D1 database if possible.
4. Create a Managed Turnstile widget. Authorize morningcoffeelabs.no and any exact preview/custom hostnames you will use. Under Pages Settings > Variables and Secrets set R4_TURNSTILE_SITE_KEY (plain text) and R4_TURNSTILE_SECRET (encrypted secret).
5. In the existing Firebase project mcl-website-8fcca, copy the existing administrator user UID from Authentication > Users and the Web API Key from Project settings. Set R4_FIREBASE_ADMIN_UID and R4_FIREBASE_API_KEY in Cloudflare Pages Variables and Secrets for both Preview and Production. Never commit administrator credentials or tokens. The old R4_ADMIN_KEY is no longer accepted by this revision.
6. Deploy/redeploy the branch on Cloudflare Pages (build command npm run build, output dist, project root repository root). The root functions folder is automatically compiled by Pages. The existing GitHub Pages workflow is static and cannot run this API; use Cloudflare for this feature.

## Use

Public: /r4/library. The only new entry link on the website is on /r4. No account is needed for public contributions. The contributor chooses an existing folder or proposes a new folder and supplies the first message. A new folder appears publicly as soon as it contains a publicly visible message. The seven fixed categories contain user-created folders and one optional subfolder level. Messages may be placed directly in a folder or in a subfolder. The interface follows the site language, while message language is independent.

Management: sign in at /admin and follow the R4 moderator link to /r4/library?manage=1. The existing Firebase session is reused; the API checks the Firebase ID token, the configured UID and existing admin email on every privileged request. An authenticated administrator can directly publish contributions, approve or reject pending contributions, and remove public messages. New verified contributions are public immediately, including while they await moderator review. Rejection/removal deletes the record. Public access remains read-only apart from moderated submissions. Do not publish personal data or copyrighted material without permission; users grant permission to publicly display and reuse their submitted text. Reports use the MCL support email.

## API for later app integration

GET /api/r4-library returns published folders and messages (and the public Turnstile site key).
GET /api/r4-library?folder=ID returns {version:1,type:"folder",folder:{id,name,messages:[{id,title,text,language}]}}.
GET /api/r4-library?message=ID returns {version:1,type:"message",message:{id,title,text,language}}.
Existing folder IDs are retained, new ones are random SHA-256 IDs; message IDs are UUIDs. The catalogue returns root folders with category, parentId and children fields; individual folder exports include direct messages and publicly visible child folders. Public exports contain both approved and publicly visible, unreviewed contributions. App entitlement and local import are deliberately deferred; no mobile import buttons are shown yet.

## Smoke test before production

- Open /r4 and follow the library link; check both languages and light/dark themes.
- Submit anonymously in a new folder; verify it is immediately visible publicly and simultaneously appears in the moderation queue.
- Open management from the signed-in MCL admin area, approve the message, verify it leaves the queue without moving or duplicating the public entry, and verify listing, search and copying.
- Submit another message into that folder. Verify the existing folder is reused.
- Reject a pending message; remove a published message; check they are absent from public JSON.
- Verify missing, expired, wrong-project, and non-administrator Firebase ID tokens cannot read pending messages or approve them, and missing Turnstile tokens cannot submit anonymously.
- Confirm the public JSON endpoints return only publicly visible messages, including new unreviewed contributions, but not legacy unpublished pending records.
- Check Cloudflare preview and production separately.

The library initially loads the full published catalogue; pagination and crawlable individual folder pages should be considered as the catalogue grows. Turnstile reduces automated spam but is not a complete abuse prevention mechanism; consider Cloudflare rate limiting if needed. A missing binding or secret fails closed; the API never treats an unverified visitor as admin.

## UI and administration update

Folders and messages are collapsible; search/filter opens matching folders by default. Contributions and admin edits use native dialogs. Administrators can edit published message titles, text and language, and rename folders (including pending messages in the same folder). Folder IDs remain stable across renames. Existing names cannot be reused for renaming another folder. No database migration is required. Expanded language codes are accepted by the API and displayed in both site languages. Test old and new folder names, duplicate edits, and unauthorized edit/rename requests before merging.

## Hierarchy migration (existing database)

Before testing this revision, run docs/r4-library-migration-02.sql in D1 (CREATE TABLE first, then INSERT). This is additive and preserves all existing messages and IDs, including pending contributions. Existing Kingshot and Whiteout Survival folders are assigned to Gaming; other legacy folders to Other. Do not submit using older preview deployments after migration. The schema for new databases already includes this migration. The public API only exposes folders containing published messages or published descendants; fixed categories are rendered by the UI. Folder renames are scoped to siblings and preserve IDs. Test category, folder and subfolder selection, duplicate names in different parents, moderation, and confirmation dialogs.

## Tile navigation

The library displays one level at a time, with compact square tiles for categories and folders, and message rows leading to individual message views. Routes: /r4/library/:category/:folderId/:optionalSubfolderId and /message/:messageId appended to a folder route. Stable IDs are used for deep links; admin mode is preserved via ?manage=1. Search and language filtering apply to the current subtree and list matching messages with their folder paths. The category overview has no search or language filter. Its eighth tile opens the contribution dialog. Nested routes show a single Back link and a non-clickable location trail. Opening contribution preselects the current category/folder/subfolder. No database or API change required. Test direct navigation, browser back/forward, admin navigation, and narrow screens. Custom folder illustrations and individual SEO metadata remain future enhancements.

## ASCII art category (migration 03)

For an existing database created with the six-category CHECK constraint, run docs/r4-library-migration-03.sql once, with submissions paused. Verify the row counts before renaming the tables. The old folder table remains as a backup, and message rows and IDs are unchanged. New installations already have the updated constraint in the main schema. ASCII art uses a monospace, non-wrapping display and input, and message bodies are preserved verbatim on submit/edit (whitespace-only messages are still rejected). Test an indented multi-line example and copying. Existing database content is not rewritten.

## Sorting (migration 04)

Run docs/r4-library-migration-04.sql once on existing databases before testing this revision. Fresh databases already include published_at in the main schema. Newest first (default) sorts messages by publication time, and folders by the most recent published message anywhere within that folder. Alphabetical sorts folder names and message titles using the website locale, with numeric comparison and deterministic tie-breaking. Search results use the same message ordering. The preference is saved in browser localStorage and applies throughout the library; the main category tiles retain their fixed order. Existing published messages fall back to created_at because historical approval timestamps were not recorded. Initial publication sets published_at; approvals of already public messages and edits do not reset it. The API adds publishedAt to public messages without removing existing fields.

Future R4 mobile app update: include a choice between Newest first and Alphabetical for local messages and folders. Determine mobile timestamp/storage behavior when reviewing the app; no mobile changes in this revision.

## Contributor signatures (migration 05)

Run docs/r4-library-migration-05.sql once on an existing database before testing this revision. Fresh databases include the signature column. Contributions can optionally carry a public, unverified nickname (up to 60 characters, one line). Repeated signatures are permitted and are not accounts, ownership credentials or unique identities. The field remains separate from the reusable message body and is not copied with the text. It is visible in the moderation queue, public message list and detail, and included in public JSON exports. Administrators can edit or remove it from published messages. Older messages are unsigned. Search matches signatures case-insensitively within the current category or folder; entering a nickname surrounded by angle brackets (e.g. <Hobbit>) restricts the search to that exact signature, ignoring case and Unicode compatibility differences. The contribution form retains the last entered signature for subsequent submissions within the same page session only. Verify anonymous and administrator submissions, duplicate signatures, exact and ordinary searches, editing, and unchanged clipboard output.

## MCL admin integration and release checklist

The R4 moderation panel is linked from the existing signed-in MCL Admin page. Firebase accounts:lookup validates ID tokens against the configured project's Web API Key; Cloudflare additionally restricts access to the configured UID and existing admin email. No separate moderator password, service-account key or Firestore rules change. Missing config or failed verification denies privileged access. The old R4_ADMIN_KEY is deliberately not accepted by this revision; remove it from Cloudflare after validating the new admin flow. Older preview deployments may still accept it until removed. Public contributions still require Turnstile. See https://firebase.google.com/docs/reference/rest/auth#get_user_data and https://firebase.google.com/docs/auth/admin/verify-id-tokens.

Before merge: confirm migrations 02–05 are applied where needed; verify public submission, moderation, signature search, ASCII whitespace, newest/alphabetical sorting, edit/remove, duplicate handling, mobile layout and direct routes. Verify signed-out and wrong-account access is denied on the API, sign-out revokes local access, and analytics still work. Remove test messages; production and preview should have separate databases and administrator configuration. Check that the production Turnstile hosts and bindings are ready. Merge only after preview acceptance. After deployment, check production routes, login, one controlled submission/approval and remove test content. Do not publish app-import controls yet.

## Post-moderation

No new D1 migration or binding is needed: new Turnstile-verified public submissions keep status `pending` for the existing moderation queue and receive `published_at` immediately. The catalogue, folder and message exports, admin edits and removal now recognize both `published` and `pending` with a non-null `published_at`. Admin submissions retain status `published` and bypass the queue. Approving an already-visible contribution preserves its original publication timestamp; rejecting/removing deletes the same record so it disappears from the queue and public catalogue. Older pending rows with no publication timestamp remain private until explicitly approved (no retroactive publication). Authentication, origin checks, Turnstile, duplicate constraints and public reports remain unchanged. The shared submission UI confirms immediate publication and warns that content may be removed after review. Rejection cannot recall previously copied or imported text. Test public submission, queue, approval, rejection, edit and removal using the local regression test (`node --test tests/r4-library-postmoderation.test.mjs`, Node 22.13+), and a controlled production contribution after deployment.
