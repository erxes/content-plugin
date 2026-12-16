import { IconHierarchy } from '@tabler/icons-react';
import { useState } from 'react';
import { ChoiceSelect } from './ChoiceSelect.tsx';
import { FormRow } from './FormRow.tsx';
import { textOf } from '~/lib/format.ts';
import { descendantsOf, flattenTree } from '~/lib/tree.ts';

/** "No parent", which the select holds as text. */
export const NONE = 'none';

interface TreeItem {
  id: string;
  name: string;
  parentId: string | null;
}

/** Parents a record can take: any other of its kind, except the ones under it. */
export const parentChoices = (items: TreeItem[], selfId?: string) => {
  const excluded = selfId ? descendantsOf(items, selfId) : new Set<string>();

  return [
    { value: NONE, label: 'No parent' },
    ...flattenTree(items)
      .filter((row) => !excluded.has(row.id))
      .map((row) => ({ value: row.id, label: `${'— '.repeat(row.depth)}${row.name}` })),
  ];
};

/**
 * A category's or a tag's parent in core's side panel: the others as an indented tree, sent
 * with the form as `parentId` (read it with `parentOf`).
 */
export const ParentRow = ({
  items,
  selfId,
  initial,
}: {
  /** Every record of the kind on the website. */
  items: TreeItem[];
  /** The record itself, which can sit under none of its own. */
  selfId?: string;
  initial: string | null;
}) => {
  const [parentId, setParentId] = useState(initial ?? NONE);

  return (
    <FormRow label="Parent" icon={IconHierarchy}>
      <input type="hidden" name="parentId" value={parentId} />
      <ChoiceSelect
        label="Parent"
        value={parentId}
        choices={parentChoices(items, selfId)}
        onChange={setParentId}
      />
    </FormRow>
  );
};

/** The form's `parentId`: null for none. */
export const parentOf = (form: FormData) => {
  const parentId = textOf(form.get('parentId'));

  return parentId && parentId !== NONE ? parentId : null;
};
