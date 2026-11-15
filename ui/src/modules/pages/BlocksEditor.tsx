import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { TextareaField, TextField } from '~/components/FormFields.tsx';
import { FormCard, FormGrid } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { PageValues } from '~/lib/pages.ts';

/** One block: its name as a heading with its buttons, then its fields. */
const BlockFields = ({
  index,
  count,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
}) => {
  const t = useT();
  const block = useWatch<PageValues, `blocks.${number}`>({ name: `blocks.${index}` });

  return (
    <div className="space-y-4 rounded-md border p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-sm font-medium">
          {block.name || block.type || t('New block')}
        </span>
        <div className="flex shrink-0 items-center">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('Move up')}
            disabled={index === 0}
            onClick={() => onMove(index - 1)}
          >
            <IconArrowUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('Move down')}
            disabled={index === count - 1}
            onClick={() => onMove(index + 1)}
          >
            <IconArrowDown />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('Remove block')}
            onClick={onRemove}
          >
            <IconTrash />
          </Button>
        </div>
      </div>
      <FormGrid>
        <TextField name={`blocks.${index}.type`} label="Block type" hint="Such as hero" />
        <TextField name={`blocks.${index}.name`} label="Block name" />
      </FormGrid>
      <TextareaField
        name={`blocks.${index}.content`}
        label="Block content"
        rows={4}
        className="font-mono text-xs"
      />
    </div>
  );
};

/** The page's blocks in order, each a box of fields. The website decides how each type renders. */
export const BlocksEditor = () => {
  const t = useT();
  const { control } = useFormContext<PageValues>();
  const blocks = useFieldArray({ control, name: 'blocks' });

  return (
    <FormCard
      title="Blocks"
      description="Sections the website shows in this order; it decides how each type looks."
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => blocks.append({ type: '', name: '', content: '' })}
        >
          <IconPlus />
          {t('Add block')}
        </Button>
      }
    >
      {!blocks.fields.length && (
        <p className="text-sm text-muted-foreground">{t('No blocks yet')}</p>
      )}
      {blocks.fields.map((field, index) => (
        <BlockFields
          key={field.id}
          index={index}
          count={blocks.fields.length}
          onMove={(to) => blocks.move(index, to)}
          onRemove={() => blocks.remove(index)}
        />
      ))}
    </FormCard>
  );
};
