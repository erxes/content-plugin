import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Checkbox, Label, Skeleton, Switch } from 'erxes-ui';
import { useId } from 'react';
import { Link } from 'react-router-dom';
import { FormValue } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Inputs, Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { Copyable, PortalCard } from './PortalCard.tsx';

/** Core's list of portal keys, where a portal's apps and server get their keys. */
const PORTAL_KEYS = '/settings/api-keys?tab=portal';

/** Core's customer sign-in, at core's own address, which is the browser's. */
const signInAddress = () => `${window.location.origin}/core/v1/portal/auth`;

/** One thing the website can do: a checkbox, its name in bold and a line about it. */
const CheckRow = ({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  /** English source text, as `hint`. */
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (on: boolean) => void;
}) => {
  const t = useT();
  const id = useId();

  return (
    <li className="flex items-start gap-3 px-3 py-2.5">
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange?.(value)}
      />
      <label htmlFor={id} className="flex min-w-0 flex-col gap-0.5 text-sm">
        <span className="font-medium">{t(label)}</span>
        <span className="text-xs text-muted-foreground">{t(hint)}</span>
      </label>
    </li>
  );
};

/** A change to the website, saved at once; the controls show it while it saves. */
export const useSaveNow = (website: Website) => {
  const queryClient = useQueryClient();
  const showError = useErrorToast();

  const update = useMutation(
    orpc.websites.update.mutationOptions({
      onError: showError,
      // Pending until the website is read again, so the controls never flick back.
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.websites.key() }),
    }),
  );

  const pending = update.isPending ? update.variables : undefined;

  return {
    saving: update.isPending,
    enabled: pending?.portalApiEnabled ?? website.portalApiEnabled,
    access: pending?.portalAccess ?? website.portalAccess,
    bannersEnabled: pending?.bannersEnabled ?? website.bannersEnabled,
    mediaEnabled: pending?.mediaEnabled ?? website.mediaEnabled,
    save: (change: Omit<Inputs['websites']['update'], 'id'>) =>
      update.mutate({ id: website.id, ...change }),
  };
};

/** Card 1: the API's switch and what the website may do with it. */
const ApiCard = ({ website }: { website: Website }) => {
  const t = useT();
  const switchId = useId();
  const listId = useId();
  const { saving, enabled, access, save } = useSaveNow(website);

  return (
    <FormCard
      title="Website API"
      description="Your website, mobile apps and server call it with the portal's token."
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor={switchId}>{t('Website API on')}</Label>
          <span className="text-xs text-muted-foreground">
            {t('Off stops every call at once.')}
          </span>
        </div>
        <Switch
          id={switchId}
          checked={enabled}
          disabled={saving}
          onCheckedChange={(on) => save({ portalApiEnabled: on })}
        />
      </div>
      <div className="flex flex-col gap-2">
        <p id={listId} className="text-sm font-medium">
          {t('What the website can do')}
        </p>
        <ul aria-labelledby={listId} className="flex flex-col divide-y rounded-md border">
          <CheckRow
            label="Read published content"
            hint="What the website shows: published posts, pages, categories, tags and menus."
            checked
            disabled
          />
          <CheckRow
            label="Add posts and content"
            hint="Posts, pages, categories, tags and menus. An app adds them only for a signed-in customer."
            checked={access === 'write'}
            disabled={saving}
            onChange={(on) => save({ portalAccess: on ? 'write' : 'read' })}
          />
        </ul>
      </div>
    </FormCard>
  );
};

/** Card 3: where the website's apps and server call, and how they get their token. */
const AddressCard = ({ website }: { website: Website }) => {
  const t = useT();
  const access = useQuery(orpc.websites.signIn.queryOptions({ input: { id: website.id } }));

  return (
    <FormCard
      title="Address and token"
      description="What your website, mobile app or server needs to call the API."
    >
      <FormValue label="API address">
        {access.data ? <Copyable value={access.data.address} /> : <Skeleton className="h-5 w-64" />}
      </FormValue>
      <FormValue label="Token">
        <p className="text-muted-foreground">
          {t('Make a portal key for this portal in')}{' '}
          <Link to={PORTAL_KEYS} className="font-medium text-primary-text underline">
            {t('Settings › API keys › Portal keys')}
          </Link>
          {t(
            ': publishable for a website or mobile app, secret for your server. Trade it at core for a token and send the token as',
          )}{' '}
          <code>X-Portal-Token</code>
        </p>
      </FormValue>
      <FormValue label="Customer sign-in address">
        <Copyable value={signInAddress()} />
        <p className="mt-1.5 text-muted-foreground">
          {t('Signed-in customers also send their customer token to')} <code>/portal/v1</code>
        </p>
      </FormValue>
    </FormCard>
  );
};

/**
 * `settings/api`: the website API's switch and what it may do, the portal customers sign in to,
 * and what the website's apps and server need to call it. Each change saves at once.
 */
export const WebsiteApiSection = ({ website }: { website: Website }) => (
  <>
    <ApiCard website={website} />
    <PortalCard website={website} />
    {website.portalId && <AddressCard website={website} />}
  </>
);
