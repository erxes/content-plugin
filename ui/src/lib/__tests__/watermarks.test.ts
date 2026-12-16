import { describe, expect, it } from 'vite-plus/test';
import { coreFileIdOf, imagesIn } from '~/lib/watermarks.ts';

const file = (id: string) => `/core/v1/files/${id}/download`;

describe('imagesIn', () => {
  it('lists the core files of the body and its galleries, then the saved gallery, each once', () => {
    const html = [
      `<p>Rain</p><img alt="River" src="${file('river')}">`,
      `<div class="erxes-editor-gallery"><img src='${file('one')}' alt=""><figure><img src="${file('two')}"></figure></div>`,
      `<img src="https://example.com/elsewhere.jpg">`,
      `<img src="${file('river')}">`,
    ].join('');

    expect(imagesIn(html, [{ url: file('old') }, { url: file('one') }])).toEqual([
      { fileId: 'river', src: file('river') },
      { fileId: 'one', src: file('one') },
      { fileId: 'two', src: file('two') },
      { fileId: 'old', src: file('old') },
    ]);
  });

  it('reads a core file from its full address too', () => {
    expect(coreFileIdOf(`http://localhost:3400${file('abc_1-2')}?x=1`)).toBe('abc_1-2');
    expect(coreFileIdOf('/core/v1/read-file?key=old.jpg')).toBeUndefined();
  });
});
