import {
  IconExternalLink,
  IconHierarchy,
  IconLetterCase,
  IconLink,
  IconMenu2,
  IconTarget,
  IconWorld,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, Switch, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import {
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  Section,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { TermPicker } from '~/components/TermPicker.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useAccess } from '~/lib/access.tsx';
import { descendantsOf, flattenTree } from '~/lib/tree.ts';
import type { Outputs } from '~/lib/types.ts';
import { useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { LINK_TYPES, type LinkType } from './linkTypes.ts';
import { useMenuActions } from './useMenuActions.ts';

export type MenuItem = Outputs['menus']['list']['data'][number];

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
  const { linkType: current } = draft;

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
      {current === 'url' ? (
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
        <FormRow id="menu-target" label="Target" icon={IconTarget}>
          <TermPicker
            id="menu-target"
            websiteId={websiteId}
            kind={current}
            value={draft.target ? [draft.target] : []}
            onChange={([target = '']) => setDraft({ ...draft, target })}
            placeholder={LINK_TYPES.find((type) => type.value === current)?.label ?? 'Target'}
          />
        </FormRow>
      )}
    </>
  );
};

/** The website's entries: the parents an entry can take and the siblings it moves among. */
const useEntries = (websiteId: string) =>
  useQuery(orpc.menus.list.queryOptions({ input: { websiteId }, select: (list) => list.data }))
    .data ?? [];

/** The entry the panel shows; its slots share this one query. */
const useEntry = (id: string) => useQuery(orpc.menus.get.queryOptions({ input: { id } }));

/**
 * A new menu entry (`item` undefined) or a change to one, in core's form rows. A link to a
 * page, post, category or tag keeps up with its address.
 */
const MenuForm = ({
  websiteId,
  item,
  kind,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  item?: MenuItem;
  /** The menu a new entry goes in. */
  kind: string;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const items = useEntries(websiteId);
  const crud = useCrud(orpc.menus.key());
  const [draft, setDraft] = useState(() => draftOf(item, kind));

  const done = {
    onError: crud.onError,
    onSuccess: async (saved: { id: string }) => {
      await crud.onSuccess();
      onSaved?.(saved.id);
    },
  };

  const create = useMutation(orpc.menus.create.mutationOptions(done));
  const update = useMutation(orpc.menus.update.mutationOptions(done));

  return (
    <RecordForm
      busy={create.isPending || update.isPending}
      readOnly={!can('website.manage')}
      saveLabel={item ? undefined : 'Create entry'}
      onSubmit={() =>
        item
          ? update.mutate({ id: item.id, ...fieldsOf(draft) })
          : create.mutate({ websiteId, ...fieldsOf(draft) })
      }
      onCancel={onCancel}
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
    </RecordForm>
  );
};

/** A new entry in core's side panel, in the menu its list passed (`kind`), else `main`. */
export const MenuNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);
  const { kind } = props.defaults;

  if (!websiteId) return <NoWebsite />;

  return (
    <MenuForm
      websiteId={websiteId}
      kind={typeof kind === 'string' ? kind : 'main'}
      onSaved={props.onCreated}
      onCancel={props.onCancel}
    />
  );
};

export const MenuTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useEntry(contentId)} title={({ item }) => item.label} />
);

const EntryMenu = ({ item }: { item: MenuItem }) => (
  <MoreMenu ghost actions={useMenuActions(useEntries(item.websiteId))(item)} />
);

/** The header's menu: move up or down among its siblings, delete. */
export const MenuActions = ({ contentId }: TRecordSlotProps) => {
  const item = useEntry(contentId).data?.item;

  return item ? <EntryMenu item={item} /> : null;
};

const MenuFields = ({ item }: { item: MenuItem }) => {
  const reset = useResetKey(item.updatedAt);

  return (
    <Section title="Menu entry">
      <MenuForm
        key={reset.key}
        websiteId={item.websiteId}
        item={item}
        kind={item.kind}
        onCancel={reset.reset}
      />
    </Section>
  );
};

/** The Detail tab: the entry's fields, changed in place and saved with Save. */
export const MenuDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useEntry(contentId)}>{({ item }) => <MenuFields item={item} />}</Loaded>
);

/** The Translations tab: the entry's label in the website's other languages. */
export const MenuTranslations = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useEntry(contentId)}>
    {({ item }) => <Translations objectType="menu" objectId={item.id} websiteId={item.websiteId} />}
  </Loaded>
);
