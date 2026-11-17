import { coreClient, OWNER_STATE, pluginClient, test as setup } from './fixtures.ts';
import { OWNER, WEBSITE } from './owner.ts';

// First-run setup on the fresh database, through the endpoint core's setup screen calls.
setup(
  'the owner creates the organisation and a website',
  async ({ request, baseURL, pluginURL }) => {
    const api = coreClient(request, baseURL);

    const { required } = await api.auth.setupStatus();

    // A rerun on the same database signs in as the owner it made before.
    if (required) await api.auth.setup(OWNER);
    else await api.auth.signIn({ email: OWNER.email, password: OWNER.password });

    await api.auth.onboarded({ language: 'en' });
    await request.storageState({ path: OWNER_STATE });

    // The website every spec works in, once.
    const content = await pluginClient(request, baseURL, pluginURL);
    const websites = (await content.websites.list()).data;

    if (!websites.some((website) => website.name === WEBSITE.name)) {
      await content.websites.create(WEBSITE);
    }
  },
);
