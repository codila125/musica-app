import {
  buildAuthHeader,
  parseAuthResponse,
  parseCountResponse,
  parseItemsResponse,
} from '@/features/jellyfin/jellyfin.service';
import type { JellyfinConnection } from '@/features/jellyfin/jellyfin.types';
import { RemoteSourceMessage } from '@/shared/remote-source/messages';
import type {
  ParseResult,
  RemoteCredentials,
  TrackPage,
} from '@/shared/remote-source/remote-source.types';
import type { Track } from '@/shared/types/track';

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
      // 401 is the only status that means bad credentials; anything else
      // (404 wrong path, 400 rejected header, 5xx) must not masquerade as it.
      return {
        ok: false,
        error:
          response.status === 401
            ? RemoteSourceMessage.invalidCredentials
            : `Server returned ${response.status}. Check the server URL.`,
      };
    }
    return parseAuthResponse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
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
      return { ok: false, error: RemoteSourceMessage.invalidSession };
    }
    return parseCountResponse(await readJson(response));
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}

export async function fetchItems(
  connection: JellyfinConnection,
  page: TrackPage,
): Promise<ParseResult<readonly Track[]>> {
  const query = `userId=${encodeURIComponent(connection.userId)}&IncludeItemTypes=Audio&Recursive=true&SortBy=SortName&StartIndex=${page.offset}&Limit=${page.limit}`;
  try {
    const response = await fetch(`${connection.serverUrl}/Items?${query}`, {
      headers: {
        Authorization: buildAuthHeader({ deviceId: connection.deviceId, token: connection.token }),
      },
    });
    if (!response.ok) {
      return { ok: false, error: RemoteSourceMessage.invalidSession };
    }
    return parseItemsResponse(await readJson(response), connection);
  } catch {
    return { ok: false, error: RemoteSourceMessage.unreachable };
  }
}
