import { describe, expect, it } from 'vite-plus/test';
import { emptyPage, NO_PARENT, PageDraftSchema, pageFieldsOf, pageValuesOf } from '~/lib/pages.ts';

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

  it('asks for a name and saves no parent as null', () => {
    const values = pageValuesOf(emptyPage());

    expect(values.parentId).toBe(NO_PARENT);
    expect(PageDraftSchema.safeParse(values).error?.issues.map((issue) => issue.message)).toEqual([
      'Give the page a name',
    ]);
    expect(PageDraftSchema.parse({ ...values, name: 'About' }).parentId).toBeNull();
    expect(PageDraftSchema.parse({ ...values, name: 'About', parentId: 'p1' }).parentId).toBe('p1');
  });
});
