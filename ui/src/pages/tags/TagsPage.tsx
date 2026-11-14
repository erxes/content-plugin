import { IconPlus, IconTags } from '@tabler/icons-react';
import { Button } from 'erxes-ui';
import { useState } from 'react';
import { ContentPage } from '../../components/ContentPage.tsx';
import { SearchInput } from '../../components/SearchInput.tsx';
import { TranslationsDialog } from '../../components/TranslationsDialog.tsx';
import { useAccess } from '../../lib/access.tsx';
import { useT } from '../../lib/i18n.ts';
import { useWebsite, websitePath } from '../../lib/website.ts';
import { type Tag, TagDialog } from './TagDialog.tsx';
import { TagList } from './TagList.tsx';

type Open = { kind: 'edit'; tag?: Tag } | { kind: 'translate'; tag: Tag };

/** `cms/:websiteId/tags`: the website's tags. */
export const TagsPage = () => {
  const t = useT();
  const { can } = useAccess();
  const { websiteId, website } = useWebsite();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Open>();
  const close = () => setOpen(undefined);

  return (
    <ContentPage
      icon={IconTags}
      crumbs={[
        { label: website?.name ?? 'Website', to: websitePath(websiteId, 'posts') },
        { label: 'Tags' },
      ]}
      className="p-4"
      toolbar={<SearchInput value={search} onChange={setSearch} className="w-56" />}
      actions={
        can('website.manage') && (
          <Button onClick={() => setOpen({ kind: 'edit' })}>
            <IconPlus />
            {t('New tag')}
          </Button>
        )
      }
    >
      <TagList
        websiteId={websiteId}
        search={search}
        translatable={(website?.languages.length ?? 0) > 1}
        onEdit={(tag) => setOpen({ kind: 'edit', tag })}
        onTranslate={(tag) => setOpen({ kind: 'translate', tag })}
      />
      {open?.kind === 'edit' && <TagDialog websiteId={websiteId} tag={open.tag} onClose={close} />}
      {open?.kind === 'translate' && website && (
        <TranslationsDialog
          objectType="tag"
          objectId={open.tag.id}
          website={website}
          onClose={close}
        />
      )}
    </ContentPage>
  );
};
