import { MarilunaGmailMessage, CalendarEvent, InstagramPostItem } from '../types';

type GoogleService = 'calendar' | 'gmail';
interface CachedGoogleToken {
  value: string;
  expiresAt: number;
}
const cachedAccessTokens: Record<GoogleService, CachedGoogleToken | null> = {
  calendar: null,
  gmail: null,
};

/** Keep short-lived provider tokens in memory only; never write them to browser storage. */
export const getCachedAccessToken = (service: GoogleService): string | null => {
  const cached = cachedAccessTokens[service];
  if (!cached) return null;
  // Treat tokens as expired one minute early to avoid sending a nearly-expired token.
  if (cached.expiresAt <= Date.now() + 60_000) {
    cachedAccessTokens[service] = null;
    return null;
  }
  return cached.value;
};

export const setCachedAccessToken = (
  service: GoogleService,
  token: string | null,
  expiresInSeconds = 3500,
) => {
  if (!token) {
    cachedAccessTokens[service] = null;
    return;
  }
  const boundedExpiry = Number.isFinite(expiresInSeconds)
    ? Math.min(Math.max(expiresInSeconds, 60), 3600)
    : 3500;
  cachedAccessTokens[service] = {
    value: token,
    expiresAt: Date.now() + boundedExpiry * 1000,
  };
};

/** Revoke the current in-memory Google grant when GIS is available, then always clear it locally. */
export const revokeGoogleAccessToken = async (service: GoogleService): Promise<void> => {
  const token = cachedAccessTokens[service]?.value;
  cachedAccessTokens[service] = null;
  if (!token || typeof window === 'undefined') return;
  const revoke = window.google?.accounts?.oauth2?.revoke;
  if (typeof revoke !== 'function') return;
  await new Promise<void>((resolve) => {
    try {
      revoke(token, () => resolve());
      // Google may not invoke its callback in restricted/offline browser contexts.
      window.setTimeout(resolve, 2500);
    } catch {
      resolve();
    }
  });
};

// Her own Google OAuth client ID (public, not a secret) comes from the server
// environment (GOOGLE_OAUTH_CLIENT_ID), so no key of an old project lives in the code.
let clientIdPromise: Promise<string | null> | null = null;
export const getGoogleClientId = (): Promise<string | null> => {
  if (!clientIdPromise) {
    clientIdPromise = fetch('/api/public-config', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => (typeof data?.googleClientId === 'string' && data.googleClientId ? data.googleClientId : null))
      .catch(() => null)
      .then((id) => { if (!id) clientIdPromise = null; return id; });
  }
  return clientIdPromise;
};

/** Label in front of every event Alchemy or Jarvis puts in Google Calendar. */
export const ALCHEMY_TITLE_MARK = '✦ ';

declare global {
  interface Window {
    google?: any;
  }
}

/**
 * Perform Google OAuth 2.0 flow using Google Identity Services (GIS)
 * directly requesting access token from Google without Firebase Auth domain restrictions.
 */
export const googleSignInForService = async (
  scopes: string[] = ['https://www.googleapis.com/auth/gmail.readonly'],
  service: GoogleService = 'gmail'
): Promise<{ accessToken: string; email: string; grantedScopes: string[] }> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') {
      return reject(new Error('Browser omgevingsfout.'));
    }

    const fullScopes = Array.from(
      new Set([
        ...scopes,
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
      ])
    );

    const triggerGIS = async () => {
      const CLIENT_ID = await getGoogleClientId();
      if (!CLIENT_ID) {
        return reject(new Error('Google is nog niet gekoppeld: er staat nog geen eigen Google-sleutel (OAuth-client) op de server.'));
      }
      if (!window.google?.accounts?.oauth2) {
        return reject(new Error('Google Identity Services SDK is niet beschikbaar.'));
      }

      try {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: CLIENT_ID,
          scope: fullScopes.join(' '),
          prompt: 'select_account',
          callback: async (response: any) => {
            if (response.error) {
              if (response.error === 'access_denied') {
                return reject(new Error('Inloggen/toestemming geannuleerd door gebruiker.'));
              }
              if (response.error === 'origin_mismatch') {
                return reject(
                  new Error(
                    `Google OAuth Fout (origin_mismatch): De webdomeinnaam "${window.location.origin}" is niet geautoriseerd als geautoriseerde JavaScript-herkomst in de Google Cloud Console voor Client ID ${CLIENT_ID}.`
                  )
                );
              }
              return reject(
                new Error(`Google OAuth Fout: ${response.error_description || response.error}`)
              );
            }

            if (!response.access_token) {
              return reject(new Error('Geen OAuth access token ontvangen.'));
            }

            setCachedAccessToken(service, response.access_token, Number(response.expires_in) || 3500);
            const grantedScopesStr = response.scope || fullScopes.join(' ');
            const grantedScopes = grantedScopesStr.split(' ');

            // Fetch user profile email
            let email = '';
            try {
              const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${response.access_token}` },
              });
              if (userRes.ok) {
                const userData = await userRes.json();
                if (userData.email) email = userData.email;
              }
            } catch {
              // fallback
            }

            resolve({ accessToken: response.access_token, email, grantedScopes });
          },
          error_callback: (err: any) => {
            reject(new Error(err.message || 'Authenticatiescherm kon niet worden geopend.'));
          },
        });

        // Always force Google account chooser screen
        client.requestAccessToken({ prompt: 'select_account' });
      } catch (err: any) {
        reject(new Error(err.message || 'Authenticatie met Google mislukt.'));
      }
    };

    if (window.google?.accounts?.oauth2) {
      triggerGIS();
    } else {
      let attempts = 0;
      const interval = setInterval(() => {
        attempts++;
        if (window.google?.accounts?.oauth2) {
          clearInterval(interval);
          triggerGIS();
        } else if (attempts > 20) {
          clearInterval(interval);
          reject(
            new Error(
              'Google Identity Services SDK is niet geladen. Controleer de internetverbinding.'
            )
          );
        }
      }, 150);
    }
  });
};

/**
 * Fetch real Google Calendar events and verify access permissions.
 */
export const fetchRealCalendarEventsFromApi = async (
  accessToken: string
): Promise<{
  events: CalendarEvent[];
  accountEmail: string;
  isWriteAccessGranted: boolean;
  totalEventsCount: number;
}> => {
  // 1. Check primary calendar ACL role
  const primaryCalRes = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!primaryCalRes.ok) {
    if (primaryCalRes.status === 401 || primaryCalRes.status === 403) {
      throw new Error('AUTHENTICATION_EXPIRED');
    }
    throw new Error(`Google Calendar API Fout (${primaryCalRes.status}): ${primaryCalRes.statusText}`);
  }

  const primaryData = await primaryCalRes.json();
  const accountEmail = primaryData.id || '';
  const accessRole = primaryData.accessRole || 'reader';
  const isWriteAccessGranted = accessRole === 'owner' || accessRole === 'writer';

  // 2. Query primary calendar events starting from start of today to ensure today's and upcoming events are loaded
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const timeMinIso = startOfToday.toISOString();

  // 3. Fetch every page; Google Calendar may return more than 250 events.
  const rawItems: any[] = [];
  let pageToken: string | undefined;

  do {
    const params = new URLSearchParams({
      timeMin: timeMinIso,
      maxResults: '250',
      singleEvents: 'true',
      orderBy: 'startTime',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const eventsRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (!eventsRes.ok) {
      if (eventsRes.status === 401 || eventsRes.status === 403) {
        throw new Error('AUTHENTICATION_EXPIRED');
      }
      throw new Error(`Google Calendar API Fout bij afspraken: ${eventsRes.status} ${eventsRes.statusText}`);
    }

    const eventsData = await eventsRes.json();
    rawItems.push(...(eventsData.items || []));
    pageToken = eventsData.nextPageToken || undefined;
  } while (pageToken);

  const toLocalDate = (value: string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value.split('T')[0];
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const toLocalTime = (value: string, fallback: string): string => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return fallback;
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  const convertedEvents: CalendarEvent[] = rawItems
    .filter((item) => item.status !== 'cancelled' && item.summary)
    .map((item) => {
      const startDateTime = item.start?.dateTime || item.start?.date || '';
      const endDateTime = item.end?.dateTime || item.end?.date || '';
      const isAllDay = !item.start?.dateTime && Boolean(item.start?.date);
      const dateStr = isAllDay
        ? startDateTime
        : startDateTime
          ? toLocalDate(startDateTime)
          : toLocalDate(new Date().toISOString());

      const startTimeStr = isAllDay
        ? '00:00'
        : toLocalTime(startDateTime, '09:00');
      const endTimeStr = isAllDay
        ? '23:59'
        : toLocalTime(endDateTime, '10:00');

      const mark = item.extendedProperties?.private;
      const fromAlchemy = mark?.alchemy === '1';
      return {
        id: `gcal-${item.id}`,
        googleEventId: item.id,
        // The ✦ label is for Google; inside Alchemy the title stays clean.
        title: fromAlchemy && item.summary.startsWith(ALCHEMY_TITLE_MARK) ? item.summary.slice(ALCHEMY_TITLE_MARK.length) : item.summary,
        startTime: startTimeStr,
        endTime: endTimeStr,
        date: dateStr,
        // Events Jarvis/Alchemy put in Google come back in the right world.
        realm: fromAlchemy && mark?.alchemyRealm === 'mariluna' ? 'mariluna' : 'personal',
        type: 'appointment',
        location: item.location || undefined,
        notes: item.description || undefined,
        isExternalSync: true,
        source: 'google',
      };
    });

  return {
    events: convertedEvents,
    accountEmail,
    isWriteAccessGranted,
    totalEventsCount: convertedEvents.length,
  };
};

/**
 * Create a new event directly in Google Calendar via API
 */
export const buildGoogleEventBody = (
  event: Partial<CalendarEvent>,
  addedBy: 'jarvis' | 'alchemy' = 'alchemy',
  timeZone = 'Europe/Brussels',
) => {
  const eventDate = event.date || new Date().toISOString().split('T')[0];
  const startTime = event.startTime || '09:00';
  const endTime = event.endTime || '10:00';
  const realm = event.realm === 'mariluna' ? 'mariluna' : 'personal';
  const footer = addedBy === 'jarvis' ? '✦ Gezet door Jarvis (Alchemy)' : '✦ Gezet via Alchemy';
  return {
    summary: `${ALCHEMY_TITLE_MARK}${(event.title || 'Nieuwe afspraak').trim()}`,
    location: event.location || undefined,
    description: event.notes ? `${event.notes}\n\n${footer}` : footer,
    // Google colours: 2 = Sage (green, Privé), 3 = Grape (purple, Mariluna).
    colorId: realm === 'mariluna' ? '3' : '2',
    start: { dateTime: `${eventDate}T${startTime}:00`, timeZone },
    end: { dateTime: `${eventDate}T${endTime}:00`, timeZone },
    extendedProperties: { private: { alchemy: '1', alchemyAddedBy: addedBy, alchemyRealm: realm } },
  };
};

export const createRealCalendarEventInApi = async (
  accessToken: string,
  event: Partial<CalendarEvent>,
  addedBy: 'jarvis' | 'alchemy' = 'alchemy',
): Promise<{ googleEventId: string; htmlLink?: string }> => {
  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Brussels';
  const body = buildGoogleEventBody(event, addedBy, localTz);

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('AUTHENTICATION_EXPIRED');
    }
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      `Google Calendar kon afspraak niet aanmaken (${res.status}): ${
        errData.error?.message || res.statusText
      }`
    );
  }

  const createdData = await res.json();
  return {
    googleEventId: createdData.id,
    htmlLink: createdData.htmlLink,
  };
};

/**
 * Fetch real Gmail messages and verify access
 */
export const fetchRealGmailMessagesFromApi = async (
  accessToken: string
): Promise<{ messages: MarilunaGmailMessage[]; accountEmail: string }> => {
  // 1. Verify user profile and email
  const profileRes = await fetch('https://www.googleapis.com/gmail/v1/users/me/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!profileRes.ok) {
    if (profileRes.status === 401 || profileRes.status === 403) {
      throw new Error('AUTHENTICATION_EXPIRED');
    }
    throw new Error(`Gmail API Fout (${profileRes.status}): ${profileRes.statusText}`);
  }

  const profileData = await profileRes.json();
  const accountEmail = profileData.emailAddress || 'contact@mariluna.be';

  // 2. Fetch list of messages
  const listRes = await fetch(
    'https://www.googleapis.com/gmail/v1/users/me/messages?maxResults=15',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!listRes.ok) {
    if (listRes.status === 401 || listRes.status === 403) {
      throw new Error('AUTHENTICATION_EXPIRED');
    }
    throw new Error(`Gmail API Fout bij ophalen berichten: ${listRes.statusText}`);
  }

  const listData = await listRes.json();
  const rawMsgList: Array<{ id: string; threadId: string }> = listData.messages || [];

  if (rawMsgList.length === 0) {
    return { messages: [], accountEmail };
  }

  // 3. Fetch details for each message
  const detailedMessages: MarilunaGmailMessage[] = [];

  for (const item of rawMsgList.slice(0, 10)) {
    try {
      const msgRes = await fetch(
        `https://www.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=full`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
        }
      );

      if (!msgRes.ok) continue;

      const msgData = await msgRes.json();
      const headers = msgData.payload?.headers || [];

      const fromHeader = headers.find((h: any) => h.name.toLowerCase() === 'from')?.value || '';
      const subjectHeader =
        headers.find((h: any) => h.name.toLowerCase() === 'subject')?.value || '(Geen onderwerp)';
      const dateHeader =
        headers.find((h: any) => h.name.toLowerCase() === 'date')?.value || new Date().toISOString();

      let senderName = fromHeader;
      let senderEmail = fromHeader;

      if (fromHeader.includes('<')) {
        const parts = fromHeader.split('<');
        senderName = parts[0].trim().replace(/^"|"$/g, '');
        senderEmail = parts[1].replace('>', '').trim();
      }

      const formattedDate = new Date(dateHeader).toISOString().split('T')[0];
      const isUnread = msgData.labelIds?.includes('UNREAD') ?? false;

      detailedMessages.push({
        id: msgData.id,
        threadId: msgData.threadId,
        sender: senderName || senderEmail,
        senderEmail: senderEmail,
        subject: subjectHeader,
        date: formattedDate,
        snippet: msgData.snippet || '',
        unread: isUnread,
      });
    } catch (err) {
      console.warn('Fout bij ophalen bericht-details:', err);
    }
  }

  return { messages: detailedMessages, accountEmail };
};

/**
 * Fetch real Instagram posts using an Instagram/Meta Graph API Access Token
 */
export const fetchRealInstagramPostsFromApi = async (
  accessToken: string
): Promise<{ posts: InstagramPostItem[]; accountUsername: string }> => {
  const graphRes = await fetch(
    `https://graph.instagram.com/me?fields=id,username,account_type,media{id,caption,media_type,timestamp,like_count,comments_count}&access_token=${accessToken}`
  );

  if (!graphRes.ok) {
    throw new Error(
      `Instagram Graph API Error (${graphRes.status}): Meta Graph Token is ongeldig of niet geautoriseerd.`
    );
  }

  const data = await graphRes.json();
  const accountUsername = data.username ? `@${data.username}` : '@mariluna.studio';

  const rawMediaList = data.media?.data || [];
  const posts: InstagramPostItem[] = rawMediaList.map((item: any) => ({
    id: item.id,
    caption: item.caption || '',
    mediaType: item.media_type || 'IMAGE',
    timestamp: item.timestamp
      ? item.timestamp.split('T')[0]
      : new Date().toISOString().split('T')[0],
    likeCount: item.like_count ?? 0,
    commentsCount: item.comments_count ?? 0,
  }));

  return { posts, accountUsername };
};

// Fetch it early, so the Google popup opens straight away on tap.
if (typeof window !== 'undefined' && typeof fetch === 'function') void getGoogleClientId();
