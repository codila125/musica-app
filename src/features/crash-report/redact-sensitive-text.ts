export const REDACTED = '[redacted]';

const CREDENTIAL_KEYS = 'token|accesstoken|access_token|api_key|apikey|password|pw|username';
const HEADER_NAMES = 'authorization|x-emby-token|x-emby-authorization|x-mediabrowser-token';

const URL_PATTERN = /https?:\/\/[^\s"'<>)\]]*/gi;
const JSON_FIELD_PATTERN = new RegExp(
  `"(${CREDENTIAL_KEYS}|${HEADER_NAMES})"\\s*:\\s*"(?:\\\\.|[^"\\\\])*"`,
  'gi',
);
const HEADER_LINE_PATTERN = new RegExp(`\\b(${HEADER_NAMES})(\\s*[:=]\\s*).*`, 'gi');
// The key must not follow a letter, digit, "_" or "-", so `items=` never matches `s=`.
const PARAMETER_PATTERN = new RegExp(
  `(?<![A-Za-z0-9_-])(${CREDENTIAL_KEYS}|u|p|t|s)=(?:\\\\".*?\\\\"|"[^"]*"|[^&\\s"',;)]*)`,
  'gi',
);

export function redactSensitiveText(text: string): string {
  return text
    .replace(URL_PATTERN, REDACTED)
    .replace(JSON_FIELD_PATTERN, `"$1":"${REDACTED}"`)
    .replace(HEADER_LINE_PATTERN, `$1$2${REDACTED}`)
    .replace(PARAMETER_PATTERN, `$1=${REDACTED}`);
}
