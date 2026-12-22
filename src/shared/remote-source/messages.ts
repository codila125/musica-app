/** User-facing messages shared across remote-source services. */
export const RemoteSourceMessage = {
  unreachable: 'Could not reach the server. Check the URL and your network.',
  invalidSession: 'The saved session is no longer valid.',
  unexpectedResponse: 'Unexpected response from server.',
  invalidCredentials: 'Login failed. Check your username and password.',
  invalidServerUrl: 'Enter a server address like https://music.example.com',
  unsupportedScheme: 'Only http:// and https:// server addresses are supported.',
  embeddedCredentials:
    'Remove the username and password from the address and enter them in the login fields instead.',
  insecureHttp: {
    title: 'This connection isn’t private',
    message:
      'Others on the network could read your login and music. Use https:// if your server supports it.',
  },
  trackCountUnavailable: 'Could not read the track count.',
} as const;
