import { describe, expect, it } from 'vite-plus/test';
import { emptyPage, pageFieldsOf } from '~/lib/pages.ts';

describe('page drafts', () => {
  it('numbers blocks in order and drops ones without a type', () => {
    const fields = pageFieldsOf({
      ...emptyPage(),
      name: ' About ',
      blocks: [
        { type: 'hero', name: 'Top', content: 'Hi' },
        { type: ' ', name: '', content: '' },
        { id: 'b2', type: 'text', name: '', content: 'Body' },
      ],
    });

    expect(fields.name).toBe('About');
    expect(fields).not.toHaveProperty('slug');
    expect(fields.pageItems).toEqual([
      { type: 'hero', name: 'Top', content: 'Hi', order: 0 },
      { id: 'b2', type: 'text', name: '', content: 'Body', order: 1 },
    ]);
  });
});
