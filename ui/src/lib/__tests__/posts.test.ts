import { describe, expect, it } from 'vite-plus/test';
import { draftProblem, emptyDraft, fieldsOf, toggle, toLocalInput } from '~/lib/posts.ts';

describe('post drafts', () => {
  it('leaves an empty slug and excerpt for the API to derive', () => {
    const fields = fieldsOf({ ...emptyDraft(), title: '  Hello  ' });

    expect(fields.title).toBe('Hello');
    expect(fields).not.toHaveProperty('slug');
    expect(fields).not.toHaveProperty('excerpt');
    expect(fields.thumbnail).toBeNull();
  });

  it('sends a schedule only for scheduled posts', () => {
    const draft = { ...emptyDraft('scheduled'), title: 'Soon', scheduledAt: '2030-01-02T03:04' };

    expect(fieldsOf(draft).scheduledAt).toEqual(new Date('2030-01-02T03:04'));
    expect(fieldsOf({ ...draft, status: 'draft' }).scheduledAt).toBeNull();
  });

  it('round-trips local dates', () => {
    expect(toLocalInput(new Date('2030-01-02T03:04'))).toBe('2030-01-02T03:04');
    expect(toLocalInput(null)).toBe('');
  });

  it('names what blocks saving', () => {
    expect(draftProblem(emptyDraft())).toBe('Give the post a title');
    expect(draftProblem({ ...emptyDraft('scheduled'), title: 'A' })).toBe('Choose when to publish');
    expect(
      draftProblem({
        ...emptyDraft('scheduled'),
        title: 'A',
        scheduledAt: '2030-01-02T03:04',
        archiveAt: '2030-01-01T00:00',
      }),
    ).toBe('Archive after the post goes live');
    expect(draftProblem({ ...emptyDraft(), title: 'A' })).toBe('');
  });

  it('toggles list items', () => {
    expect(toggle(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggle(['a'], 'b')).toEqual(['a', 'b']);
  });
});
