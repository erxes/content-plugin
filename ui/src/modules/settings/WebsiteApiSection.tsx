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

/** Core's list of customer keys, where a portal's apps and server get their keys. */
const CUSTOMER_KEYS = '/settings/api-keys?tab=customers';

/**
 * What the website's apps and server may do on `/portal/v1`. They call with the portal's token:
 * a customer key made in core's Settings › API keys (publishable for apps, secret for servers),
 * traded at core.
 */
export const WebsiteApiSection = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Website API"
      description="Your website, mobile app or server calls it with its portal's token."
    >
      <ChoiceField name="portalAccess" label="Access" choices={ACCESS} />
      <FormValue label="Portal id">
        <PortalId website={website} />
        <p className="mt-1.5 text-muted-foreground">
          {t('Make a customer key for this portal in')}{' '}
          <Link to={CUSTOMER_KEYS} className="font-medium text-primary-text underline">
            {t('Settings › API keys › Customer keys')}
          </Link>
          {t(
            ': publishable for a website or mobile app, secret for your server. Trade it at core for a token and send the token as',
          )}{' '}
          <code>X-Portal-Token</code>
        </p>
      </FormValue>
    </FormCard>
  );
};
