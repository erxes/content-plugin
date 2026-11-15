# ui

The Module Federation remote `content_ui`. web loads `./config` (`CONFIG`)
and renders `./content` (the `Content` export) under `/content/*`.

- `rsbuild.config.ts` declares web's shared singletons with `import: false`,
  reading the list from `erxes-ui/federation`, so it follows the installed
  erxes-ui. A missing name bundles a second copy and breaks at runtime.
- Folders follow core's web: each feature in `src/modules/<feature>/`, the
  parts features share in `src/components/` and `src/lib/`, text in
  `src/i18n/`. Import across folders with `@/` (`src/modules/`) and `~/`
  (`src/`): `import { PostsPage } from '@/posts/PostsPage.tsx'`,
  `import { orpc } from '~/orpc.ts'`. Within a folder, import with `./`.
  Routes are in `src/Content.tsx`, one lazy chunk per page.
- Build pages from `erxes-ui` components and its root export. Any Tailwind
  class works, on erxes-ui's tokens; `src/styles.css` builds the plugin's own
  utilities and `src/Content.tsx` passes them to `addPluginStyles`. erxes-ui's
  design rules hold here too: no inline styles or raw colours.
- Data goes through `src/orpc.ts`: `useQuery(orpc.posts.list.queryOptions(...))`,
  `useMutation(orpc.posts.create.mutationOptions(...))`. Types come from
  `api/src/router.ts`; after a mutation, invalidate `orpc.<group>.key()`.
- Lists filter the way core's do (`src/components/list/ListFilter.tsx`): one
  bar under the header, each applied filter a chip, the filter button's menu
  offering search and every field. Filters live in the address (search is
  `searchValue`). Rows show in `RecordList` (erxes-ui's record table), with
  `SelectionBar` for bulk actions. No search boxes or toggle tabs above a list.
- Forms open in the side panel (`src/components/FormSheet.tsx`): `?<key>=<id>`
  or `?<key>=new` opens it, one `FormRow` per field, Cancel and Save at the
  bottom. A form gets its own page only when it has sections, as the post and
  page editors do. Dialogs are for confirmations.
- Settings are not records and never use `FormRow`s: a settings page is
  `src/components/SettingsPage.tsx` (`SettingsPage`, `SettingsSection` cards,
  `SettingsForm` with the sticky Discard and Save) with the fields in
  `src/components/SettingsFields.tsx`, one react-hook-form and zod form
  (`src/lib/useSettingsForm.ts`), as core's Settings › Profile.
- Members show through erxes-ui's `MemberInline` and `EntityPicker`, given
  `memberQueries` from `@erxes/core-contract/client`.
- Text goes through `useT()` (`src/i18n/i18n.ts`) with the English text as the
  key; every new string gets its Mongolian in `src/i18n/mn.json`.
- Development: `pnpm dev:ui` serves `http://localhost:3099/remoteEntry.js`;
  web loads it from the manifest's `UI_ENTRY_URL` or from its own
  `PUBLIC_PLUGINS=content_ui@http://localhost:3099/remoteEntry.js`.
