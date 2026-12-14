import { IconEye } from '@tabler/icons-react';
import { Button, Dialog, readImage } from 'erxes-ui';
import { useState } from 'react';
import { type UseFormReturn, useFormState, useWatch } from 'react-hook-form';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Post, PostDraft } from '~/lib/posts.ts';
import { useWebsite } from '~/lib/website.ts';
import { client } from '~/orpc.ts';

/** Text as HTML shows it, `<` and `&` and quotes included. */
const escapeHtml = (text: string) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/** A plain article page: readable width, the editor's headings, lists and images. */
const ARTICLE_STYLE = `
  body { margin: 0; padding: 32px 24px; background: #fff; color: #1f2328;
    font: 17px/1.7 system-ui, -apple-system, 'Segoe UI', sans-serif; }
  main { max-width: 680px; margin: 0 auto; }
  h1 { font-size: 34px; line-height: 1.2; margin: 16px 0 8px; }
  .excerpt { font-size: 20px; color: #59636e; margin: 0 0 24px; }
  img { max-width: 100%; height: auto; border-radius: 6px; }
  h2 { font-size: 26px; line-height: 1.3; } h3 { font-size: 21px; }
  table { border-collapse: collapse; } td, th { border: 1px solid #d1d9e0; padding: 6px 10px; }
  blockquote { margin: 0; padding-left: 16px; border-left: 3px solid #d1d9e0; color: #59636e; }
`;

/** The post as one page the frame shows; the body is the editor's HTML as it is saved. */
const articleOf = (draft: Pick<PostDraft, 'title' | 'excerpt' | 'thumbnail' | 'content'>) => {
  const thumbnail = draft.thumbnail
    ? `<img src="${escapeHtml(readImage(draft.thumbnail.url))}" alt="${escapeHtml(draft.thumbnail.name)}">`
    : '';

  const excerpt = draft.excerpt ? `<p class="excerpt">${escapeHtml(draft.excerpt)}</p>` : '';

  return `<!doctype html><html><head><meta charset="utf-8"><style>${ARTICLE_STYLE}</style></head>
<body><main>${thumbnail}<h1>${escapeHtml(draft.title)}</h1>${excerpt}${draft.content}</main></body></html>`;
};

/**
 * The post as the form holds it now, saved or not, as a plain article page. It is drawn in a
 * sandboxed frame without scripts, so a body from a customer or a website's server runs nothing.
 */
const ReaderView = ({
  form,
  savedOnly,
  onClose,
}: {
  form: UseFormReturn<PostDraft>;
  /** The website has a preview page, which shows only what is saved. */
  savedOnly: boolean;
  onClose: () => void;
}) => {
  const t = useT();

  const [title, excerpt, thumbnail, content] = useWatch({
    control: form.control,
    name: ['title', 'excerpt', 'thumbnail', 'content'],
  });

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <Dialog.ContentCombined
        title={t('Preview')}
        description={t(
          savedOnly
            ? 'Save to see these changes on the website.'
            : 'A plain reading view. Set a preview page in the website details to see it in the site’s design.',
        )}
        className="max-w-4xl"
      >
        <iframe
          title={t('Preview')}
          // Same origin, so its images load with the member's session; no scripts at all.
          sandbox="allow-same-origin"
          srcDoc={articleOf({ title: title || t('Untitled'), excerpt, thumbnail, content })}
          className="h-160 w-full rounded-md border"
        />
        <Dialog.Footer>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('Close')}
          </Button>
        </Dialog.Footer>
      </Dialog.ContentCombined>
    </Dialog>
  );
};

/**
 * Preview: a saved post opens on the website's preview page in a new tab, in the site's design;
 * unsaved changes, a new post, or a website without a preview page open the reader view.
 */
export const PostPreview = ({
  form,
  post,
  language,
}: {
  form: UseFormReturn<PostDraft>;
  post?: Post;
  language: string;
}) => {
  const t = useT();
  const onError = useErrorToast();
  const { website } = useWebsite();
  const { isDirty } = useFormState({ control: form.control });
  const [reading, setReading] = useState(false);
  const hasPage = Boolean(website?.previewUrl);

  const openOnSite = async (id: string) => {
    // Opened now, while the click allows it, and pointed at the link once it comes.
    const tab = window.open('', '_blank');

    if (tab) tab.opener = null;

    try {
      const { url } = await client.previews.get({ id, language });

      if (url && tab) tab.location.href = url;
      else tab?.close();
    } catch (error) {
      tab?.close();
      onError(error);
    }
  };

  const open = () => {
    if (hasPage && post && !isDirty) void openOnSite(post.id);
    else setReading(true);
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={open}>
        <IconEye />
        {t('Preview')}
      </Button>
      {reading && <ReaderView form={form} savedOnly={hasPage} onClose={() => setReading(false)} />}
    </>
  );
};
