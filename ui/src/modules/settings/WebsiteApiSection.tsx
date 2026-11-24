import { Link } from 'react-router-dom';
import { ChoiceField } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Website } from '~/lib/types.ts';
import { WebsitePortal } from './SignInSection.tsx';

const ACCESS = [
  { value: 'read', label: 'Read: published content only' },
  { value: 'write', label: 'Write: also add posts and content' },
];

/** Core's list of portal keys, where a portal's apps and server get their keys. */
const PORTAL_KEYS = '/settings/api-keys?tab=portal';

/**
 * What the website's apps and server may do on `/portal/v1`, and the portal they run on (the
 * same block as Customer sign-in, with Change portal). They call with the portal's token:
 * a portal key made in core's Settings › API keys (publishable for apps, secret for servers),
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
      <WebsitePortal website={website} idPrefix="api" />
      {website.portalId && (
        <p className="text-sm text-muted-foreground">
          {t('Make a portal key for this portal in')}{' '}
          <Link to={PORTAL_KEYS} className="font-medium text-primary-text underline">
            {t('Settings › API keys › Portal keys')}
          </Link>
          {t(
            ': publishable for a website or mobile app, secret for your server. Trade it at core for a token and send the token as',
          )}{' '}
          <code>X-Portal-Token</code>
        </p>
      )}
    </FormCard>
  );
};
