import { IconHierarchy } from '@tabler/icons-react';
import { useState } from 'react';
import { FormRow } from './FormRow.tsx';
import { TreeSelect } from './TreePicker.tsx';
import { textOf } from '~/lib/format.ts';

/** "No parent", as the form holds it. */
const NONE = 'none';

interface TreeItem {
  id: string;
  name: string;
  parentId: string | null;
}

/**
 * A category's or a tag's parent in core's side panel: the others as a searchable tree, sent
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
  const [parentId, setParentId] = useState(initial);

  return (
    <FormRow label="Parent" icon={IconHierarchy}>
      <input type="hidden" name="parentId" value={parentId ?? NONE} />
      <TreeSelect
        label="Parent"
        items={items}
        value={parentId}
        onChange={setParentId}
        noneLabel="No parent"
        exclude={selfId ? [selfId] : []}
      />
    </FormRow>
  );
};

/** The form's `parentId`: null for none. */
export const parentOf = (form: FormData) => {
  const parentId = textOf(form.get('parentId'));

  return parentId && parentId !== NONE ? parentId : null;
};
