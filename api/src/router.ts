import type { RouterClient } from '@orpc/server';
import { activityProcedures } from '#/modules/activity-log/activity-log.ts';
import { autosaveProcedures } from '#/modules/autosaves/autosaves.ts';
import { bannerProcedures } from '#/modules/banners/banners.ts';
import { placementProcedures } from '#/modules/banners/placements.ts';
import { bannerReportProcedures } from '#/modules/banners/report.ts';
import { categoryProcedures } from '#/modules/categories/categories.ts';
import { categoryPinProcedures } from '#/modules/categories/pins.ts';
import { categoryAccessProcedures } from '#/modules/category-access/category-access.ts';
import { commentProcedures } from '#/modules/comments/comments.ts';
import { fieldGroupProcedures } from '#/modules/field-groups/field-groups.ts';
import { lockProcedures } from '#/modules/locks/locks.ts';
import { me } from '#/modules/me.ts';
import { menuListProcedures } from '#/modules/menus/lists.ts';
import { menuProcedures } from '#/modules/menus/menus.ts';
import { overviewProcedures } from '#/modules/overview/overview.ts';
import { pageImportProcedures } from '#/modules/pages/import.ts';
import { pageBulkProcedures } from '#/modules/pages/bulk.ts';
import { pageProcedures } from '#/modules/pages/pages.ts';
import { postTypeProcedures } from '#/modules/post-types/post-types.ts';
import { postTypeAccessProcedures } from '#/modules/post-type-access/post-type-access.ts';
import { postActionProcedures } from '#/modules/posts/actions.ts';
import { customerPostProcedures } from '#/modules/posts/customers.ts';
import { postImportProcedures } from '#/modules/posts/import.ts';
import { postTermProcedures } from '#/modules/posts/terms.ts';
import { postProcedures } from '#/modules/posts/posts.ts';
import { postTrashProcedures } from '#/modules/posts/trash.ts';
import { viewProcedures } from '#/modules/posts/views.ts';
import { previewProcedures } from '#/modules/previews/previews.ts';
import { redirectProcedures } from '#/modules/redirects/redirects.ts';
import { reportProcedures } from '#/modules/reports/reports.ts';
import { fileFolderProcedures } from '#/modules/files/folders.ts';
import { fileProcedures } from '#/modules/files/files.ts';
import { fileDownloadProcedures } from '#/modules/files/downloads.ts';
import { fileUseProcedures } from '#/modules/files/uses.ts';
import { reviewProcedures } from '#/modules/reviews/reviews.ts';
import { revisionProcedures } from '#/modules/revisions/revisions.ts';
import { spellingProcedures } from '#/modules/spelling/spelling.ts';
import { spellingWordProcedures } from '#/modules/spelling/words.ts';
import { subscriptionProcedures } from '#/modules/subscriptions/subscriptions.ts';
import { tagProcedures } from '#/modules/tags/tags.ts';
import { roleProcedures, teamProcedures } from '#/modules/team/team.ts';
import { translationProcedures } from '#/modules/translations/translations.ts';
import { trashProcedures } from '#/modules/trash/trash.ts';
import { watermarkProcedures } from '#/modules/watermarks/copies.ts';
import { websiteProcedures } from '#/modules/websites/websites.ts';

/** Every procedure, served at `/api/rpc/<group>/<name>`. */
export const router = {
  me,
  activity: activityProcedures,
  overview: overviewProcedures,
  reports: reportProcedures,
  websites: websiteProcedures,
  posts: {
    ...postProcedures,
    ...postActionProcedures,
    ...postTrashProcedures,
    ...postTermProcedures,
    ...viewProcedures,
    ...customerPostProcedures,
    ...postImportProcedures,
  },
  previews: previewProcedures,
  locks: lockProcedures,
  autosaves: autosaveProcedures,
  comments: commentProcedures,
  redirects: redirectProcedures,
  files: { ...fileProcedures, ...fileUseProcedures, ...fileDownloadProcedures },
  fileFolders: fileFolderProcedures,
  reviews: reviewProcedures,
  revisions: revisionProcedures,
  categories: categoryProcedures,
  categoryPins: categoryPinProcedures,
  categoryAccess: categoryAccessProcedures,
  tags: tagProcedures,
  pages: { ...pageProcedures, ...pageBulkProcedures, ...pageImportProcedures },
  menus: menuProcedures,
  menuLists: menuListProcedures,
  postTypes: postTypeProcedures,
  postTypeAccess: postTypeAccessProcedures,
  fieldGroups: fieldGroupProcedures,
  translations: translationProcedures,
  trash: trashProcedures,
  watermarks: watermarkProcedures,
  team: teamProcedures,
  roles: roleProcedures,
  subscriptions: subscriptionProcedures,
  spelling: spellingProcedures,
  spellingWords: spellingWordProcedures,
  banners: bannerProcedures,
  bannerReports: bannerReportProcedures,
  bannerPlacements: placementProcedures,
};

/** The typed client the UI builds (`ui/src/orpc.ts`). */
export type Client = RouterClient<typeof router>;
