import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Dialog, Input } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { Field } from '../../components/Field.tsx';
import { useErrorToast } from '../../lib/errors.ts';
import { LANGUAGE_NAMES } from '../../lib/format.ts';
import { useT } from '../../lib/i18n.ts';
import { websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';

const LANGUAGE_CHOICES = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({
  value,
  label,
}));

/** Names a new website and opens its posts. */
export const NewWebsiteDialog = ({ onClose }: { onClose: () => void }) => {
  const t = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [language, setLanguage] = useState('mn');
  const create = useMutation(
    orpc.websites.create.mutationOptions({
      onError: useErrorToast(),
      onSuccess: async (website) => {
        await queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
        void navigate(websitePath(website.id, 'posts'));
      },
    }),
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Content className="max-w-md">
        <form
          action={() => create.mutate({ name, domain, language, languages: [language] })}
          className="flex flex-col gap-4"
        >
          <Dialog.Header>
            <Dialog.Title>{t('New website')}</Dialog.Title>
            <Dialog.Description>
              {t('Posts, pages and menus belong to one website.')}
            </Dialog.Description>
          </Dialog.Header>
          <Field id="website-name" label="Name">
            <Input
              id="website-name"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field id="website-domain" label="Domain" description="For example example.com">
            <Input
              id="website-domain"
              value={domain}
              onChange={(event) => setDomain(event.target.value)}
            />
          </Field>
          <Field label="Default language">
            <ChoiceSelect
              label="Default language"
              value={language}
              choices={LANGUAGE_CHOICES}
              onChange={setLanguage}
            />
          </Field>
          <Dialog.Footer>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('Cancel')}
            </Button>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              {t('Create')}
            </Button>
          </Dialog.Footer>
        </form>
      </Dialog.Content>
    </Dialog>
  );
};
