import { Select } from 'erxes-ui';
import { useT } from '../lib/i18n.ts';

export interface Choice<T extends string> {
  value: T;
  label: string;
}

/** A select over a fixed set of values; the change arrives already narrowed. */
export const ChoiceSelect = <T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string;
  value: T;
  choices: Choice<T>[];
  onChange: (value: T) => void;
}) => {
  const t = useT();

  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const found = choices.find((choice) => choice.value === next);

        if (found) onChange(found.value);
      }}
    >
      <Select.Trigger variant="bordered" aria-label={t(label)}>
        <Select.Value />
      </Select.Trigger>
      <Select.Content>
        {choices.map((choice) => (
          <Select.Item key={choice.value} value={choice.value}>
            {t(choice.label)}
          </Select.Item>
        ))}
      </Select.Content>
    </Select>
  );
};
