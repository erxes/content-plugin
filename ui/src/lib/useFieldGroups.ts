import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { orpc } from '~/orpc.ts';
import { useAccess } from './access.tsx';

/**
 * The website's field groups, in their order: the custom fields a form shows on its record. None
 * for a member who may not see custom fields, as the API sends them no values. A form keeps what
 * it opened with: fields that appeared halfway would look empty, and saving would empty them.
 */
export const useFieldGroups = (websiteId: string) => {
  const { can, loading } = useAccess();
  const [sees, setSees] = useState<boolean>();

  const { data, isPending } = useQuery(
    orpc.fieldGroups.list.queryOptions({ input: { websiteId } }),
  );

  if (sees === undefined && !loading) setSees(can('post.custom_fields'));

  return { groups: sees && data ? data : [], loading: isPending || sees === undefined };
};
