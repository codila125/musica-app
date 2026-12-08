import type { CaughtError } from '@/features/crash-report/crash-report.types';
import { redactSensitiveText } from '@/features/crash-report/redact-sensitive-text';
import type { AppEnvironment } from '@/lib/app-environment';

export const SUPPORT_EMAIL_ADDRESS = 'psb@psbaral.com.np';

export type ErrorReport = { readonly subject: string; readonly body: string };

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return error.message === '' ? error.name : `${error.name}: ${error.message}`;
}

function describeStack(error: unknown): string {
  if (error instanceof Error && error.stack) return error.stack;
  return 'unavailable';
}

export function buildErrorReport(input: {
  readonly caught: CaughtError;
  readonly environment: AppEnvironment;
}): ErrorReport {
  const { caught, environment } = input;
  const appVersion = environment.appVersion ?? 'unknown';
  const body = [
    'Musica error report',
    '',
    `Error: ${redactSensitiveText(describeError(caught.error))}`,
    `Time: ${caught.occurredAt.toISOString()}`,
    `App version: ${appVersion}`,
    `Update: ${environment.updateId ?? 'embedded'}`,
    `Channel: ${environment.channel ?? 'none'}`,
    `OS: ${environment.platformName} ${environment.platformVersion}`,
    '',
    'Stack:',
    redactSensitiveText(describeStack(caught.error)),
  ].join('\n');
  return { subject: `Musica error report ${appVersion}`, body };
}

export function mailDraftUrl(report: ErrorReport): string {
  const subject = encodeURIComponent(report.subject);
  const body = encodeURIComponent(report.body);
  return `mailto:${SUPPORT_EMAIL_ADDRESS}?subject=${subject}&body=${body}`;
}
