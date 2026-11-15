import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useToast } from 'erxes-ui';
import { type DefaultValues, type FieldValues, type Resolver, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { useErrorToast } from '~/lib/errors.ts';
import { useT } from '~/i18n/i18n.ts';

/** Puts each error's English message in the member's language; errors nest as the values do. */
const translateErrors = (errors: object, t: (key: string) => string) => {
  const values: unknown[] = Object.values(errors);

  for (const error of values) {
    if (!error || typeof error !== 'object') continue;

    if ('message' in error && typeof error.message === 'string') error.message = t(error.message);
    else translateErrors(error, t);
  }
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
export const useSaveForm = <I extends FieldValues, O>({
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
  save: (values: O) => Promise<unknown>;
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
  };
};
