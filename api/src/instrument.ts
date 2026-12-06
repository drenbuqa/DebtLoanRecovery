import * as Sentry from '@sentry/node';

Sentry.init({
  dsn: process.env.SENTRY_DSN ?? 'https://25559435c49a1afeb3355dfac5ca3925@o4512551971586048.ingest.de.sentry.io/4512552018706512',
  environment: process.env.NODE_ENV ?? 'development',
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
});
