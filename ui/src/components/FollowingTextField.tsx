import { Form, Input, Textarea } from 'erxes-ui';
import { FormField } from './FormFields.tsx';

type Props = Parameters<typeof FormField>[0];

/**
 * Text that reads `source`, such as the post's title, until it is changed. The form keeps it
 * empty while it follows, which is how the website reads it, so it keeps following when the
 * source changes; emptied, it follows again.
 */
export const FollowingTextField = ({
  source,
  rows,
  ...props
}: Omit<Props, 'render'> & {
  source: string;
  /** A textarea of this many rows; an input without. */
  rows?: number;
}) => (
  <FormField
    {...props}
    render={(field) => {
      const own = typeof field.value === 'string' ? field.value : '';
      const change = (text: string) => field.onChange(text === source ? '' : text);

      return (
        <Form.Control>
          {rows ? (
            <Textarea
              rows={rows}
              value={own || source}
              onChange={(event) => change(event.target.value)}
            />
          ) : (
            <Input value={own || source} onChange={(event) => change(event.target.value)} />
          )}
        </Form.Control>
      );
    }}
  />
);
