import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Popover, Spinner, useToast } from 'erxes-ui';
import { createContext, type RefObject, use, useEffect, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import { canUnderline, createSpellChecker, type SpellChecker } from '~/lib/spellChecker.ts';
import { liveRange, type PlacedWord, replaceWord } from '~/lib/spelling.ts';
import { useWebsiteQuery } from '~/lib/website.ts';
import { orpc } from '~/orpc.ts';

/**
 * The website and language the rich text under it is written in. Without one, as in a form that
 * belongs to no language, nothing is checked but by the browser.
 */
export const WritingContext = createContext<{ websiteId: string; language: string } | null>(null);

/** The nearest words to a misspelled one, and adding it to the website's own. */
const WordMenu = ({
  websiteId,
  word,
  onPick,
  onAdded,
}: {
  websiteId: string;
  word: string;
  onPick: (suggestion: string) => void;
  onAdded: () => void;
}) => {
  const t = useT();
  const { toast } = useToast();
  const nearest = useQuery(orpc.spelling.suggest.queryOptions({ input: { word } }));

  const add = useMutation(
    orpc.spellingWords.create.mutationOptions({
      onError: useErrorToast(),
      onSuccess: () => {
        toast({ title: t('Added “{{word}}” to the dictionary', { word }) });
        onAdded();
      },
    }),
  );

  return (
    <>
      <div className="flex flex-col p-1">
        {nearest.isPending && <Spinner className="m-2" />}
        {nearest.data?.suggestions.map((suggestion) => (
          <Button
            key={suggestion}
            variant="ghost"
            className="justify-start"
            onClick={() => onPick(suggestion)}
          >
            {suggestion}
          </Button>
        ))}
        {!nearest.isPending && !nearest.data?.suggestions.length && (
          <p className="px-3 py-2 text-sm text-muted-foreground">{t('No suggestions')}</p>
        )}
      </div>
      <div className="flex flex-col border-t p-1">
        <Button
          variant="ghost"
          className="justify-start"
          disabled={add.isPending}
          onClick={() => add.mutate({ websiteId, word })}
        >
          {t('Add to dictionary')}
        </Button>
      </div>
    </>
  );
};

interface Opened {
  checker: SpellChecker;
  at: PlacedWord;
  /** Opened from the keyboard or the right button, the menu takes the focus; a click leaves it. */
  focus: boolean;
}

/** Underlines the Mongolian misspellings of the editor in `host`; a click on one opens its menu. */
const Underlines = ({
  host,
  websiteId,
}: {
  host: RefObject<HTMLElement | null>;
  websiteId: string;
}) => {
  const t = useT();
  const [opened, setOpened] = useState<Opened | null>(null);
  const { mutateAsync: check } = useMutation(orpc.spelling.check.mutationOptions());

  useEffect(() => {
    const element = host.current;

    if (!element) return undefined;

    const checker = createSpellChecker(element, (words) => {
      void check({ websiteId, words }).then(
        ({ misspelled }) => checker.learn(words, misspelled),
        // Nothing is underlined then, and the next pause in typing asks again.
        () => checker.forget(words),
      );
    });

    const close = () => setOpened(null);

    const open = (event: MouseEvent) => {
      const at = checker.wordAt(event.clientX, event.clientY);

      if (!at) return;

      const focus = event.type === 'contextmenu';

      if (focus) {
        event.preventDefault();

        const selection = document.getSelection();

        // Safari selects the word, which brings up the editor's toolbar over the menu.
        if (selection?.rangeCount) selection.collapseToEnd();
      }

      setOpened({ checker, at, focus });
    };

    element.addEventListener('click', open);
    element.addEventListener('contextmenu', open);
    element.addEventListener('input', close);

    return () => {
      element.removeEventListener('click', open);
      element.removeEventListener('contextmenu', open);
      element.removeEventListener('input', close);
      checker.destroy();
    };
  }, [host, websiteId, check]);

  return (
    <Popover open={opened !== null} onOpenChange={(open) => !open && setOpened(null)}>
      {opened && (
        <Popover.Content
          anchor={{ getBoundingClientRect: () => liveRange(opened.at).getBoundingClientRect() }}
          align="start"
          variant="flush"
          className="w-56"
          aria-label={t('Spelling of “{{word}}”', { word: opened.at.word })}
          initialFocus={opened.focus}
          finalFocus={() => opened.checker.editor()}
        >
          <WordMenu
            websiteId={websiteId}
            word={opened.at.word}
            onPick={(suggestion) => {
              replaceWord(opened.at, suggestion);
              setOpened(null);
            }}
            onAdded={() => {
              opened.checker.recheck();
              setOpened(null);
            }}
          />
        </Popover.Content>
      )}
    </Popover>
  );
};

/** The spell check of the rich text in `host`, when it is Mongolian and the website's is on. */
export const SpellCheck = ({ host }: { host: RefObject<HTMLElement | null> }) => {
  const writing = use(WritingContext);
  const website = useWebsiteQuery(writing?.websiteId ?? '');

  // Browsers check the other languages; none ships a Mongolian dictionary.
  if (!writing || !/^mn\b/u.test(writing.language) || !canUnderline()) return null;

  if (!website?.spellCheck) return null;

  return <Underlines host={host} websiteId={writing.websiteId} />;
};
