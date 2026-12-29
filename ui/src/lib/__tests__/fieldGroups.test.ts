import { describe, expect, it } from 'vite-plus/test';
import { newRule } from '~/lib/fieldGroupRules.ts';
import { codeOf, groupDraftOf, groupFieldsOf } from '~/lib/fieldGroups.ts';

describe('field groups', () => {
  it('makes codes from labels', () => {
    expect(codeOf(' Release date! ')).toBe('release_date');
  });

  it('fills codes, keeps options only for list types, and drops unnamed fields', () => {
    const fields = groupFieldsOf({
      ...groupDraftOf(),
      label: 'Event info',
      fields: [
        {
          label: 'Venue',
          code: '',
          type: 'text',
          isRequired: true,
          options: 'ignored',
          fields: [],
        },
        {
          label: 'Kind',
          code: 'kind',
          type: 'select',
          isRequired: false,
          options: 'Talk\nWorkshop\nTalk',
          fields: [],
        },
        { label: ' ', code: '', type: 'text', isRequired: false, options: '', fields: [] },
      ],
    });

    expect(fields.code).toBe('event_info');
    expect(fields.rules).toEqual([[{ param: 'postType', operator: 'is', value: 'post' }]]);
    expect(fields.fields).toEqual([
      { label: 'Venue', code: 'venue', type: 'text', isRequired: true, options: [], fields: [] },
      {
        label: 'Kind',
        code: 'kind',
        type: 'select',
        isRequired: false,
        options: ['Talk', 'Workshop'],
        fields: [],
      },
    ]);
  });

  it('leaves out rules still without a value, and the groups they empty', () => {
    const { rules } = groupDraftOf();
    const [first] = rules;

    if (!first) throw new Error('a new group starts with a rule group');

    const fields = groupFieldsOf({
      ...groupDraftOf(),
      label: 'Event info',
      rules: [
        { ...first, rules: [...first.rules, newRule('postCategory')] },
        { key: 'empty', rules: [newRule('page')] },
      ],
    });

    expect(fields.rules).toEqual([[{ param: 'postType', operator: 'is', value: 'post' }]]);
  });
});
