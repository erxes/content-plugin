import { describe, expect, it } from 'vite-plus/test';
import {
  draftProblems,
  emptyDraft,
  fieldsOf,
  PostDraftSchema,
  toLocalInput,
  writingStats,
} from '~/lib/posts.ts';

describe('post drafts', () => {
  it('leaves an empty slug and excerpt for the API to derive', () => {
    const fields = fieldsOf({ ...emptyDraft(), title: '  Hello  ' });

    expect(fields.title).toBe('Hello');
    expect(fields).not.toHaveProperty('slug');
    expect(fields).not.toHaveProperty('excerpt');
    expect(fields.thumbnail).toBeNull();
  });

  it('sends the files as they are, and the video link trimmed', () => {
    const image = {
      url: '/core/v1/files/f1/download',
      name: 'a.webp',
      type: 'image/webp',
      size: 9,
    };

    const fields = fieldsOf({
      ...emptyDraft(),
      title: 'Gallery',
      thumbnail: image,
      images: [image],
      documents: [{ ...image, name: 'report.pdf', type: 'application/pdf' }],
      videoUrl: '  https://youtu.be/x  ',
    });

    expect(fields).toMatchObject({
      thumbnail: image,
      images: [image],
      documents: [{ name: 'report.pdf' }],
      attachments: [],
      video: null,
      audio: null,
      videoUrl: 'https://youtu.be/x',
    });
  });

  it('sends the author only when the post is credited to a member', () => {
    expect(fieldsOf({ ...emptyDraft('draft', 'u1'), title: 'Mine' })).toMatchObject({
      authorId: 'u1',
    });
    expect(fieldsOf({ ...emptyDraft(), title: 'Nobody yet' })).not.toHaveProperty('authorId');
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

  it('names what blocks saving, by field', () => {
    expect(draftProblems(emptyDraft())).toEqual({ title: 'Give the post a title' });
    expect(draftProblems(emptyDraft('scheduled'))).toEqual({
      title: 'Give the post a title',
      scheduledAt: 'Choose when to publish',
    });
    expect(
      draftProblems({
        ...emptyDraft('scheduled'),
        title: 'A',
        scheduledAt: '2030-01-02T03:04',
        archiveAt: '2030-01-01T00:00',
      }),
    ).toEqual({ archiveAt: 'Archive after the post goes live' });
    expect(draftProblems({ ...emptyDraft(), title: 'A' })).toEqual({});
  });

  it('puts each problem under its field in the form', () => {
    const result = PostDraftSchema.safeParse(emptyDraft('scheduled'));

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path.join('.'), issue.message])).toEqual([
      ['title', 'Give the post a title'],
      ['scheduledAt', 'Choose when to publish'],
    ]);
    expect(PostDraftSchema.safeParse({ ...emptyDraft(), title: 'A' }).success).toBe(true);
    expect(PostDraftSchema.safeParse({ ...emptyDraft(), title: 'A', status: 'gone' }).success).toBe(
      false,
    );
  });
});

describe('writingStats', () => {
  it('counts the words a reader sees and the minutes to read them, one at least', () => {
    expect(writingStats('')).toEqual({ words: 0, minutes: 1 });
    expect(writingStats('<h2>Улаанбаатар</h2><p>Rain &amp; wind,<br>then sun.</p>')).toEqual({
      words: 6,
      minutes: 1,
    });
    expect(writingStats(`<p>${'word '.repeat(401)}</p>`)).toEqual({ words: 401, minutes: 3 });
  });
});
