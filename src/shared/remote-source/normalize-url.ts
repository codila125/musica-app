import { RemoteSourceMessage } from './messages';

export type ServerUrlValidation =
  | { readonly status: 'valid'; readonly url: string }
  | { readonly status: 'invalid'; readonly reason: string };

const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;
const ALLOWED_PROTOCOLS: readonly string[] = ['http:', 'https:'];

function invalid(reason: string): ServerUrlValidation {
  return { status: 'invalid', reason };
}

export function validateServerUrl(raw: string): ServerUrlValidation {
  const trimmed = raw.trim();
  const withScheme = SCHEME_PATTERN.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return invalid(RemoteSourceMessage.invalidServerUrl);
  }

  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) {
    return invalid(RemoteSourceMessage.unsupportedScheme);
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return invalid(RemoteSourceMessage.embeddedCredentials);
  }
  if (parsed.hostname === '') {
    return invalid(RemoteSourceMessage.invalidServerUrl);
  }

  const path = parsed.pathname.replace(/\/+$/, '');
  return { status: 'valid', url: `${parsed.protocol}//${parsed.host}${path}` };
}
