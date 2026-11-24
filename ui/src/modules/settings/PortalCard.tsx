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

/** The chooser's fields, each with its label above it, as a settings card lays them out. */
const StackedRow: PortalRow = ({ id, label, hint, error, children }) => {
  const t = useT();

  return (
    <div className="space-y-1.5">
      {id ? (
        <Label htmlFor={id}>{t(label)}</Label>
      ) : (
        <p className="text-sm font-medium">{t(label)}</p>
      )}
      {children}
      {hint && (
        <p className="text-sm text-muted-foreground">{typeof hint === 'string' ? t(hint) : hint}</p>
      )}
      {error && <p className="text-sm text-destructive-text">{t(error)}</p>}
    </div>
  );
};

/** Puts the website on a portal made in Settings › Portals, or on a new one. */
const PortalChooser = ({ website, onDone }: { website: Website; onDone?: () => void }) => {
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
        idPrefix="website-api"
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

/** The portal's name as core has it; a spinner while it loads, nothing when core can't say. */
const PortalName = ({ portalId }: { portalId: string }) => {
  const query = useQuery(orpc.websites.portals.queryOptions());
  const portal = query.data?.find((item) => item.id === portalId);

  if (query.isPending) return <Spinner size="sm" />;

  return portal ? <p className="font-medium">{portal.name}</p> : null;
};

/** A value to copy, in monospace. */
export const Copyable = ({ value }: { value: string }) => (
  <CopyText value={value}>
    <code className="break-all">{value}</code>
  </CopyText>
);

/** The portal the website is on, where it is managed, and moving the website to another. */
const CurrentPortal = ({ website, portalId }: { website: Website; portalId: string }) => {
  const t = useT();
  const [changing, setChanging] = useState(false);

  return (
    <>
      <FormValue label="Portal">
        <PortalName portalId={portalId} />
      </FormValue>
      <FormValue label="Portal ID">
        <Copyable value={portalId} />
      </FormValue>
      <p className="text-sm">
        <Link to={portalPage(portalId)} className="font-medium text-primary-text underline">
          {t('Open in Settings › Portals')}
        </Link>
      </p>
      {changing ? (
        <PortalChooser website={website} onDone={() => setChanging(false)} />
      ) : (
        <Button type="button" size="sm" variant="outline" onClick={() => setChanging(true)}>
          {t('Change portal')}
        </Button>
      )}
    </>
  );
};

/** Card 2 of the Website API page: the portal customers sign in to, or picking one. */
export const PortalCard = ({ website }: { website: Website }) => {
  const t = useT();

  return (
    <FormCard
      title="Portal"
      description="Where customers sign in. Every plugin on the portal shares one sign-in."
    >
      {website.portalId ? (
        <CurrentPortal website={website} portalId={website.portalId} />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {t(
              "No portal yet. Customers can't sign in and the website API has no portal keys until you pick one.",
            )}
          </p>
          <PortalChooser website={website} />
        </>
      )}
    </FormCard>
  );
};
