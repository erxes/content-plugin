import { ORPCError } from '@orpc/server';
import { z } from 'zod';
import { core } from '#/core.ts';
import { namedInPublished } from './published.ts';
import { siteCallsCore } from './site.ts';

/** A core product id as the website sends it. */
const ProductId = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{1,100}$/u);

const ProductIds = z.object({
  ids: z
    .string()
    .transform((text) => [...new Set(text.split(',').filter(Boolean))])
    .pipe(z.array(ProductId).min(1).max(50)),
});

/** A product as websites see it: core's, without its internal fields. Prices are integers. */
const PublicProduct = z.object({
  id: z.string(),
  kind: z.enum(['goods', 'service']),
  name: z.string(),
  code: z.string().nullable(),
  description: z.string().nullable(),
  unit: z.string(),
  price: z.number().int(),
  currency: z.string(),
});

/** How a products field's value names a product in the content's JSON: the id, quoted. */
const productMention = (id: string) => JSON.stringify(id);

/** Core refused: the organisation has not approved the plugin reading its products yet. */
const scopeMissing = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 'SCOPE_REQUIRED';

const lookup = async (orgId: string, ids: string[]) => {
  try {
    return (await core.forOrg(orgId).products.lookup({ ids: ids.join(',') })).data;
  } catch (error) {
    if (!scopeMissing(error)) throw error;

    throw new ORPCError('SERVICE_UNAVAILABLE', {
      message: "The organisation's owner has not approved the content plugin reading products yet",
    });
  }
};

const productsByIds = siteCallsCore
  .route({
    method: 'GET',
    path: '/products',
    summary: 'Products by id, for products custom fields',
    description:
      "Core's products that published content names, in the order asked; others and archived ones are left out. Prices are integers in the currency's smallest unit.",
  })
  .input(ProductIds)
  .output(z.array(PublicProduct))
  .handler(async ({ input, context: { site } }) => {
    const named = await namedInPublished(site.orgId, input.ids.map(productMention), 'product');
    const ids = input.ids.filter((id) => named.has(productMention(id)));

    if (!ids.length) return [];

    const byId = new Map((await lookup(site.orgId, ids)).map((product) => [product.id, product]));

    return ids.flatMap((id) => {
      const product = byId.get(id);

      return product?.status === 'active' ? [PublicProduct.parse(product)] : [];
    });
  });

export const publicProducts = { products: { byIds: productsByIds } };
