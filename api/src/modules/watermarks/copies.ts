import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { PERMISSIONS } from '#/core.ts';
import { watermarkedFiles } from '#/db/schema/watermarked-files.ts';
import { reads } from '#/orpc.ts';
import { Id } from '../inputs.ts';
import { openPost } from '../posts/open.ts';
import { FILE_ID } from '../public/file-urls.ts';

/**
 * Which of a post's images the website already gets with its watermark: the editor marks them, as
 * members only ever see the originals.
 */
const copies = reads(PERMISSIONS.view)
  .route({
    summary:
      'Lists which of the given images of a post already have a watermarked copy the website gets in place of the original',
  })
  .input(z.object({ postId: Id, fileIds: z.array(z.string().regex(FILE_ID)).max(1000) }))
  .output(z.object({ fileIds: z.array(z.string()) }))
  .handler(async ({ input, context: { tx, member } }) => {
    const { post } = await openPost(tx, member, input.postId);

    if (!input.fileIds.length) return { fileIds: [] };

    const rows = await tx
      .select({ fileId: watermarkedFiles.fileId })
      .from(watermarkedFiles)
      .where(
        and(
          eq(watermarkedFiles.websiteId, post.websiteId),
          inArray(watermarkedFiles.fileId, input.fileIds),
        ),
      );

    return { fileIds: rows.map((row) => row.fileId) };
  });

export const watermarkProcedures = { copies };
