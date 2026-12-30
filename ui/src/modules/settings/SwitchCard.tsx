import { Label, Switch } from 'erxes-ui';
import { useId } from 'react';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';

/** A feature's card with its on/off switch, which saves at once. Its texts are English source. */
export const SwitchCard = ({
  title,
  description,
  label,
  hint,
  checked,
  saving,
  onChange,
}: {
  title: string;
  description: string;
  label: string;
  /** What off does. */
  hint: string;
  checked: boolean;
  saving: boolean;
  onChange: (on: boolean) => void;
}) => {
  const t = useT();
  const id = useId();

  return (
    <FormCard title={title} description={description}>
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor={id}>{t(label)}</Label>
          <span className="text-xs text-muted-foreground">{t(hint)}</span>
        </div>
        <Switch id={id} checked={checked} disabled={saving} onCheckedChange={onChange} />
      </div>
    </FormCard>
  );
};
