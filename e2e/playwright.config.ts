import { defineConfig, devices } from '@playwright/test';
import { OWNER_STATE, type PluginOptions } from './fixtures.ts';

// The stack under test: deploy/docker-compose.yml, as CI starts it. A local run on other
// ports sets E2E_BASE_URL and E2E_PLUGIN_URL to the stack's UI_PORT and CONTENT_PORT.
// E2E_NO_NETLINK is e2e/no-netlink.c built, which CI preloads into Chromium; it says why.
const { CI, E2E_BASE_URL, E2E_PLUGIN_URL, E2E_NO_NETLINK } = process.env;

const pluginURL = E2E_PLUGIN_URL ?? 'http://localhost:3399';

/**
 * Daily flows in Chromium against core's web with this plugin installed, on a fresh
 * database. The setup project creates the organisation through core's API; every spec
 * reuses its owner session. Each flow runs in the light and the dark theme, so axe
 * checks contrast in both.
 */
export default defineConfig<object, PluginOptions>({
  testDir: '.',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: Boolean(CI),
  workers: CI ? 4 : 2,
  reporter: CI ? [['github'], ['list']] : 'list',
  // A cold page loads core's shell, its session and plugin list, then this plugin's remote:
  // with every worker loading at once that passes Playwright's default 5 s.
  expect: { timeout: 15_000 },
  // A daily flow loads two or three pages and runs axe on each; on four busy CI workers that
  // passes Playwright's default 30 s.
  timeout: 60_000,
  use: {
    baseURL: E2E_BASE_URL ?? 'http://localhost:8080',
    pluginURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'setup', testMatch: 'owner.setup.ts' },
    ...(['light', 'dark'] as const).map((colorScheme) => ({
      name: colorScheme,
      dependencies: ['setup'],
      use: {
        ...devices['Desktop Chrome'],
        colorScheme,
        storageState: OWNER_STATE,
        // The manifest gives browsers the plugin as http://content:<port>, its name
        // on the stack's network; the stack publishes it on this host.
        launchOptions: {
          args: ['--host-resolver-rules=MAP content 127.0.0.1'],
          env: E2E_NO_NETLINK ? { ...process.env, LD_PRELOAD: E2E_NO_NETLINK } : undefined,
        },
      },
    })),
  ],
});
