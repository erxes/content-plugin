import { useQuery } from '@tanstack/react-query';
import { CopyText, Spinner } from 'erxes-ui';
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

/** Where the website's customers sign in from, and the portal its sign-in calls name with their token. */
export const SignInSection = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Customer sign-in"
      description="Customers sign in to this website with a code sent to their email."
    >
      <TextareaField
        name="origins"
        label="Web addresses"
        hint="One address per line, without a path. Browsers can sign customers in from these only."
        rows={3}
      />
      <FormValue label="Portal id">
        <PortalId website={website} />
        <p className="mt-1.5 text-muted-foreground">
          {t('For website developers: sign-in calls to core send this portal’s token as')}{' '}
          <code>X-Portal-Token</code>
        </p>
      </FormValue>
    </FormCard>
  );
};
