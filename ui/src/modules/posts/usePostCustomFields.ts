import {
  type CustomValues,
  customFieldsDataOf,
  groupFields,
  groupsFor,
  sameValues,
} from '~/lib/customFields.ts';
import { useFieldGroups } from '~/lib/useFieldGroups.ts';
import type { Post, PostDraft } from '~/lib/posts.ts';
import type { Outputs } from '~/lib/types.ts';
import type { Translation } from './usePostForm.ts';

/**
 * Which custom fields show on a post, and the values its save sends. The default language
 * sends the post's own values; another language sends its whole set, and only once one of them
 * changed, since until then the website shows the default language's.
 */
export const usePostCustomFields = ({
  websiteId,
  types,
  post,
  isDefault,
  saved,
  translation,
}: {
  websiteId: string;
  /** The website's post types: a draft names its type by code, a group by id. */
  types: Outputs['postTypes']['list'];
  post: Post | undefined;
  isDefault: boolean;
  /** The values the language being edited started with. */
  saved: CustomValues;
  translation: Translation | undefined;
}) => {
  const groups = useFieldGroups(websiteId);

  /** The field groups that show on the post as the draft has its type and categories. */
  const groupsOf = (draft: Pick<PostDraft, 'type' | 'categoryIds'>) =>
    groupsFor(groups.data ?? [], {
      kind: 'post',
      id: post?.id,
      type: types.find((type) => type.code === draft.type)?.id ?? draft.type,
      categoryIds: draft.categoryIds,
    });

  const dataOf = (draft: PostDraft) => {
    const shown = groupFields(groupsOf(draft));

    if (isDefault || !post) {
      return {
        customFieldsData: customFieldsDataOf(post?.customFieldsData ?? [], shown, draft.custom),
      };
    }

    if (sameValues(shown, draft.custom, saved)) return {};

    const own = translation?.customFieldsData ?? [];

    return {
      customFieldsData: customFieldsDataOf(
        own.length ? own : post.customFieldsData,
        shown,
        draft.custom,
      ),
    };
  };

  return { loading: groups.isPending, groupsFor: groupsOf, dataOf };
};
