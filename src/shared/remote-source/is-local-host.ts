const LOCAL_SUFFIXES: readonly string[] = ['.local', '.lan', '.home.arpa'];
const IPV4_PATTERN = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6_UNIQUE_LOCAL_PATTERN = /^f[cd][0-9a-f]{2}$/;
const IPV6_LINK_LOCAL_PATTERN = /^fe[89ab][0-9a-f]$/;

function isPrivateIpv4(firstOctet: number, secondOctet: number): boolean {
  return (
    firstOctet === 10 ||
    firstOctet === 127 ||
    (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) ||
    (firstOctet === 192 && secondOctet === 168) ||
    (firstOctet === 169 && secondOctet === 254) ||
    (firstOctet === 100 && secondOctet >= 64 && secondOctet <= 127)
  );
}

function isLocalIpv6(address: string): boolean {
  const firstGroup = address.split(':')[0] ?? '';
  return (
    address === '::1' ||
    IPV6_UNIQUE_LOCAL_PATTERN.test(firstGroup) ||
    IPV6_LINK_LOCAL_PATTERN.test(firstGroup)
  );
}

/** Whether a validated server URL points at the local network rather than the internet. */
export function isLocalServerUrl(url: string): boolean {
  const hostname = new URL(url).hostname.toLowerCase();

  if (hostname.startsWith('[')) return isLocalIpv6(hostname.slice(1, -1));

  const ipv4Match = IPV4_PATTERN.exec(hostname);
  if (ipv4Match) return isPrivateIpv4(Number(ipv4Match[1]), Number(ipv4Match[2]));

  return (
    hostname === 'localhost' ||
    !hostname.includes('.') ||
    LOCAL_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  );
}
