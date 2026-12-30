# Content

Websites, posts, pages and menus for your sites

An erxes plugin for the new core (Postgres). `api/` is the API: Express 5,
oRPC and Drizzle. `ui/` is the Module Federation remote web loads. Read the
`AGENTS.md` in the folder you edit. `api/src/modules/tags` and `ui/src/modules/tags`
are the smallest full feature: copy their shape for a new one.

<!-- quality:start -->

## Quality

Every erxes repo on the new stack has this section, unchanged. The brackets name the checks that
enforce a rule; `review` marks the part no tool can check. The rewrite keeps every feature and improves the
architecture. Agents write the code and the checks judge it, so a green check lets a change ship
without line-by-line review.

- `vp run check` is the type check: oxfmt, type-aware oxlint on tsrs and knip in about 10 s. Run it after each edit and before each commit; it replaces `tsc`. `vp run fix` formats and autofixes. [vp run check]
- Port what a feature does, not its code. Fix what the old code got wrong instead of carrying it over. [review]
- Use a maintained library when one does the job. Keep dependencies near their latest release and off deprecated APIs. [typescript/no-deprecated, review]
- One way to do each job. Search for the existing helper before writing one, merge the repeats you find, delete what nothing uses. [knip, review]
- Types flow from the database schema to the contract to the UI. Infer them, so each shape is written once. [pnpm check:generated, review]
- API input, output and events are flat rows, as the table stores them: `referenceType` and `referenceId`, never a nested `{ type, id }` object or a `to…Dto` mapper. A value the row lacks comes from the query. [erxes/no-dto-mapper, review]
- Parse outside input with zod and narrow it, so the code needs no `any`, cast or `!`. [typescript/no-explicit-any, typescript/no-unsafe-type-assertion, typescript/no-non-null-assertion]
- Lint and type rules are the spec: when one fires, fix the code. Silencing it is never the fix, whether by a disable comment, `@ts-ignore`, an override, an ignore, a weaker option or a raised limit. A rule that is wrong changes in its own PR. [typescript/ban-ts-comment, review]
- Split a file or function that outgrows its limit by responsibility (router, service, queries). [max-lines, max-lines-per-function, review]
- Finish the work in the change, with no TODO or FIXME left in code. [no-warning-comments]
- Tests call the public interface (HTTP, the typed client, the rendered page) and assert what it does, never source strings or code shapes. [review]
- Every test runs: a skipped test or an empty suite fails the run. A failing test gets its code or its wrong expectation fixed, never loosened or deleted. [vp run test, review]
- Log through the structured logger, with the facts as fields. A caught error is rethrown or logged with its context. [no-console, review]
- Make the long-term change in one go, with no backward-compatibility shim, stopgap or speculative option. [review]
- Docs, PRs and copy are short: plain words, active voice, what it does or the number. [review]

<!-- quality:end -->

## This repo

- Gates: `vp run check` (format, lint, types, React Doctor, knip, docs and the
  migration drift check), `vp run test` (real Postgres via
  `DATA_TEST_URL`), `pnpm check:rls`, `pnpm build`, and `pnpm e2e`: the daily
  flows in Chromium, light and dark, with axe on every page, against
  `deploy/docker-compose.yml` on a fresh database (CI's e2e job). A stack on
  other ports sets `E2E_BASE_URL` and `E2E_PLUGIN_URL` to its `UI_PORT` and
  `CONTENT_PORT`. `vp run fix` formats and fixes lint.
- Core finds the plugin by these names, so they stay fixed: plugin `content`,
  remote `content_ui` exposing `./config` and `./content`, pages under `/content/*`.
- Every table, index and constraint starts with `content_`, and every table has
  `org_id` with forced row-level security, or is listed in `tools/no-org-id.sql`
  with the reason. Core and other plugins share the database. [pnpm check:rls]
- The lint rules are `@erxes/lint`'s preset. `tools/check-generated.ts`,
  `tools/test/no-skips.ts`, `tools/check-rls.sql` and the quality section above
  come from core's template unchanged, as do `knip.ts` and `doctor.config.jsonc`
  but for the entries they name. Change them in core.
- The plugin reaches core only through `@erxes/plugin-sdk` (`api/src/core.ts`)
  and the UI's `pluginFetch`. It never reads `core_*` tables or imports core code.
- Members are signed in by core: the UI sends a session token, the API checks it
  with `verifyPluginSession`. The same procedures are REST at `/api/v1` for
  scripts, which get the token from core with an API key; `/api/openapi/member.json`
  documents them, `/api/openapi/portal.json` documents `/portal/v1`, and core's
  Settings › Developer › API reference shows both (the manifest's `api.docs`).
  Renaming a procedure breaks those scripts. A website's web and mobile apps (publishable key)
  and its server (secret key) call `/portal/v1` (`docs/public-api.md`) with its portal's token
  (`X-Portal-Token`): core gives it for a portal key made in Settings › API keys, and the
  token's organisation and portal find the website under row-level security.
  `verifyPortalRequest` checks the token, the customer, the browser's address and whom to
  rate-limit (`public/http.ts`); `/public/v1` is the old address, kept while websites move. The
  plugin issues no keys; what the portal may do (read, or also write) is the website's
  `portalAccess` (with `portalApiEnabled` off, every call gets 403), and a publishable key's caller writes only as a signed-in customer. `/public/files/<org id>/<file id>`
  needs no token: it redirects to a core file only while published content names it
  (`public/files.ts`), and the website API puts that address in each file's `publicUrl`.
- A website's media library (`files/`) is `content_files`: a row per core file, with its folder, alt
  text, caption and credit. Triggers on the tables that hold files (`content_index_files`) keep
  `content_file_uses`, which "Used in" reads, and a cron job adds each file used to the library
  (`files/index-job.ts`), so nothing else records one. A member without `content.file.all_uploaders`
  sees only their own files and those in shared folders: read files through `visibleFiles`
  (`files/library.ts`). A new column that holds files needs a line in
  that function. `content.file.download` lets a member download many as one ZIP: a procedure
  (`files/downloads.ts`) checks the files and limits and gives a 5-minute link, and
  `/api/downloads/files.zip` streams it from storage (`files/zip.ts`).
- A website is the unit everything belongs to; tables point at it with
  `(org_id, website_id)` foreign keys, so no row can name another
  organisation's website. Slugs, numbers and codes are unique per website.
- The default language is the row itself; other languages live in
  `content_translations`. Changing a website's default language swaps them in SQL
  (`translations/rehome.ts`). Reads never write: a core job publishes scheduled
  posts and archives expired ones at their time (`posts/schedule.ts`), and its
  cron catches any a lost job left.
- Mongolian spell check runs on the API (`spelling/`): `dictionary-mn` in a worker thread, the
  everyday words it lacks (`starter-words.ts`) and each website's own words
  (`content_spelling_words`). Browsers check other languages.
  `ui/src/components/SpellCheck.tsx` underlines them in the rich text editors with the CSS Custom
  Highlight API, so neither the text nor core's `Editor` changes. A website's `spellCheck` turns it off.
- Skills in `.agents/skills/`: `endpoint` for a procedure, `schema-change` for a
  table or column, `ui-patterns` for any page (lists, filters, forms, settings)
  so it reads as core's own, `verify` before calling a change done.
- `skills/erxes-website/` is for the developers of websites on this content: a guide and an AI skill
  they copy into their own repo. A change to `/portal/v1`, its events or the editor's HTML updates it.
- The old erxes `content` plugin's CMS lives on here, new features only: no
  importer brings the old data over. Webbuilder is out of scope, and the
  knowledge base is frontline's. Not here yet: Postiz sharing (needs the agent
  plugin), default roles (core's), and the record-detail pages. A website runs on the portal customers sign
  in to in core that a member picked: a new one or one made in Settings › Portals
  (`websites/sign-in.ts`, scope `portals:write`), or none yet. Core owns the portal's name and web
  addresses; a customer token opens only the website on its portal. Customers follow a website or its
  categories (`subscriptions/`); a post that first goes live queues a core job
  that sends it to them through core's customer notifications (`posts/notify.ts`).
- What core promises plugins, and what counts as a breaking change, is core's
  `plugin-contract` skill (erxes repo, branch `postgre`).
