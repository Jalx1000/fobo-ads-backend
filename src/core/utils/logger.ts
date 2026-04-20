import winston from 'winston';

const { combine, timestamp, printf, colorize } = winston.format;

const myFormat = printf(({ level, message, timestamp, ...meta }) => {
  let metaStr = '';
  if (Object.keys(meta).length) {
    try {
      metaStr = JSON.stringify(meta, (key, value) => {
        if (key === 'req' || key === 'res' || key === 'socket' || key === 'agent') return undefined;
        return value;
      }, 2);
    } catch (e) {
      metaStr = '[Circular or Large Data]';
    }
  }
  return `${timestamp} [${level}]: ${message} ${metaStr}`;
});

export const logger = winston.createLogger({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  format: combine(
    colorize(),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    myFormat
  ),
  transports: [new winston.transports.Console()],
});
