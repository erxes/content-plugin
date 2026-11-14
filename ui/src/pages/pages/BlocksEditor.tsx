import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-react';
import { Button, Input, Textarea } from 'erxes-ui';
import { useT } from '../../lib/i18n.ts';
import type { BlockDraft } from '../../lib/pages.ts';
import { move } from '../../lib/tree.ts';

/** The page's blocks in order. The website decides how each type renders. */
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
    <div className="flex flex-col gap-3">
      {blocks.map((block, index) => (
        <div key={block.id ?? `new-${index}`} className="flex flex-col gap-2 rounded-md border p-3">
          <div className="flex items-center gap-2">
            <Input
              aria-label={t('Block type')}
              placeholder={t('Type, such as hero')}
              className="w-48"
              value={block.type}
              onChange={(event) => set(index, { type: event.target.value })}
            />
            <Input
              aria-label={t('Block name')}
              placeholder={t('Name')}
              value={block.name}
              onChange={(event) => set(index, { name: event.target.value })}
            />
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
          </div>
          <Textarea
            aria-label={t('Block content')}
            rows={4}
            className="font-mono text-sm"
            value={block.content}
            onChange={(event) => set(index, { content: event.target.value })}
          />
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => onChange([...blocks, { type: '', name: '', content: '' }])}
      >
        <IconPlus />
        {t('Add block')}
      </Button>
    </div>
  );
};
