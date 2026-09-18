/** User-facing messages shared across remote-source services. */
export const RemoteSourceMessage = {
  unreachable: 'Could not reach the server. Check the URL and your network.',
  invalidSession: 'The saved session is no longer valid.',
  unexpectedResponse: 'Unexpected response from server.',
  invalidCredentials: 'Login failed. Check your username and password.',
  trackCountUnavailable: 'Could not read the track count.',
} as const;
