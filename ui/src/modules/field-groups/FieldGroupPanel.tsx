import { IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Input,
  type TRecordDraftProps,
  type TRecordSlotProps,
  PanelSection,
  PanelFormColumns,
} from 'erxes-ui';
import { useState } from 'react';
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
import { type FieldGroup, groupDraftOf, groupFieldsOf } from '~/lib/fieldGroups.ts';
import { FIELD_GROUP_TYPE } from '~/lib/records.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';
import { FieldsEditor } from './FieldsEditor.tsx';
import { LocationRules } from './LocationRules.tsx';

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
  const crud = useCrud(orpc.fieldGroups.key());
  const [draft, setDraft] = useState(() => groupDraftOf(group));

  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.fieldGroups.create.mutationOptions(done));
  const update = useMutation(orpc.fieldGroups.update.mutationOptions(done));

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('website.manage')}
      saveLabel={group ? undefined : 'Create group'}
      onSubmit={() =>
        group
          ? update.mutate({ id: group.id, ...groupFieldsOf(draft) })
          : create.mutate({ websiteId, ...groupFieldsOf(draft) })
      }
      onCancel={onCancel}
    >
      <PanelSection nested title={t('Group')}>
        <PanelFormColumns>
          <FormRow id="group-label" label="Name" required>
            <Input
              id="group-label"
              required
              value={draft.label}
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            />
          </FormRow>
          <FormRow id="group-code" label="Code" hint="Left empty, it follows the name.">
            <Input
              id="group-code"
              text="code"
              value={draft.code}
              onChange={(event) => setDraft({ ...draft, code: event.target.value })}
            />
          </FormRow>
        </PanelFormColumns>
      </PanelSection>
      <LocationRules
        websiteId={websiteId}
        groups={draft.rules}
        onChange={(rules) => setDraft({ ...draft, rules })}
      />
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
    <DetailForm>
      <GroupForm key={reset.key} websiteId={group.websiteId} group={group} onCancel={reset.reset} />
    </DetailForm>
  );
};

/** The Detail tab: the group, its fields and where it shows, saved with Save. */
export const FieldGroupDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useGroup(contentId)}>{(group) => <GroupDetailForm group={group} />}</Loaded>
);
