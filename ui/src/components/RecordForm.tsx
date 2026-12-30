import { PanelFormLayout } from 'erxes-ui';
import { createContext, type ReactNode, useContext, useState } from 'react';
import { useT } from '~/i18n/i18n.ts';

/** What each control the browser found invalid is missing, by the control's id. */
const FormErrors = createContext<ReadonlyMap<string, string>>(new Map());

/** The error Save found on the control `id`, for its `FormRow`. */
export const useFieldError = (id: string | undefined) => {
  const errors = useContext(FormErrors);

  return id ? errors.get(id) : undefined;
};

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const isControl = (element: EventTarget | null): element is Control =>
  element instanceof HTMLInputElement ||
  element instanceof HTMLTextAreaElement ||
  element instanceof HTMLSelectElement;

/** The browser's verdict on a control as one line of English source text. */
const problemOf = (control: Control): [string, Record<string, string>?] => {
  const { validity } = control;

  if (validity.valueMissing) return ['Fill this in.'];

  if (validity.typeMismatch && control.type === 'url') {
    return ['Enter a full address, like https://example.com'];
  }

  if (validity.typeMismatch && control.type === 'email') return ['Enter an email address.'];

  if (validity.rangeUnderflow && 'min' in control)
    return ['At least {{min}}.', { min: control.min }];

  if (validity.rangeOverflow && 'max' in control) return ['At most {{max}}.', { max: control.max }];

  if (validity.tooLong) return ['Too long.'];

  return ['Check this value.'];
};

/**
 * Checks the form's controls as the browser would, but shows each problem under its row instead
 * of the browser's bubble, and focuses the first. An error clears as its control changes.
 */
const useFormCheck = () => {
  const t = useT();
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(new Map());

  const check = (form: HTMLFormElement) => {
    const invalid = [...form.elements].filter(isControl).filter((each) => !each.checkValidity());

    setErrors(new Map(invalid.map((control) => [control.id, t(...problemOf(control))] as const)));
    invalid[0]?.focus();

    return invalid.length === 0;
  };

  const clear = (target: EventTarget | null) => {
    if (!isControl(target) || !errors.has(target.id)) return;

    setErrors((current) => new Map([...current].filter(([id]) => id !== target.id)));
  };

  return { errors, check, clear };
};

/**
 * A record's fields as core's panel form: its rows, then Cancel and Save. Nothing saves until
 * Save; a field Save finds wrong shows why under its row, and what was typed stays when the save
 * fails. Read-only, the rows show without the buttons and can't be changed.
 */
export const RecordForm = ({
  busy,
  readOnly = false,
  saveLabel,
  onSubmit,
  onCancel,
  children,
}: {
  busy?: boolean;
  readOnly?: boolean;
  /** What a new record's button says, in English; a saved record's says "Save" and takes no focus. */
  saveLabel?: string;
  onSubmit: (form: FormData) => void;
  onCancel: () => void;
  children: ReactNode;
}) => {
  const t = useT();
  const { errors, check, clear } = useFormCheck();

  return (
    <form
      noValidate
      className="flex min-h-0 flex-1 flex-col"
      onInput={(event) => clear(event.target)}
      onSubmit={(event) => {
        event.preventDefault();

        if (busy || readOnly || !check(event.currentTarget)) return;

        onSubmit(new FormData(event.currentTarget));
      }}
    >
      <FormErrors.Provider value={errors}>
        <PanelFormLayout
          onCancel={onCancel}
          saving={busy}
          saveLabel={saveLabel ? t(saveLabel) : undefined}
          focusFirst={saveLabel !== undefined}
          readOnly={readOnly}
        >
          {children}
        </PanelFormLayout>
      </FormErrors.Provider>
    </form>
  );
};
