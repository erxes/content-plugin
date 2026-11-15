import { IconKey, IconPlus, IconRefresh, IconShieldLock, IconTrash } from '@tabler/icons-react';
import { Button, CopyText } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { PageSection } from '~/components/ContentPage.tsx';
import { FormRow } from '~/components/FormSheet.tsx';
import { dateTime } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { type KeyAccess, useApiKey } from './useApiKey.ts';

const ACCESS: { value: KeyAccess; label: string }[] = [
  { value: 'read', label: 'Read: published content only' },
  { value: 'write', label: 'Write: also add posts and content (server only)' },
];

/**
 * The key a website's code calls `/public/v1` with. Only its preview is kept
 * after it is shown. It saves on its own buttons, apart from the page's Save.
 */
export const ApiKeySection = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const apiKey = useApiKey(websiteId);
  const { key, shown } = apiKey;
  const [access, setAccess] = useState<KeyAccess>('read');

  return (
    <PageSection
      title={t('API key')}
      actions={
        <>
          {key && (
            <Button variant="ghost" size="sm" disabled={apiKey.busy} onClick={apiKey.remove}>
              <IconTrash />
              {t('Delete key')}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            disabled={apiKey.busy}
            onClick={() => apiKey.replace(access)}
          >
            {key ? <IconRefresh /> : <IconPlus />}
            {key ? t('Replace key') : t('Create key')}
          </Button>
        </>
      }
    >
      <FormRow label="Key" icon={IconKey}>
        {key ? (
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{key.preview}</span>
            <span className="text-muted-foreground">
              {t('{{access}} access, made {{date}}', {
                access: t(key.access === 'write' ? 'Write' : 'Read'),
                date: dateTime(key.createdAt),
              })}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">{t('This website has no API key.')}</span>
        )}
      </FormRow>
      {shown && (
        <FormRow label="New key" icon={IconKey} hint="Copy the key now: it is not shown again.">
          <CopyText value={shown} className="font-mono break-all">
            {shown}
          </CopyText>
        </FormRow>
      )}
      <FormRow label="Access" icon={IconShieldLock} hint="For the next key you create.">
        <ChoiceSelect label="Access" value={access} choices={ACCESS} onChange={setAccess} />
      </FormRow>
    </PageSection>
  );
};
