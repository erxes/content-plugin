# Migrating content to the new core

From erxes/erxes `HEAD` (f83fdc6069), `content_api` and `content_ui`.
142 items, 10 of them gaps. Follow `.agents/skills/plugin-migrate`: one module at a time,
tick an item once it works on the new core and its old bugs and workarounds are gone, and tick a gap once filed, ending its line with `(filed <issue url>)`.

The old UI imports 19 symbols from `ui-modules` in 34 files; the host has no `ui-modules`, so each page rebuilds them from `erxes-ui`. Its old-to-new component table is `packages/ui/MIGRATION.md` in erxes (branch `postgre`).
GraphQL types (71) are listed in `migration/inventory.json` for reference; procedures replace them.

## Plugin-wide

### Pages

- [ ] `/content/cms/:websiteId/categories` (Categories) `content_ui/src/modules/cms/Main.tsx:125`
- [ ] `/content/cms/:websiteId/tags` (Tags) `content_ui/src/modules/cms/Main.tsx:126`
- [ ] `/content/cms/:websiteId/pages` (Pages) `content_ui/src/modules/cms/Main.tsx:127`
- [ ] `/content/cms/:websiteId/menus` (Menus) `content_ui/src/modules/cms/Main.tsx:133`
- [ ] `/content/cms/:websiteId/custom-types` (CustomTypes) `content_ui/src/modules/cms/Main.tsx:134`
- [ ] `/content/cms/:websiteId/custom-fields` (CustomFields) `content_ui/src/modules/cms/Main.tsx:135`
- [ ] `/content/cms/:websiteId/cmssettings` (Settings) `content_ui/src/modules/cms/Main.tsx:136`
- [ ] `/content/cms/:websiteId/records/:recordType/:recordId` (RecordDetail) `content_ui/src/modules/cms/Main.tsx:137`
- [ ] `/content/records/:recordType/:recordId` (RecordDetail) `content_ui/src/modules/cms/Main.tsx:142`

### Workers and crons

- [ ] `content_api/src/modules/cms/postiz/worker.ts` (path) → plugin-owned: a job in the API process
- [ ] `content_api/src/worker/index.ts` (createMQWorkerWithListeners, path, upsertJobScheduler) → plugin-owned: a job in the API process
- [ ] `content_api/src/worker/scheduledPosts.ts` (path) → plugin-owned: a job in the API process

### Registrations

- [ ] permission `cmsPostsSharePostiz` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:65`
- [ ] permission `cmsPostsRead` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:71`
- [ ] permission `cmsPostsCreatePublished` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:77`
- [ ] permission `cmsPostsCreateReview` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:82`
- [ ] permission `cmsPostsUpdate` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:87`
- [ ] permission `cmsPostsApprove` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:92`
- [ ] permission `cmsPostsRemove` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:97`
- [ ] permission `cmsPermissionsManage` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:102`
- [ ] permission `cmsLanguageAll` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:107`
- [ ] permission `cmsLanguageMn` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:113`
- [ ] permission `cmsLanguageEn` (cmsPost) → sdk `manifest.permissions` (<plugin>.<record>.<verb>; own/team/all reach stays in the plugin) `content_api/src/meta/permissions.ts:119`
- [ ] default role `content:cms-journalist-1` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:130`
- [ ] default role `content:cms-journalist-2` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:143`
- [ ] default role `content:cms-editor` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:156`
- [ ] default role `content:cms-admin` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:169`
- [ ] default role `content:viewer` → **gap**: core roles are its own; a plugin cannot ship a role with grants `content_api/src/meta/permissions.ts:188`

### Environment

- [ ] `JWT_TOKEN_SECRET` → api/src/config.ts `content_api/src/modules/cms/postiz/worker.ts:175`

## app

### Pages

- [ ] `/content/cms/:websiteId/posts` (PostsWrapper) `content_ui/src/modules/cms/Main.tsx:119`
- [ ] `/content/cms/:websiteId/posts/add` (PostsAddWrapper) `content_ui/src/modules/cms/Main.tsx:120`
- [ ] `/content/cms/:websiteId/posts/detail/:postId` (PostsDetailWrapper) `content_ui/src/modules/cms/Main.tsx:121`
- [ ] `/content/cms/:websiteId/pages/detail` (PagesDetailWrapper) `content_ui/src/modules/cms/Main.tsx:128`
- [ ] `/content/cms/:websiteId/pages/detail/:pageId` (PagesDetailWrapper) `content_ui/src/modules/cms/Main.tsx:129`

## cms

### Tables

- [ ] `content_cms_postiz_deliveries` from collection `cms_postiz_deliveries` (19 fields, draft `contentCmsPostizDeliveries` in migration/schema-draft.ts) `content_api/src/modules/cms/postiz/model.ts:25`
- [ ] `content_cms` from collection `content_cms` (23 fields, draft `contentCms` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/cms.ts:17`
- [ ] `content_cms_posts` from collection `cms_posts` (33 fields, draft `contentCmsPosts` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/posts.ts:14`
- [ ] `content_cms_post_views` from collection `cms_post_views` (5 fields, draft `contentCmsPostViews` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/postViews.ts:8`
- [ ] `content_cms_translations` from collection `cms_translations` (8 fields, draft `contentCmsTranslations` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/translations.ts:6`
- [ ] `content_cms_custom_post_types` from collection `cms_custom_post_types` (8 fields, draft `contentCmsCustomPostTypes` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/customPostType.ts:8`
- [ ] `content_cms_custom_field_groups` from collection `cms_custom_field_groups` (12 fields, draft `contentCmsCustomFieldGroups` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/customPostType.ts:35`
- [ ] `content_cms_categories` from collection `cms_categories` (8 fields, draft `contentCmsCategories` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/posts.ts:78`
- [ ] `content_cms_tags` from collection `cms_tags` (6 fields, draft `contentCmsTags` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/posts.ts:97`
- [ ] `content_cms_menu_items` from collection `cms_menu_items` (15 fields, draft `contentCmsMenuItems` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/cms.ts:51`
- [ ] `content_cms_pages` from collection `cms_pages` (21 fields, draft `contentCmsPages` in migration/schema-draft.ts) `content_api/src/modules/cms/db/definitions/cms.ts:72`

### Procedures

- [ ] query `cmsCategories` → procedure `cms.cmsCategories` (returns `PostCategoryListResponse`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [ ] query `cmsCategory` → procedure `cms.cmsCategory` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [ ] query `cpCategories` → procedure `cms.cpCategories` (returns `PostCategoryListResponse`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [ ] query `cpCmsCategoryDetail` → procedure `cms.cpCmsCategoryDetail` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:50`
- [ ] mutation `cmsCategoriesAdd` → procedure `cms.cmsCategoriesAdd` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [ ] mutation `cmsCategoriesEdit` → procedure `cms.cmsCategoriesEdit` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [ ] mutation `cmsCategoriesRemove` → procedure `cms.cmsCategoriesRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [ ] mutation `cmsCategoriesToggleStatus` → procedure `cms.cmsCategoriesToggleStatus` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [ ] mutation `cpCmsCategoriesAdd` → procedure `cms.cpCmsCategoriesAdd` (returns `PostCategory`) `content_api/src/modules/cms/graphql/schemas/category.ts:58`
- [ ] query `contentCMSList` → procedure `cms.contentCMSList` (returns `[ContentCMS]`) `content_api/src/modules/cms/graphql/schemas/cms.ts:61`
- [ ] query `contentCMS` → procedure `cms.contentCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:61`
- [ ] mutation `contentCreateCMS` → procedure `cms.contentCreateCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [ ] mutation `cpContentCreateCMS` → procedure `cms.cpContentCreateCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [ ] mutation `contentUpdateCMS` → procedure `cms.contentUpdateCMS` (returns `ContentCMS`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [ ] mutation `contentDeleteCMS` → procedure `cms.contentDeleteCMS` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/cms.ts:66`
- [ ] query `cmsCustomPostTypeList` → procedure `cms.cmsCustomPostTypeList` (returns `CustomPostTypeResponse`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cmsCustomPostTypes` → procedure `cms.cmsCustomPostTypes` (returns `[CustomPostType]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cmsCustomPostType` → procedure `cms.cmsCustomPostType` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cmsCustomFieldGroupList` → procedure `cms.cmsCustomFieldGroupList` (returns `CustomFieldGroupResponse`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cmsCustomFieldGroups` → procedure `cms.cmsCustomFieldGroups` (returns `[CustomFieldGroup]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cmsCustomFieldGroup` → procedure `cms.cmsCustomFieldGroup` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cpCustomPostTypes` → procedure `cms.cpCustomPostTypes` (returns `[CustomPostType]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] query `cpCustomFieldGroups` → procedure `cms.cpCustomFieldGroups` (returns `[CustomFieldGroup]`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:73`
- [ ] mutation `cmsCustomPostTypesAdd` → procedure `cms.cmsCustomPostTypesAdd` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cpCmsCustomPostTypesAdd` → procedure `cms.cpCmsCustomPostTypesAdd` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cmsCustomPostTypesEdit` → procedure `cms.cmsCustomPostTypesEdit` (returns `CustomPostType`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cmsCustomPostTypesRemove` → procedure `cms.cmsCustomPostTypesRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cmsCustomFieldGroupsAdd` → procedure `cms.cmsCustomFieldGroupsAdd` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cpCmsCustomFieldGroupsAdd` → procedure `cms.cpCmsCustomFieldGroupsAdd` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cmsCustomFieldGroupsEdit` → procedure `cms.cmsCustomFieldGroupsEdit` (returns `CustomFieldGroup`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] mutation `cmsCustomFieldGroupsRemove` → procedure `cms.cmsCustomFieldGroupsRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/customPostType.ts:86`
- [ ] query `cmsMenus` → procedure `cms.cmsMenus` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [ ] query `cmsMenuList` → procedure `cms.cmsMenuList` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [ ] query `cmsMenu` → procedure `cms.cmsMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [ ] query `cpMenus` → procedure `cms.cpMenus` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [ ] query `cpCmsMenuList` → procedure `cms.cpCmsMenuList` (returns `[MenuItem]`) `content_api/src/modules/cms/graphql/schemas/menu.ts:68`
- [ ] mutation `cmsAddMenu` → procedure `cms.cmsAddMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [ ] mutation `cmsEditMenu` → procedure `cms.cmsEditMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [ ] mutation `cmsRemoveMenu` → procedure `cms.cmsRemoveMenu` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [ ] mutation `cpCmsAddMenu` → procedure `cms.cpCmsAddMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [ ] mutation `cpCmsEditMenu` → procedure `cms.cpCmsEditMenu` (returns `MenuItem`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [ ] mutation `cpCmsRemoveMenu` → procedure `cms.cpCmsRemoveMenu` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/menu.ts:77`
- [ ] query `cmsPage` → procedure `cms.cmsPage` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [ ] query `cmsPages` → procedure `cms.cmsPages` (returns `[Page]`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [ ] query `cmsPageList` → procedure `cms.cmsPageList` (returns `PageList`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [ ] query `cpPages` → procedure `cms.cpPages` (returns `[Page]`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [ ] query `cpPageList` → procedure `cms.cpPageList` (returns `PageList`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [ ] query `cpCmsPageDetail` → procedure `cms.cpCmsPageDetail` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:87`
- [ ] mutation `cmsPagesAdd` → procedure `cms.cmsPagesAdd` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [ ] mutation `cmsPagesEdit` → procedure `cms.cmsPagesEdit` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [ ] mutation `cmsPagesRemove` → procedure `cms.cmsPagesRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [ ] mutation `cpCmsPagesAdd` → procedure `cms.cpCmsPagesAdd` (returns `Page`) `content_api/src/modules/cms/graphql/schemas/page.ts:97`
- [ ] query `cmsPost` → procedure `cms.cmsPost` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cmsPosts` → procedure `cms.cmsPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cmsPostList` → procedure `cms.cmsPostList` (returns `PostList`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cmsMostViewedPosts` → procedure `cms.cmsMostViewedPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cmsTranslations` → procedure `cms.cmsTranslations` (returns `[Translation]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cpPosts` → procedure `cms.cpPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cpPostList` → procedure `cms.cpPostList` (returns `PostList`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cpPost` → procedure `cms.cpPost` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cpPostListWithPagination` → procedure `cms.cpPostListWithPagination` (returns `PostListPagination`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] query `cpMostViewedPosts` → procedure `cms.cpMostViewedPosts` (returns `[Post]`) `content_api/src/modules/cms/graphql/schemas/posts.ts:183`
- [ ] mutation `cmsPostsAdd` → procedure `cms.cmsPostsAdd` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsEdit` → procedure `cms.cmsPostsEdit` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsRemove` → procedure `cms.cmsPostsRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsRemoveMany` → procedure `cms.cmsPostsRemoveMany` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsChangeStatus` → procedure `cms.cmsPostsChangeStatus` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsDuplicate` → procedure `cms.cmsPostsDuplicate` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsToggleFeatured` → procedure `cms.cmsPostsToggleFeatured` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsPostsSendNotification` → procedure `cms.cmsPostsSendNotification` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cpPostsIncrementViewCount` → procedure `cms.cpPostsIncrementViewCount` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cpPostsReact` → procedure `cms.cpPostsReact` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cpCmsPostsAdd` → procedure `cms.cpCmsPostsAdd` (returns `Post`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsAddTranslation` → procedure `cms.cmsAddTranslation` (returns `Translation`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsEditTranslation` → procedure `cms.cmsEditTranslation` (returns `Translation`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cmsDeleteTranslation` → procedure `cms.cmsDeleteTranslation` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] mutation `cpCmsAddTranslation` → procedure `cms.cpCmsAddTranslation` (returns `Translation`) `content_api/src/modules/cms/graphql/schemas/posts.ts:197`
- [ ] query `cmsTags` → procedure `cms.cmsTags` (returns `PostTagList`) `content_api/src/modules/cms/graphql/schemas/tag.ts:43`
- [ ] query `cmsTag` → procedure `cms.cmsTag` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:43`
- [ ] query `cpCmsTags` → procedure `cms.cpCmsTags` (returns `PostTagList`) `content_api/src/modules/cms/graphql/schemas/tag.ts:43`
- [ ] mutation `cmsTagsAdd` → procedure `cms.cmsTagsAdd` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`
- [ ] mutation `cmsTagsEdit` → procedure `cms.cmsTagsEdit` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`
- [ ] mutation `cmsTagsRemove` → procedure `cms.cmsTagsRemove` (returns `JSON`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`
- [ ] mutation `cpCmsTagsAdd` → procedure `cms.cpCmsTagsAdd` (returns `PostTag`) `content_api/src/modules/cms/graphql/schemas/tag.ts:51`

### Pages

- [ ] `/content/cms` (CmsIndex) `content_ui/src/modules/cms/Main.tsx:117`

### Core calls

- [ ] core `fields.find` → plugin-owned `content_fields` (core custom fields cover customers, companies and products) `content_api/src/modules/cms/graphql/customeResolvers/fieldGroup.ts:20`
- [ ] agent `postizCms.execute` → **gap**: plugins cannot call agent; listen to its events instead `content_api/src/modules/cms/postiz/bridge.ts:47`
- [ ] core `users.find` → contract `users.list` (member needs team.view; keep user ids on the server) `content_api/src/modules/cms/postiz/worker.ts:59`
- [ ] core `fields.findOne` → **gap**: not in migration/core-map.ts yet `content_api/src/modules/cms/utils/common.ts:47`
- [ ] core `fields.find` → plugin-owned `content_fields` (core custom fields cover customers, companies and products) `content_api/src/modules/cms/utils/common.ts:90`
- [ ] core `fields.find` → plugin-owned `content_fields` (core custom fields cover customers, companies and products) `content_api/src/modules/cms/utils/common.ts:123`
- [ ] core `cpUsers.list` → **gap**: not in migration/core-map.ts yet `content_api/src/modules/cms/utils/notifications.ts:26`
- [ ] core `cpNotifications.create` → **gap**: customer sign-in (decision 42) has no plugin procedure yet `content_api/src/modules/cms/utils/notifications.ts:71`
- [ ] core `permissionGroups.find` → **gap**: not in migration/core-map.ts yet `content_api/src/modules/cms/utils/permissions.ts:101`

### Events

- [ ] `sendNotification` → sdk `notifications.create` (scope notifications:write; kind in manifest.notificationKinds) `content_ui/src/modules/cms/posts/hooks/useSendPostNotification.tsx:16`

## knowledgebase

### Pages

- [ ] `/content/` (KnowledgeBaseIndex) `content_ui/src/modules/app/components/app.tsx:21`
- [ ] `/content/knowledgebase` (KnowledgeBaseIndex) `content_ui/src/modules/app/components/app.tsx:22`
