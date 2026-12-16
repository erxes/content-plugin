import { IconLetterCase, IconLink, IconPalette, IconTrash } from '@tabler/icons-react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ColorPicker, Input, type TRecordDraftProps, type TRecordSlotProps } from 'erxes-ui';
import { useState } from 'react';
import { FormRow } from '~/components/FormRow.tsx';
import { MoreMenu, type RowAction } from '~/components/list/RowMenu.tsx';
import { ParentRow, parentOf } from '~/components/ParentRow.tsx';
import {
  draftWebsiteId,
  Loaded,
  NoWebsite,
  PanelTitle,
  DetailForm,
  useResetKey,
} from '~/components/Panel.tsx';
import { RecordForm } from '~/components/RecordForm.tsx';
import { Translations } from '~/components/Translations.tsx';
import { useAccess } from '~/lib/access.tsx';
import { textOf } from '~/lib/format.ts';
import type { Outputs } from '~/lib/types.ts';
import { TAG_TYPE } from '~/lib/records.ts';
import { savingOf, useCrud, useRemoveOptions } from '~/lib/useCrud.ts';
import { orpc } from '~/orpc.ts';

export type Tag = Outputs['tags']['get']['tag'];

/** The website's tags, for the tree and the parent pick: the first 1000 by name, as the list. */
export const useWebsiteTags = (websiteId: string) =>
  useQuery(orpc.tags.list.queryOptions({ input: { websiteId, perPage: 1000 } })).data?.tags ?? [];

/** The tag the panel shows; its slots share this one query. */
const useTag = (id: string) => useQuery(orpc.tags.get.queryOptions({ input: { id } }));

/** Core's colour picker, sent with the form as `colorCode`. */
const TagColor = ({ initial }: { initial: string }) => {
  const [color, setColor] = useState(initial);

  return (
    <>
      <input type="hidden" name="colorCode" value={color} />
      <ColorPicker id="tag-color" className="w-14" value={color} onValueChange={setColor} />
    </>
  );
};

/** A new tag (`tag` undefined) or a change to one, in core's form rows. */
const TagForm = ({
  websiteId,
  tag,
  onSaved,
  onCancel,
}: {
  websiteId: string;
  tag?: Tag;
  onSaved?: (id: string) => void;
  onCancel: () => void;
}) => {
  const { can } = useAccess();
  const crud = useCrud(orpc.tags.key());
  const tags = useWebsiteTags(websiteId);

  const done = crud.saveOptions(onSaved);

  const create = useMutation(orpc.tags.create.mutationOptions(done));
  const update = useMutation(orpc.tags.update.mutationOptions(done));

  const save = (form: FormData) => {
    const slug = textOf(form.get('slug')).trim();

    const fields = {
      name: textOf(form.get('name')),
      colorCode: textOf(form.get('colorCode')),
      parentId: parentOf(form),
      ...(slug ? { slug } : {}),
    };

    if (tag) update.mutate({ id: tag.id, ...fields });
    else create.mutate({ websiteId, ...fields });
  };

  return (
    <RecordForm
      busy={savingOf(create, update)}
      readOnly={!can('website.manage')}
      saveLabel={tag ? undefined : 'Create tag'}
      onSubmit={save}
      onCancel={onCancel}
    >
      <FormRow id="tag-name" label="Name" icon={IconLetterCase} required>
        <Input id="tag-name" name="name" required defaultValue={tag?.name} />
      </FormRow>
      <FormRow id="tag-slug" label="Slug" icon={IconLink} hint="Left empty, it follows the name.">
        <Input id="tag-slug" name="slug" defaultValue={tag?.slug} />
      </FormRow>
      <ParentRow items={tags} selfId={tag?.id} initial={tag?.parentId ?? null} />
      <FormRow id="tag-color" label="Colour" icon={IconPalette}>
        <TagColor initial={tag?.colorCode || '#2563eb'} />
      </FormRow>
    </RecordForm>
  );
};

/** A new tag in core's side panel; Save puts the tag in its place. */
export const TagNew = (props: TRecordDraftProps) => {
  const websiteId = draftWebsiteId(props);

  if (!websiteId) return <NoWebsite />;

  return <TagForm websiteId={websiteId} onSaved={props.onCreated} onCancel={props.onCancel} />;
};

export const TagTitle = ({ contentId }: TRecordSlotProps) => (
  <PanelTitle query={useTag(contentId)} title={({ tag }) => tag.name} />
);

/** Delete, for its row menu and its panel's header. */
export const useTagActions = () => {
  const { can } = useAccess();
  const crud = useCrud(orpc.tags.key());

  const remove = useMutation(
    orpc.tags.remove.mutationOptions(useRemoveOptions(orpc.tags.key(), TAG_TYPE)),
  );

  return (tag: Pick<Tag, 'id' | 'name'>): RowAction[] =>
    can('website.manage')
      ? [
          // Its posts lose it for good, so this asks first.
          {
            label: 'Move to trash',
            icon: IconTrash,
            destructive: true,
            onClick: () =>
              void crud
                .confirmTrash(
                  tag.name,
                  'Posts lose this tag, and restoring it does not give it back.',
                )
                .then(() => remove.mutate({ id: tag.id })),
          },
        ]
      : [];
};

export const TagActions = ({ contentId }: TRecordSlotProps) => {
  const tag = useTag(contentId).data?.tag;
  const actions = useTagActions();

  return tag ? <MoreMenu ghost actions={actions(tag)} /> : null;
};

const TagFields = ({ tag }: { tag: Tag }) => {
  const reset = useResetKey(tag.updatedAt);

  return (
    <DetailForm>
      <TagForm key={reset.key} websiteId={tag.websiteId} tag={tag} onCancel={reset.reset} />
    </DetailForm>
  );
};

/** The Detail tab: the tag's fields, changed in place and saved with Save. */
export const TagDetail = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useTag(contentId)}>{({ tag }) => <TagFields tag={tag} />}</Loaded>
);

/** The Translations tab: the tag's name in the website's other languages. */
export const TagTranslations = ({ contentId }: TRecordSlotProps) => (
  <Loaded query={useTag(contentId)}>
    {({ tag }) => <Translations objectType="tag" objectId={tag.id} websiteId={tag.websiteId} />}
  </Loaded>
);
