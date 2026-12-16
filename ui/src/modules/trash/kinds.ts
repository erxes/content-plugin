import {
  type Icon,
  IconCategory,
  IconFileText,
  IconMenu2,
  IconNews,
  IconTags,
} from '@tabler/icons-react';

/** What the Trash holds besides posts, as `trash.list` names it. */
export type TrashKind = 'page' | 'category' | 'tag' | 'menuItem';

/**
 * The Trash's lists, each its own route under `trash/` and its own line under Trash in the
 * sidebar. `action` opens it, without `content.`: posts are restored by those who delete them,
 * the rest by those who manage the website.
 */
export const TRASH_LISTS: {
  kind: TrashKind | 'post';
  path: string;
  /** English source text. */
  name: string;
  icon: Icon;
  action: string;
}[] = [
  { kind: 'post', path: 'trash/posts', name: 'Posts', icon: IconNews, action: 'post.delete' },
  {
    kind: 'page',
    path: 'trash/pages',
    name: 'Pages',
    icon: IconFileText,
    action: 'website.manage',
  },
  {
    kind: 'category',
    path: 'trash/categories',
    name: 'Categories',
    icon: IconCategory,
    action: 'website.manage',
  },
  { kind: 'tag', path: 'trash/tags', name: 'Tags', icon: IconTags, action: 'website.manage' },
  {
    kind: 'menuItem',
    path: 'trash/menus',
    name: 'Menu items',
    icon: IconMenu2,
    action: 'website.manage',
  },
];
