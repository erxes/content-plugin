import { describe, expect, it } from 'vite-plus/test';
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
        { label: 'Venue', code: '', type: 'text', isRequired: true, options: 'ignored' },
        {
          label: 'Kind',
          code: 'kind',
          type: 'select',
          isRequired: false,
          options: 'Talk\nWorkshop\nTalk',
        },
        { label: ' ', code: '', type: 'text', isRequired: false, options: '' },
      ],
    });

    expect(fields.code).toBe('event_info');
    expect(fields.postTypeIds).toEqual(['post']);
    expect(fields.fields).toEqual([
      { label: 'Venue', code: 'venue', type: 'text', isRequired: true, options: [] },
      {
        label: 'Kind',
        code: 'kind',
        type: 'select',
        isRequired: false,
        options: ['Talk', 'Workshop'],
      },
    ]);
  });
});
