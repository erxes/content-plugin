import { useT } from '../lib/i18n.ts';

/** For text rendered from module-level definitions, outside a component. */
export const T = ({ children }: { children: string }) => {
  const t = useT();

  return <>{t(children)}</>;
};
