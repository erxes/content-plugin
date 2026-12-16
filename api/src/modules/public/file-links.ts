/** How long a public file's storage link is reused, here and in browsers. */
export const REUSE_MS = 60_000;

const links = new Map<string, { url: string; until: number }>();

const keyOf = (orgId: string, fileId: string) => `${orgId}/${fileId}`;

/** The storage link this process gave for the file within the last `REUSE_MS`. */
export const reusedLink = (orgId: string, fileId: string) => {
  const key = keyOf(orgId, fileId);
  const kept = links.get(key);

  if (kept && kept.until > Date.now()) return kept.url;

  links.delete(key);

  return undefined;
};

export const reuseLink = (orgId: string, fileId: string, url: string) =>
  links.set(keyOf(orgId, fileId), { url, until: Date.now() + REUSE_MS });

/** Forgets the files' links, so the next request reads again which copy to serve. */
export const forgetLinks = (orgId: string, fileIds: string[]) => {
  for (const fileId of fileIds) links.delete(keyOf(orgId, fileId));
};
