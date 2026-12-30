import { LOG_REDACT } from '@erxes/plugin-sdk/logger';
import { type LoggerOptions, pino } from 'pino';
import { config, PLUGIN } from '#/config.ts';

const TOKEN_IN_ADDRESS = /([?&]token=)[^&]*/gu;

/**
 * Credentials and secret fields never reach a line: the list core's logger redacts, and the
 * portal token a portal's server sends. An address keeps all but the token a link carries, such as
 * a ZIP download's.
 */
export const loggerOptions: LoggerOptions = {
  name: PLUGIN,
  level: config.logLevel,
  redact: {
    paths: [...LOG_REDACT, 'req.headers["x-portal-token"]', 'req.query.token', 'req.url'],
    censor: (value, path) =>
      path.at(-1) === 'url' && typeof value === 'string'
        ? value.replace(TOKEN_IN_ADDRESS, '$1[Redacted]')
        : '[Redacted]',
  },
};

/** JSON logs on stdout. With OpenTelemetry on, each line carries its trace id. */
export const logger = pino(loggerOptions);
