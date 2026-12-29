import { useConfirm } from 'erxes-ui';
import { useRef } from 'react';
import { useAutosave, useKeepForm } from '~/components/autosave/useAutosave.ts';
import { useT } from '~/i18n/i18n.ts';
import { customProblems, groupFields } from '~/lib/customFields.ts';
import { ANY_EDITOR, type PostDraft, PostDraftSchema } from '~/lib/posts.ts';
import { useSaveForm } from '~/lib/useSaveForm.ts';
import { useReviewActions } from '@/reviews/useReviews.ts';
import type { PostForm } from './usePostForm.ts';

const LIVE: ReadonlySet<PostDraft['status']> = new Set(['published', 'scheduled']);

/** Custom values are checked against the groups that show on the post as it is being saved. */
const schemaOf = (form: PostForm) =>
  PostDraftSchema.superRefine((draft, ctx) => {
    const problems = customProblems(groupFields(form.customGroupsFor(draft)), draft.custom);

    for (const [id, message] of Object.entries(problems)) {
      ctx.addIssue({ code: 'custom', path: ['custom', id], message });
    }
  });

/**
 * One language's form and its ways to save: as its status, after a confirmation when a post with
 * no author first goes live; as a draft sent to the editors for review; or as a draft that stays
 * in the editor, for Preview to open on the website.
 */
export const usePostSave = (form: PostForm) => {
  const t = useT();
  const { confirm } = useConfirm();
  const reviewing = useRef(false);
  const staying = useRef(false);
  const { request } = useReviewActions();
  const { post } = form;

  // Changes left on another visit to this language are in the form already: no copy to offer.
  const autosave = useAutosave(
    {
      websiteId: form.websiteId,
      objectType: 'post',
      objectId: post?.id ?? null,
      language: form.language,
    },
    !form.stashed,
  );

  const saving = useSaveForm({
    schema: schemaOf(form),
    defaults: form.saved,
    changes: form.stashed,
    // Sent for review, it saves as a draft, then asks the editors.
    save: async (draft: PostDraft) => {
      const review = reviewing.current;
      const stay = staying.current;

      reviewing.current = false;
      staying.current = false;

      const written = await form.save(review || stay ? { ...draft, status: 'draft' } : draft, stay);

      await autosave.forget();

      if (review) {
        await request.mutateAsync({
          id: written.id,
          reviewerId: draft.reviewerId === ANY_EDITOR ? undefined : draft.reviewerId,
        });
      }

      return written;
    },
  });

  useKeepForm(saving.form, autosave);

  // A customer's post, or an old site's byline, has an author without a member.
  const unsigned = (draft: PostDraft) =>
    !draft.authorId && !post?.authorName && !(post?.authorKind === 'customer' && post.authorId);

  const onSubmit = (draft: PostDraft) => {
    if (!LIVE.has(draft.status) || LIVE.has(form.saved.status) || !unsigned(draft)) {
      saving.onSubmit(draft);

      return;
    }

    void confirm({
      message: t('Publish without an author?'),
      options: {
        description: t(
          'The post shows no byline. To credit someone, pick an author in the Post tab.',
        ),
        okLabel: t('Publish'),
      },
    }).then(() => saving.onSubmit(draft));
  };

  const sendForReview = () => {
    reviewing.current = true;

    void saving.form.handleSubmit(saving.onSubmit, () => {
      reviewing.current = false;
    })();
  };

  /** Saves the post as a draft and stays in the editor; its id, or null when it didn't save. */
  const saveDraft = () =>
    new Promise<string | null>((resolve) => {
      staying.current = true;
      saving.form.setValue('status', 'draft', { shouldDirty: true });

      void saving.form.handleSubmit(
        (draft) =>
          saving.submit(draft).then(
            (written) => resolve(written.id),
            () => resolve(null),
          ),
        () => {
          staying.current = false;
          resolve(null);
        },
      )();
    });

  return { form: saving.form, saving: saving.saving, autosave, onSubmit, sendForReview, saveDraft };
};
