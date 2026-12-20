import { describe, expect, it } from 'vite-plus/test';
import {
  draftProblems,
  emptyDraft,
  fieldsOf,
  PostDraftSchema,
  toLocalInput,
  writingStats,
} from '~/lib/posts.ts';
import { onePdf } from '~/lib/pdf.ts';

describe('post drafts', () => {
  it('leaves an empty slug and excerpt for the API to derive', () => {
    const fields = fieldsOf({ ...emptyDraft(), title: '  Hello  ' }, emptyDraft());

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

    const fields = fieldsOf(
      {
        ...emptyDraft(),
        title: 'Gallery',
        thumbnail: image,
        images: [image],
        documents: [{ ...image, name: 'report.pdf', type: 'application/pdf' }],
        videoUrl: '  https://youtu.be/x  ',
      },
      emptyDraft(),
    );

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

  it('sends the author only when it changed, and an emptied one as none', () => {
    const saved = { ...emptyDraft('draft', 'u1'), title: 'Mine' };

    expect(fieldsOf(saved, saved)).not.toHaveProperty('authorId');
    expect(fieldsOf({ ...saved, authorId: 'u2' }, saved)).toMatchObject({ authorId: 'u2' });
    expect(fieldsOf({ ...saved, authorId: '' }, saved)).toMatchObject({ authorId: null });
  });

  it('sends the PDF with its page images, and null once removed', () => {
    const pdfAttachment = {
      pdf: { url: '/core/v1/files/p1/download', name: 'menu.pdf', type: 'application/pdf' },
      pages: [
        { url: '/core/v1/files/p2/download', name: 'menu-page-001.webp', type: 'image/webp' },
      ],
    };

    expect(
      fieldsOf({ ...emptyDraft(), title: 'Menu', pdfAttachment }, emptyDraft()).pdfAttachment,
    ).toEqual(pdfAttachment);
    expect(fieldsOf({ ...emptyDraft(), title: 'Menu' }, emptyDraft()).pdfAttachment).toBeNull();
    expect(onePdf(pdfAttachment)).toEqual(pdfAttachment);
    expect(onePdf({ pdf: pdfAttachment.pdf })).toBeNull();
  });

  it('sends a schedule only for scheduled posts', () => {
    const draft = { ...emptyDraft('scheduled'), title: 'Soon', scheduledAt: '2030-01-02T03:04' };

    expect(fieldsOf(draft, draft).scheduledAt).toEqual(new Date('2030-01-02T03:04'));
    expect(fieldsOf({ ...draft, status: 'draft' }, draft).scheduledAt).toBeNull();
  });

  it('sends a publish date only for a published post whose date changed', () => {
    const saved = { ...emptyDraft('published'), title: 'Live', publishedAt: '2026-01-02T03:04' };
    const moved = { ...saved, publishedAt: '2025-12-01T09:00' };

    expect(fieldsOf(saved, saved)).not.toHaveProperty('publishedAt');
    expect(fieldsOf(moved, saved).publishedAt).toEqual(new Date('2025-12-01T09:00'));
    expect(fieldsOf({ ...moved, status: 'draft' }, saved)).not.toHaveProperty('publishedAt');
  });

  it("sends the post's own reactions, or null for the website's", () => {
    const draft = { ...emptyDraft(), title: 'Liked', reactions: ['like' as const] };

    expect(fieldsOf(draft, draft).reactions).toBeNull();
    expect(fieldsOf({ ...draft, ownReactions: true }, draft).reactions).toEqual(['like']);
    expect(fieldsOf({ ...draft, ownReactions: true, reactions: [] }, draft).reactions).toEqual([]);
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
    expect(
      draftProblems(
        { ...emptyDraft('published'), title: 'A', publishedAt: '2030-01-02T03:04' },
        new Date('2029-12-31T00:00'),
      ),
    ).toEqual({ publishedAt: 'To publish later, choose Scheduled' });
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
