import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, CopyText, Label, Spinner } from 'erxes-ui';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FormValue } from '~/components/FormFields.tsx';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useErrorToast } from '~/lib/errors.ts';
import type { Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import {
  NEW_PORTAL,
  PortalChoiceField,
  portalChoiceOf,
  type PortalRow,
} from '@/websites/PortalChoiceField.tsx';

/** Core's Settings › Portals, where a portal's name, web addresses and sign-in are managed. */
const portalPage = (portalId: string) => `/settings/portals/${encodeURIComponent(portalId)}`;

/** The id of the portal the website is on, which its portal keys and their tokens name. */
export const PortalId = ({ website }: { website: Website }) => {
  const t = useT();

  if (!website.portalId) return <span className="text-muted-foreground">{t('No portal yet')}</span>;

  return (
    <CopyText value={website.portalId}>
      <code className="break-all">{website.portalId}</code>
    </CopyText>
  );
};

/** The chooser's fields, each with its label above it, as a settings card lays them out. */
const StackedRow: PortalRow = ({ id, label, hint, error, children }) => {
  const t = useT();

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{t(label)}</Label>
      {children}
      {hint && <p className="text-sm text-muted-foreground">{t(hint)}</p>}
      {error && <p className="text-sm text-destructive-text">{t(error)}</p>}
    </div>
  );
};

/** Puts the website on a portal made in Settings › Portals, or on a new one. */
const PortalChooser = ({
  website,
  idPrefix,
  onDone,
}: {
  website: Website;
  idPrefix: string;
  onDone?: () => void;
}) => {
  const t = useT();
  const queryClient = useQueryClient();
  const showError = useErrorToast();
  const [draft, setDraft] = useState(NEW_PORTAL);

  const setPortal = useMutation(
    orpc.websites.setPortal.mutationOptions({
      onError: showError,
      onSuccess: async () => {
        onDone?.();
        await queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
      },
    }),
  );

  const save = () => {
    const { choice, problem } = portalChoiceOf(draft, website.name);

    if (problem || !choice) {
      showError(new Error(problem ?? 'Pick a portal'));

      return;
    }

    setPortal.mutate({ id: website.id, portal: choice });
  };

  return (
    <div className="space-y-4">
      <PortalChoiceField
        value={draft}
        onChange={setDraft}
        defaultName={website.name}
        idPrefix={idPrefix}
        Row={StackedRow}
      />
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" disabled={setPortal.isPending} onClick={save}>
          {setPortal.isPending && <Spinner size="sm" />}
          {t('Save portal')}
        </Button>
        {onDone && (
          <Button type="button" size="sm" variant="ghost" onClick={onDone}>
            {t('Cancel')}
          </Button>
        )}
      </div>
    </div>
  );
};

/** The portal's name as core has it; nothing while it loads or when core can't say. */
const PortalName = ({ portalId }: { portalId: string }) => {
  const query = useQuery(orpc.websites.portals.queryOptions());
  const portal = query.data?.find((item) => item.id === portalId);

  if (query.isPending) return <Spinner size="sm" />;

  return portal ? <p className="font-medium">{portal.name}</p> : null;
};

/** The portal the website is on, where it is managed, and moving the website to another. */
const CurrentPortal = ({
  website,
  portalId,
  idPrefix,
}: {
  website: Website;
  portalId: string;
  idPrefix: string;
}) => {
  const t = useT();
  const [changing, setChanging] = useState(false);

  return (
    <>
      <FormValue label="Portal">
        <PortalName portalId={portalId} />
        <PortalId website={website} />
        <p className="mt-1.5 text-muted-foreground">
          {t('Its name, web addresses and sign-in methods are managed in')}{' '}
          <Link to={portalPage(portalId)} className="font-medium text-primary-text underline">
            {t('Settings › Portals')}
          </Link>
        </p>
      </FormValue>
      {changing ? (
        <FormValue label="Change portal">
          <PortalChooser website={website} idPrefix={idPrefix} onDone={() => setChanging(false)} />
        </FormValue>
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setChanging(true)}>
          {t('Change portal')}
        </Button>
      )}
    </>
  );
};

/**
 * The portal the website is on, with Change portal, or picking one when it has none yet: on
 * Customer sign-in and on Website API, since both run on it.
 */
export const WebsitePortal = ({ website, idPrefix }: { website: Website; idPrefix: string }) => {
  const t = useT();

  if (website.portalId)
    return <CurrentPortal website={website} portalId={website.portalId} idPrefix={idPrefix} />;

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {t(
          "No portal yet — customers can't sign in and the website API has no portal keys until you pick one",
        )}
      </p>
      <PortalChooser website={website} idPrefix={idPrefix} />
    </>
  );
};

/** The portal the website's customers sign in to, or picking one when it has none yet. */
export const SignInSection = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Customer sign-in"
      description="Customers sign in to this website with a code sent to their email."
    >
      <WebsitePortal website={website} idPrefix="sign-in" />
      {website.portalId && (
        <p className="text-sm text-muted-foreground">
          {t('For website developers: sign-in calls to core send this portal’s token as')}{' '}
          <code>X-Portal-Token</code>
        </p>
      )}
    </FormCard>
  );
};
