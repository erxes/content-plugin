import { Checkbox } from 'erxes-ui';
import type { PickItem } from './MultiPick.tsx';

/**
 * A few values picked from a short list, each a checkbox beside its label, all in view, spaced
 * as erxes-ui's radio group. The text takes the size of where it sits: a side panel's rows or a
 * page's fields.
 */
export const CheckList = ({
  id,
  label,
  items,
  value,
  onChange,
}: {
  id?: string;
  /** Already translated: what the list is named, as its row or field label says. */
  label: string;
  items: PickItem[];
  value: string[];
  onChange: (value: string[]) => void;
}) => (
  <fieldset id={id} aria-label={label} className="flex flex-col gap-3">
    {items.map((item) => (
      <label key={item.value} className="flex items-center gap-2">
        <Checkbox
          checked={value.includes(item.value)}
          onCheckedChange={(checked) =>
            onChange(
              checked ? [...value, item.value] : value.filter((picked) => picked !== item.value),
            )
          }
        />
        {item.label}
      </label>
    ))}
  </fieldset>
);
