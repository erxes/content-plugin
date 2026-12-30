import { clientAs, newOrg } from './clients.ts';

/** What a writer holds, without the right to see everyone's files. */
export const WRITER = ['content.post.view', 'content.post.submit', 'content.language.all'];

/** A website, with Ann who may do everything and Bob, a writer who sees everyone's files. */
export const setup = async () => {
  const orgId = newOrg();
  const ann = clientAs(orgId, { userId: 'ann' });

  const bob = clientAs(orgId, {
    userId: 'bob',
    permissions: [...WRITER, 'content.file.all_uploaders'],
  });

  const site = await ann.websites.create({ name: 'News', languages: ['en', 'mn'] });

  return { orgId, ann, bob, site };
};

export const namesOf = (files: { name: string }[]) => files.map((file) => file.name).toSorted();
