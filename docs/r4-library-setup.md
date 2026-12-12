# R4 Community Message Library

This feature uses Cloudflare Pages Functions and a dedicated D1 database. It does not change the existing Firebase project or mobile app.

## Cloudflare setup (required before merging or testing)

1. Open Workers & Pages > D1 and create a database, e.g. r4-library.
2. In the D1 console, run the complete SQL in docs/r4-library-schema.sql.
3. Open the existing MCL Pages project > Settings > Bindings. Add a D1 database binding named R4_LIBRARY_DB and select the database. Configure production; for previews use a separate D1 database if possible.
4. Create a Managed Turnstile widget. Authorize morningcoffeelabs.no and any exact preview/custom hostnames you will use. Under Pages Settings > Variables and Secrets set R4_TURNSTILE_SITE_KEY (plain text) and R4_TURNSTILE_SECRET (encrypted secret).
5. Generate a strong random administrator secret (at least 32 random bytes; e.g. PowerShell: [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)) on PowerShell 7). Add R4_ADMIN_KEY as an encrypted secret. Never commit it or put it in a URL.
6. Deploy/redeploy the branch on Cloudflare Pages (build command npm run build, output dist, project root repository root). The root functions folder is automatically compiled by Pages. The existing GitHub Pages workflow is static and cannot run this API; use Cloudflare for this feature.

## Use

Public: /r4/library. The only new entry link on the website is on /r4. No account is needed for public contributions. The contributor chooses an existing folder or proposes a new folder and supplies the first message. A new folder appears publicly only when it contains an approved message. Category and folder mean the same thing in this first release, with no nesting. The interface follows the site language, while message language is independent.

Management: /r4/library?manage=1. Enter the administrator key (kept in memory only; lost on refresh). An authenticated administrator can directly publish contributions, approve or reject pending contributions, and remove published messages. Rejection/removal deletes the record. Public access remains read-only apart from moderated submissions. Do not publish personal data or copyrighted material without permission; users grant permission to publicly display and reuse their submitted text. Reports use the MCL support email.

## API for later app integration

GET /api/r4-library returns published folders and messages (and the public Turnstile site key).
GET /api/r4-library?folder=ID returns {version:1,type:"folder",folder:{id,name,messages:[{id,title,text,language}]}}.
GET /api/r4-library?message=ID returns {version:1,type:"message",message:{id,title,text,language}}.
Folder IDs are hashes of normalized names; message IDs are UUIDs. Public exports contain approved text only. App entitlement and local import are deliberately deferred; no mobile import buttons are shown yet.

## Smoke test before production

- Open /r4 and follow the library link; check both languages and light/dark themes.
- Submit anonymously in a new folder; verify it is not visible publicly before approval.
- Open management, enter the key, approve the message, then verify public listing, search and copying.
- Submit another message into that folder. Verify the existing folder is reused.
- Reject a pending message; remove a published message; check they are absent from public JSON.
- Verify missing/wrong administrator keys cannot read pending messages or approve them, and missing Turnstile tokens cannot submit anonymously.
- Confirm the public JSON endpoints return only published messages.
- Check Cloudflare preview and production separately.

The library initially loads the full published catalogue; pagination and crawlable individual folder pages should be considered as the catalogue grows. Turnstile reduces automated spam but is not a complete abuse prevention mechanism; consider Cloudflare rate limiting if needed. A missing binding or secret fails closed; the API never treats an unverified visitor as admin.

## UI and administration update

Folders and messages are collapsible; search/filter opens matching folders by default. Contributions and admin edits use native dialogs. Administrators can edit published message titles, text and language, and rename folders (including pending messages in the same folder). Folder IDs remain stable across renames. Existing names cannot be reused for renaming another folder. No database migration is required. Expanded language codes are accepted by the API and displayed in both site languages. Test old and new folder names, duplicate edits, and unauthorized edit/rename requests before merging.
