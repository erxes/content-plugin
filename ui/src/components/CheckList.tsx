import { Checkbox, Label } from 'erxes-ui';
import { toggle } from '../lib/posts.ts';

/** Pick several from a short list, such as a post's categories. */
export const CheckList = ({
  id,
  items,
  value,
  onChange,
  disabled,
}: {
  id: string;
  items: { id: string; name: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) => (
  <ul className="flex max-h-48 flex-col gap-1.5 overflow-auto rounded-md border p-2">
    {items.map((item) => (
      <li key={item.id} className="flex items-center gap-2">
        <Checkbox
          id={`${id}-${item.id}`}
          checked={value.includes(item.id)}
          disabled={disabled}
          onCheckedChange={() => onChange(toggle(value, item.id))}
        />
        <Label htmlFor={`${id}-${item.id}`} className="font-normal">
          {item.name}
        </Label>
      </li>
    ))}
  </ul>
);
