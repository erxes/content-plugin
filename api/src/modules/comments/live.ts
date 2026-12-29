import type { Tx } from '#/db/client.ts';
import { liveSignal } from '#/db/core-functions.ts';

/** The moderators' list and its count in the sidebar refetch on it. */
export const signalComments = (tx: Tx, websiteId: string) =>
  liveSignal(tx, [`comments.${websiteId}`]);
