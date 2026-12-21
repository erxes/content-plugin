import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { usePlainPosts } from '~/lib/terms.ts';
import { orpc } from '~/orpc.ts';

/**
 * Where each kind of post is listed: every post under `posts`, and each active post type in its
 * own list, `types/:typeCode`, with its own place in the sidebar.
 */
export const usePostLists = (websiteId: string) => {
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));

  const plain = usePlainPosts(websiteId);

  const activeType = (code: string) =>
    types.data?.find((type) => type.code === code && type.isActive);

  return {
    /**
     * The list a post of this type belongs in, its name (English source text for posts), and
     * what one of its posts is called.
     */
    listOf: (code: string) => {
      const type = activeType(code);

      return type
        ? { path: `types/${type.code}`, label: type.pluralLabel || type.label, item: type.label }
        : { path: 'posts', label: 'Posts', item: undefined };
    },
    /**
     * The type a new post starts as: the list it was started from, when that type is active; else
     * a plain post, or for a member limited to other types, the first of theirs.
     */
    startType: (code: string | null) => {
      if (code && activeType(code)) return code;

      return (
        (plain.allowed ? undefined : types.data?.find((type) => type.isActive)?.code) ?? 'post'
      );
    },
    loading: types.isPending || plain.loading,
  };
};

/** The post type the open list shows (`types/:typeCode`); none for every post. */
export const useListType = (websiteId: string) => {
  const { typeCode } = useParams<{ typeCode: string }>();
  const types = useQuery(orpc.postTypes.list.queryOptions({ input: { websiteId } }));
  const type = typeCode ? types.data?.find((item) => item.code === typeCode) : undefined;

  return {
    code: typeCode,
    type,
    /** The address names a type the website doesn't have (deleted, or its code changed). */
    missing: Boolean(typeCode) && types.isSuccess && !type,
  };
};
