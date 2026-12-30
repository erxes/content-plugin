# Portal API

For a website, mobile app or server that shows a website's posts, pages and menus from erxes. It shows published posts and pages only.

Building a website? Start with the [guide](../skills/erxes-website/guide.md), which has working code for each step. This page is the reference.

**Address:** `https://<plugin address>/portal/v1` (before 2026-11-23 `/public/v1`, which still answers while websites move).

**Token:** a website runs on the portal in core a member picked for it, when it was created or in its Settings > Website API, which also shows the portal's id. Make a portal key for that portal in erxes Settings › API keys › Portal keys, of one of two kinds:

- **Publishable** (`erxpk_…`) for a website or mobile app: it goes inside the app, where anyone can read it. A browser may use it only from the portal's web addresses (erxes Settings › Portals); a mobile app sends no `Origin`.
- **Secret** (`erxp_…`) for your own server: keep it there, never in browser or app code. A browser holding a secret key's token gets 403.

Trade the key at `POST https://<core address>/core/v1/portal-auth/token` with `{ "key" }` for a 15-minute token, and send the token as `X-Portal-Token`. A token opens the one website on its portal. Browsers may call from any page (no cookies): the token decides. The website's Settings > Website API sets what it may do: it always reads published content, and with **Add posts and content** it can also add content. Turning **Website API on** off refuses every call at once with 403. Anyone can read a publishable key, so an app adds content only with a signed-in customer's token (the post is theirs); content that is the website's own comes from your server with a secret key. Revoking a key in core stops its tokens within 15 minutes.

Errors are `{ "code", "status", "message" }`. Limits are per visitor of each website: 1200 requests a minute, and 120 a minute for changes (every `POST` that adds something, `PATCH`, `PUT` and `DELETE`). A signed-in customer is one visitor wherever they call from, so customers of a mobile carrier who share an address don't share a limit. Anyone else with a publishable key is one visitor by address, as is the visitor a server with a secret key names in `X-Visitor-Ip`. Each of these gets a quarter of those limits. A server that names no visitor is one visitor.

Add `?language=mn` to any read to get the content in another of the website's languages. A field with no translation keeps the default language's text, and each post says whether it was `translated`.

| Group     | Route                                                                           | Purpose                                                                                       |
| --------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Site      | `GET /site`                                                                     | Name, SEO, languages, post address settings                                                   |
| Posts     | `GET /posts?page=&perPage=&search=&type=&categoryIds=…&authorId=`               | Published posts; `categoryIds` and `tagIds` take `a,b`; `authorId` gives one author's         |
| Posts     | `GET /posts/{key}?by=id\|slug\|number`                                          | One post; `by` defaults to the website's post address field                                   |
| Posts     | `GET /posts/most-viewed?days=7&limit=10`                                        | Most viewed in the last days                                                                  |
| Posts     | `POST /posts/{id}/views`                                                        | Count one visit (call once per page view)                                                     |
| Posts     | `POST /posts/{id}/reactions`                                                    | `{ "reaction": "like", "action": "add" \| "remove" }`                                         |
| Posts     | `GET /posts?ids=a,b`, `GET /posts?fields[group][code]=value`                    | Posts by id, in the order asked, or by a custom field; see Custom fields below                |
| Posts     | `GET` and `POST /posts/{id}/comments`                                           | A post's comments, and a new one; see Comments below                                          |
| Structure | `GET /categories`, `GET /categories/{id or slug}`                               | Active categories; `parentId` builds the tree                                                 |
| Structure | `GET /tags`, `GET /pages`, `GET /pages/{id or slug}`                            | Tags and published pages; a tag's `parentId` builds its tree                                  |
| Structure | `GET /pages?ids=a,b`                                                            | Pages by id, in the order asked                                                               |
| Structure | `GET /redirects?path=`                                                          | Where an old address goes now; see Addresses below                                            |
| Structure | `GET /menus?kind=main`                                                          | Menu entries in order, each with its `url`; `parentId` for submenus                           |
| Structure | `GET /post-types`, `GET /field-groups?postType=`                                | Post types and custom field definitions                                                       |
| Structure | `GET /products?ids=a,b`                                                         | Products a `products` custom field picked; see Custom fields below                            |
| Banners   | `GET /banners?placement=&category=&language=&device=`                           | A placement's banners showing now; see Banners below                                          |
| Banners   | `POST /banners/views`                                                           | `{ "ids": [...] }`: count the banners a page showed                                           |
| Customer  | `GET`, `PUT` and `DELETE /subscriptions`                                        | What the signed-in customer follows; see Customers below                                      |
| Write     | `POST /posts`                                                                   | Add a post; with a customer token it is theirs                                                |
| Write     | `POST /categories`, `/tags`, `/pages`, `/post-types`, `/field-groups`, `/menus` | Add structure; a page is a draft unless `status` is `published`                               |
| Write     | `PATCH` and `DELETE /menus/{id}`                                                | Change a menu entry, or move it to the Trash                                                  |
| Write     | `PUT /translations`                                                             | `{ objectType, objectId, language, title, content, excerpt, slug, seoTitle, seoDescription }` |

A list of one category (`categoryIds=` with a single id) starts with the posts editors pinned to
that category, in their order; the rest follow by `sortField`. Lists of several categories, or of
none, are not reordered.

`featured=true` lists only the posts editors featured, and `sortField=featuredAt` puts the most
recently featured first. Posts never featured come last in that order.

## Previews

Members preview a post, draft or not, on the site's own page. Set the page's address in the
website's details as **Preview page**, such as `https://news.mn/api/preview`. **Preview** in the post
editor opens it with three query parameters: `token`, `path` (the post's address on the site, such as
`/posts/road-works`) and `language`.

The page's server calls `GET /preview?token=…` with the portal token and gets the post as it is
saved now, in the same shape as `GET /posts/{key}`, then renders it in the post layout. Its image and
file addresses carry the token, so a draft's files load too. A token opens only that post on that
website and lasts 15 minutes; after that the call answers 404. Don't cache a preview, and keep the
page out of search engines (`noindex`).

## Edit links

A member who opens the website from erxes sees an **Edit** link on the posts they may change, as a
signed-in WordPress author does. **Preview** and **Open on the website** in the post editor go
through the preview page, and add an `editor` token to its address. Open on the website gives no
`token`: the page goes on to `path`, the post's address.

The page's server calls `GET /editor?token=…` with the portal token. The answer is the `websiteId`,
the `memberId`, `editsAll` (the member edits every writer's posts; otherwise only their own) and
`expiresAt`, 30 days on. Another website's token, an expired one or a preview token answers 404.

The site keeps the answer in the browser until `expiresAt`. On a post whose `authorId` is the
`memberId`, or on every post with `editsAll`, it shows a link to
`<erxes address>/content/cms/{websiteId}/posts/detail/{post id}`. Build that address from the site's
own setting for its erxes, never from the link it was opened with, so no link can point
the button elsewhere. erxes still decides what the member may open.

## The site as returned

`GET /site` gives the website's `name`, `shortTitle` (a short name, for a browser tab or an app's name), its search engine text `metaTitle`, `metaDescription` and `metaKeywords` (a list of keywords), its `metaImage`, `siteLogo` and `favicon`, its `language` and `languages`, and how post addresses are made: `publicUrl`, `postUrlField` and `postUrlPrefix` (a `{language}` in it stands for the language the post is read in, as in `/{language}/article`), and `languagePaths`, the site's name for a language where it isn't the code (`{ "zh-cn": "cn" }` gives `/cn/article`). Members edit them in the website's Settings.

## Posts as returned

Each post has its `type` code, `categories` and `tags` (`id`, `name`, `slug`), `authorKind` (`member`, `customer` or `website`) and `authorId` (null for the website), `authorName` (a member's post: the name on their profile; an imported post: the old site's byline) and `authorAvatarUrl` (the member's profile photo, which opens with no token; null when they have none), and `customFieldsMap`: `{ groupCode: { fieldCode: value } }` for the field groups that show on it. `seoTitle` and `seoDescription` fall back to the title and excerpt, and `seoImage` to the thumbnail; `seoKeywords` is a list. Pages and categories have the same four, falling back to the name and description. `commentsOpen` says whether the post takes comments now, and `commentCount` how many it shows. `reactions` lists what `POST /posts/{id}/reactions` takes for the post: its own, or the website's Settings › Posts › Reactions on posts when it sets none; an empty list means none, so hide the buttons.

Scheduled posts appear at their time, and posts with an archive time leave when it passes: core runs the plugin's schedule job then, usually within seconds. Reads never change a post, so answers can be cached.

## Addresses

A post, page, category or tag may have its own `slug` in each language; without one, the default
language's opens it. `GET /posts/{slug}?by=slug`, `/pages/{slug}` and `/categories/{slug}` take the
slug of any language, and slugs the object had before. The answer's `slug` is the one for the
language read: when it isn't the one in the address, send the visitor there with a 308.

Members keep a list of other old addresses, such as an old site's, in Settings › Redirects. Before a
404, ask `GET /redirects?path=/2019/about`: a match gives `[{ "fromPath", "toUrl" }]`, `toUrl` a path
on the site or a full address. Without `path` it gives every redirect, to build into a site.

## Comments

A website takes comments once **Allow comments** is on in its Settings › Posts; until then these
calls answer 403. A post can close its own (`commentsOpen`); the comments it has still show.

`GET /posts/{id}/comments?page=&perPage=` gives `comments`, newest first, `totalCount`, and
`replies`: every answer to the comments on that page, oldest first, each naming its comment in
`parentId`. `authorKind` is `customer`, `guest` or `member` (the team, with an `authorAvatarUrl`).
`authorName` is empty once a customer is deleted. `content` is plain text: escape it.

`POST /posts/{id}/comments` takes `{ "content", "parentId"?, "name"?, "email"? }`. With a signed-in
customer's token the comment is theirs. Without one it needs a `name`, and **Comment without signing
in** must be on. Only moderators see the `email`. The answer's `status` is `approved` (it shows now)
or `pending` (it waits for a moderator). The same words twice on a post within ten minutes answer 409.

Each person may send 5 a minute. A server with a secret key must name its visitor in `X-Visitor-Ip`:
without it, all its visitors share 20 a minute.

## Menus

A website's menus (Main, Footer…) are made in erxes, each with a `code`: `GET /menus?kind=<code>` gives its entries. An entry links to an address (`linkType` `url`), or to records: `targetIds` holds one page, post or tag, or one or more categories, and `linked` gives each one's `id`, `title` and `slug`. Its `url` is worked out when read, so renaming a target never breaks it: categories follow the website's category address in Settings › Posts, `/category/{slug}` by default. A query parameter there repeats for each category: `/news?categoryId={id}` gives `/news?categoryId=a&categoryId=b`. An entry whose targets were all deleted has an empty `url`. `POST` and `PATCH /menus` take `targets`, each an id, slug or address, and `kind` must name a menu the website has.

## Custom fields

A value has the shape of its field's `type`: text for most, a number, `true`, a list of options, a file, and these:

- `date`: a day, `"2026-12-31"`.
- `datetime`: a moment as an ISO timestamp in UTC, `"2026-12-31T06:30:00.000Z"`. The editor sets it in the member's time zone; show it in the reader's.
- `daterange`: the first and last day, `{ "from": "2026-12-28", "to": "2026-12-31" }`. One day has the same `from` and `to`.
- `phone`: digits after a `+`, with the country code, `"+97699112233"`.
- `gallery`: images in the editor's order, each a file like an `image` value, with its `publicUrl`.
- `spreadsheet`: rows of text cells, `[["Size", "Price"], ["S", "10"]]`. The first row is the heading.
- `products`: core product ids, `["…", "…"]`. `GET /products?ids=` (up to 50) gives each one's `id`, `kind`, `name`, `code`, `description`, `unit`, `price` and `currency`, in the order asked. It leaves out archived products and any that no published content names. Prices are integers in the currency's smallest unit. Until the organisation's owner approves the plugin reading products in core, it answers 503.

- `posts` and `pages`: ids of the website's posts or pages, in the order picked. `GET /posts?ids=` and `GET /pages?ids=` give them, leaving out any not published.
- `repeater`: rows in the editor's order, each `{ fieldCode: value }` for the row's own fields: `[{ "name": "Saraa", "photo": { … } }]`.

`GET /posts?fields[job][city]=Darkhan` lists the posts whose field `city`, in the group `job`, holds
that value. `fields[job][city][]=Darkhan&fields[job][city][]=Erdenet` takes either, and up to 10
fields must all match. A list matches when the value is in it. Date ranges, files, images, rich text,
spreadsheets and repeaters can't be asked for: those, and codes the website doesn't have, answer 400.

## Field groups

A field group shows where its `rules` say, as in WordPress's ACF: on a record that matches every rule of one group. Each rule is `{ "param", "operator", "value" }`, `operator` `is` or `isNot`:

| `param`          | `value`                                           |
| ---------------- | ------------------------------------------------- |
| `postType`       | `post`, `page`, `category` or a post type's id    |
| `postCategory`   | a category's id; a post filed under it            |
| `page`           | a page's id                                       |
| `pageParent`     | a page's id; the pages directly under it          |
| `category`       | a category's id                                   |
| `categoryParent` | a category's id; the categories directly under it |

Events filed under Sports, and the pages under About:

```json
{
  "label": "Match",
  "code": "match",
  "rules": [
    [
      { "param": "postType", "operator": "is", "value": "<event type id>" },
      { "param": "postCategory", "operator": "is", "value": "<sports id>" }
    ],
    [{ "param": "pageParent", "operator": "is", "value": "<about id>" }]
  ]
}
```

`GET /field-groups?postType=&pageId=&categoryId=` lists the groups with an `is` rule naming each one given; `postType` takes a code or an id.

## Files

Files are core's, and `url` (`/core/v1/files/<file id>/download`) opens only for a signed-in member. Each file in a post, a page, the site's `metaImage`, `siteLogo` and `favicon`, and each `image`, `file` or `gallery` custom field file also has `publicUrl`, which opens with no token, so it works in `<img src>`:

`https://<plugin address>/public/files/<org id>/<file id>`

An image's `alt` says what it shows, when a member wrote it: use it as the `<img>`'s `alt`. Images inside `content` carry theirs already. `caption` and `credit` (who made it) come with a file picked from the website's media library, when a member wrote them there.

Add `?w=<pixels>` to an image's `publicUrl` for a smaller one, from 16 to 4096 wide: `<img src="…?w=800" srcset="…?w=400 400w, …?w=800 800w">`. It works where the organisation stores images in Cloudflare Images with flexible variants on; elsewhere the address opens the full image.

A post's or a page's `pdfAttachment` is `{ pdf, pages }` or `null`: the PDF, and an image of each of its pages in order (up to 100), so a site shows the PDF as `<img>`s with no PDF viewer.

The org id is your erxes organisation's. Images and file links inside a post's or a page's `content` already use that address. It redirects to a storage link that lasts a few minutes; browsers may keep the redirect for a minute. It answers 404 unless a published post or page, an active category, a menu entry, an active banner, a translation of one of them, or the site's settings names the file. A draft's file stays private.

## Banners

A website turns banners on in its Settings › Banners, which also lists its placements: the slots banners fill, each with a `code`. While banners are off, `/banners` answers 403.

`GET /banners?placement=home-top` gives the placement (`code`, `name`, `width`, `height`, `rotation`, `afterParagraph`) and its banners showing now: active, inside their dates, and aimed at the page. Send the post's `category`, the `language` and the `device` (`desktop` or `mobile`) so banners aimed elsewhere stay out. A placement whose `rotation` is `random` gives one banner, picked by weight on each call; `all` gives every one, heaviest first, for the website to rotate.

Each banner has `kind` (`image` or `html`), `image` and `mobileImage` with their `publicUrl`, `html`, `altText`, `newTab` and `clickUrl`. Link the banner to `clickUrl`, not to the advertiser: it counts the click and redirects. It needs no token and answers 404 once the banner stops showing. When banners come into view, send their ids once to `POST /banners/views`.

## Customers

Customers sign in to the website's portal through core, with a code core sends to their email. Each portal has its own customer accounts.

1. Put the website on a portal (its Settings > Website API), and give the portal the **web addresses** its pages run on (`https://blog.example.com`, or `http://localhost:3000` while developing) in erxes Settings › Portals.
2. Every call below sends the website's portal token as `X-Portal-Token`, the same token this API takes; it names the portal, so no call names it.
3. Create an account: `GET https://<core address>/core/v1/portal/auth/fields` lists the extra fields readers may fill in. `POST /core/v1/portal/auth/sign-up` with `{ "kind": "email", "value": "ann@example.com", "firstName", "lastName"?, "birthDate"?, "customFields"? }` emails a code; `POST /core/v1/portal/auth/sign-up/confirm` with `{ "kind", "value", "code" }` makes the account and signs in. An address that already has one gets a code too, and confirming it signs in.
4. Sign in: `POST /core/v1/portal/auth/code` with `{ "kind", "value" }` emails a code to an address with an account (any other gets none, with the same answer), then `POST /core/v1/portal/auth/sign-in` with the `code`. Both ways answer `{ accessToken, refreshToken, expiresIn, customer, created }`. The access token lasts 15 minutes; `POST /core/v1/portal/auth/refresh` with `{ "refreshToken" }` gives new ones.

Browsers may make these calls only with a publishable key's token traded from that same web address; mobile apps and servers send no `Origin`. Phone codes wait until core can send texts.

The access token goes in `Authorization: Bearer <token>` next to `X-Portal-Token`. A post added with it is the customer's; one added without it belongs to the website. A token that is invalid, or from a sign-in to another portal, answers 401. Core's agents may send a customer token core issued them alone, with no `X-Portal-Token`.

A signed-in customer can follow the website or some of its categories, with read access. `PUT /subscriptions` with `{}` follows the website, and with `{ "categoryId": "…" }` a category; `"email": true` also sends new posts by email. `DELETE /subscriptions` stops following the website, and `DELETE /subscriptions?categoryId=…` a category (many mobile HTTP clients send no body with `DELETE`; a body like `PUT`'s also works). Each call answers what they now follow.

When a post first goes live, published or at its scheduled time, it goes once to every customer who follows the website or one of its categories, unless the editor turned off "Send to subscribers". It lands in their inbox on this portal in core: read it at core's `GET /core/v1/portal/me/notifications?source=content` with the same customer token and `X-Portal-Token`. `kind` is `content.post.published`, `entityId` is the post, and `data` holds `websiteId`, `postId`, `slug` and `url`. `url` is the post's address when the website's settings give a public URL, and an email carries it too.
