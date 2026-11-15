# Website API

For a website that shows its posts, pages, menus and help center from erxes. Lists show published posts and articles only.

**Address:** `https://<plugin address>/public/v1`

**Key:** create one in the website's Settings > API key and send it as `x-api-key`. A key opens one website. A **read** key reads published content and may sit in browser code. A **write** key can also add content: keep it on your server. Replacing a key stops the old one at once.

Errors are `{ "code", "status", "message" }`. Limits are per website: 1200 requests a minute, and 120 a minute for changes (every `POST` that adds something, `PATCH`, `PUT` and `DELETE`).

Add `?language=mn` to any read to get the content in another of the website's languages. A field with no translation keeps the default language's text, and each post says whether it was `translated`.

| Group     | Route                                                                           | Purpose                                                             |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Site      | `GET /site`                                                                     | Name, SEO, languages, post address settings                         |
| Posts     | `GET /posts?page=&perPage=&search=&type=&categoryIds=…`                         | Published posts; `categoryIds` and `tagIds` take `a,b`              |
| Posts     | `GET /posts/{key}?by=id\|slug\|number`                                          | One post; `by` defaults to the website's post address field         |
| Posts     | `GET /posts/most-viewed?days=7&limit=10`                                        | Most viewed in the last days                                        |
| Posts     | `POST /posts/{id}/views`                                                        | Count one visit (call once per page view)                           |
| Posts     | `POST /posts/{id}/reactions`                                                    | `{ "reaction": "like", "action": "add" \| "remove" }`               |
| Structure | `GET /categories`, `GET /categories/{id or slug}`                               | Active categories; `parentId` builds the tree                       |
| Structure | `GET /tags`, `GET /pages`, `GET /pages/{id or slug}`                            | Tags and pages                                                      |
| Structure | `GET /menus?kind=main`                                                          | Menu entries in order, each with its `url`; `parentId` for submenus |
| Structure | `GET /post-types`, `GET /field-groups?postType=`                                | Post types and custom field definitions                             |
| Write key | `POST /posts`                                                                   | Add a post; with a customer token it is theirs                      |
| Write key | `POST /categories`, `/tags`, `/pages`, `/post-types`, `/field-groups`, `/menus` | Add structure                                                       |
| Write key | `PATCH` and `DELETE /menus/{id}`                                                | Change or delete a menu entry                                       |
| Write key | `PUT /translations`                                                             | `{ objectType, objectId, language, title, content, excerpt }`       |

## Posts as returned

Each post has its `type` code, `categories` and `tags` (`id`, `name`, `slug`), `authorKind` (`member`, `customer` or `website`) and `authorId` (null for the website), and `customFieldsMap`: `{ groupCode: { fieldCode: value } }` for the field groups that show on it. `seoTitle` and `seoDescription` fall back to the title and excerpt.

Scheduled posts appear once their time comes, and posts with an archive time leave when it passes. Nothing needs to run for that.

## Customers

A signed-in erxes customer's token goes in `Authorization: Bearer <token>` next to `x-api-key`. A post added with it is the customer's; one added without it belongs to the website. A token that is invalid or for another organisation answers 401.

## Knowledge base

A website's help center: topics hold a tree of categories, and categories hold articles.

| Route                                                          | Purpose                                                                                         |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /kb/topics`                                               | Topics in order                                                                                 |
| `GET /kb/topics/{id or slug}`                                  | One topic with its `categories` (`parentId` builds the tree), each with its `articleCount`      |
| `GET /kb/articles?topicId=&categoryId=&search=&page=&perPage=` | Published articles; `categoryId` includes the categories under it                               |
| `GET /kb/articles/{id or slug}`                                | One article; each read counts a view                                                            |
| `POST /kb/articles/{id}/reactions`                             | `{ "reaction": "like", "action": "add" \| "remove" }`, only the reactions the article turned on |

A private article shows only with a signed-in customer's token (see Customers). Scheduled articles appear once their time comes.
