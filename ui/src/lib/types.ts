import type { InferClientInputs, InferClientOutputs } from '@orpc/client';
import type { Client } from '@content/api';

/** What each procedure returns: `Outputs['posts']['get']`. */
export type Outputs = InferClientOutputs<Client>;

/** What each procedure takes: `Inputs['posts']['update']`. */
export type Inputs = InferClientInputs<Client>;

export type WebsiteSummary = Outputs['websites']['list']['data'][number];

export type Website = Outputs['websites']['get'];
