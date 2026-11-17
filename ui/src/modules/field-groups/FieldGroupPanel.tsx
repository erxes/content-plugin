import { IconCode, IconLetterCase, IconListCheck, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { FormRow, FormSection } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import { MultiPick } from '~/components/MultiPick.tsx';
import { draftWebsiteId, Loaded, NoWebsite, PanelTitle, useResetKey } from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { type FieldGroup, groupDraftOf, groupFieldsOf } from '~/lib/fieldGroups.ts';
import { useTerms } from '~/lib/terms.ts';
import { FIELD_GROUP_TYPE } from '~/lib/records.ts';
import { useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { FieldsEditor } from './FieldsEditor.tsx';

/** The group the panel shows; its slots share this one query. */
const useGroup = (id: string) => useQuery(orpc.fieldGroups.get.queryOptions({ input: { id } }));

/** A new group of custom fields (`group` undefined) or a change to one, and where it shows. */
const GroupForm = ({
  websiteId,
  group,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  group?: FieldGroup;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const t = useT();
  const { can } = useAccess();
  const { types } = useTerms(websiteId);
  const crud = useCrud(orpc.fieldGroups.key());
  const [draft, setDraft] = useState(() => groupDraftOf(group));

  const done = {
    onError: crud.onError,
    onSuccess: async (saved: { id: string }) => {
      await crud.onSuccess();
      onSaved?.(saved.id);
    },
  };

  const create = useMutation(orpc.fieldGroups.create.mutationOptions(done));
  const update = useMutation(orpc.fieldGroups.update.mutationOptions(done));

  const places = [
    { value: 'post', label: t('Posts') },
    { value: 'page', label: t('Pages') },
    { value: 'category', label: t('Categories') },
    ...types.map((type) => ({ value: type.id, label: type.pluralLabel })),
  ];

  return (
    <RecordForm
      busy={create.isPending || update.isPending}
      readOnly={!can('website.manage')}
      saveLabel={group ? undefined : 'Create group'}
      onSubmit={() =>
        group
          ? update.mutate({ id: group.id, ...groupFieldsOf(draft) })
          : create.mutate({ websiteId, ...groupFieldsOf(draft) })
      }
      onCancel={onCancel}
    >
      <FormSection title={t('Group')}>
        <FormRow id="group-label" label="Name" icon={IconLetterCase} required>
          <Input
            id="group-label"
            required
            value={draft.label}
            onChange={(event) => setDraft({ ...draft, label: event.target.value })}
          />
        </FormRow>
        <FormRow
          id="group-code"
          label="Code"
          icon={IconCode}
          hint="Left empty, it follows the name."
        >
          <Input
            id="group-code"
            text="code"
            value={draft.code}
            onChange={(event) => setDraft({ ...draft, code: event.target.value })}
          />
        </FormRow>
        <FormRow id="group-places" label="Shows on" icon={IconListCheck}>
          <MultiPick
            id="group-places"
            items={places}
            value={draft.postTypeIds}
            onChange={(postTypeIds) => setDraft({ ...draft, postTypeIds })}
            placeholder="Posts, pages or categories"
          />
        </FormRow>
      </FormSection>
      <FieldsEditor fields={draft.fields} onChange={(fields) => setDraft({ ...draft, fields })} />
    </RecordForm>
  );
};

/** A new group in core's side panel; Save puts the group in its place. */
export const FieldGroupNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return <GroupForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />;
};

export const FieldGroupTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useGroup(contentId)} title={(group) => group.label} />
);

/** Delete, for its row menu and its panel's header. */
export const useFieldGroupActions = () => {
  const { can } = useAccess();
  const crud = useCrud(orpc.fieldGroups.key());

  const remove = useMutation(
    orpc.fieldGroups.remove.mutationOptions(
      useRemoveOptions(orpc.fieldGroups.key(), FIELD_GROUP_TYPE),
    ),
  );

  return (group: Pick<FieldGroup, 'id' | 'label'>): RowAction[] =>
    can('website.manage')
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(group.label, 'Values saved in these fields go too.')
                .then(() => remove.mutate({ id: group.id })),
          },
        ]
      : [];
};

export const FieldGroupActions = ({ contentId }: TRecordSlotProps) => {
  const group = useGroup(contentId).data;
  const actions = useFieldGroupActions();

  return group ? <MoreMenu ghost actions={actions(group)} /> : null;
};

const GroupDetailForm = ({ group }: { group: FieldGroup }) => {
  const reset = useResetKey(group.updatedAt);

  return (
    <div className="p-3">
      <GroupForm key={reset.key} websiteId={group.websiteId} group={group} onCancel={reset.reset} />
    </div>
  );
};

/** The Detail tab: the group, its fields and where it shows, saved with Save. */
export const FieldGroupDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useGroup(contentId)}>{(group) => <GroupDetailForm group={group} />}</Loaded>
);
