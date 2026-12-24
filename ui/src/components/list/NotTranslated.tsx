import { Badge } from 'erxes-ui';
import { useT } from '~/i18n/i18n.ts';

/**
 * A muted red label after a row's title when it has no text in the language the list is read in.
 * It never shrinks: a long title truncates first, so the label stays in view.
 */
export const NotTranslated = () => (
  <Badge variant="destructive" className="shrink-0">
    {useT()('not translated')}
  </Badge>
);
