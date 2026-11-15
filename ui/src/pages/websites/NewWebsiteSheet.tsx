import { IconLanguage, IconLetterCase, IconWorld } from '@tabler/icons-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Input } from 'erxes-ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChoiceSelect } from '../../components/ChoiceSelect.tsx';
import { FormRow, FormSheet } from '../../components/FormSheet.tsx';
import { useErrorToast } from '../../lib/errors.ts';
import { LANGUAGE_NAMES, textOf } from '../../lib/format.ts';
import { websitePath } from '../../lib/website.ts';
import { orpc } from '../../orpc.ts';

const LANGUAGE_CHOICES = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({
  value,
  label,
}));

/** The default language pick, sent with the form as `language`. */
const LanguageField = () => {
  const [language, setLanguage] = useState('mn');

  return (
    <FormRow label="Default language" icon={IconLanguage}>
      <input type="hidden" name="language" value={language} />
      <ChoiceSelect
        label="Default language"
        value={language}
        choices={LANGUAGE_CHOICES}
        onChange={setLanguage}
      />
    </FormRow>
  );
};

/** Names a new website in the side panel and opens its posts. */
export const NewWebsiteSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation(
    orpc.websites.create.mutationOptions({
      onError: useErrorToast(),
      onSuccess: async (website) => {
        await queryClient.invalidateQueries({ queryKey: orpc.websites.key() });
        void navigate(websitePath(website.id, 'posts'));
      },
    }),
  );
  const save = (form: FormData) => {
    const language = textOf(form.get('language'));

    create.mutate({
      name: textOf(form.get('name')),
      domain: textOf(form.get('domain')),
      language,
      languages: [language],
    });
  };

  return (
    <FormSheet
      open={open}
      title="New website"
      description="Posts, pages and menus belong to one website."
      busy={create.isPending}
      onSubmit={save}
      onClose={onClose}
    >
      <FormRow id="website-name" label="Name" icon={IconLetterCase} required>
        <Input id="website-name" name="name" required />
      </FormRow>
      <FormRow id="website-domain" label="Domain" icon={IconWorld} hint="For example example.com">
        <Input id="website-domain" name="domain" />
      </FormRow>
      <LanguageField />
    </FormSheet>
  );
};
