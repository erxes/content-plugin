import { IconPlus } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Button, Label, Skeleton, Switch, Table, useOpenRecord } from 'erxes-ui';
import { useId } from 'react';
import { FormCard } from '~/components/FormPage.tsx';
import { useT } from '~/i18n/i18n.ts';
import { useAccess } from '~/lib/access.tsx';
import { PLACEMENT_TYPE } from '~/lib/records.ts';
import type { Website } from '~/lib/types.ts';
import { orpc } from '~/orpc.ts';
import { useSaveNow } from './WebsiteApiSection.tsx';

/** The switch: off hides banners here and stops the website API serving them. */
const SwitchCard = ({ website }: { website: Website }) => {
  const t = useT();
  const id = useId();
  const { saving, bannersEnabled, save } = useSaveNow(website);

  return (
    <FormCard
      title="Banners"
      description="Ads and announcements the website shows in its placements, with their views and clicks."
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <Label htmlFor={id}>{t('Banners on')}</Label>
          <span className="text-xs text-muted-foreground">
            {t('Off hides Banners here, and the website gets none at once.')}
          </span>
        </div>
        <Switch
          id={id}
          checked={bannersEnabled}
          disabled={saving}
          onCheckedChange={(on) => save({ bannersEnabled: on })}
        />
      </div>
    </FormCard>
  );
};

const sizeOf = (width: number | null, height: number | null) =>
  width && height ? `${width} × ${height}` : '';

/** The website's placements; each opens in core's side panel. */
const PlacementsCard = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const { can } = useAccess();
  const { open, openNew } = useOpenRecord();

  const { data, isPending } = useQuery(
    orpc.bannerPlacements.list.queryOptions({ input: { websiteId } }),
  );

  const add = () => openNew(PLACEMENT_TYPE, { websiteId });

  return (
    <FormCard
      title="Placements"
      description="The slots on the website that banners fill. The website asks for a slot's banners by its code."
      actions={
        can('banner.manage') && (
          <Button type="button" variant="outline" size="sm" onClick={add}>
            <IconPlus />
            {t('New placement')}
          </Button>
        )
      }
    >
      {isPending && <Skeleton className="h-24 w-full" />}
      {data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t('No placements yet. Add one for each place the website shows banners.')}
        </p>
      )}
      {data && data.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.Head>{t('Name')}</Table.Head>
                <Table.Head>{t('Code')}</Table.Head>
                <Table.Head>{t('Size')}</Table.Head>
                <Table.Head>{t('Shows')}</Table.Head>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {data.map((placement) => (
                <Table.Row key={placement.id}>
                  <Table.Cell>
                    <button
                      type="button"
                      className="font-medium hover:underline"
                      onClick={() => open({ contentType: PLACEMENT_TYPE, contentId: placement.id })}
                    >
                      {placement.name}
                    </button>
                  </Table.Cell>
                  <Table.Cell>
                    <code className="text-xs">{placement.code}</code>
                  </Table.Cell>
                  <Table.Cell>
                    <span className="tabular-nums">
                      {sizeOf(placement.width, placement.height)}
                    </span>
                  </Table.Cell>
                  <Table.Cell>
                    {t(placement.rotation === 'random' ? 'One by weight' : 'All')}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      )}
    </FormCard>
  );
};

/** `settings/banners`: the switch, and the placements once banners are on. Each saves at once. */
export const BannersSection = ({ website }: { website: Website }) => (
  <>
    <SwitchCard website={website} />
    {website.bannersEnabled && <PlacementsCard websiteId={website.id} />}
  </>
);
