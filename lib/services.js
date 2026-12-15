// Shared production services: the mailer with its journal, the repository, the newsletter.
import { getSql, createRepository, createEmailJournal } from './db.js';
import { createMailer } from './email.js';
import { createNewsletter } from './newsletter/engine.js';

/** A mailer that records every message in email_messages when a database is configured. */
export function mailerFor(cfg, log = console) {
  return createMailer(cfg, fetch, log, cfg.databaseUrl ? createEmailJournal(getSql(cfg.databaseUrl)) : null);
}

export function newsletterFor(cfg, { mailer, log = console } = {}) {
  return createNewsletter({ sql: getSql(cfg.databaseUrl), cfg, mailer: mailer || mailerFor(cfg, log), log });
}

export const repositoryFor = (cfg) => createRepository(getSql(cfg.databaseUrl));
