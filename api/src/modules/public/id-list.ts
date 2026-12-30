import { z } from 'zod';

/** `a,b,c` in a query string. */
export const IdList = z
  .string()
  .max(5000)
  .transform((value) =>
    value
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  );

/** The rows in the order their ids were asked for; as they are when none were. */
export const inAskedOrder = <T extends { id: string }>(rows: T[], ids: string[] | undefined) => {
  if (!ids) return rows;

  const byId = new Map(rows.map((row) => [row.id, row]));

  return [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
};
