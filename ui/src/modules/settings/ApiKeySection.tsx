import { IconPlus, IconRefresh, IconTrash } from '@tabler/icons-react';
import { Button, CopyText } from 'erxes-ui';
import { useState } from 'react';
import { ChoiceSelect } from '~/components/ChoiceSelect.tsx';
import { SettingsValue } from '~/components/SettingsFields.tsx';
import { SettingsGrid, SettingsSection } from '~/components/SettingsPage.tsx';
import { dateTime } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { type KeyAccess, useApiKey } from './useApiKey.ts';

const ACCESS: { value: KeyAccess; label: string }[] = [
  { value: 'read', label: 'Read: published content only' },
  { value: 'write', label: 'Write: also add posts and content (server only)' },
];

/**
 * The key a website's code calls `/public/v1` with. Only its preview is kept
 * after it is shown. Its buttons act at once, after a confirmation, apart
 * from the form's Save.
 */
export const ApiKeySection = ({ websiteId }: { websiteId: string }) => {
  const t = useT();
  const apiKey = useApiKey(websiteId);
  const { key, shown } = apiKey;
  const [access, setAccess] = useState<KeyAccess>('read');

  return (
    <SettingsSection
      title="API key"
      description="What the website's code calls the content API with."
      actions={
        <>
          {key && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={apiKey.busy}
              onClick={apiKey.remove}
            >
              <IconTrash />
              {t('Delete key')}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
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
      <SettingsGrid>
        <SettingsValue label="Key">
          {key ? (
            <span className="flex flex-col gap-1">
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
        </SettingsValue>
        <SettingsValue label="Access">
          <ChoiceSelect label="Access" value={access} choices={ACCESS} onChange={setAccess} />
          <p className="mt-1.5 text-muted-foreground">{t('For the next key you create.')}</p>
        </SettingsValue>
      </SettingsGrid>
      {shown && (
        <output className="flex flex-col gap-2 text-sm">
          <span>{t('Copy the key now: it is not shown again.')}</span>
          <CopyText value={shown}>
            <code className="break-all">{shown}</code>
          </CopyText>
        </output>
      )}
    </SettingsSection>
  );
};
