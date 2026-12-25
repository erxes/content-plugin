import { describe, expect, it } from 'vite-plus/test';
import { PERMISSIONS } from '#/core.ts';
import { clientAs, newOrg } from '#/test/clients.ts';

const newWebsite = async (orgId = newOrg()) => {
  const client = clientAs(orgId);
  const { id: websiteId } = await client.websites.create({ name: 'News', languages: ['mn'] });

  return { orgId, client, websiteId };
};

describe('spelling.check', () => {
  it('returns the misspelled words, each once, and accepts words with endings', async () => {
    const { client, websiteId } = await newWebsite();

    await expect(
      client.spelling.check({
        websiteId,
        words: ['Монгол', 'хэлний', 'монгоол', 'номуудаас', 'монгоол', 'нилээд'],
      }),
    ).resolves.toEqual({ misspelled: ['монгоол', 'нилээд'] });
  });

  it('accepts the starter words with their endings, and still marks their typos', async () => {
    const { client, websiteId } = await newWebsite();

    const right =
      'түвшин Түвшин түвшинд түвшний түвшнээс түвшнүүдийг төвшин руу руугаа рүү рүүгээ үүсч Үүсч ' +
      'вэбсайтын баннераас админд плагинууд табыг медиа порталын апп аппд слотын';

    await expect(client.spelling.check({ websiteId, words: right.split(' ') })).resolves.toEqual({
      misspelled: [],
    });

    const wrong = ['түвшн', 'рууу', 'үүссч', 'вэбсат', 'банерын'];

    await expect(client.spelling.check({ websiteId, words: wrong })).resolves.toEqual({
      misspelled: wrong,
    });
  });

  it('skips what is not a Mongolian word, and reads letters typed in two parts', async () => {
    const { client, websiteId } = await newWebsite();

    await expect(
      client.spelling.check({
        websiteId,
        words: ['Facebook', 'Facebook-ийн', '2026', '3-р', 'б', 'сайн'.normalize('NFD')],
      }),
    ).resolves.toEqual({ misspelled: [] });
    await expect(client.spelling.check({ websiteId, words: [] })).resolves.toEqual({
      misspelled: [],
    });
  });

  it('refuses a website the member is not assigned to, and one of another organisation', async () => {
    const { orgId, client, websiteId } = await newWebsite();

    await client.websites.update({ id: websiteId, accessPolicy: 'assigned', memberIds: ['ann'] });

    await expect(
      clientAs(orgId, { userId: 'bob' }).spelling.check({ websiteId, words: ['монгоол'] }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      clientAs(newOrg()).spelling.check({ websiteId, words: ['монгоол'] }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('spelling.suggest', () => {
  it('returns at most five words, the right one among them', async () => {
    const { suggestions } = await clientAs(newOrg()).spelling.suggest({ word: 'нилээд' });

    expect(suggestions).toContain('нэлээд');
    expect(suggestions.length).toBeLessThanOrEqual(5);
  });

  it('suggests starter words, and nothing for a word in another alphabet', async () => {
    const client = clientAs(newOrg());

    const { suggestions } = await client.spelling.suggest({ word: 'түвшн' });

    expect(suggestions).toContain('түвшин');
    await expect(client.spelling.suggest({ word: 'Facebok' })).resolves.toEqual({
      suggestions: [],
    });
  });
});

describe('spellingWords', () => {
  it('makes a word right on its website only, until it is removed', async () => {
    const { client, websiteId } = await newWebsite();
    const other = await client.websites.create({ name: 'Blog', languages: ['mn'] });
    const words = ['Эрксэс', 'ЭРКСЭС', 'Эрксэс-ийн', 'эрксэс'];
    const added = await client.spellingWords.create({ websiteId, word: ' Эрксэс ' });

    expect(added).toMatchObject({ word: 'Эрксэс', websiteId });
    // A name stays wrong in lower case.
    await expect(client.spelling.check({ websiteId, words })).resolves.toEqual({
      misspelled: ['эрксэс'],
    });
    await expect(client.spelling.check({ websiteId: other.id, words })).resolves.toEqual({
      misspelled: words,
    });

    await client.spellingWords.remove({ id: added.id });
    await expect(client.spelling.check({ websiteId, words })).resolves.toEqual({
      misspelled: words,
    });
  });

  it('accepts a word added in lower case at the start of a sentence and in capitals', async () => {
    const { client, websiteId } = await newWebsite();

    await client.spellingWords.create({ websiteId, word: 'подкастер' });

    await expect(
      client.spelling.check({ websiteId, words: ['подкастер', 'Подкастер', 'ПОДКАСТЕР'] }),
    ).resolves.toEqual({ misspelled: [] });
  });

  it('keeps one row per word, and lists them in order by search', async () => {
    const { client, websiteId } = await newWebsite();
    const first = await client.spellingWords.create({ websiteId, word: 'Эрксэс' });

    await client.spellingWords.create({ websiteId, word: 'Бодь' });

    await expect(client.spellingWords.create({ websiteId, word: 'Эрксэс' })).resolves.toEqual(
      first,
    );
    await expect(client.spellingWords.list({ websiteId })).resolves.toMatchObject({
      words: [{ word: 'Бодь' }, { word: 'Эрксэс' }],
      totalCount: 2,
    });
    await expect(client.spellingWords.list({ websiteId, search: 'рксэ' })).resolves.toMatchObject({
      words: [{ word: 'Эрксэс' }],
      totalCount: 1,
    });
    await expect(client.spellingWords.create({ websiteId, word: 'хоёр үг' })).rejects.toMatchObject(
      { code: 'BAD_REQUEST' },
    );
  });

  it('is changed by writers only, and hidden from other organisations', async () => {
    const { orgId, client, websiteId } = await newWebsite();
    const { id } = await client.spellingWords.create({ websiteId, word: 'Эрксэс' });
    const reader = clientAs(orgId, { permissions: [PERMISSIONS.view] });
    const writer = clientAs(orgId, { permissions: [PERMISSIONS.view, PERMISSIONS.submit] });
    const outsider = clientAs(newOrg());

    await expect(reader.spellingWords.create({ websiteId, word: 'Бодь' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(reader.spellingWords.remove({ id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(outsider.spellingWords.list({ websiteId })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(outsider.spellingWords.remove({ id })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(writer.spellingWords.remove({ id })).resolves.toEqual({ id });
  });
});
