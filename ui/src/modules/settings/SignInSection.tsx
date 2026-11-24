import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, CopyText, Select, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { FormValue, TextareaField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';

/**
 * The id of the portal the website runs in core, which its portal keys and their tokens name.
 * A website made before customer sign-in gets it the first time this shows.
 */
export const PortalId = ({ website }: { website: Website }) => {
  const t = useT();

  const saved = useQuery({
    ...orpc.websites.signIn.queryOptions({ input: { id: website.id } }),
    enabled: !website.portalId,
  });

  const id = website.portalId ?? saved.data?.portalId;

  if (id) {
    return (
      <CopyText value={id}>
        <code className="break-all">{id}</code>
      </CopyText>
    );
  }

  if (saved.isError) {
    return <span className="text-muted-foreground">{t('Not ready yet. Try again later.')}</span>;
  }

  return <Spinner size="sm" />;
};

const useRefresh = () => {
  const queryClient = useQueryClient();

  return { onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.websites.key() }) };
};

/** A portal made in Settings › Portals that has no website on it takes this one. */
const PortalPicker = ({ website }: { website: Website }) => {
  const t = useT();
  const [portalId, setPortalId] = useState('');
  const query = useQuery(orpc.websites.portals.queryOptions({ input: { id: website.id } }));
  const attach = useMutation(orpc.websites.attach.mutationOptions(useRefresh()));

  const free = (query.data ?? []).filter((portal) => !portal.plugins.includes('content'));

  // Nothing to pick while the portals load, when they fail, or when each has a website.
  if (!free.length) return null;

  return (
    <FormValue label={t('Share a portal')}>
      <p className="text-muted-foreground">
        {t(
          'Put this website on a portal made in Settings › Portals, and customers sign in once for every plugin on it. Its web addresses move to Settings › Portals.',
        )}
      </p>
      <div className="mt-1.5 flex items-center gap-2">
        <Select value={portalId} onValueChange={setPortalId}>
          <Select.Trigger variant="bordered" className="max-w-xs" aria-label={t('Share a portal')}>
            <Select.Value placeholder={t('Pick a portal')} />
          </Select.Trigger>
          <Select.Content>
            {free.map((portal) => (
              <Select.Item key={portal.id} value={portal.id}>
                {portal.name}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
        <Button
          type="button"
          size="sm"
          disabled={!portalId || attach.isPending}
          onClick={() => attach.mutate({ id: website.id, portalId })}
        >
          {t('Use this portal')}
        </Button>
      </div>
    </FormValue>
  );
};

/** Takes the website off the portal it shares and gives it one of its own again. */
const SharedPortal = ({ website }: { website: Website }) => {
  const t = useT();
  const detach = useMutation(orpc.websites.detach.mutationOptions(useRefresh()));

  return (
    <FormValue label={t('Shared portal')}>
      <p className="text-muted-foreground">
        {t(
          'This website shares a portal made in Settings › Portals. Its web addresses and sign-in methods are managed there, and customers sign in once for every plugin on it.',
        )}
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={detach.isPending}
        onClick={() => detach.mutate({ id: website.id })}
        className="mt-1.5"
      >
        {t('Take the website off the portal')}
      </Button>
    </FormValue>
  );
};

/** Where the website's customers sign in from, and the portal its sign-in calls name with their token. */
export const SignInSection = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Customer sign-in"
      description="Customers sign in to this website with a code sent to their email."
    >
      {!website.portalShared && (
        <TextareaField
          name="origins"
          label="Web addresses"
          hint="One address per line, without a path. Browsers can sign customers in from these only."
          rows={3}
        />
      )}
      <FormValue label="Portal id">
        <PortalId website={website} />
        <p className="mt-1.5 text-muted-foreground">
          {t('For website developers: sign-in calls to core send this portal’s token as')}{' '}
          <code>X-Portal-Token</code>
        </p>
      </FormValue>
      {website.portalShared ? (
        <SharedPortal website={website} />
      ) : (
        <PortalPicker website={website} />
      )}
    </FormCard>
  );
};
