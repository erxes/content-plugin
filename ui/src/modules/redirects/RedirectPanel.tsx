import { IconArrowRight, IconLink, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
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
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import { REDIRECT_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

export type Redirect = Outputs['redirects']['get'];

/** The redirect the panel shows; its slots share this one query. */
const useRedirect = (id: string) => useQuery(orpc.redirects.get.queryOptions({ input: { id } }));

/** A new redirect (`redirect` undefined) or a change to one, in core's form rows. */
const RedirectForm = ({
  websiteId,
  redirect,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  redirect?: Redirect;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.redirects.key());
  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.redirects.create.mutationOptions(done));
  const update = useMutation(orpc.redirects.update.mutationOptions(done));

  const save = (form: FormData) => {
    const fields = { fromPath: textOf(form.get('fromPath')), toUrl: textOf(form.get('toUrl')) };

    if (redirect) update.mutate({ id: redirect.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('website.manage')}
      saveLabel={redirect ? undefined : 'Create redirect'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <FormRow
        id="redirect-from"
        label="Old address"
        icon={IconLink}
        required
        hint="As after the domain, such as /2019/about. A full address works too."
      >
        <Input
          id="redirect-from"
          name="fromPath"
          text="code"
          required
          defaultValue={redirect?.fromPath}
        />
      </FormRow>
      <FormRow
        id="redirect-to"
        label="Opens"
        icon={IconArrowRight}
        required
        hint="An address on the website, such as /about, or on another one."
      >
        <Input id="redirect-to" name="toUrl" text="code" required defaultValue={redirect?.toUrl} />
      </FormRow>
    </RecordForm>
  );
};

/** A new redirect in core's side panel; Save puts it in its place. */
export const RedirectNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return <RedirectForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />;
};

export const RedirectTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useRedirect(contentId)} title={(redirect) => redirect.fromPath} />
);

/** Delete, for its row menu and its panel's header. */
export const useRedirectActions = () => {
  const { can } = useAccess();
  const crud = useCrud(orpc.redirects.key());

  const remove = useMutation(
    orpc.redirects.remove.mutationOptions(useRemoveOptions(orpc.redirects.key(), REDIRECT_TYPE)),
  );

  return (redirect: Pick<Redirect, 'id' | 'fromPath'>): RowAction[] =>
    can('website.manage')
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(redirect.fromPath, 'Its old address opens nothing again.')
                .then(() => remove.mutate({ id: redirect.id })),
          },
        ]
      : [];
};

export const RedirectActions = ({ contentId }: TRecordSlotProps) => {
  const redirect = useRedirect(contentId).data;
  const actions = useRedirectActions();

  return redirect ? <MoreMenu ghost actions={actions(redirect)} /> : null;
};

const RedirectFields = ({ redirect }: { redirect: Redirect }) => {
  const reset = useResetKey(redirect.updatedAt);

  return (
    <DetailForm>
      <RedirectForm
        key={reset.key}
        websiteId={redirect.websiteId}
        redirect={redirect}
        onCancel={reset.reset}
      />
    </DetailForm>
  );
};

/** The Detail tab: both addresses, changed in place and saved with Save. */
export const RedirectDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useRedirect(contentId)}>
    {(redirect) => <RedirectFields redirect={redirect} />}
  </Loaded>
);
