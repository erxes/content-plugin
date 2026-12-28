import { useOpenRecord } from 'erxes-ui';
import { NameCell, TextCell } from '~/components/list/cells.tsx';
import { useAccess } from '~/lib/access.tsx';
import {
  CATEGORY_TYPE,
  FIELD_GROUP_TYPE,
  MENU_LIST_TYPE,
  MENU_TYPE,
  PLACEMENT_TYPE,
  POST_KIND_TYPE,
  ROLE_TYPE,
  TAG_TYPE,
} from '~/lib/records.ts';
import { useWebsiteId, websitePath } from '~/lib/website.ts';
import { settingsPath } from '@/settings/sections.ts';
import type { ActivityRow } from './activityText.ts';

type ObjectType = ActivityRow['objectType'];

/** Actions after which the record may be gone, so the line opens nothing. */
const GONE = new Set<ActivityRow['action']>(['trashed', 'deleted']);

/** The records core's side panel opens, and the action each needs. */
const PANELS: Partial<Record<ObjectType, { contentType: string; action: string }>> = {
  category: { contentType: CATEGORY_TYPE, action: 'post.view' },
  tag: { contentType: TAG_TYPE, action: 'post.view' },
  menu: { contentType: MENU_TYPE, action: 'post.view' },
  menuList: { contentType: MENU_LIST_TYPE, action: 'website.manage' },
  bannerPlacement: { contentType: PLACEMENT_TYPE, action: 'website.manage' },
  postType: { contentType: POST_KIND_TYPE, action: 'website.manage' },
  fieldGroup: { contentType: FIELD_GROUP_TYPE, action: 'website.manage' },
  role: { contentType: ROLE_TYPE, action: 'team.manage' },
};

/** The records with a page of their own, and the action each needs. */
const PAGES: Partial<
  Record<ObjectType, { path: (websiteId: string, id: string) => string; action: string }>
> = {
  post: { path: (website, id) => websitePath(website, `posts/detail/${id}`), action: 'post.view' },
  page: { path: (website, id) => websitePath(website, `pages/detail/${id}`), action: 'post.view' },
  banner: {
    path: (website, id) => websitePath(website, `banners/detail/${id}`),
    action: 'banner.manage',
  },
  website: { path: (website) => settingsPath(website, 'details'), action: 'website.manage' },
  member: { path: (website) => settingsPath(website, 'members'), action: 'team.manage' },
};

/** The record an entry is about, opening it when there is one the member may open. */
export const RecordCell = ({ entry, name }: { entry: ActivityRow; name: string }) => {
  const websiteId = useWebsiteId();
  const { can } = useAccess();
  const { open } = useOpenRecord();
  const { objectType, objectId, action } = entry;

  const label = (
    <span className="truncate" title={name}>
      {name}
    </span>
  );

  const page = PAGES[objectType];
  const panel = PANELS[objectType];

  if (!GONE.has(action) && page && can(page.action)) {
    return <NameCell to={page.path(websiteId, objectId)}>{label}</NameCell>;
  }

  if (!GONE.has(action) && panel && can(panel.action)) {
    return (
      <NameCell onClick={() => open({ contentType: panel.contentType, contentId: objectId })}>
        {label}
      </NameCell>
    );
  }

  // In line with the names that open.
  return <TextCell className="px-3">{name}</TextCell>;
};
