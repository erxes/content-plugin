import { IconLock, IconPlus, IconWorld } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Badge, Button, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ContentPage } from '../../components/ContentPage.tsx';
import { EmptyState } from '../../components/States.tsx';
import { useAccess } from '../../lib/access.tsx';
import { languageName } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import type { WebsiteSummary } from '../../lib/types.ts';
import { websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';
import { NewWebsiteDialog } from './NewWebsiteDialog.tsx';

const WebsiteCard = ({ website }: { website: WebsiteSummary }) => {
  const t = useT();
  const body = (
    <>
      <div className="flex items-center gap-2">
        <IconWorld className="size-4 text-muted-foreground" />
        <span className="truncate font-medium">{website.name}</span>
        {!website.canOpen && <IconLock className="ml-auto size-4 text-muted-foreground" />}
      </div>
      <p className="truncate text-sm text-muted-foreground">{website.domain || t('No domain')}</p>
      <div className="flex flex-wrap gap-1">
        {website.languages.map((code) => (
          <Badge key={code} variant={code === website.language ? 'info' : 'secondary'}>
            {t(languageName(code))}
          </Badge>
        ))}
      </div>
    </>
  );
  const card = 'flex flex-col gap-2 rounded-lg border bg-background p-4';

  return website.canOpen ? (
    <Link to={websitePath(website.id, 'posts')} className={`${card} hover:bg-muted/40`}>
      {body}
    </Link>
  ) : (
    <div className={`${card} opacity-70`} title={t('Only assigned members can open this website')}>
      {body}
    </div>
  );
};

/** `/content/cms`: every website in the organisation. */
export const WebsitesPage = () => {
  const t = useT();
  const { can } = useAccess();
  const [creating, setCreating] = useState(false);
  const { data: websites = [], isPending } = useQuery(orpc.websites.list.queryOptions());

  return (
    <ContentPage
      icon={IconWorld}
      crumbs={[{ label: 'Websites' }]}
      className="p-4"
      actions={
        can('website.manage') && (
          <Button onClick={() => setCreating(true)}>
            <IconPlus />
            {t('New website')}
          </Button>
        )
      }
    >
      {isPending && <Spinner className="m-6" />}
      {!isPending && !websites.length && (
        <EmptyState
          icon={IconWorld}
          title={t('No websites yet')}
          description={t('Create a website to write its posts and pages.')}
        />
      )}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {websites.map((website) => (
          <WebsiteCard key={website.id} website={website} />
        ))}
      </div>
      {creating && <NewWebsiteDialog onClose={() => setCreating(false)} />}
    </ContentPage>
  );
};
