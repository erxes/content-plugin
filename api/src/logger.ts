import { LOG_REDACT } from '@erxes/plugin-sdk/logger';
import { type LoggerOptions, pino } from 'pino';
import { config, PLUGIN } from '#/config.ts';

/**
 * Credentials and secret fields never reach a line: the list core's logger redacts, and the
 * portal token a portal's server sends.
 */
export const loggerOptions: LoggerOptions = {
  name: PLUGIN,
  level: config.logLevel,
  redact: [...LOG_REDACT, 'req.headers["x-portal-token"]'],
};

/** JSON logs on stdout. With OpenTelemetry on, each line carries its trace id. */
export const logger = pino(loggerOptions);
