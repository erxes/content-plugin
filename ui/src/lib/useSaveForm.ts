import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { type DefaultValues, type FieldValues, type Resolver, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { useErrorToast } from '~/lib/errors.ts';
import { useT } from '~/i18n/i18n.ts';

/** Puts each error's English message in the member's language; errors nest as the values do. */
const translateErrors = (errors: unknown, t: (key: string) => string): void => {
  if (!errors || typeof errors !== 'object') return;

  if ('message' in errors && typeof errors.message === 'string') {
    errors.message = t(errors.message);

    return;
  }

  for (const error of Object.values(errors)) translateErrors(error, t);
};

/** Checks the form with its zod schema, showing each message under its field. */
const translated =
  <V extends FieldValues, O>(resolver: Resolver<V, unknown, O>, t: (key: string) => string) =>
  async (...args: Parameters<Resolver<V, unknown, O>>) => {
    const result = await resolver(...args);

    translateErrors(result.errors, t);

    return result;
  };

/**
 * A settings page's or a record page's one form: the zod schema checks it, `save` sends it, a toast
 * says it saved and a failure shows as a toast too. Only Save sends anything.
 */
export const useSaveForm = <I extends FieldValues, O, R = unknown>({
  schema,
  defaults,
  changes,
  save,
}: {
  schema: z.ZodType<O, I>;
  /** The saved values: where the form starts, and where Discard returns. */
  defaults: DefaultValues<I>;
  /** Unsaved changes to start from instead, kept from an earlier visit. */
  changes?: I;
  save: (values: O) => Promise<R>;
}) => {
  const t = useT();
  const { toast } = useToast();

  const form = useForm<I, unknown, O>({
    resolver: translated(zodResolver(schema), t),
    defaultValues: defaults,
    values: changes,
    resetOptions: { keepDefaultValues: true },
  });

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      form.reset(form.getValues());
      toast({ title: t('Saved') });
    },
    onError: useErrorToast(),
  });

  return {
    form,
    saving: mutation.isPending,
    onSubmit: (values: O) => mutation.mutate(values),
    /** Saves like `onSubmit` and gives what `save` returned; rejects when it fails. */
    submit: (values: O) => mutation.mutateAsync(values),
  };
};
