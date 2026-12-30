---
name: erxes-website
description: Build or change a website that shows content from erxes (posts, pages, menus, categories, banners, galleries) through the content plugin's portal API. Use when code calls /portal/v1 or sends X-Portal-Token, when a published post is slow to appear on the site, or when adding a page, gallery, banner, preview or webhook to such a site.
---

# A website on erxes content

`guide.md`, beside this file, has working code for every step. Read the step you need before writing
code. The exact routes and fields are in `https://<plugin address>/api/openapi/portal.json`: fetch it
instead of guessing a field name.

## Before you write

1. Look for the site's own erxes client, cache tags and gallery component, and extend them. Don't add
   a second client.
2. Find the three settings by name, never printing their values: core's address, the plugin's address
   and the portal key. Missing ones come from the erxes admin (guide, step 1). Never make one up.
3. Generate types from the API document (guide, step 2). Don't write response types by hand.

## Rules

- **Key:** a secret key (`erxp_…`) is used on the server only. Browser code calls the site's own
  server, or uses a publishable key (`erxpk_…`).
- **Token:** keep the 15-minute token and share it between requests. On a 401, get a new one once.
- **News lists:** send `sortField=publishedAt`. The default order is when posts were created.
- **One category:** send exactly one id in `categoryIds` to get the editors' pinned posts first.
  Child categories aren't included; adding their ids drops the pins.
- **Files:** show `publicUrl`, never `url`, and don't store the address it redirects to.
- **Links:** build post addresses from `/site` (`postUrlPrefix`, `postUrlField`, `languagePaths`).
  Use each menu entry's `url` as it is.
- **One post:** `/posts/{key}` looks up by `postUrlField`, which is `id` on a new website. A slug that
  answers 404 needs `?by=slug` or the setting changed.
- **HTML:** sanitize `content`, and keep `class`, `style` and `data-*`. Without them galleries and
  wrapped pictures break.
- **Galleries:** replace `div.erxes-editor-gallery` with a component by its `data-layout`: `grid`,
  `carousel` or `thumbnails`.
- **Banners:** link to `clickUrl`, count views once when seen, and never cache a `random` placement
  with the page. A 403 means banners are off: show nothing.
- **Fresh pages:** cache reads, refresh them from a signed `content.*` webhook, and keep a timer of a
  few minutes for the changes that send no event (guide, step 8).
- **Previews:** never cache or index them, and redirect only to paths on this site.
- **Missing records:** a 404 from the API is a 404 page. Any other failure shows the last good copy.

## A published post is slow to appear

Check in this order, and measure each before changing code:

1. **The API:** is the post in `/posts?sortField=publishedAt`? If not, it isn't published yet, or
   the list asks for another category, type or language.
2. **The webhook:** erxes Settings › Webhooks lists each delivery. None: it is missing, turned off
   or not subscribed to `content.*`. 401: the secret is wrong, or the body was parsed before its
   signature was checked.
3. **The site's cache:** does the webhook refresh the tag this list is cached under?
4. **The CDN and browser:** read the page's `cache-control` and `age` headers.

## Done when

The site's own checks pass, and you have seen the change in a browser with real content, at phone and
desktop width. For a list, article or cache change, also publish a test post on a test website and
time how long it takes to appear. Say what you couldn't check.
