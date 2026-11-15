import {
  IconExternalLink,
  IconHierarchy,
  IconLetterCase,
  IconLink,
  IconMenu2,
  IconTarget,
  IconWorld,
} from '@tabler/icons-react';
import { useMutation } from '@tanstack/react-query';
import { Input, Switch } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { FormRow, SheetForm, SideSheet } from '../../components/FormSheet.tsx';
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
      <FormRow label="Links to" icon={IconLink}>
        <ChoiceSelect
          label="Links to"
          value={draft.linkType}
          choices={LINK_TYPES}
          onChange={(linkType) => setDraft({ ...draft, linkType, target: '' })}
        />
      </FormRow>
      {draft.linkType === 'url' ? (
        <FormRow
          id="menu-url"
          label="Address"
          icon={IconWorld}
          hint="Left empty, it follows the label."
        >
          <Input
            id="menu-url"
            value={draft.url}
            onChange={(event) => setDraft({ ...draft, url: event.target.value })}
          />
        </FormRow>
      ) : (
        <FormRow label="Target" icon={IconTarget}>
          <ChoiceSelect
            label="Target"
            value={draft.target}
            choices={targets}
            onChange={(target) => setDraft({ ...draft, target })}
          />
        </FormRow>
      )}
    </>
  );
};

interface MenuFormProps {
  websiteId: string;
  item?: MenuItem;
  items: MenuItem[];
  kind: string;
  onClose: () => void;
}

const MenuForm = ({ websiteId, item, items, kind, onClose }: MenuFormProps) => {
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
    <SheetForm
      busy={create.isPending || update.isPending}
      onSubmit={() =>
        item
          ? update.mutate({ id: item.id, ...fieldsOf(draft) })
          : create.mutate({ websiteId, ...fieldsOf(draft) })
      }
      onCancel={onClose}
    >
      <FormRow id="menu-label" label="Label" icon={IconLetterCase} required>
        <Input
          id="menu-label"
          required
          value={draft.label}
          onChange={(event) => setDraft({ ...draft, label: event.target.value })}
        />
      </FormRow>
      <FormRow id="menu-kind" label="Menu" icon={IconMenu2} hint="Such as main or footer.">
        <Input
          id="menu-kind"
          value={draft.kind}
          onChange={(event) => setDraft({ ...draft, kind: event.target.value, parentId: NONE })}
        />
      </FormRow>
      <MenuLinkFields websiteId={websiteId} draft={draft} setDraft={setDraft} />
      <FormRow label="Parent" icon={IconHierarchy}>
        <ChoiceSelect
          label="Parent"
          value={draft.parentId}
          choices={parentChoices(items, draft, item)}
          onChange={(parentId) => setDraft({ ...draft, parentId })}
        />
      </FormRow>
      <FormRow id="menu-new-tab" label="Open in a new tab" icon={IconExternalLink}>
        <Switch
          id="menu-new-tab"
          className="justify-self-start"
          checked={draft.openInNewTab}
          onCheckedChange={(openInNewTab) => setDraft({ ...draft, openInNewTab })}
        />
      </FormRow>
    </SheetForm>
  );
};

/**
 * Adds a menu entry (`item` undefined), or changes one, in the side panel. A
 * link to a page, post, category or tag keeps up with its address.
 */
export const MenuSheet = ({ open, ...form }: MenuFormProps & { open: boolean }) => (
  <SideSheet
    open={open}
    title={form.item ? 'Edit menu entry' : 'New menu entry'}
    onClose={form.onClose}
  >
    <MenuForm key={form.item?.id ?? 'new'} {...form} />
  </SideSheet>
);
