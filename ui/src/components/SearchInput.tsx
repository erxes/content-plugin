import { IconSearch } from '@tabler/icons-react';
import { Input, cn } from 'erxes-ui';
import { useEffect, useState } from 'react';

/** Debounced search box; reports the trimmed value after typing pauses. */
export const SearchInput = ({
  value,
  onChange,
  placeholder = 'Search',
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) => {
  const [draft, setDraft] = useState(value);
  const [shown, setShown] = useState(value);

  // A new value from outside, such as a cleared filter, replaces what was typed.
  if (shown !== value) {
    setShown(value);
    setDraft(value);
  }

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (draft.trim() !== value) onChange(draft.trim());
    }, 300);

    return () => window.clearTimeout(handle);
  }, [draft, value, onChange]);

  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <IconSearch
        className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        type="search"
        value={draft}
        aria-label={placeholder}
        placeholder={placeholder}
        className="pl-8"
        onChange={(event) => setDraft(event.target.value)}
      />
    </div>
  );
};
