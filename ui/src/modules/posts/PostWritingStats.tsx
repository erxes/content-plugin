import { useWatch } from 'react-hook-form';
import { useT } from '~/i18n/i18n.ts';
import { type PostDraft, writingStats } from '~/lib/posts.ts';

/** The body's length as it is being written: its words and the minutes they take to read. */
export const PostWritingStats = () => {
  const t = useT();
  const content = useWatch<PostDraft, 'content'>({ name: 'content' });
  const { words, minutes } = writingStats(content);

  if (!words) return null;

  return (
    <p className="text-xs text-muted-foreground">
      {t('Words: {{words}} · {{minutes}} min read', { words, minutes })}
    </p>
  );
};
