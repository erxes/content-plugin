import {
  ChoiceField,
  SwitchField,
  TextareaField,
  TextField,
} from '~/components/SettingsFields.tsx';
import { SettingsGrid, SettingsSection } from '~/components/SettingsPage.tsx';
import { humanize } from '~/lib/format.ts';
import { POST_STATUSES } from '~/lib/posts.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));
const URL_FIELDS = [
  { value: 'id', label: 'Id' },
  { value: 'slug', label: 'Slug' },
  { value: 'number', label: 'Number' },
];

/** Name and addresses. */
export const GeneralSection = () => (
  <SettingsSection title="General" description="The website's name and where it is read.">
    <SettingsGrid>
      <TextField name="name" label="Name" />
      <TextField name="domain" label="Domain" />
    </SettingsGrid>
    <TextField
      name="publicUrl"
      label="Public URL"
      type="url"
      hint="Where the site is read, for links to posts."
    />
    <TextareaField name="description" label="Description" rows={2} />
  </SettingsSection>
);

/** What search engines show. */
export const SearchEnginesSection = () => (
  <SettingsSection title="Search engines" description="What search results show for the website.">
    <TextField name="metaTitle" label="SEO title" />
    <TextareaField name="metaDescription" label="SEO description" rows={2} />
  </SettingsSection>
);

/** How posts are published and addressed. */
export const PostsSection = () => (
  <SettingsSection title="Posts" description="How new posts start and where they are read.">
    <SettingsGrid columns={3}>
      <ChoiceField
        name="defaultPostStatus"
        label="Status of new posts"
        hint="For editors who can approve."
        choices={STATUS_CHOICES}
      />
      <ChoiceField name="postUrlField" label="Post addresses use" choices={URL_FIELDS} />
      <TextField name="postUrlPrefix" label="Post address prefix" hint="Such as /posts or /news." />
    </SettingsGrid>
    <SwitchField name="allowComments" label="Allow comments" hint="Readers can comment on posts." />
  </SettingsSection>
);
