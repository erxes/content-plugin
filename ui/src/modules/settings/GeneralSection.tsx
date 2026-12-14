import {
  ChoiceField,
  SwitchField,
  TextareaField,
  TextInputField,
} from '~/components/FormFields.tsx';
import { FormGrid, FormCard } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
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
  <FormCard title="Website details" description="The website's name and where it is read.">
    <FormGrid>
      <TextInputField name="name" label="Name" />
      <TextInputField name="domain" label="Domain" />
    </FormGrid>
    <TextInputField
      name="publicUrl"
      label="Public URL"
      type="url"
      hint="Where the site is read, for links to posts."
    />
    <TextInputField
      name="previewUrl"
      label="Preview page"
      type="url"
      hint="The site's page that shows drafts, such as https://news.mn/api/preview. Preview opens it with the post's token and address."
    />
    <TextareaField name="description" label="Description" rows={2} />
  </FormCard>
);

/** What search engines show. */
export const SearchEnginesSection = () => (
  <FormCard title="Search engines" description="What search results show for the website.">
    <TextInputField name="metaTitle" label="SEO title" />
    <TextareaField name="metaDescription" label="SEO description" rows={2} />
    <FormGrid>
      <ImageField
        name="metaImage"
        label="Share image"
        hint="Shown where a link to the website is shared."
      />
    </FormGrid>
  </FormCard>
);

/** The website's logo and the icon browsers show for it. */
export const AppearanceSection = () => (
  <FormCard title="Appearance" description="The website's logo and the icon browser tabs show.">
    <FormGrid>
      <ImageField name="siteLogo" label="Logo" />
      <ImageField name="favicon" label="Favicon" hint="A square image, at least 48 by 48 pixels." />
    </FormGrid>
  </FormCard>
);

/** How posts are published and addressed. */
export const PostsSection = () => (
  <FormCard title="Posts" description="How new posts start and where they are read.">
    <FormGrid columns={3}>
      <ChoiceField
        name="defaultPostStatus"
        label="Status of new posts"
        hint="For editors who can approve."
        choices={STATUS_CHOICES}
      />
      <ChoiceField name="postUrlField" label="Post addresses use" choices={URL_FIELDS} />
      <TextInputField
        name="postUrlPrefix"
        label="Post address prefix"
        hint="Such as /posts or /news."
      />
    </FormGrid>
    <SwitchField name="allowComments" label="Allow comments" hint="Readers can comment on posts." />
  </FormCard>
);
