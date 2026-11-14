import { ToggleGroup } from 'erxes-ui';
import { useT } from '../lib/i18n.ts';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export const FilterTabs = ({
  options,
  value,
  onChange,
  label,
}: {
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) => {
  const t = useT();

  return (
    <ToggleGroup
      variant="outline"
      size="sm"
      aria-label={label}
      value={[value]}
      onValueChange={(next) => {
        const [chosen] = next;

        if (chosen) onChange(chosen);
      }}
      className="flex-wrap justify-start"
    >
      {options.map((option) => (
        <ToggleGroup.Item key={option.value} value={option.value}>
          {t(option.label)}
          {option.count !== undefined && (
            <span className="tabular-nums text-muted-foreground">{option.count}</span>
          )}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup>
  );
};
