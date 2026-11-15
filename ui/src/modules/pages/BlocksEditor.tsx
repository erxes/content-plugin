import {
  IconAlignLeft,
  IconArrowDown,
  IconArrowUp,
  IconCategory2,
  IconLetterCase,
  IconPlus,
  IconTrash,
} from '@tabler/icons-react';
import { Button, Input, Textarea } from 'erxes-ui';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow, FormRowGroup } from '~/components/FormSheet.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { BlockDraft } from '~/lib/pages.ts';
import { move } from '~/lib/tree.ts';

const BlockButtons = ({
  index,
  blocks,
  onChange,
}: {
  index: number;
  blocks: BlockDraft[];
  onChange: (blocks: BlockDraft[]) => void;
}) => {
  const t = useT();

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('Move up')}
        disabled={index === 0}
        onClick={() => onChange(move(blocks, index, -1))}
      >
        <IconArrowUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('Move down')}
        disabled={index === blocks.length - 1}
        onClick={() => onChange(move(blocks, index, 1))}
      >
        <IconArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={t('Remove block')}
        onClick={() => onChange(blocks.filter((_, at) => at !== index))}
      >
        <IconTrash />
      </Button>
    </>
  );
};

/** The page's blocks in order, each a sub-heading with its rows. The website decides how each type renders. */
export const BlocksEditor = ({
  blocks,
  onChange,
}: {
  blocks: BlockDraft[];
  onChange: (blocks: BlockDraft[]) => void;
}) => {
  const t = useT();
  const set = (index: number, change: Partial<BlockDraft>) =>
    onChange(blocks.map((block, at) => (at === index ? { ...block, ...change } : block)));

  return (
    <PageSection
      title={t('Blocks')}
      actions={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onChange([...blocks, { type: '', name: '', content: '' }])}
        >
          <IconPlus />
          {t('Add block')}
        </Button>
      }
    >
      {!blocks.length && <p className="text-xs text-muted-foreground">{t('No blocks yet')}</p>}
      {blocks.map((block, index) => {
        const id = `page-block-${index}`;

        return (
          <FormRowGroup
            key={block.id ?? `new-${index}`}
            title={block.name || block.type || t('New block')}
            actions={<BlockButtons index={index} blocks={blocks} onChange={onChange} />}
          >
            <FormRow id={`${id}-type`} label="Block type" icon={IconCategory2} hint="Such as hero">
              <Input
                id={`${id}-type`}
                value={block.type}
                onChange={(event) => set(index, { type: event.target.value })}
              />
            </FormRow>
            <FormRow id={`${id}-name`} label="Block name" icon={IconLetterCase}>
              <Input
                id={`${id}-name`}
                value={block.name}
                onChange={(event) => set(index, { name: event.target.value })}
              />
            </FormRow>
            <FormRow id={`${id}-content`} label="Block content" icon={IconAlignLeft}>
              <Textarea
                id={`${id}-content`}
                rows={4}
                className="font-mono text-xs"
                value={block.content}
                onChange={(event) => set(index, { content: event.target.value })}
              />
            </FormRow>
          </FormRowGroup>
        );
      })}
    </PageSection>
  );
};
