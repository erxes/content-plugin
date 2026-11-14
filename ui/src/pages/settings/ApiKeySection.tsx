import { IconKey } from '@tabler/icons-react';
import { Button, CopyText } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { PageSection } from '../../components/ContentPage.tsx';
import { Field } from '../../components/Field.tsx';
import { dateTime } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { type KeyAccess, useApiKey } from './useApiKey.ts';

const ACCESS: { value: KeyAccess; label: string }[] = [
  { value: 'read', label: 'Read: published content only' },
  { value: 'write', label: 'Write: also add posts and content (server only)' },
];

const KeyState = ({ apiKey }: { apiKey: ReturnType<typeof useApiKey> }) => {
  const t = useT();
  const { key, shown } = apiKey;

  return (
    <>
      {key ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <IconKey className="size-4" />
          <span className="font-mono">{key.preview}</span>
          <span className="text-muted-foreground">
            {t('{{access}} access, made {{date}}', {
              access: t(key.access === 'write' ? 'Write' : 'Read'),
              date: dateTime(key.createdAt),
            })}
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t('This website has no API key.')}</p>
      )}
      {shown && (
        <div className="flex flex-col gap-1 rounded-md border bg-muted/40 p-3">
          <p className="text-sm font-medium">{t('Copy the key now: it is not shown again.')}</p>
          <CopyText value={shown} className="font-mono text-sm break-all">
            {shown}
          </CopyText>
        </div>
      )}
    </>
  );
};

/** The key a website's code calls `/public/v1` with. Only its preview is kept after it is shown. */
export const ApiKeySection = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const apiKey = useApiKey(websiteId);
  const [access, setAccess] = useState<KeyAccess>('read');

  return (
    <PageSection title={t('API key')}>
      <div className="flex flex-col gap-4 p-4">
        <KeyState apiKey={apiKey} />
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Access" className="w-80">
            <ChoiceSelect label="Access" value={access} choices={ACCESS} onChange={setAccess} />
          </Field>
          <Button disabled={apiKey.busy} onClick={() => apiKey.replace(access)}>
            {apiKey.key ? t('Replace key') : t('Create key')}
          </Button>
          {apiKey.key && (
            <Button variant="outline" disabled={apiKey.busy} onClick={apiKey.remove}>
              {t('Delete key')}
            </Button>
          )}
        </div>
      </div>
    </PageSection>
  );
};
