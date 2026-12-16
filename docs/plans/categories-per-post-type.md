# Plan: categories per post type

For the week of 2026-12-21. Follows the sidebar change (`feat/nav-groups`), which put For review,
Categories and Tags under Posts and moved Post types and Custom fields into the website's settings.

## Goal

A post type (Videos, Events) gets its own group in the sidebar, as Posts has, with its own
categories, the way WordPress ties a taxonomy to post types. A video's editor offers only the
categories for videos.

## Decisions

- **A category lists the post types it applies to.** An empty list means every type, so every
  category made before this keeps working with no data migration.
- **Categories are not split into separate trees per type.** Pins, member category limits,
  customer follows, menu links, reports and the website API all read categories per website, and
  stay that way.
- **Tags stay shared by every type.** Separate tag lists per type mostly make duplicates
  ("Ulaanbaatar" for news and again for videos). A type's Tags page shows the tags its posts use.

## Data

- `content_categories.type_ids text[] not null default '{}'`. Posts keep their type in
  `content_posts.type`: `'post'` for a plain post, or the post type's id (its code can change, its
  id can't). The array holds the same values. Use the `schema-change` skill and add a migration.
- Deleting a post type (`post-types.ts` `remove`) takes its id out of every category's
  `type_ids` in the same transaction. Deleting it is already refused while it has posts.

## API

- `categories.create` and `categories.update` take `typeIds`. Each one must be `'post'` or a post
  type of the same website (400 otherwise).
- `categories.list` takes an optional `type`. It returns the categories whose `type_ids` is empty
  or contains that type.
- Saving a post (`posts/service.ts` `checkTerms`) refuses a category that doesn't apply to the
  post's type. This covers create, update, `posts.changeTerms` (the bulk bar) and import.
- Changing a post's type drops the categories that don't apply to the new type, or refuses the
  change. Decide which (see Open questions).
- Website API: `GET /portal/v1/categories` takes an optional `type` (a type code, as the website
  knows it), and each category gets `postTypes`. Document both in `docs/public-api.md`. Leaving
  `type` out returns what it returns today, so montsame-newspaper keeps working.
- Publish a `structure_changed` event when a category's types change (`websites/activity.ts`), so
  websites refresh.

## UI

- Sidebar: each active post type becomes a group like Posts, with All {plural}, Categories and
  Tags, open while you're in it (`ui/src/modules/posts/PostLists.tsx`, `useInPosts`).
- New routes `types/:typeCode/categories` and `types/:typeCode/tags`, on the existing
  `CategoriesPage` and `TagsPage` with a type filter. The type's Tags page lists the tags its
  posts use.
- Category panel: a "Post types" multi-select. Empty reads "All post types".
- Post editor: the category picker (`PostTermsPanel`, `TermPicker`) and the bulk bar
  (`BulkTermPicker`) offer only the post's type's categories.
- Mongolian for every new string in `ui/src/i18n/mn.json`.

## Tests

- API: list by type; create, update and save refused for a type that doesn't fit; deleting a type
  clears it from categories; website API `?type=`.
- e2e: the type's group opens with its Categories, and a video's picker shows only video
  categories. Update `e2e/pages.spec.ts` for the new sidebar links.

## Open questions

- Changing a post's type: drop the categories that no longer apply, or refuse until they're
  removed? Dropping is easier for editors. Refusing is safer.
- Should the plain Posts group's Categories page show every category, or only those for `post`?
- montsame-newspaper: does any section need categories filtered by type, or is the default enough?
