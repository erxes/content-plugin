import { describe, expect, it } from 'vite-plus/test';
import { WebsiteSettings, type WebsiteSettingsValues } from '@/settings/websiteSettings.ts';

const values = (languagePaths: WebsiteSettingsValues['languagePaths']): WebsiteSettingsValues => ({
  name: 'News',
  kind: 'news',
  description: '',
  domain: '',
  publicUrl: 'https://news.mn',
  previewUrl: '',
  metaTitle: '',
  shortTitle: '',
  metaDescription: '',
  metaKeywords: [],
  metaImage: null,
  siteLogo: null,
  favicon: null,
  defaultPostStatus: 'draft',
  allowComments: false,
  commentApproval: true,
  guestComments: false,
  spellCheck: true,
  postListPaging: 'scroll',
  postListPerPage: '30',
  postDateline: '',
  postReactions: [],
  postUrlField: 'slug',
  postUrlPrefix: '/{language}/article',
  categoryUrl: '/category/{slug}',
  language: 'mn',
  languages: ['mn', 'en'],
  accessPolicy: 'open',
  memberIds: [],
  watermarkOn: false,
  watermarkLogo: null,
  watermarkPosition: 'bottom-right',
  watermarkSize: '15',
  watermarkOpacity: '75',
  languagePaths,
});

describe('the settings form', () => {
  it('saves one address code while another language is left as it was', () => {
    // Mongolian's box was never typed in, so the form holds no value for it.
    const parsed = WebsiteSettings.safeParse(values({ en: 'eng', mn: undefined }));

    expect(parsed.success && parsed.data.languagePaths).toEqual({ en: 'eng' });
  });

  it('drops an emptied code, so the language uses its own', () => {
    const parsed = WebsiteSettings.safeParse(values({ en: ' ', mn: 'mgl' }));

    expect(parsed.success && parsed.data.languagePaths).toEqual({ mn: 'mgl' });
  });

  it('refuses a code with a slash', () => {
    expect(WebsiteSettings.safeParse(values({ en: 'e/n' })).success).toBe(false);
  });
});
