import type { PluginMember } from '@erxes/plugin-sdk';
import { PERMISSIONS } from '#/core.ts';
import type { TranslationInput } from './translations/fields.ts';

/** Whether the member sees and fills in custom fields, on posts, pages and categories alike. */
export const seesCustomFields = (member: PluginMember) =>
  member.role === 'owner' || member.can(PERMISSIONS.customFields);

/** What a procedure answers, with every record's and translation's custom values left out. */
export const withoutCustomValues = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutCustomValues);

  // Dates and other class instances stay as they are.
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, held]) => [
      key,
      key === 'customFieldsData' ? [] : withoutCustomValues(held),
    ]),
  );
};

/**
 * The change as the member may make it. One who doesn't see custom fields was sent none, so what
 * they send back, in any language, is ignored and the saved values stay.
 */
export const allowedFields = <
  T extends { customFieldsData?: unknown; translations?: TranslationInput[] },
>(
  member: PluginMember,
  fields: T,
) =>
  seesCustomFields(member)
    ? fields
    : {
        ...fields,
        customFieldsData: undefined,
        translations: fields.translations?.map((text) => ({
          ...text,
          customFieldsData: undefined,
        })),
      };
