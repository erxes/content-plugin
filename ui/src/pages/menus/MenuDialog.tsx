import { useMutation } from '@tanstack/react-query';
import { Input, Switch } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { Field } from '../../components/Field.tsx';
import { FormDialog } from '../../components/FormDialog.tsx';
import { useT } from '../../lib/i18n.ts';
import { descendantsOf, flattenTree } from '../../lib/tree.ts';
import type { Outputs } from '../../lib/types.ts';
import { useCrud } from '../../lib/useCrud.ts';
import { orpc } from '../../orpc.ts';
import { LINK_TYPES, type LinkType, useLinkTargets } from './useLinkTargets.ts';

export type MenuItem = Outputs['menus']['list'][number];

const NONE = 'none';

const draftOf = (item: MenuItem | undefined, kind: string) => ({
  label: item?.label ?? '',
  kind: item?.kind ?? kind,
  linkType: item?.linkType ?? ('url' satisfies LinkType),
  target: item?.targetId ?? '',
  url: item?.linkType === 'url' ? item.url : '',
  parentId: item?.parentId ?? NONE,
  openInNewTab: item?.openInNewTab ?? false,
});

type Draft = ReturnType<typeof draftOf>;

/** Parents an entry can take: entries of the same menu, except itself and those under it. */
const parentChoices = (items: MenuItem[], draft: Draft, self?: MenuItem) => {
  const excluded = self ? descendantsOf(items, self.id) : new Set<string>();

  return [
    { value: NONE, label: 'Top level' },
    ...flattenTree(items.filter((item) => item.kind === draft.kind))
      .filter((item) => !excluded.has(item.id))
      .map((item) => ({ value: item.id, label: `${'— '.repeat(item.depth)}${item.label}` })),
  ];
};

const fieldsOf = (draft: Draft) => ({
  label: draft.label,
  kind: draft.kind.trim() || 'main',
  linkType: draft.linkType,
  parentId: draft.parentId === NONE ? null : draft.parentId,
  openInNewTab: draft.openInNewTab,
  ...(draft.linkType === 'url' ? { url: draft.url } : { target: draft.target || null }),
});

/** Where the entry goes: an address, or a page, post, category or tag. */
const MenuLinkFields = ({
  websiteId,
  draft,
  setDraft,
}: {
  websiteId: string;
  draft: Draft;
  setDraft: (draft: Draft) => void;
}) => {
  const targets = useLinkTargets(websiteId, draft.linkType);

  return (
    <>
      <Field label="Links to">
        <ChoiceSelect
          label="Links to"
          value={draft.linkType}
          choices={LINK_TYPES}
          onChange={(linkType) => setDraft({ ...draft, linkType, target: '' })}
        />
      </Field>
      {draft.linkType === 'url' ? (
        <Field id="menu-url" label="Address" description="Left empty, it follows the label.">
          <Input
            id="menu-url"
            value={draft.url}
            onChange={(event) => setDraft({ ...draft, url: event.target.value })}
          />
        </Field>
      ) : (
        <Field label="Target">
          <ChoiceSelect
            label="Target"
            value={draft.target}
            choices={targets}
            onChange={(target) => setDraft({ ...draft, target })}
          />
        </Field>
      )}
    </>
  );
};

/** Adds a menu entry, or changes one. A link to a page, post, category or tag keeps up with its address. */
export const MenuDialog = ({
  websiteId,
  item,
  items,
  kind,
  onClose,
}: {
  websiteId: string;
  item?: MenuItem;
  items: MenuItem[];
  kind: string;
  onClose: () => void;
}) => {
  const t = useT();
  const crud = useCrud(orpc.menus.key());
  const [draft, setDraft] = useState(() => draftOf(item, kind));
  const done = {
    onError: crud.onError,
    onSuccess: async () => {
      await crud.onSuccess();
      onClose();
    },
  };
  const create = useMutation(orpc.menus.create.mutationOptions(done));
  const update = useMutation(orpc.menus.update.mutationOptions(done));

  return (
    <FormDialog
      title={item ? 'Edit menu entry' : 'New menu entry'}
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        item
          ? update.mutate({ id: item.id, ...fieldsOf(draft) })
          : create.mutate({ websiteId, ...fieldsOf(draft) })
      }
      onClose={onClose}
    >
      <Field id="menu-label" label="Label">
        <Input
          id="menu-label"
          required
          value={draft.label}
          onChange={(event) => setDraft({ ...draft, label: event.target.value })}
        />
      </Field>
      <Field id="menu-kind" label="Menu" description="Such as main or footer.">
        <Input
          id="menu-kind"
          value={draft.kind}
          onChange={(event) => setDraft({ ...draft, kind: event.target.value, parentId: NONE })}
        />
      </Field>
      <MenuLinkFields websiteId={websiteId} draft={draft} setDraft={setDraft} />
      <Field label="Parent">
        <ChoiceSelect
          label="Parent"
          value={draft.parentId}
          choices={parentChoices(items, draft, item)}
          onChange={(parentId) => setDraft({ ...draft, parentId })}
        />
      </Field>
      <label className="flex items-center justify-between gap-3 text-sm font-medium">
        {t('Open in a new tab')}
        <Switch
          checked={draft.openInNewTab}
          onCheckedChange={(openInNewTab) => setDraft({ ...draft, openInNewTab })}
        />
      </label>
    </FormDialog>
  );
};
