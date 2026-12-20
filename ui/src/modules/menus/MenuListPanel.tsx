import { IconCode, IconLetterCase, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Input, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import {
  DetailForm,
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { MENU_LIST_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { websitePath } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

export type MenuList = Outputs['menuLists']['list'][number];

/** The menu the API makes with each new website, by its English name. */
const STARTING_MENU = 'Main';

/** A menu's name as members read it: the starting Main menu in their language. */
const useMenuName = () => {
  const t = useT();

  return useCallback(
    (menu: { name: string }) => (menu.name === STARTING_MENU ? t(menu.name) : menu.name),
    [t],
  );
};

/** The website's menus, in order: the sidebar's, the filter's and the entry form's. */
export const useMenuLists = (websiteId: string) => {
  const nameOf = useMenuName();

  return useQuery({
    ...orpc.menuLists.list.queryOptions({ input: { websiteId } }),
    enabled: Boolean(websiteId),
    select: (menus) => menus.map((menu) => ({ ...menu, name: nameOf(menu) })),
  });
};

/** The menu the panel shows; its slots share this one query. */
const useMenuList = (id: string) => useQuery(orpc.menuLists.get.queryOptions({ input: { id } }));

/** Its name, and the code websites ask for its entries by. */
const MenuListFields = ({ menu }: { menu: MenuList | undefined }) => (
  <>
    <FormRow id="menu-list-name" label="Name" icon={IconLetterCase} required>
      <Input id="menu-list-name" name="name" required defaultValue={menu?.name ?? ''} />
    </FormRow>
    <FormRow
      id="menu-list-code"
      label="Code"
      icon={IconCode}
      hint={
        menu
          ? 'Websites ask for its entries by it: change it on the website too.'
          : 'Websites ask for its entries by it, as /menus?kind=main. Empty: it follows the name.'
      }
    >
      <Input
        id="menu-list-code"
        name="code"
        pattern="[a-z0-9_\-]+"
        defaultValue={menu?.code ?? ''}
        required={Boolean(menu)}
      />
    </FormRow>
  </>
);

/** A new menu in core's side panel; its entries are added on its page. */
export const MenuListNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);
  const crud = useCrud(orpc.menuLists.key());

  const create = useMutation(
    orpc.menuLists.create.mutationOptions(crud.saveOptions(props.onCreated)),
  );

  if (!websiteId) return <NoWebsite />;

  const save = (form: FormData) => {
    const code = textOf(form.get('code'));

    create.mutate({ websiteId, name: textOf(form.get('name')), ...(code ? { code } : {}) });
  };

  return (
    <RecordForm
      busy={savingOf(create)}
      saveLabel="Create menu"
      onSubmit={save}
      onCancel={props.onCancel}
    >
      <MenuListFields menu={undefined} />
    </RecordForm>
  );
};

const MenuListForm = ({ menu }: { menu: MenuList }) => {
  const { can } = useAccess();
  const queryClient = useQueryClient();
  const crud = useCrud(orpc.menuLists.key());
  const reset = useResetKey(menu.updatedAt);

  // Entries follow a new code: their list reads them again.
  const update = useMutation(
    orpc.menuLists.update.mutationOptions(
      crud.saveOptions(() => void queryClient.invalidateQueries({ queryKey: orpc.menus.key() })),
    ),
  );

  const save = (form: FormData) =>
    update.mutate({ id: menu.id, name: textOf(form.get('name')), code: textOf(form.get('code')) });

  return (
    <DetailForm>
      <RecordForm
        key={reset.key}
        busy={update.isPending}
        readOnly={!can('website.manage')}
        onSubmit={save}
        onCancel={reset.reset}
      >
        <MenuListFields menu={menu} />
      </RecordForm>
    </DetailForm>
  );
};

/** The Detail tab: the menu's name and code, saved with Save. */
export const MenuListDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useMenuList(contentId)}>{(menu) => <MenuListForm menu={menu} />}</Loaded>
);

export const MenuListTitle = ({ contentId }: TRecordSlotProps) => {
  const nameOf = useMenuName();

  return <PanelTitle query={useMenuList(contentId)} title={nameOf} />;
};

/** Delete, after asking: its entries go with it, for good. The list of all entries shows next. */
export const useMenuListMenu = () => {
  const { can } = useAccess();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const crud = useCrud(orpc.menuLists.key());

  const remove = useMutation(
    orpc.menuLists.remove.mutationOptions(useRemoveOptions(orpc.menuLists.key(), MENU_LIST_TYPE)),
  );

  const removeMenu = (menu: MenuList) =>
    void crud.confirmDelete(menu.name, 'Its entries are deleted with it, for good.').then(() =>
      remove.mutate(
        { id: menu.id },
        {
          onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: orpc.menus.key() });
            void navigate(websitePath(menu.websiteId, 'menus'));
          },
        },
      ),
    );

  return (menu: MenuList): RowAction[] =>
    can('website.manage')
      ? [{ label: 'Delete', icon: IconTrash, destructive: true, onClick: () => removeMenu(menu) }]
      : [];
};

export const MenuListActions = ({ contentId }: TRecordSlotProps) => {
  const menu = useMenuList(contentId).data;
  const actions = useMenuListMenu();

  return menu ? <MoreMenu ghost actions={actions(menu)} /> : null;
};
