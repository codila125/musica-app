import {
  buildAuthHeader,
  parseAuthResponse,
  parseCountResponse,
} from '@/features/jellyfin/jellyfin.service';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import type {
  ParseResult,
  RemoteCredentials,
} from '@/shared/remote-source/remote-source.types';

const UNREACHABLE = 'Could not reach the server. Check the URL and your network.';

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function authenticate(
  credentials: RemoteCredentials,
  deviceId: string,
): Promise<ParseResult<{ token: string; userId: string }>> {
  try {
    const response = await fetch(`${credentials.serverUrl}/Users/AuthenticateByName`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: buildAuthHeader({ deviceId }),
      },
      body: JSON.stringify({ Username: credentials.username, Pw: credentials.password }),
    });
    if (!response.ok) {
      return { ok: false, error: 'Login failed. Check your username and password.' };
    }
    return parseAuthResponse(await readJson(response));
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
}

export async function fetchAudioCount(
  connection: JellyfinConnection,
): Promise<ParseResult<number>> {
  const query = `userId=${encodeURIComponent(connection.userId)}&IncludeItemTypes=Audio&Recursive=true&Limit=0`;
  try {
    const response = await fetch(`${connection.serverUrl}/Items?${query}`, {
      headers: {
        Authorization: buildAuthHeader({ deviceId: connection.deviceId, token: connection.token }),
      },
    });
    if (!response.ok) {
      return { ok: false, error: 'The saved session is no longer valid.' };
    }
    return parseCountResponse(await readJson(response));
  } catch {
    return { ok: false, error: UNREACHABLE };
  }
}
