import { useQuery } from '@tanstack/react-query';
import { orpc } from '~/orpc.ts';

/** The website's field groups, in their order: the custom fields its records can have. */
export const useFieldGroups = (websiteId: string) =>
  useQuery(orpc.fieldGroups.list.queryOptions({ input: { websiteId } }));
