import { CORE_API_PREFIX } from '@erxes/core-contract';
import { config } from '#/config.ts';

const CORE_SIGNED = `${CORE_API_PREFIX}/files/signed/`;

/**
 * Where this server reads or writes a storage link: a bucket's link as it is, and core's own for local
 * storage (`/core/v1/files/signed/…`) at `CORE_URL`. Core gives plugins that one under its public
 * address, which a server inside the deployment may not reach.
 */
export const storageUrl = (url: string) => {
  const link = new URL(url, config.coreUrl);

  return link.pathname.startsWith(CORE_SIGNED)
    ? new URL(`${link.pathname}${link.search}`, config.coreUrl)
    : link;
};
