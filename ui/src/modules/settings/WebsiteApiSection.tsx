import { Link } from 'react-router-dom';
import { ChoiceField, FormValue } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { PortalId } from './SignInSection.tsx';

const ACCESS = [
  { value: 'read', label: 'Read: published content only' },
  { value: 'write', label: 'Write: also add posts and content' },
];

/** Core's list of customer keys, where a portal's server gets its key. */
const CUSTOMER_KEYS = '/settings/api-keys?tab=customers';

/**
 * What the website's server may do on `/public/v1`. It calls with its portal's token: a customer
 * key made in core's Settings › API keys, traded at core.
 */
export const WebsiteApiSection = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Website API"
      description="Your website's server calls it with its portal's token."
    >
      <ChoiceField name="portalAccess" label="Access" choices={ACCESS} />
      <FormValue label="Portal id">
        <PortalId website={website} />
        <p className="mt-1.5 text-muted-foreground">
          {t('Make a customer key for this portal in')}{' '}
          <Link to={CUSTOMER_KEYS} className="font-medium text-primary-text underline">
            {t('Settings › API keys › Customer keys')}
          </Link>
          {t(', trade it at core for a token and send the token as')} <code>X-Portal-Token</code>
        </p>
      </FormValue>
    </FormCard>
  );
};
