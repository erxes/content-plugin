import { memberQueries } from '@erxes/core-contract/client';
import {
  IconCalendarCheck,
  IconChecklist,
  IconCalendarTime,
  IconCategory,
  IconCircleDashed,
  IconLetterCase,
  IconLink,
  IconStar,
  IconTags,
  IconUser,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input, SelectMember, Switch } from 'erxes-ui';
import { useState } from 'react';
import { CategoryTree } from '~/components/CategoryTree.tsx';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { DateTimeInput } from '~/components/FormFields.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { PostAuthor } from '~/components/PostAuthor.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { StatusBadge } from '~/components/StatusBadge.tsx';
import { TermPicker } from '~/components/TermPicker.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { humanize, textOf } from '~/lib/format.ts';
import { fromLocalInput, toLocalInput } from '~/lib/localTime.ts';
import type { Post } from '~/lib/posts.ts';
import { useTerms } from '~/lib/terms.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { QuickReview } from '@/reviews/ReviewCard.tsx';
import { useStatusChoices } from './PostActionBar.tsx';
import { useShowSavedPost } from './useShowSavedPost.ts';
import { isNewsroom, useWebsiteQuery } from '~/lib/website.ts';

/** What quick edit changes besides the title and slug, which the form's inputs hold. */
interface Quick {
  status: Post['status'];
  scheduledAt: string;
  publishedAt: string;
  authorId: string;
  categoryIds: string[];
  tagIds: string[];
  featured: boolean;
}

const quickOf = (post: Post): Quick => ({
  status: post.status,
  scheduledAt: toLocalInput(post.scheduledAt),
  publishedAt: toLocalInput(post.publishedAt),
  authorId: post.authorKind === 'member' ? (post.authorId ?? '') : '',
  categoryIds: post.categoryIds,
  tagIds: post.tagIds,
  featured: post.featured,
});

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

/** Only what changed goes, so a member sends no field they may not change. */
const changesOf = (post: Post, before: Quick, quick: Quick, form: FormData) => {
  const title = textOf(form.get('title')).trim();
  const slug = textOf(form.get('slug')).trim();
  const statusChanged = quick.status !== before.status;

  return {
    id: post.id,
    ...(title !== post.title && { title }),
    ...(slug && slug !== post.slug && { slug }),
    ...(statusChanged && { status: quick.status }),
    ...((statusChanged || quick.scheduledAt !== before.scheduledAt) &&
      quick.status === 'scheduled' && { scheduledAt: fromLocalInput(quick.scheduledAt) }),
    ...(quick.status === 'published' &&
      quick.publishedAt &&
      quick.publishedAt !== before.publishedAt && { publishedAt: new Date(quick.publishedAt) }),
    ...(quick.authorId !== before.authorId && { authorId: quick.authorId || null }),
    ...(!sameIds(quick.categoryIds, before.categoryIds) && { categoryIds: quick.categoryIds }),
    ...(!sameIds(quick.tagIds, before.tagIds) && { tagIds: quick.tagIds }),
    ...(quick.featured !== before.featured && { featured: quick.featured }),
  };
};

type Change = (patch: Partial<Quick>) => void;

/** The status the member may move it to, and the date that status needs. */
const StatusRows = ({ post, quick, change }: { post: Post; quick: Quick; change: Change }) => {
  const newsroom = isNewsroom(useWebsiteQuery(post.websiteId));
  const { can } = useAccess();
  const choices = useStatusChoices(post);

  return (
    <>
      <FormRow label="Status" icon={IconCircleDashed}>
        {choices.length ? (
          <ChoiceSelect
            label="Status"
            value={quick.status}
            choices={choices.map((status) => ({ value: status, label: humanize(status) }))}
            onChange={(status) => change({ status })}
          />
        ) : (
          <StatusBadge status={post.status} />
        )}
      </FormRow>
      {post.status === 'draft' && newsroom && (
        <FormRow label="Review" icon={IconChecklist}>
          <QuickReview post={post} />
        </FormRow>
      )}
      {quick.status === 'scheduled' && (
        <FormRow label="Scheduled for" icon={IconCalendarTime} required>
          <DateTimeInput
            value={quick.scheduledAt}
            onChange={(scheduledAt) => change({ scheduledAt })}
            placeholder="Pick a time"
          />
        </FormRow>
      )}
      {quick.status === 'published' && can('post.approve') && (
        <FormRow label="Published" icon={IconCalendarCheck}>
          <DateTimeInput
            value={quick.publishedAt}
            onChange={(publishedAt) => change({ publishedAt })}
            placeholder="When it goes live"
          />
        </FormRow>
      )}
    </>
  );
};

/** Any team member, or none, for a member who credits posts to others; else the author as is. */
const AuthorRow = ({ post, quick, change }: { post: Post; quick: Quick; change: Change }) => {
  const t = useT();
  const { can } = useAccess();
  const byCustomer = post.authorKind === 'customer' && Boolean(post.authorId);

  return (
    <FormRow label="Author" icon={IconUser}>
      {can('post.all_authors') && !byCustomer ? (
        <SelectMember.Field
          value={quick.authorId || null}
          onValueChange={(id) => change({ authorId: id ?? '' })}
          members={memberQueries}
          noneLabel={t('No author')}
          placeholder={post.authorName ?? t('No author')}
        />
      ) : (
        <PostAuthor post={post} />
      )}
    </FormRow>
  );
};

/** Categories, tags and featured: where the post is listed. */
const ListingRows = ({ post, quick, change }: { post: Post; quick: Quick; change: Change }) => {
  const { categories } = useTerms(post.websiteId);

  return (
    <>
      <FormRow label="Categories" icon={IconCategory}>
        <CategoryTree
          websiteId={post.websiteId}
          categories={categories}
          value={quick.categoryIds}
          onChange={(categoryIds) => change({ categoryIds })}
        />
      </FormRow>
      <FormRow label="Tags" icon={IconTags}>
        <TermPicker
          websiteId={post.websiteId}
          kind="tag"
          multiple
          value={quick.tagIds}
          onChange={(tagIds) => change({ tagIds })}
          placeholder="Pick tags"
        />
      </FormRow>
      <FormRow id="quick-featured" label="Featured" icon={IconStar}>
        <Switch
          id="quick-featured"
          className="justify-self-start"
          checked={quick.featured}
          onCheckedChange={(featured) => change({ featured })}
        />
      </FormRow>
    </>
  );
};

/**
 * Quick edit, as the side panel's Detail tab: the post's title, slug, status and date, author,
 * categories, tags and featured, changed without leaving the list and saved with Save. The
 * body and everything else are the editor's.
 */
export const PostQuickEdit = ({ post, onCancel }: { post: Post; onCancel: () => void }) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.posts.key());
  const showSaved = useShowSavedPost(post.websiteId);
  const saveOptions = crud.saveOptions();

  const update = useMutation(
    orpc.posts.update.mutationOptions({
      ...saveOptions,
      // The open list shows the change at once, before its pages load again.
      onSuccess: (saved) => {
        showSaved(saved);

        return saveOptions.onSuccess(saved);
      },
    }),
  );

  const [before] = useState(() => quickOf(post));
  const [quick, setQuick] = useState(before);
  const change: Change = (patch) => setQuick((current) => ({ ...current, ...patch }));
  const mayChange = ['post.edit', 'post.approve', 'post.publish', 'post.submit'] as const;

  return (
    <RecordForm
      busy={update.isPending}
      readOnly={!mayChange.some((action) => can(action))}
      onSubmit={(form) => update.mutate(changesOf(post, before, quick, form))}
      onCancel={onCancel}
    >
      <FormRow id="quick-title" label="Title" icon={IconLetterCase} required>
        <Input id="quick-title" name="title" required defaultValue={post.title} />
      </FormRow>
      <FormRow id="quick-slug" label="Slug" icon={IconLink}>
        <Input id="quick-slug" name="slug" defaultValue={post.slug} />
      </FormRow>
      <StatusRows post={post} quick={quick} change={change} />
      <AuthorRow post={post} quick={quick} change={change} />
      <ListingRows post={post} quick={quick} change={change} />
    </RecordForm>
  );
};
