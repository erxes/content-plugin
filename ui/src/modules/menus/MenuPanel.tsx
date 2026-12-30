import { IconX } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Button,
  IconPicker,
  IconsProvider,
  Input,
  Switch,
  type TRecordDraftProps,
  type TRecordSlotProps,
  RecordLink,
} from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu } from '~/components/list/RowMenu.tsx';
import {
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  DetailForm,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { TermPicker } from '~/components/TermPicker.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { descendantsOf, flattenTree } from '~/lib/tree.ts';
import type { Outputs } from '~/lib/types.ts';
import { savingOf, useCrud } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { LINK_TYPES, linkLabel, type LinkType } from './linkTypes.ts';
import { useMenuLists } from './MenuListPanel.tsx';
import { useMenuActions } from './useMenuActions.ts';
import { MENU_LIST_TYPE } from '~/lib/records.ts';

export type MenuItem = Outputs['menus']['list'][number];

const NONE = 'none';

const draftOf = (item: MenuItem | undefined, kind: string) => ({
  label: item?.label ?? '',
  icon: item?.icon ?? '',
  kind: item?.kind ?? kind,
  linkType: item?.linkType ?? ('url' satisfies LinkType),
  targets: item?.targetIds ?? [],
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
  icon: draft.icon,
  kind: draft.kind,
  linkType: draft.linkType,
  parentId: draft.parentId === NONE ? null : draft.parentId,
  openInNewTab: draft.openInNewTab,
  ...(draft.linkType === 'url' ? { url: draft.url } : { targets: draft.targets }),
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
      <FormRow label="Links to">
        <ChoiceSelect
          label="Links to"
          value={draft.linkType}
          choices={LINK_TYPES}
          onChange={(linkType) => setDraft({ ...draft, linkType, targets: [] })}
        />
      </FormRow>
      {current === 'url' ? (
        <FormRow id="menu-url" label="Address" hint="Left empty, it follows the label.">
          <Input
            id="menu-url"
            value={draft.url}
            onChange={(event) => setDraft({ ...draft, url: event.target.value })}
          />
        </FormRow>
      ) : (
        <FormRow
          id="menu-target"
          label="Target"
          hint={
            current === 'category'
              ? "One or more; the address follows Settings › Posts' category address."
              : undefined
          }
        >
          <TermPicker
            id="menu-target"
            websiteId={websiteId}
            kind={current}
            multiple={current === 'category'}
            value={draft.targets}
            onChange={(targets) => setDraft({ ...draft, targets })}
            placeholder={current === 'category' ? 'Categories' : linkLabel(current)}
          />
        </FormRow>
      )}
    </>
  );
};

/** The Tabler icon the website shows beside the entry, by its name (`IconHome`); none by default. */
const MenuIconField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (icon: string) => void;
}) => {
  const t = useT();

  return (
    <FormRow id="menu-icon" label="Icon">
      {/* The picker lists the icons IconsProvider loads. */}
      <IconsProvider>
        <div className="flex items-center gap-1">
          <IconPicker
            id="menu-icon"
            value={value || undefined}
            onValueChange={(icon) => onChange(icon ?? '')}
          />
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('Remove the icon')}
              onClick={() => onChange('')}
            >
              <IconX />
            </Button>
          )}
        </div>
      </IconsProvider>
    </FormRow>
  );
};

/** The website's entries: the parents an entry can take and the siblings it moves among. */
const useEntries = (websiteId: string) =>
  useQuery(orpc.menus.list.queryOptions({ input: { websiteId } })).data ?? [];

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
  const menus = useMenuLists(websiteId).data ?? [];
  const crud = useCrud(orpc.menus.key());
  const [draft, setDraft] = useState(() => draftOf(item, kind));

  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.menus.create.mutationOptions(done));
  const update = useMutation(orpc.menus.update.mutationOptions(done));

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('website.manage')}
      saveLabel={item ? undefined : 'Create entry'}
      onSubmit={() =>
        item
          ? update.mutate({ id: item.id, ...fieldsOf(draft) })
          : create.mutate({ websiteId, ...fieldsOf(draft) })
      }
      onCancel={onCancel}
    >
      <FormRow id="menu-label" label="Label" required>
        <Input
          id="menu-label"
          required
          value={draft.label}
          onChange={(event) => setDraft({ ...draft, label: event.target.value })}
        />
      </FormRow>
      <MenuIconField value={draft.icon} onChange={(icon) => setDraft({ ...draft, icon })} />
      <FormRow label="Menu" required>
        <ChoiceSelect
          label="Menu"
          value={draft.kind}
          choices={menus.map(({ code, name }) => ({ value: code, label: name }))}
          onChange={(code) => setDraft({ ...draft, kind: code, parentId: NONE })}
        />
      </FormRow>
      <MenuLinkFields websiteId={websiteId} draft={draft} setDraft={setDraft} />
      <FormRow label="Parent">
        <ChoiceSelect
          label="Parent"
          value={draft.parentId}
          choices={parentChoices(items, draft, item)}
          onChange={(parentId) => setDraft({ ...draft, parentId })}
        />
      </FormRow>
      <FormRow id="menu-new-tab" label="Open in a new tab">
        <Switch
          id="menu-new-tab"
          checked={draft.openInNewTab}
          onCheckedChange={(openInNewTab) => setDraft({ ...draft, openInNewTab })}
        />
      </FormRow>
    </RecordForm>
  );
};

/** A new entry in core's side panel, in the menu its list passed (`kind`). */
export const MenuNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);
  const { kind } = props.defaults;

  if (!websiteId) return <NoWebsite />;

  return (
    <MenuForm
      websiteId={websiteId}
      kind={typeof kind === 'string' ? kind : ''}
      onSaved={props.onCreated}
      onCancel={props.onCancel}
    />
  );
};

export const MenuTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useEntry(contentId)} title={({ item }) => item.label} />
);

/** The menu it is an entry of. */
const EntryOf = ({ item }: { item: MenuItem }) => {
  const menu = useMenuLists(item.websiteId).data?.find(({ code }) => code === item.kind);

  return menu ? (
    <RecordLink record={{ contentType: MENU_LIST_TYPE, contentId: menu.id }}>
      {menu.name}
    </RecordLink>
  ) : null;
};

export const MenuSubtitle = ({ contentId }: TRecordSlotProps) => {
  const item = useEntry(contentId).data?.item;

  return item && <EntryOf item={item} />;
};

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
    <DetailForm>
      <MenuForm
        key={reset.key}
        websiteId={item.websiteId}
        item={item}
        kind={item.kind}
        onCancel={reset.reset}
      />
    </DetailForm>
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
