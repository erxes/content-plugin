# Build a website on erxes content

For the front-end developer of a site whose posts, pages, menus and banners are edited in erxes. The examples are TypeScript with React and Next.js; the calls are plain HTTP, so any framework works.

Every route, parameter and field is in the API document of your erxes: `https://<plugin address>/api/openapi/portal.json`, also in erxes under Settings › Developer › API reference.

## 1. Get access

Ask the erxes admin for:

| Setting             | What it is                            | Where it is                                                    |
| ------------------- | ------------------------------------- | -------------------------------------------------------------- |
| `ERXES_CORE_URL`    | erxes core's address                  | The admin knows it                                             |
| `ERXES_CONTENT_URL` | The content plugin's address, no path | The admin knows it                                             |
| `ERXES_PORTAL_KEY`  | A **secret** portal key, `erxp_…`     | erxes Settings › API keys › Portal keys, for the site's portal |

The website needs a portal first: the website's Settings › Website API picks one and has the **Website API on** switch.

The secret key stays on your server. Never put it in browser code, a `NEXT_PUBLIC_` variable or git. A site with no server uses a **publishable** key (`erxpk_…`) instead, and its web address must be listed in erxes Settings › Portals.

## 2. Connect

Generate the types from your erxes, and again when it is updated:

```sh
npx openapi-typescript https://<plugin address>/api/openapi/portal.json -o lib/erxes-types.ts
```

The server trades the key for a 15-minute token, keeps it, and sends it as `X-Portal-Token`:

```ts
// lib/erxes.ts (server only)
import type { paths } from './erxes-types';

type Answer<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { 'application/json': infer Body } } } };
}
  ? Body
  : never;

export type Site = Answer<'/portal/v1/site'>;
export type Post = Answer<'/portal/v1/posts/{key}'>;
export type PostList = Answer<'/portal/v1/posts'>;
export type Category = Answer<'/portal/v1/categories/{key}'>;
export type Page = Answer<'/portal/v1/pages/{key}'>;
export type MenuEntry = Answer<'/portal/v1/menus'>[number];
export type Banners = Answer<'/portal/v1/banners'>;

export class ErxesError extends Error {
  constructor(
    readonly status: number,
    path: string,
  ) {
    super(`erxes answered ${status} to ${path}`);
  }
}

const setting = (name: string) => {
  const value = process.env[name];

  if (!value) throw new Error(`${name} is not set`);

  return value.replace(/\/+$/, '');
};

let token: { value: string; until: number } | null = null;
let asking: Promise<string> | null = null;

const askToken = async () => {
  const response = await fetch(`${setting('ERXES_CORE_URL')}/core/v1/portal-auth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: setting('ERXES_PORTAL_KEY') }),
    cache: 'no-store',
  });

  if (!response.ok) throw new ErxesError(response.status, 'portal-auth/token');

  const { accessToken, expiresIn } = await response.json();

  // Renewed a minute early, so it never lapses during a request.
  token = { value: accessToken, until: Date.now() + (expiresIn - 60) * 1000 };

  return accessToken as string;
};

const portalToken = () => {
  if (token && Date.now() < token.until) return Promise.resolve(token.value);

  // Requests at the same moment share one call.
  asking ??= askToken().finally(() => {
    asking = null;
  });

  return asking;
};

type Query = Record<string, string | number | boolean | undefined>;

export const erxes = async <T>(
  path: string,
  { query = {}, body, visitorIp }: { query?: Query; body?: unknown; visitorIp?: string } = {},
): Promise<T> => {
  const url = new URL(`${setting('ERXES_CONTENT_URL')}/portal/v1${path}`);

  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(name, String(value));
  }

  const send = async () =>
    fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'x-portal-token': await portalToken(),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(visitorIp ? { 'x-visitor-ip': visitorIp } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

  let response = await send();

  // The key's token was revoked or expired: once more with a new one.
  if (response.status === 401) {
    token = null;
    response = await send();
  }

  if (!response.ok) throw new ErxesError(response.status, path);

  return response.json();
};

/** The record, or null when erxes has none, so the page can answer 404. */
export const orNull = async <T>(answer: Promise<T>) => {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof ErxesError && error.status === 404) return null;

    throw error;
  }
};
```

`fetch` is not cached here because the token in it changes. Cache the result instead (step 8).

Check the connection:

```ts
const site = await erxes<Site>('/site');

console.log(site.name, site.language, site.languages);
```

## 3. Which call for which page

| Page                 | Calls                                                                                          |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| Every page           | `/site`, `/menus?kind=main`, `/menus?kind=footer`                                              |
| Home, latest news    | `/posts?sortField=publishedAt&perPage=20`                                                      |
| Home, featured news  | `/posts?featured=true&sortField=featuredAt&perPage=5`                                          |
| Home, most read      | `/posts/most-viewed?days=7&limit=10`                                                           |
| Category             | `/categories/{slug}`, then `/posts?categoryIds={id}&sortField=publishedAt&page=1`              |
| Tag                  | `/tags` to find its id, then `/posts?tagIds={id}&sortField=publishedAt`                        |
| Author               | `/posts?authorId={id}&sortField=publishedAt`                                                   |
| Search               | `/posts?search=…&perPage=20`                                                                   |
| Article              | `/posts/{key}`, where `key` is the slug, id or number the website's post address setting names |
| Static page          | `/pages/{slug}`                                                                                |
| Other kinds of posts | `/posts?type={code}`; the codes are in `/post-types`                                           |

- **Always send `sortField=publishedAt` for news.** Lists are otherwise in the order posts were created, and a post written last week and published today would sit far down.
- Lists answer `{ posts, totalCount, language }`. `perPage` is 100 at most.
- **Pinned posts:** editors pin posts to the top of a category. A list of exactly one `categoryIds` starts with them. A list of several categories has no pins.
- **Subcategories are not included.** To show a parent with its children, send all their ids: `categoryIds=a,b,c`. That list has no pins.
- Posts are published posts only. Scheduled posts appear by themselves at their time.
- A list sends each post whole, `content` too. Pass only the fields a card shows to browser components.

## 4. Addresses

The admin sets how post addresses look, and menus and emails link to that same form. Build links from the setting, so they always agree:

```ts
export const postHref = (
  site: Pick<Site, 'postUrlPrefix' | 'postUrlField' | 'languagePaths' | 'language'>,
  post: Pick<Post, 'id' | 'slug' | 'number'>,
  language = site.language,
) => {
  const prefix = site.postUrlPrefix.replaceAll(
    '{language}',
    site.languagePaths[language] ?? language,
  );

  return `${prefix}/${post[site.postUrlField]}`;
};
```

Menu entries come in order, each with a ready `url`. `parentId` makes the submenus, and `openInNewTab` says how to open it. An entry with an empty `url` has lost its page: show its label with no link.

## 5. The article

```tsx
// `key` is the last part of the article's address.
const post = await orNull(erxes<Post>(`/posts/${encodeURIComponent(key)}`));

if (!post) notFound();
```

erxes looks `key` up by the website's post address setting (`postUrlField`), which is **`id` on a new website**, so a slug answers 404 until the admin changes it. To look up by one field whatever the setting, add `?by=slug`, `by=id` or `by=number`.

| Show                | Field                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------- |
| Title, lead         | `title`, `excerpt`                                                                    |
| Main picture        | `thumbnail?.publicUrl`                                                                |
| Text                | `content`, HTML                                                                       |
| Author              | `authorName`, `authorAvatarUrl`; either can be null                                   |
| Date                | `publishedAt`; can be null on imported posts                                          |
| Categories and tags | `categories`, `tags`: `id`, `name`, `slug`                                            |
| Media               | `images`, `video`, `videoUrl`, `audio`, `documents`, `attachments`                    |
| PDF                 | `pdfAttachment.pages`: an image of each page                                          |
| Custom fields       | `customFieldsMap[groupCode]?.[fieldCode]`; a group can be missing                     |
| Reaction buttons    | `reactions`; empty means show none                                                    |
| Search and sharing  | `seoTitle`, `seoDescription`, `seoImage?.publicUrl`; they fall back to the post's own |

**Files:** use `publicUrl`. `url` opens only for a signed-in erxes member, so it shows a broken picture to readers. `publicUrl` redirects to a link that lasts a few minutes: never save the address it redirects to.

### Text, pictures and galleries

Clean the HTML before showing it, and keep what the editor uses:

```tsx
import parse, { domToReact, Element, type DOMNode } from 'html-react-parser';
import sanitizeHtml from 'sanitize-html';
import { Gallery } from './Gallery';

const clean = (html: string) =>
  sanitizeHtml(html, {
    allowedTags: [
      ...sanitizeHtml.defaults.allowedTags,
      'img',
      'video',
      'audio',
      'source',
      'iframe',
    ],
    allowedAttributes: {
      ...sanitizeHtml.defaults.allowedAttributes,
      '*': ['class', 'style', 'data-*'],
      img: ['src', 'alt', 'width', 'height', 'loading'],
      video: ['src', 'controls', 'poster', 'width', 'height'],
      audio: ['src', 'controls'],
      source: ['src', 'type'],
      iframe: ['src', 'width', 'height', 'allow', 'allowfullscreen', 'title'],
    },
    // The players your editors use.
    allowedIframeHostnames: ['www.youtube.com', 'www.youtube-nocookie.com', 'player.vimeo.com'],
  });

const isGallery = (node: DOMNode): node is Element =>
  node instanceof Element && /\berxes-editor-gallery\b/.test(node.attribs.class ?? '');

const imagesIn = (gallery: Element) =>
  gallery.children.flatMap((child) => {
    if (!(child instanceof Element)) return [];

    const inside = child.children.filter((each) => each instanceof Element);
    const image = child.name === 'img' ? child : inside.find((each) => each.name === 'img');
    const caption = inside.find((each) => each.name === 'figcaption');

    return image
      ? [
          {
            src: image.attribs.src ?? '',
            caption: caption ? domToReact(caption.children as DOMNode[]) : null,
          },
        ]
      : [];
  });

export const ArticleText = ({ html }: { html: string }) => (
  <div className="article">
    {parse(clean(html), {
      replace: (node) =>
        isGallery(node) ? (
          <Gallery
            layout={node.attribs['data-layout'] ?? 'grid'}
            columns={Number(node.attribs['data-columns'] ?? 3)}
            images={imagesIn(node)}
          />
        ) : undefined,
    })}
  </div>
);
```

The editor writes a gallery as:

```html
<div class="erxes-editor-gallery" data-layout="carousel" data-columns="3">
  <figure>
    <img src="…" alt="…" />
    <figcaption>…</figcaption>
  </figure>
</div>
```

| `data-layout` | Draw                                               |
| ------------- | -------------------------------------------------- |
| `grid`        | A grid, `data-columns` wide (2 to 4 on a computer) |
| `carousel`    | One picture at a time, with arrows                 |
| `thumbnails`  | A carousel with small pictures under it            |

In a grid, a picture with no caption is a bare `<img>` with no `<figure>`. A gallery also carries inline styles, so with no component of yours it still shows as a grid or a strip that swipes.

A single picture is `<figure class="erxes-editor-image" data-placement="inline|left|right">`. Its inline styles set its width and let the text wrap around it. On phones, turn the wrapping off:

```css
@media (max-width: 640px) {
  .article .erxes-editor-image {
    float: none !important;
    max-width: 100% !important;
    margin: 1rem 0 !important;
  }
}
```

## 6. Views and reactions

Count one view each time a reader opens an article, from the browser, so a cached page still counts. The browser calls your server and your server calls erxes:

```ts
// app/api/views/route.ts
export const POST = async (request: Request) => {
  const { id } = await request.json();

  if (typeof id !== 'string') return Response.json({ error: 'No post id' }, { status: 400 });

  // The reader's address as your host gives it: each reader then has their own limit.
  const visitorIp = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();

  await erxes(`/posts/${encodeURIComponent(id)}/views`, { body: {}, visitorIp });

  return Response.json({ ok: true });
};
```

Reactions work the same way: `POST /posts/{id}/reactions` with `{ "reaction": "like", "action": "add" }`, or `"remove"` to take it back.

## 7. Banners

Banners work once the admin turns them on in the website's Settings › Banners. Until then `/banners` answers 403: show nothing.

```ts
const { placement, banners } = await erxes<Banners>('/banners', {
  query: { placement: 'home-top', device: 'desktop' },
});
```

On an article, also send `category`, one of the post's category ids, or banners aimed at that category stay out.

- **Don't cache a `random` placement with the page.** erxes picks a banner on each call, so a cached answer shows everyone the same one. Load it from the browser through your server, after the page.
- `rotation` `all` gives every banner: rotate them yourself.
- Link to `clickUrl`, not to the advertiser. It counts the click and sends the reader on. It is empty when the banner has no link.
- Show `mobileImage` on phones when it isn't null, otherwise `image`.
- `kind` `html` is an ad network's code. React doesn't run scripts put in as HTML, so show it in an `<iframe srcDoc={html} sandbox="allow-scripts allow-popups">`.
- When a banner scrolls into view, send it once: `POST /banners/views` with `{ "ids": ["…"] }`.
- Keep the place open with the placement's `width` and `height`, so the page doesn't jump. Either can be null.
- `afterParagraph` is the paragraph of the article the banner goes after, or null.

## 8. Fast pages that update at once

Cache what you read, and let erxes tell the site when something changes. A site that caches on a timer only shows a new post when the timer runs out, which readers and editors notice as "I published it and it isn't there".

```ts
// lib/content.ts
import { unstable_cache } from 'next/cache';

export const latestPosts = unstable_cache(
  () => erxes<PostList>('/posts', { query: { sortField: 'publishedAt', perPage: 20 } }),
  ['latest-posts'],
  { tags: ['erxes'], revalidate: 300 },
);
```

In erxes Settings › Webhooks, the admin adds `https://<your site>/api/erxes` for the events `content.*`. erxes shows the signing secret once; keep it as `ERXES_WEBHOOK_SECRET`.

```ts
// app/api/erxes/route.ts
import { createHmac, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';

const isFromErxes = (header: string | null, body: string, secret: string) => {
  const [, time, signature] = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '') ?? [];

  if (!time || !signature) return false;

  // An old request sent again.
  if (Math.abs(Date.now() / 1000 - Number(time)) > 300) return false;

  const expected = createHmac('sha256', secret).update(`${time}.${body}`).digest('hex');

  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
};

export const POST = async (request: Request) => {
  const body = await request.text();
  const secret = process.env.ERXES_WEBHOOK_SECRET;

  if (!secret || !isFromErxes(request.headers.get('erxes-signature'), body, secret)) {
    return Response.json({ error: 'Not signed by erxes' }, { status: 401 });
  }

  // { type: 'content.post.published', data: { entityType, entityId, payload: { websiteId, slug, … } } }
  // Next.js 16; in 15 and before, `revalidateTag('erxes')`.
  revalidateTag('erxes', { expire: 0 });

  return Response.json({ ok: true });
};
```

- One tag for everything is right for most sites. A busy news site can refresh less: `payload.slug` and `data.entityId` name the post, and `payload.websiteId` the website when one erxes runs several.
- Answer with a 2xx quickly. erxes tries a failed delivery again, up to 10 times, and turns the webhook off after 50 failures in a row.
- **Keep a timer too** (`revalidate: 300`). These changes send no event today: banners and placements, posts pinned to a category, post types and custom field definitions.
- If a CDN or browser caches your pages, its time adds to the delay. Clear it in the same place, or keep it short.
- When erxes doesn't answer, show the last good copy, not an empty page.

## 9. Preview and Edit links

The admin sets **Preview page** in the website's details to a page of yours, such as `https://<your site>/preview`. The **Preview** button in erxes opens it with `token`, `path`, `language` and `editor`.

```tsx
// app/preview/page.tsx
export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

const PreviewPage = async ({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; path?: string }>;
}) => {
  const { token, path } = await searchParams;

  // "Open on the website" sends no token: go on to the post. Only ever to this site.
  if (!token) redirect(path?.startsWith('/') && !/^\/[/\\]/.test(path) ? path : '/');

  const post = await orNull(erxes<Post>('/preview', { query: { token } }));

  return post ? <Article post={post} /> : <p>This preview has expired. Open it again in erxes.</p>;
};

export default PreviewPage;
```

A preview shows the post as last saved, draft or not. It lasts 15 minutes and opens only that post. Never cache it.

The `editor` token lets a signed-in editor see an **Edit** link on articles. The API reference, "Edit links", has the steps.

## 10. Languages

`GET /site` gives the website's `language` and `languages`. Add `?language=mn` to any read to get that language. A field with no translation comes in the default language, and `translated` says whether the record has one. Asking for a language the website doesn't have answers 400.

Set `<html lang>`, and add `hreflang` links only for posts that are `translated`.

## 11. When something goes wrong

Errors are `{ "code", "status", "message" }`.

| Status | Why                                                                               | What to do                                             |
| ------ | --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 400    | A wrong parameter, or a language the website doesn't have                         | Read `message`                                         |
| 401    | The token expired, or the key was removed                                         | Get a new token once; then check the key               |
| 403    | The website API or banners are off, or a secret key's token was used in a browser | Check the website's settings; call from the server     |
| 404    | No such published post, page or placement                                         | Show your 404 page with status 404                     |
| 429    | Too many requests: 1200 a minute for a server, 300 for one reader                 | Cache more, and send `X-Visitor-Ip` for readers' calls |

## 12. Before going live

- [ ] The secret key is only on the server. Search the built browser files for `erxp_`.
- [ ] Publish a post: it shows within seconds. Unpublish it: it leaves, and its address answers 404.
- [ ] Pictures load in a private window, signed out of erxes.
- [ ] An article with each gallery, a wrapped picture and a video looks right on a phone.
- [ ] Scripts in an article's HTML don't run.
- [ ] Preview opens a draft, and an old preview link says it expired.
- [ ] Opening an article counts one view. Clicking a banner counts one click.
- [ ] Each page has a title, description and share picture, and the site has a sitemap.
- [ ] With erxes stopped, pages already cached still open.
