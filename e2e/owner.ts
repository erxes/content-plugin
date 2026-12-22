/** The synthetic owner of a fresh database, created by the e2e setup project. */
export const OWNER = {
  organizationName: 'E2E Content',
  firstName: 'Olivia',
  lastName: 'Owner',
  email: 'owner@e2e.test',
  password: 'E2e-owner-pass-1',
};

/** The owner's website, so every website page shows in the sidebar. */
export const WEBSITE = { name: 'Daily News', kind: 'news' } as const;
