import {
  IconAd2,
  IconCategory,
  IconForms,
  IconLanguage,
  IconLayoutList,
  IconMenu2,
  IconNews,
  IconPin,
  IconRoute,
  IconFolder,
  IconPhoto,
  IconShieldLock,
  IconTags,
  IconWorld,
} from '@tabler/icons-react';
import type { IUIConfig, TRecordDraftProps, TRecordSlotProps, TRelationTabProps } from 'erxes-ui';
import { type ComponentType, lazy } from 'react';
import { getI18n } from 'react-i18next';
import {
  CATEGORY_TYPE,
  FIELD_GROUP_TYPE,
  MENU_LIST_TYPE,
  MENU_TYPE,
  PLACEMENT_TYPE,
  REDIRECT_TYPE,
  FILE_FOLDER_TYPE,
  FILE_TYPE,
  ROLE_TYPE,
  POST_KIND_TYPE,
  POST_TIMELINE,
  POST_TYPE,
  postContacts,
  postPath,
  recordPath,
  TAG_TYPE,
  WEBSITE_TIMELINE,
  WEBSITE_TYPE,
} from './lib/records.ts';
import { PLUGIN } from './orpc.ts';

// The config's words, which core shows in the member's language: the English is the key.
getI18n().addResourceBundle(
  'mn',
  PLUGIN,
  {
    Content: 'Контент',
    Post: 'Нийтлэл',
    Posts: 'Нийтлэл',
    Tag: 'Шошго',
    Category: 'Ангилал',
    'Menu entry': 'Цэсний мөр',
    'Post type': 'Нийтлэлийн төрөл',
    'Custom fields': 'Нэмэлт талбар',
    Website: 'Вэбсайт',
    Translations: 'Орчуулга',
    'Banner placement': 'Баннерын байршил',
    Redirect: 'Шилжүүлэг',
    File: 'Файл',
    Folder: 'Хавтас',
  },
  true,
  true,
);

/** A component loaded on first use, not with the config: web loads `./config` for every page. */
const later = <P, K extends string>(loader: () => Promise<Record<K, ComponentType<P>>>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }));

type Slot = TRecordSlotProps;

type Draft = TRecordDraftProps;

const postPanel = () => import('@/posts/PostPanel.tsx');
const redirectPanel = () => import('@/redirects/RedirectPanel.tsx');
const filePanel = () => import('@/media/FilePanel.tsx');
const folderPanel = () => import('@/media/FolderPanel.tsx');
const tagPanel = () => import('@/tags/TagPanel.tsx');
const categoryPanel = () => import('@/categories/CategoryPanel.tsx');
const menuPanel = () => import('@/menus/MenuPanel.tsx');
const menuListPanel = () => import('@/menus/MenuListPanel.tsx');
const postTypePanel = () => import('@/post-types/PostTypePanel.tsx');
const fieldGroupPanel = () => import('@/field-groups/FieldGroupPanel.tsx');
const websitePanel = () => import('@/websites/WebsitePanel.tsx');
const placementPanel = () => import('@/banners/PlacementPanel.tsx');
const rolePanel = () => import('@/settings/RolePanel.tsx');
const postsTab = () => import('@/customers/PostsTab.tsx');

/** A record's text in the website's other languages, after its Detail tab. */
const translationsTab = (component: ComponentType<Slot>) => [
  { value: 'translations', label: 'Translations', icon: IconLanguage, component },
];

/**
 * What web reads from `./config`: the app tab, the page module under `/content/*`, the records
 * core's side panel opens (core draws the panel, these slots fill it), and the Posts tab on
 * customers. Posts and pages are written in their own editors; a post's panel summarises it.
 * Posts and websites show core's Activity tab; the post and page editors show the same timeline.
 */
export const CONFIG: IUIConfig = {
  name: PLUGIN,
  path: PLUGIN,
  icon: IconWorld,
  modules: [{ name: PLUGIN, path: PLUGIN, icon: IconWorld }],
  recordTypes: [
    {
      contentType: POST_TYPE,
      title: 'Post',
      icon: IconNews,
      detailPath: postPath,
      Title: later<Slot, 'PostTitle'>(postPanel, 'PostTitle'),
      Subtitle: later<Slot, 'PostSubtitle'>(postPanel, 'PostSubtitle'),
      Actions: later<Slot, 'PostActions'>(postPanel, 'PostActions'),
      Detail: later<Slot, 'PostDetail'>(postPanel, 'PostDetail'),
      contacts: postContacts,
      activity: POST_TIMELINE,
    },
    {
      contentType: TAG_TYPE,
      title: 'Tag',
      icon: IconTags,
      detailPath: recordPath('tag'),
      Title: later<Slot, 'TagTitle'>(tagPanel, 'TagTitle'),
      Actions: later<Slot, 'TagActions'>(tagPanel, 'TagActions'),
      Detail: later<Slot, 'TagDetail'>(tagPanel, 'TagDetail'),
      tabs: translationsTab(later<Slot, 'TagTranslations'>(tagPanel, 'TagTranslations')),
      New: later<Draft, 'TagNew'>(tagPanel, 'TagNew'),
    },
    {
      contentType: CATEGORY_TYPE,
      title: 'Category',
      icon: IconCategory,
      detailPath: recordPath('category'),
      Title: later<Slot, 'CategoryTitle'>(categoryPanel, 'CategoryTitle'),
      Subtitle: later<Slot, 'CategorySubtitle'>(categoryPanel, 'CategorySubtitle'),
      Actions: later<Slot, 'CategoryActions'>(categoryPanel, 'CategoryActions'),
      Detail: later<Slot, 'CategoryDetail'>(categoryPanel, 'CategoryDetail'),
      tabs: [
        {
          value: 'order',
          label: 'Order',
          icon: IconPin,
          component: later<Slot, 'CategoryOrder'>(categoryPanel, 'CategoryOrder'),
        },
        ...translationsTab(
          later<Slot, 'CategoryTranslations'>(categoryPanel, 'CategoryTranslations'),
        ),
      ],
      New: later<Draft, 'CategoryNew'>(categoryPanel, 'CategoryNew'),
    },
    {
      contentType: MENU_TYPE,
      title: 'Menu entry',
      icon: IconMenu2,
      detailPath: recordPath('menu'),
      Title: later<Slot, 'MenuTitle'>(menuPanel, 'MenuTitle'),
      Subtitle: later<Slot, 'MenuSubtitle'>(menuPanel, 'MenuSubtitle'),
      Actions: later<Slot, 'MenuActions'>(menuPanel, 'MenuActions'),
      Detail: later<Slot, 'MenuDetail'>(menuPanel, 'MenuDetail'),
      tabs: translationsTab(later<Slot, 'MenuTranslations'>(menuPanel, 'MenuTranslations')),
      New: later<Draft, 'MenuNew'>(menuPanel, 'MenuNew'),
    },
    {
      contentType: MENU_LIST_TYPE,
      title: 'Menu',
      icon: IconMenu2,
      detailPath: recordPath('menu-list'),
      Title: later<Slot, 'MenuListTitle'>(menuListPanel, 'MenuListTitle'),
      Actions: later<Slot, 'MenuListActions'>(menuListPanel, 'MenuListActions'),
      Detail: later<Slot, 'MenuListDetail'>(menuListPanel, 'MenuListDetail'),
      New: later<Draft, 'MenuListNew'>(menuListPanel, 'MenuListNew'),
    },
    {
      contentType: POST_KIND_TYPE,
      title: 'Post type',
      icon: IconLayoutList,
      detailPath: recordPath('post-type'),
      Title: later<Slot, 'PostTypeTitle'>(postTypePanel, 'PostTypeTitle'),
      Subtitle: later<Slot, 'PostTypeSubtitle'>(postTypePanel, 'PostTypeSubtitle'),
      Actions: later<Slot, 'PostTypeActions'>(postTypePanel, 'PostTypeActions'),
      Detail: later<Slot, 'PostTypeDetail'>(postTypePanel, 'PostTypeDetail'),
      New: later<Draft, 'PostTypeNew'>(postTypePanel, 'PostTypeNew'),
    },
    {
      contentType: FIELD_GROUP_TYPE,
      title: 'Custom fields',
      icon: IconForms,
      detailPath: recordPath('field-group'),
      Title: later<Slot, 'FieldGroupTitle'>(fieldGroupPanel, 'FieldGroupTitle'),
      Actions: later<Slot, 'FieldGroupActions'>(fieldGroupPanel, 'FieldGroupActions'),
      Detail: later<Slot, 'FieldGroupDetail'>(fieldGroupPanel, 'FieldGroupDetail'),
      New: later<Draft, 'FieldGroupNew'>(fieldGroupPanel, 'FieldGroupNew'),
    },
    {
      contentType: WEBSITE_TYPE,
      title: 'Website',
      icon: IconWorld,
      detailPath: recordPath('website'),
      Title: later<Slot, 'WebsiteTitle'>(websitePanel, 'WebsiteTitle'),
      Subtitle: later<Slot, 'WebsiteSubtitle'>(websitePanel, 'WebsiteSubtitle'),
      Actions: later<Slot, 'WebsiteActions'>(websitePanel, 'WebsiteActions'),
      Detail: later<Slot, 'WebsiteDetail'>(websitePanel, 'WebsiteDetail'),
      New: later<Draft, 'WebsiteNew'>(websitePanel, 'WebsiteNew'),
      activity: WEBSITE_TIMELINE,
    },
    {
      contentType: PLACEMENT_TYPE,
      title: 'Banner placement',
      icon: IconAd2,
      detailPath: recordPath('banner-placement'),
      Title: later<Slot, 'PlacementTitle'>(placementPanel, 'PlacementTitle'),
      Actions: later<Slot, 'PlacementActions'>(placementPanel, 'PlacementActions'),
      Detail: later<Slot, 'PlacementDetail'>(placementPanel, 'PlacementDetail'),
      New: later<Draft, 'PlacementNew'>(placementPanel, 'PlacementNew'),
    },
    {
      contentType: REDIRECT_TYPE,
      title: 'Redirect',
      icon: IconRoute,
      detailPath: recordPath('redirect'),
      Title: later<Slot, 'RedirectTitle'>(redirectPanel, 'RedirectTitle'),
      Actions: later<Slot, 'RedirectActions'>(redirectPanel, 'RedirectActions'),
      Detail: later<Slot, 'RedirectDetail'>(redirectPanel, 'RedirectDetail'),
      New: later<Draft, 'RedirectNew'>(redirectPanel, 'RedirectNew'),
    },
    {
      contentType: FILE_TYPE,
      title: 'File',
      icon: IconPhoto,
      detailPath: recordPath('file'),
      Title: later<Slot, 'FileTitle'>(filePanel, 'FileTitle'),
      Actions: later<Slot, 'FileActions'>(filePanel, 'FileActions'),
      Detail: later<Slot, 'FileDetail'>(filePanel, 'FileDetail'),
    },
    {
      contentType: FILE_FOLDER_TYPE,
      title: 'Folder',
      icon: IconFolder,
      detailPath: recordPath('file-folder'),
      Title: later<Slot, 'FolderTitle'>(folderPanel, 'FolderTitle'),
      Actions: later<Slot, 'FolderActions'>(folderPanel, 'FolderActions'),
      Detail: later<Slot, 'FolderDetail'>(folderPanel, 'FolderDetail'),
      New: later<Draft, 'FolderNew'>(folderPanel, 'FolderNew'),
    },
    {
      contentType: ROLE_TYPE,
      title: 'Role',
      icon: IconShieldLock,
      detailPath: recordPath('role'),
      Title: later<Slot, 'RoleTitle'>(rolePanel, 'RoleTitle'),
      Subtitle: later<Slot, 'RoleSubtitle'>(rolePanel, 'RoleSubtitle'),
      Actions: later<Slot, 'RoleActions'>(rolePanel, 'RoleActions'),
      Detail: later<Slot, 'RoleDetail'>(rolePanel, 'RoleDetail'),
      New: later<Draft, 'RoleNew'>(rolePanel, 'RoleNew'),
    },
  ],
  relationTabs: [
    {
      name: 'posts',
      title: 'Posts',
      icon: IconNews,
      hosts: ['core:customer'],
      component: later<TRelationTabProps, 'PostsTab'>(postsTab, 'PostsTab'),
    },
  ],
};
