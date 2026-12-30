import { IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Input,
  Switch,
  Textarea,
  type TRecordDraftProps,
  type TRecordSlotProps,
  PanelFormColumns,
} from 'erxes-ui';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import {
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  DetailForm,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
import { POST_KIND_TYPE } from '~/lib/records.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { StatusBadge } from '~/components/StatusBadge.tsx';

export type PostType = Outputs['postTypes']['list'][number];

/** Names, code, description and whether the type is in use. */
const PostTypeFields = ({ type }: { type: PostType | undefined }) => (
  <>
    <PanelFormColumns>
      <FormRow id="type-label" label="Name" required hint="One of them, such as Event.">
        <Input id="type-label" name="label" required defaultValue={type?.label} />
      </FormRow>
      <FormRow id="type-plural" label="Plural name" required hint="Such as Events.">
        <Input id="type-plural" name="pluralLabel" required defaultValue={type?.pluralLabel} />
      </FormRow>
    </PanelFormColumns>
    <FormRow id="type-code" label="Code" required hint="Letters, digits and _ only, such as event.">
      <Input id="type-code" name="code" required defaultValue={type?.code} />
    </FormRow>
    <FormRow id="type-description" label="Description">
      <Textarea
        id="type-description"
        name="description"
        rows={2}
        defaultValue={type?.description}
      />
    </FormRow>
    <FormRow id="type-active" label="Active">
      <Switch id="type-active" name="isActive" defaultChecked={type?.isActive ?? true} />
    </FormRow>
  </>
);

/** The post type the panel shows; its slots share this one query. */
const usePostType = (id: string) => useQuery(orpc.postTypes.get.queryOptions({ input: { id } }));

/** A new post type (`type` undefined) or a change to one. Websites ask for posts by its code. */
const PostTypeForm = ({
  websiteId,
  type,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  type?: PostType;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.postTypes.key());

  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.postTypes.create.mutationOptions(done));
  const update = useMutation(orpc.postTypes.update.mutationOptions(done));

  const save = (form: FormData) => {
    const fields = {
      code: textOf(form.get('code')),
      label: textOf(form.get('label')),
      pluralLabel: textOf(form.get('pluralLabel')),
      description: textOf(form.get('description')),
      isActive: form.has('isActive'),
    };

    if (type) update.mutate({ id: type.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('website.manage')}
      saveLabel={type ? undefined : 'Create post type'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <PostTypeFields type={type} />
    </RecordForm>
  );
};

/** A new post type in core's side panel; Save puts the type in its place. */
export const PostTypeNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return <PostTypeForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />;
};

export const PostTypeTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={usePostType(contentId)} title={(type) => type.pluralLabel} />
);

export const PostTypeSubtitle = ({ contentId }: TRecordSlotProps) => {
  const type = usePostType(contentId).data;

  return type && <StatusBadge status={type.isActive ? 'active' : 'inactive'} />;
};

/** Delete, for its row menu and its panel's header. */
export const usePostTypeActions = () => {
  const { can } = useAccess();
  const crud = useCrud(orpc.postTypes.key());

  const remove = useMutation(
    orpc.postTypes.remove.mutationOptions(useRemoveOptions(orpc.postTypes.key(), POST_KIND_TYPE)),
  );

  return (type: Pick<PostType, 'id' | 'label'>): RowAction[] =>
    can('website.manage')
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud.confirmDelete(type.label).then(() => remove.mutate({ id: type.id })),
          },
        ]
      : [];
};

export const PostTypeActions = ({ contentId }: TRecordSlotProps) => {
  const type = usePostType(contentId).data;
  const actions = usePostTypeActions();

  return type ? <MoreMenu ghost actions={actions(type)} /> : null;
};

const PostTypeDetailForm = ({ type }: { type: PostType }) => {
  const reset = useResetKey(type.updatedAt);

  return (
    <DetailForm>
      <PostTypeForm key={reset.key} websiteId={type.websiteId} type={type} onCancel={reset.reset} />
    </DetailForm>
  );
};

/** The Detail tab: the type's fields, changed in place and saved with Save. */
export const PostTypeDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={usePostType(contentId)}>{(type) => <PostTypeDetailForm type={type} />}</Loaded>
);
