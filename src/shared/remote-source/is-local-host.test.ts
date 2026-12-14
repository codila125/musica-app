import { describe, expect, it } from 'bun:test';

import { isLocalServerUrl } from './is-local-host';

describe('isLocalServerUrl', () => {
  const localUrls = [
    'http://localhost:8096',
    'http://nas.local',
    'http://media.lan',
    'http://server.home.arpa',
    'http://nas',
    'http://127.0.0.1:4533',
    'http://10.0.0.5',
    'http://172.16.0.1',
    'http://172.31.255.254',
    'http://192.168.1.5:8096',
    'http://169.254.10.10',
    'http://100.64.0.1',
    'http://100.127.255.255',
    'http://[::1]:8096',
    'http://[fd12:3456::1]',
    'http://[fc00::1]',
    'http://[fe80::1]',
    'http://[febf::1]',
  ];
  const remoteUrls = [
    'http://music.example.com',
    'http://8.8.8.8',
    'http://172.15.0.1',
    'http://172.32.0.1',
    'http://100.63.255.255',
    'http://100.128.0.1',
    'http://192.169.1.1',
    'http://169.255.0.1',
    'http://[2001:db8::1]',
    'http://[fec0::1]',
    'http://10.0.0.5.example.com',
  ];

  for (const url of localUrls) {
    it(`treats ${url} as local`, () => {
      // Given a private-network address

      // When checked
      const isLocal = isLocalServerUrl(url);

      // Then it is local
      expect(isLocal).toBe(true);
    });
  }

  for (const url of remoteUrls) {
    it(`treats ${url} as not local`, () => {
      // Given an internet-routable address

      // When checked
      const isLocal = isLocalServerUrl(url);

      // Then it is not local
      expect(isLocal).toBe(false);
    });
  }
});
