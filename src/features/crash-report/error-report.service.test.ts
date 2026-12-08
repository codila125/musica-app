import { describe, expect, it } from 'bun:test';

import type { AppEnvironment } from '@/lib/app-environment';

import { buildErrorReport, mailDraftUrl, SUPPORT_EMAIL_ADDRESS } from './error-report.service';

const OCCURRED_AT = new Date('2026-12-08T09:30:00.000Z');

function makeEnvironment(overrides: Partial<AppEnvironment> = {}): AppEnvironment {
  return {
    appVersion: '1.4.0',
    updateId: 'update-1',
    channel: 'production',
    platformName: 'ios',
    platformVersion: '18.2',
    ...overrides,
  };
}

function makeError(): Error {
  const error = new Error('boom');
  error.stack = 'Error: boom\n    at Home (home.tsx:1:1)';
  return error;
}

function buildBody(error: unknown, environment: AppEnvironment = makeEnvironment()): string {
  return buildErrorReport({ caught: { error, occurredAt: OCCURRED_AT }, environment }).body;
}

describe('buildErrorReport', () => {
  it('lists the report fields in the documented order', () => {
    // Given a caught Error and a known environment
    const error = makeError();

    // When the report is built
    const body = buildBody(error);

    // Then the body follows the documented line order
    expect(body).toBe(
      [
        'Musica error report',
        '',
        'Error: Error: boom',
        'Time: 2026-12-08T09:30:00.000Z',
        'App version: 1.4.0',
        'Update: update-1',
        'Channel: production',
        'OS: ios 18.2',
        '',
        'Stack:',
        'Error: boom\n    at Home (home.tsx:1:1)',
      ].join('\n'),
    );
  });

  it('puts the app version in the subject', () => {
    // Given a known app version
    const environment = makeEnvironment({ appVersion: '1.4.0' });

    // When the report is built
    const { subject } = buildErrorReport({
      caught: { error: makeError(), occurredAt: OCCURRED_AT },
      environment,
    });

    // Then the subject names the version
    expect(subject).toBe('Musica error report 1.4.0');
  });

  it('reports the version as unknown when it is missing', () => {
    // Given an environment without an app version
    const environment = makeEnvironment({ appVersion: null });

    // When the report is built
    const report = buildErrorReport({
      caught: { error: makeError(), occurredAt: OCCURRED_AT },
      environment,
    });

    // Then both the subject and the body say unknown
    expect(report.subject).toBe('Musica error report unknown');
    expect(report.body).toContain('App version: unknown');
  });

  it('reports the update as embedded and the channel as none when they are null', () => {
    // Given an embedded bundle without an update id or channel
    const environment = makeEnvironment({ updateId: null, channel: null });

    // When the report is built
    const body = buildBody(makeError(), environment);

    // Then the placeholders are used
    expect(body).toContain('Update: embedded');
    expect(body).toContain('Channel: none');
  });

  it('reports the stack as unavailable when a non-Error value was thrown', () => {
    // Given a thrown string
    // When the report is built
    const body = buildBody('boom');

    // Then the error is the string and the stack is unavailable
    expect(body).toContain('Error: boom');
    expect(body).toEndWith('Stack:\nunavailable');
  });

  it('falls back to the error name when the message is empty', () => {
    // Given an Error with an empty message
    const error = new TypeError('');

    // When the report is built
    const body = buildBody(error);

    // Then the error line shows only the name
    expect(body).toContain('Error: TypeError\n');
  });

  it('redacts credentials from both the error message and the stack', () => {
    // Given an error whose message and stack both carry a server URL and a password
    const error = new Error('request to https://music.example.com/rest failed');
    error.stack = 'Error: x\n    at login (password=hunter2)';

    // When the report is built
    const body = buildBody(error);

    // Then neither the URL nor the password remains
    expect(body).toContain('Error: Error: request to [redacted] failed');
    expect(body).toContain('at login (password=[redacted])');
    expect(body).not.toContain('music.example.com');
    expect(body).not.toContain('hunter2');
  });
});

describe('mailDraftUrl', () => {
  it('addresses the support mailbox and encodes the subject and body', () => {
    // Given a report with characters that need encoding
    const report = { subject: 'Musica error report 1.4.0', body: 'line one\nline & two' };

    // When the mail URL is built
    const url = mailDraftUrl(report);

    // Then the parts are percent-encoded after the support address
    expect(url).toBe(
      `mailto:${SUPPORT_EMAIL_ADDRESS}?subject=Musica%20error%20report%201.4.0&body=line%20one%0Aline%20%26%20two`,
    );
  });
});
