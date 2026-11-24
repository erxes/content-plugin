import { type Icon, IconLink, IconLetterCase, IconPlug, IconWorld } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Input, RadioGroup, Spinner, Textarea } from 'erxes-ui';
import type { ComponentType, ReactNode } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { useT } from '~/i18n/i18n.ts';
import type { Inputs } from '~/lib/types.ts';
import { orpc, PLUGIN } from '~/orpc.ts';

/** What the API takes: a portal made in Settings › Portals, or a new one. */
type PortalChoice = Inputs['websites']['setPortal']['portal'];

type Kind = 'new' | 'existing' | 'none';

/** The chooser as the member left it; `name` null follows the website's name. */
export interface PortalDraft {
  kind: Kind;
  portalId: string;
  name: string | null;
  origins: string;
}

export const NEW_PORTAL: PortalDraft = { kind: 'new', portalId: '', name: null, origins: '' };

/**
 * A web address as core takes it (its `WebOrigin`): `https://host[:port]`, or `http://localhost`
 * while developing. The API checks it with core's own schema.
 */
const ORIGIN =
  /^(https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+|http:\/\/(localhost|127\.0\.0\.1))(:\d{1,5})?$/u;

/** The web addresses typed one per line, lower-case, each once. */
const originsOf = (text: string) => [
  ...new Set(
    text
      .split('\n')
      .map((line) => line.trim().toLowerCase())
      .filter(Boolean),
  ),
];

/** What is wrong with the typed web addresses, as English source text. */
const originsProblem = (text: string) => {
  const origins = originsOf(text);

  if (!origins.every((origin) => ORIGIN.test(origin)))
    return 'Each line is a web address, such as https://blog.example.com';

  return origins.length > 20 ? 'At most 20 web addresses' : undefined;
};

/** The choice to send, or what still needs doing (English source text). */
export const portalChoiceOf = (
  draft: PortalDraft,
  defaultName: string,
): { choice?: PortalChoice; problem?: string } => {
  if (draft.kind === 'none') return {};

  if (draft.kind === 'existing')
    return draft.portalId
      ? { choice: { kind: 'existing', portalId: draft.portalId } }
      : { problem: 'Pick a portal' };

  const name = (draft.name ?? defaultName).trim();
  const problem = originsProblem(draft.origins);

  if (!name) return { problem: 'Name the portal' };

  return problem
    ? { problem }
    : { choice: { kind: 'new', name, origins: originsOf(draft.origins) } };
};

/** One labelled control, laid out the way the form around the chooser lays out its fields. */
export type PortalRow = ComponentType<{
  id?: string;
  /** English source text, as `error` and a text `hint`. */
  label: string;
  icon: Icon;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}>;

const isKind = (value: unknown): value is Kind =>
  value === 'new' || value === 'existing' || value === 'none';

const KINDS: { value: Kind; label: string }[] = [
  { value: 'new', label: 'New portal' },
  { value: 'existing', label: 'Existing portal' },
  { value: 'none', label: 'No portal yet' },
];

/** The organisation's portals with no website on them; nothing to pick while they load. */
const ExistingPortal = ({
  value,
  onChange,
  Row,
}: {
  value: string;
  onChange: (portalId: string) => void;
  Row: PortalRow;
}) => {
  const t = useT();
  const query = useQuery(orpc.websites.portals.queryOptions());

  const free = (query.data ?? [])
    .filter((portal) => !portal.plugins.includes(PLUGIN))
    .map((portal) => ({ value: portal.id, label: portal.name }));

  const status = query.isPending ? (
    <Spinner size="sm" />
  ) : query.isError ? (
    <p className="text-sm text-destructive">{t('Portals could not be loaded.')}</p>
  ) : free.length ? null : (
    <p className="text-sm text-muted-foreground">
      {t('Every portal has a website on it. Make another in Settings › Portals.')}
    </p>
  );

  return (
    <Row label="Portal to join" icon={IconLink}>
      {status ?? (
        <ChoiceSelect
          label="Portal to join"
          value={value}
          choices={free}
          onChange={onChange}
          placeholder="Pick a portal"
        />
      )}
    </Row>
  );
};

/**
 * Where the website's customers sign in: a new portal (named after the website unless the member
 * renames it, with the web addresses its pages run on), a portal made in Settings › Portals that
 * has no website on it, or, with `allowNone`, none yet.
 */
export const PortalChoiceField = ({
  value,
  onChange,
  defaultName,
  allowNone = false,
  idPrefix,
  Row,
}: {
  value: PortalDraft;
  onChange: (draft: PortalDraft) => void;
  /** The new portal's name until the member types one: the website's. */
  defaultName: string;
  allowNone?: boolean;
  /** Makes the controls' ids unique on the page. */
  idPrefix: string;
  Row: PortalRow;
}) => {
  const t = useT();
  const kinds = allowNone ? KINDS : KINDS.filter((kind) => kind.value !== 'none');

  return (
    <>
      <Row label="Portal" icon={IconPlug}>
        <RadioGroup
          aria-label={t('Portal')}
          value={value.kind}
          onValueChange={(kind) => {
            if (isKind(kind)) onChange({ ...value, kind });
          }}
        >
          {kinds.map((kind) => (
            <label key={kind.value} className="flex items-center gap-2 text-sm">
              <RadioGroup.Item value={kind.value} />
              {t(kind.label)}
            </label>
          ))}
        </RadioGroup>
      </Row>
      {value.kind === 'existing' && (
        <ExistingPortal
          value={value.portalId}
          onChange={(portalId) => onChange({ ...value, portalId })}
          Row={Row}
        />
      )}
      {value.kind === 'new' && (
        <>
          <Row id={`${idPrefix}-portal-name`} label="Portal name" icon={IconLetterCase}>
            <Input
              id={`${idPrefix}-portal-name`}
              value={value.name ?? defaultName}
              maxLength={200}
              onChange={(event) => onChange({ ...value, name: event.target.value })}
            />
          </Row>
          <Row
            id={`${idPrefix}-portal-origins`}
            label="Web addresses"
            icon={IconWorld}
            hint={
              <>
                {t('One per line, such as')} <code>https://shop.example.mn</code>
              </>
            }
            error={originsProblem(value.origins)}
          >
            <Textarea
              id={`${idPrefix}-portal-origins`}
              rows={3}
              value={value.origins}
              onChange={(event) => onChange({ ...value, origins: event.target.value })}
            />
          </Row>
        </>
      )}
    </>
  );
};
