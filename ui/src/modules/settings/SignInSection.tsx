import { useQuery } from '@tanstack/react-query';
import { CopyText, Spinner } from 'erxes-ui';
import { FormValue, TextareaField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';

/**
 * The id the website's sign-in calls send core. A website made before customer sign-in gets it
 * the first time this shows.
 */
const CoreWebsiteId = ({ website }: { website: Website }) => {
  const t = useT();

  const saved = useQuery({
    ...orpc.websites.signIn.queryOptions({ input: { id: website.id } }),
    enabled: !website.coreWebsiteId,
  });

  const id = website.coreWebsiteId ?? saved.data?.coreWebsiteId;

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

/** Where the website's customers sign in from, and the id its sign-in form sends core. */
export const SignInSection = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Customer sign-in"
      description="Customers sign in to this website with a code core sends them."
    >
      <TextareaField
        name="origins"
        label="Web addresses"
        hint="One per line, such as https://blog.example.com or http://localhost:3000. Browsers can sign customers in from these only."
        rows={3}
      />
      <FormValue label="Website id">
        <CoreWebsiteId website={website} />
        <p className="mt-1.5 text-muted-foreground">
          {t("For website developers: send it as website in core's sign-in calls.")}
        </p>
      </FormValue>
    </FormCard>
  );
};
