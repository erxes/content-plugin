import { useMutation } from '@tanstack/react-query';
import { Button, Input } from 'erxes-ui';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import type { TreeCategory } from '~/lib/categoryTree.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { ChoiceSelect } from './ChoiceSelect.tsx';
import { NONE, parentChoices } from './ParentRow.tsx';

/**
 * A new category made where categories are picked: its name and parent, created at once and
 * handed back to be picked. Its own buttons, so it works inside the form it sits in.
 */
export const CategoryCreate = ({
  websiteId,
  categories,
  initialName,
  onCreated,
  onClose,
}: {
  websiteId: string;
  categories: TreeCategory[];
  initialName: string;
  onCreated: (id: string) => void;
  onClose: () => void;
}) => {
  const t = useT();
  const [name, setName] = useState(initialName);
  const [parentId, setParentId] = useState(NONE);
  const crud = useCrud(orpc.categories.key());
  const nameInput = useRef<HTMLInputElement>(null);

  // Opened to type a name, so it starts in the name.
  useEffect(() => nameInput.current?.focus(), []);

  const create = useMutation(
    orpc.categories.create.mutationOptions(
      crud.saveOptions((id) => {
        onCreated(id);
        onClose();
      }),
    ),
  );

  const submit = () => {
    if (!name.trim() || create.isPending) return;

    create.mutate({ websiteId, name: name.trim(), parentId: parentId === NONE ? null : parentId });
  };

  // Enter and Escape act here, not on the form around it.
  const onKeyDown = (event: KeyboardEvent) => {
    // Enter that ends a word typed with an input method only picks the word.
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-md border p-2">
      <Input
        ref={nameInput}
        aria-label={t('Category name')}
        placeholder={t('Category name')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <ChoiceSelect
        label="Parent"
        value={parentId}
        choices={parentChoices(categories)}
        onChange={setParentId}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          {t('Cancel')}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!name.trim() || create.isPending}
          onClick={submit}
        >
          {t('Create category')}
        </Button>
      </div>
    </div>
  );
};
