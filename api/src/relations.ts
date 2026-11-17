import type { PluginManifest } from '@erxes/core-contract';

/**
 * What core's customer filter reads from content (the manifest's `relations`): the websites and
 * categories each customer follows, from the view of `drizzle/0003_customer_relations.sql`.
 * "Follows: count ≥ 1 where Website is Blog", "latest Followed in the last 30 days".
 */
export const RELATIONS = [
  {
    key: 'follows',
    contentType: 'customer',
    label: 'Follows',
    view: 'content_customer_follows',
    // `PERMISSIONS.view` in core.ts: seeing websites and their categories.
    permission: 'content.post.view',
    fields: [
      { key: 'website', label: 'Website', type: 'text' },
      { key: 'category', label: 'Category', type: 'text' },
      { key: 'whole_website', label: 'Whole website', type: 'boolean' },
      { key: 'email', label: 'By email', type: 'boolean' },
      { key: 'followed_at', label: 'Followed', type: 'date', measures: ['min', 'max'] },
    ],
  },
] satisfies NonNullable<PluginManifest['relations']>;
