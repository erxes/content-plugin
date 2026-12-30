import { cn, Editor } from 'erxes-ui';
import { useRef } from 'react';
import { FormField, type FieldProps } from './FormFields.tsx';
import { SpellCheck } from './SpellCheck.tsx';
import { useEditorLibrary } from './useEditorLibrary.tsx';
import { useT } from '~/i18n/i18n.ts';

/**
 * Rich text kept as HTML, in core's block editor: "/" offers headings, lists,
 * tables, images, files and, while the website has it on, its media library. Images upload to core
 * as they are added.
 * Mongolian is spell checked where a form says what it is written in (`WritingContext`).
 */
export const RichText = ({
  value,
  onChange,
  label,
  className,
  grow = false,
}: {
  value: string;
  onChange: (html: string) => void;
  /** Already translated: what screen readers call the editor. */
  label: string;
  className?: string;
  /** Fills the height its parent gives it. */
  grow?: boolean;
}) => {
  const host = useRef<HTMLDivElement>(null);
  const library = useEditorLibrary();

  return (
    // BlockNote's sheet reverts the size of every unsized icon in the editor, and its rule is
    // unlayered, so it beats erxes-ui's `size-4` on the slash menu's icons (24px, not 16px, in
    // core too). An important utility wins over it from inside the layer. The menu's rows, `h-7`
    // in a capped list, were held at that height only by those icons.
    <div
      ref={host}
      className={cn(
        '[&_.erxes-suggestion-menu_button]:shrink-0 [&_.erxes-suggestion-menu_svg]:size-4!',
        grow && 'flex flex-1 flex-col',
      )}
    >
      <Editor
        initialContent={value}
        onChange={onChange}
        isHTML
        label={label}
        className={className}
        {...library.props}
      />
      {library.picker}
      <SpellCheck host={host} />
    </div>
  );
};

/**
 * A body in the rich text editor, as tall as its content and at least 24rem. A `tall` one, an
 * editor's body, is at least 40rem on a wide screen and fills its card down to the bottom of the
 * settings column beside it.
 */
export const RichTextField = ({ tall = false, ...props }: FieldProps & { tall?: boolean }) => {
  const t = useT();

  return (
    <FormField
      {...props}
      grow={tall}
      render={(field) => (
        <RichText
          value={typeof field.value === 'string' ? field.value : ''}
          onChange={field.onChange}
          label={t(props.label)}
          grow={tall}
          className={cn('h-auto min-h-96', tall && 'lg:min-h-160 lg:flex-1')}
        />
      )}
    />
  );
};
