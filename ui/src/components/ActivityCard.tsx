import { RecordTimeline } from 'erxes-ui';
import { FormCard } from './FormPage.tsx';

/**
 * Core's timeline of a record that opens in its own editor (a post, a page): what happened to
 * it, with notes, as on its Activity tab. `type` is the manifest's `timelines` type.
 */
export const ActivityCard = ({ type, id }: { type: string; id: string }) => (
  <FormCard title="Activity" description="What happened to it, and notes on it.">
    <RecordTimeline type={type} id={id} />
  </FormCard>
);
