import { type LoggerOptions, pino } from 'pino';
import { config, PLUGIN } from '#/config.ts';

/** The member's session token, the website key and cookies never reach a log line. */
export const loggerOptions: LoggerOptions = {
  name: PLUGIN,
  level: config.logLevel,
  redact: [
    'req.headers.authorization',
    'req.headers["x-api-key"]',
    'req.headers.cookie',
    'res.headers["set-cookie"]',
  ],
};

/** JSON logs on stdout. With OpenTelemetry on, each line carries its trace id. */
export const logger = pino(loggerOptions);
