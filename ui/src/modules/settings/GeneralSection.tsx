import { useWatch } from 'react-hook-form';
import {
  ChoiceField,
  SwitchField,
  TextareaField,
  TextInputField,
} from '~/components/FormFields.tsx';
import { PickField, TextListField } from '~/components/ListFields.tsx';
import { FormGrid, FormCard } from '~/components/FormPage.tsx';
import { ImageField } from '~/components/media/ImageFields.tsx';
import { humanize } from '~/lib/format.ts';
import { useT } from '~/i18n/i18n.ts';
import { useNewsroom } from '~/lib/website.ts';
import { POST_STATUSES, REACTIONS } from '~/lib/posts.ts';
import { POST_LIST_SIZES, type WebsiteSettingsValues } from './websiteSettings.ts';

const STATUS_CHOICES = POST_STATUSES.map((value) => ({ value, label: humanize(value) }));

const PAGING_CHOICES = [
  { value: 'scroll', label: 'As you scroll' },
  { value: 'pages', label: 'Page by page' },
];

const URL_FIELDS = [
  { value: 'id', label: 'Id' },
  { value: 'slug', label: 'Slug' },
  { value: 'number', label: 'Number' },
];

/** What each website type is, for the type choice. */
export const KIND_CHOICES = [
  { value: 'site', label: 'Company website' },
  { value: 'news', label: 'News website' },
];

/** Name, type and addresses. */
export const GeneralSection = () => (
  <FormCard title="Website details" description="The website's name and where it is read.">
    <FormGrid>
      <TextInputField name="name" label="Name" />
      <TextInputField name="domain" label="Domain" />
    </FormGrid>
    <ChoiceField
      name="kind"
      label="Website type"
      hint="A news website adds the review step, banners, the watermark, the dateline and the full reports. Changing it hides or shows them; nothing is deleted."
      choices={KIND_CHOICES}
    />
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
      hint="The full address of the site's page that shows drafts. Preview opens it with the post's token and address."
    />
    <TextareaField name="description" label="Description" rows={2} />
  </FormCard>
);

/** What search engines and shared links show. */
export const SearchEnginesSection = () => (
  <FormCard
    title="SEO & sharing"
    description="What search results and shared links show for the website."
  >
    <FormGrid>
      <TextInputField name="metaTitle" label="SEO title" />
      <TextInputField
        name="shortTitle"
        label="Short title"
        hint="A short name, such as for the browser tab or the website's app."
      />
    </FormGrid>
    <TextareaField name="metaDescription" label="SEO description" rows={2} />
    <TextListField
      name="metaKeywords"
      label="SEO keywords"
      placeholder="Type a keyword, then press Enter"
    />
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

/** How posts are published and addressed, and how readers react to them. */
export const PostsSection = () => {
  const t = useT();
  const newsroom = useNewsroom();

  const allowComments = useWatch<WebsiteSettingsValues, 'allowComments'>({
    name: 'allowComments',
  });

  return (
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
          hint="Such as /posts, or /{language}/article for a language in the address."
        />
      </FormGrid>
      <SwitchField
        name="allowComments"
        label="Allow comments"
        hint="Visitors can comment on posts. A post can turn it off for itself."
      />
      {allowComments && (
        <>
          <SwitchField
            name="commentApproval"
            label="Approve comments first"
            hint="On, a comment waits in Comments until someone approves it."
          />
          <SwitchField
            name="guestComments"
            label="Comment without signing in"
            hint="Anyone can comment with only a name. Off, only signed-in customers can."
          />
        </>
      )}
      <PickField
        name="postReactions"
        label="Reactions on posts"
        hint="What readers may leave on a post that doesn't set its own."
        items={REACTIONS.map((value) => ({ value, label: t(humanize(value)) }))}
        placeholder="Pick reactions"
      />
      <FormGrid>
        <ChoiceField
          name="postListPaging"
          label="Post list loads"
          hint="Page by page shows page buttons under the list."
          choices={PAGING_CHOICES}
        />
        <ChoiceField
          name="postListPerPage"
          label="Posts per page"
          hint="When the post list loads page by page."
          choices={POST_LIST_SIZES.map((value) => ({ value, label: value }))}
        />
        {newsroom && (
          <TextInputField
            name="postDateline"
            label="Dateline"
            placeholder={t('City, {date} /Agency/.')}
            hint="A new post starts with it, in bold; {date} is today. Empty: none."
          />
        )}
        <TextInputField
          name="categoryUrl"
          label="Category address"
          placeholder="/category/{slug}"
          hint="Where menus link a category: {id} or {slug} is its. A menu entry with several categories repeats ?categoryId={id}."
        />
      </FormGrid>
    </FormCard>
  );
};
