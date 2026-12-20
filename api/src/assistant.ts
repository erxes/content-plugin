import type { PluginAssistantSkill } from '@erxes/core-contract';
import type { z } from 'zod';

type Skill = z.input<typeof PluginAssistantSkill>;

export const ASSISTANT_SKILLS = [
  {
    name: 'write-post',
    description:
      'Write a blog post or news item on the right website, with its categories and tags, as a draft, published or scheduled',
    instructions: `1. \`content:websites.list\` and match the member's words to one website; ask when two fit. Its \`language\` is the default, \`languages\` the others.
2. Look up the categories and tags by name with \`content:categories.list\` and \`content:tags.list\` (\`search\`). Create one with \`content:categories.create\` or \`content:tags.create\` only when the member asks.
3. \`content:posts.list\` with \`search\` first, so you change a post that already covers it with \`content:posts.update\` rather than writing a second one.
4. \`content:posts.create\` with \`websiteId\`, \`title\`, \`content\` (HTML), \`categoryIds\` and \`tagIds\`. A member with only \`submit\` gets a draft for approval; one with \`publish\` alone goes live at once. Show the member the text before you publish.
5. To publish later, \`status: 'scheduled'\` with \`scheduledAt\` as an ISO date-time with the member's UTC offset. \`notifySubscribers: true\` sends it to followers when it goes live: \`content:subscriptions.reach\` with its \`categoryIds\` says how many.`,
  },
  {
    name: 'website-overview',
    description:
      'Say how a website is doing over a period: posts published, views, most read posts and what waits on someone',
    instructions: `1. \`content:websites.list\` to find the website's id; ask which one when there are several.
2. Settle the period. Send \`from\` and \`to\` as ISO date-times with the member's UTC offset; both ends count. Leave \`from\` out for all time.
3. \`content:overview.get\` with \`websiteId\`, \`from\` and \`to\`. \`previous\` is the same length of time just before; null means no figures go back that far.
4. For the most read posts over the last days, \`content:posts.mostViewed\` with \`days\`. A member without \`content.post.all_authors\` sees only their own posts' figures: say so.`,
  },
  {
    name: 'translate',
    description:
      "Put a post, page, category, tag or menu entry into another of the website's languages",
    instructions: `1. \`content:websites.get\` for the website: \`language\` is the default, \`languages\` the others. The default language is the record itself: change it with its own update, never as a translation. A language the website lacks goes in \`languages\` with \`content:websites.update\`, and only when the member asks.
2. Read the source text with the record's \`get\` (\`content:posts.get\`, \`content:pages.get\`, …). \`content:translations.list\` with \`objectType\` (\`post\`, \`category\`, \`tag\`, \`page\` or \`menu\`) and \`objectId\` shows what exists.
3. \`content:translations.upsert\` with \`objectType\`, \`objectId\`, \`language\` and the translated \`title\`, \`content\` and \`excerpt\`. Saving again replaces that language's text.
4. A member may write only in the languages their role grants (\`content.language.<code>\`, or \`content.language.all\`): a refusal names the language.`,
  },
  {
    name: 'site-menu',
    description: "Build or change a website's navigation menu from its pages, posts and categories",
    instructions: `1. \`content:menuLists.list\` for the website's menus, such as Main or Footer: an entry's \`kind\` is its menu's \`code\`. Use a menu the website has; ask when there are several. Make one with \`content:menuLists.create\` only when the member asks.
2. \`content:menus.list\` with \`kind\` for the menu's entries: each has a \`parentId\` and an \`order\`. Find what an entry opens: \`content:pages.list\`, \`content:posts.list\` or \`content:categories.list\` with \`search\`.
3. \`content:menus.create\` with \`websiteId\`, \`kind\`, \`label\`, \`linkType\` (\`page\`, \`post\`, \`category\`, \`tag\` or \`url\`) and \`targets\` (ids or slugs: one page, post or tag, or one or more categories), or \`url\` for a web address. A sub-entry sets \`parentId\`.
4. Reorder or move with \`content:menus.update\` (\`order\`, \`parentId\`). \`content:menus.remove\` deletes the entries under it too: say so before you remove one.`,
  },
] satisfies Skill[];
