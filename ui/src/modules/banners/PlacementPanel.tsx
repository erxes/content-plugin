import {
  IconArrowsHorizontal,
  IconArrowsShuffle,
  IconArrowsVertical,
  IconCode,
  IconLetterCase,
  IconListNumbers,
  IconTrash,
} from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Input, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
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
import { PLACEMENT_TYPE } from '~/lib/records.ts';
import type { Outputs } from '~/lib/types.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

export type Placement = Outputs['bannerPlacements']['get'];

type Rotation = Placement['rotation'];

const ROTATIONS: { value: Rotation; label: string }[] = [
  { value: 'random', label: 'One banner, picked by weight' },
  { value: 'all', label: 'Every banner, for the website to rotate' },
];

const usePlacement = (id: string) =>
  useQuery(orpc.bannerPlacements.get.queryOptions({ input: { id } }));

/** A whole number from the form, or null when the field is empty. */
const numberOf = (value: FormDataEntryValue | null) => {
  const text = textOf(value).trim();

  return text ? Number(text) : null;
};

const NumberRow = ({
  id,
  label,
  icon,
  hint,
  initial,
}: {
  id: 'width' | 'height' | 'afterParagraph';
  label: string;
  icon: typeof IconCode;
  hint?: string;
  initial: number | null | undefined;
}) => (
  <FormRow id={`placement-${id}`} label={label} icon={icon} hint={hint}>
    <Input
      id={`placement-${id}`}
      name={id}
      type="number"
      min={id === 'afterParagraph' ? 0 : 1}
      inputMode="numeric"
      defaultValue={initial ?? ''}
    />
  </FormRow>
);

/** A new placement (`placement` undefined) or a change to one, in core's form rows. */
const PlacementForm = ({
  websiteId,
  placement,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  placement?: Placement;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.bannerPlacements.key());
  const [rotation, setRotation] = useState<Rotation>(placement?.rotation ?? 'random');
  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.bannerPlacements.create.mutationOptions(done));
  const update = useMutation(orpc.bannerPlacements.update.mutationOptions(done));

  const save = (form: FormData) => {
    const fields = {
      name: textOf(form.get('name')),
      code: textOf(form.get('code')).trim(),
      width: numberOf(form.get('width')),
      height: numberOf(form.get('height')),
      afterParagraph: numberOf(form.get('afterParagraph')),
      rotation,
    };

    if (placement) update.mutate({ id: placement.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('banner.manage')}
      saveLabel={placement ? undefined : 'Create placement'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <FormRow id="placement-name" label="Name" icon={IconLetterCase} required>
        <Input id="placement-name" name="name" required defaultValue={placement?.name} />
      </FormRow>
      <FormRow
        id="placement-code"
        label="Code"
        icon={IconCode}
        required
        hint="The website asks for the placement's banners by it, such as home-top."
      >
        <Input id="placement-code" name="code" required defaultValue={placement?.code} />
      </FormRow>
      <NumberRow
        id="width"
        label="Width (px)"
        icon={IconArrowsHorizontal}
        initial={placement?.width}
      />
      <NumberRow
        id="height"
        label="Height (px)"
        icon={IconArrowsVertical}
        initial={placement?.height}
      />
      <FormRow label="Shows" icon={IconArrowsShuffle}>
        <ChoiceSelect label="Shows" value={rotation} choices={ROTATIONS} onChange={setRotation} />
      </FormRow>
      <NumberRow
        id="afterParagraph"
        label="After paragraph"
        icon={IconListNumbers}
        hint="For a placement inside a post: the website puts it after this paragraph."
        initial={placement?.afterParagraph}
      />
    </RecordForm>
  );
};

export const PlacementNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return (
    <PlacementForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />
  );
};

export const PlacementTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={usePlacement(contentId)} title={(placement) => placement.name} />
);

/** Delete, for its row menu and its panel's header. */
export const usePlacementActions = () => {
  const { can } = useAccess();
  const crud = useCrud(orpc.bannerPlacements.key());

  const remove = useMutation(
    orpc.bannerPlacements.remove.mutationOptions(
      useRemoveOptions(orpc.bannerPlacements.key(), PLACEMENT_TYPE),
    ),
  );

  return (placement: Pick<Placement, 'id' | 'name'>): RowAction[] =>
    can('banner.manage')
      ? [
          {
            label: 'Delete',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmDelete(placement.name, 'Its banners stay in their other placements.')
                .then(() => remove.mutate({ id: placement.id })),
          },
        ]
      : [];
};

export const PlacementActions = ({ contentId }: TRecordSlotProps) => {
  const placement = usePlacement(contentId).data;
  const actions = usePlacementActions();

  return placement ? <MoreMenu ghost actions={actions(placement)} /> : null;
};

const PlacementFields = ({ placement }: { placement: Placement }) => {
  const reset = useResetKey(placement.updatedAt);

  return (
    <DetailForm>
      <PlacementForm
        key={reset.key}
        websiteId={placement.websiteId}
        placement={placement}
        onCancel={reset.reset}
      />
    </DetailForm>
  );
};

export const PlacementDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={usePlacement(contentId)}>
    {(placement) => <PlacementFields placement={placement} />}
  </Loaded>
);
