/** What each action a role grants lets a member do, as English source text, row by row. */
export const ACTION_TEXT: Record<string, { label: string; description?: string }> = {
  'content.post.view': { label: 'See websites and posts' },
  'content.post.submit': { label: 'Send posts to an editor' },
  'content.post.publish': { label: 'Publish their own posts directly' },
  'content.post.edit': { label: 'Edit posts' },
  'content.post.approve': { label: 'Accept, return, publish and schedule posts' },
  'content.post.all_authors': {
    label: "See and work on everyone's posts",
    description: 'Off: they see and change only the posts they wrote.',
  },
  'content.post.custom_fields': {
    label: 'See and fill in custom fields',
    description:
      'On posts, pages and categories. Off: they do not see them, and saving keeps them.',
  },
  'content.post.delete': { label: 'Delete posts' },
  'content.comment.moderate': { label: "Approve, answer and delete visitors' comments" },
  'content.file.all_uploaders': {
    label: "See everyone's files",
    description: 'Off: in the media library they see only their own files and shared folders.',
  },
  'content.file.manage': {
    label: "Media library folders and everyone's files",
    description: 'Off: they upload files and change only their own.',
  },
  'content.file.download': {
    label: 'Download many files as a ZIP',
    description: 'Of the files they see in the media library. Off: one file at a time.',
  },
  'content.website.manage': { label: 'Website settings, pages, menus, categories and tags' },
  'content.banner.manage': { label: 'Banners and their report' },
  'content.team.manage': { label: 'Members and roles' },
  'content.reports.view': {
    label: 'View all reports',
    description: "The website's reports and every writer's. Off: only their own report.",
  },
  'content.activity.view': {
    label: 'View the activity log',
    description: 'What everyone did on the website, and when. Off: the page is hidden.',
  },
};
