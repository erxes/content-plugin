import type { InferClientInputs, InferClientOutputs } from '@orpc/client';
import type { Client } from '@content/api';

/** What each procedure returns: `Outputs['posts']['get']`. */
export type Outputs = InferClientOutputs<Client>;

/** What each procedure takes: `Inputs['posts']['update']`. */
export type Inputs = InferClientInputs<Client>;

export type WebsiteSummary = Outputs['websites']['list'][number];

export type Website = Outputs['websites']['get'];

/** A file of a website's media library. */
export type LibraryFile = Outputs['files']['list']['files'][number];

/** A file core stores, as posts, pages and the website keep it. */
export type Attachment = NonNullable<Outputs['posts']['get']['post']['thumbnail']>;
