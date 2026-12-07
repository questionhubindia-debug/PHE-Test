import crypto from 'node:crypto';

export interface Ga4DailyPoint {
  date: string;
  activeUsers: number;
  sessions: number;
  pageViews: number;
}

export interface Ga4TopPage {
  path: string;
  views: number;
  activeUsers: number;
}

export interface Ga4ChannelRow {
  channel: string;
  sessions: number;
  activeUsers: number;
}

export interface Ga4OverviewPayload {
  status: 'connected' | 'api_key_requires_oauth' | 'unconfigured' | 'error';
  gtm_container_id: string;
  property_id_configured: boolean;
  property_id_masked: string | null;
  has_api_key: boolean;
  has_service_account: boolean;
  message: string;
  realtime_active_users: number | null;
  totals: {
    active_users: number;
    sessions: number;
    page_views: number;
    avg_session_seconds: number;
  } | null;
  daily: Ga4DailyPoint[];
  top_pages: Ga4TopPage[];
  channels: Ga4ChannelRow[];
}

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

const GTM_ID = 'GTM-WX3VFSKP';
const GA4_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

let cachedAccessToken: { token: string; expiresAtMs: number; email: string } | null = null;

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function parseServiceAccountJson(raw: string): ServiceAccountCredentials | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<ServiceAccountCredentials>;
    if (
      typeof parsed.client_email === 'string' &&
      parsed.client_email.includes('@') &&
      typeof parsed.private_key === 'string' &&
      parsed.private_key.includes('BEGIN')
    ) {
      return {
        client_email: parsed.client_email,
        private_key: parsed.private_key.replace(/\\n/g, '\n'),
        token_uri:
          typeof parsed.token_uri === 'string' && parsed.token_uri.startsWith('https://')
            ? parsed.token_uri
            : 'https://oauth2.googleapis.com/token',
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function getServiceAccountAccessToken(creds: ServiceAccountCredentials): Promise<string> {
  const nowMs = Date.now();
  if (cachedAccessToken && cachedAccessToken.email === creds.client_email && cachedAccessToken.expiresAtMs > nowMs + 60_000) {
    return cachedAccessToken.token;
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: GA4_SCOPE,
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      iat,
      exp,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64UrlEncode(signer.sign(creds.private_key));
  const assertion = `${signingInput}.${signature}`;

  const tokenEndpoint = creds.token_uri || 'https://oauth2.googleapis.com/token';
  const body = new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion,
  });

  const resp = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const data = (await resp.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || `Google OAuth token exchange failed (${resp.status}).`);
  }

  cachedAccessToken = {
    token: data.access_token,
    expiresAtMs: nowMs + Math.max(300, Number(data.expires_in ?? 3600)) * 1000,
    email: creds.client_email,
  };
  return data.access_token;
}

export function sanitizePropertyId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^properties\//i, '');
  return /^\d{4,20}$/.test(cleaned) ? cleaned : null;
}

function maskPropertyId(propertyId: string | null): string | null {
  if (!propertyId) return null;
  if (propertyId.length <= 4) return propertyId;
  return `•••${propertyId.slice(-4)}`;
}

async function callGa4RunReport(
  propertyId: string,
  payload: Record<string, unknown>,
  options: { accessToken?: string; apiKey?: string }
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }
  if (options.apiKey) {
    headers['x-goog-api-key'] = options.apiKey;
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

async function callGa4RealtimeReport(
  propertyId: string,
  options: { accessToken?: string; apiKey?: string }
): Promise<number | null> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runRealtimeReport`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;
  if (options.apiKey) headers['x-goog-api-key'] = options.apiKey;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ metrics: [{ name: 'activeUsers' }] }),
  });
  if (!res.ok) return null;
  const data = (await res.json().catch(() => ({}))) as {
    rows?: Array<{ metricValues?: Array<{ value?: string }> }>;
  };
  const val = Number(data.rows?.[0]?.metricValues?.[0]?.value ?? 0);
  return Number.isFinite(val) ? val : 0;
}

export async function fetchGa4AnalyticsOverview(params: {
  days?: number;
  propertyIdOverride?: string | null;
}): Promise<Ga4OverviewPayload> {
  const allowedDays = [7, 14, 30, 90];
  const days = allowedDays.includes(Number(params.days)) ? Number(params.days) : 30;

  const envApiKey = (process.env.GOOGLE_ANALYTICS_API_KEY || '').trim();
  const envPropertyId = sanitizePropertyId(process.env.GA4_PROPERTY_ID || '');
  const overridePropertyId = sanitizePropertyId(params.propertyIdOverride || '');
  const propertyId = overridePropertyId || envPropertyId;
  const serviceAccount = parseServiceAccountJson(process.env.GA4_SERVICE_ACCOUNT_JSON || '');

  const baseStatus = {
    gtm_container_id: GTM_ID,
    property_id_configured: Boolean(propertyId),
    property_id_masked: maskPropertyId(propertyId),
    has_api_key: Boolean(envApiKey),
    has_service_account: Boolean(serviceAccount),
  };

  if (!envApiKey && !serviceAccount) {
    return {
      ...baseStatus,
      status: 'unconfigured',
      message:
        'Google Tag Manager (GTM-WX3VFSKP) is collecting browser events. Add GA4_PROPERTY_ID, GOOGLE_ANALYTICS_API_KEY, and GA4_SERVICE_ACCOUNT_JSON in server environment secrets to display live GA4 traffic inside this panel.',
      realtime_active_users: null,
      totals: null,
      daily: [],
      top_pages: [],
      channels: [],
    };
  }

  if (!propertyId) {
    return {
      ...baseStatus,
      status: envApiKey && !serviceAccount ? 'api_key_requires_oauth' : 'unconfigured',
      message: envApiKey && !serviceAccount
        ? 'GOOGLE_ANALYTICS_API_KEY is detected on the server. Enter your numeric GA4 Property ID below to test connectivity, and add GA4_SERVICE_ACCOUNT_JSON in server secrets because Google Analytics Data API requires Service Account/OAuth credentials for private property reports.'
        : 'Set your numeric GA4_PROPERTY_ID in server environment secrets (or test one below) to query Google Analytics Data API.',
      realtime_active_users: null,
      totals: null,
      daily: [],
      top_pages: [],
      channels: [],
    };
  }

  try {
    let accessToken: string | undefined;
    if (serviceAccount) {
      accessToken = await getServiceAccountAccessToken(serviceAccount);
    }

    // When an OAuth2 Service Account token is available, never attach x-goog-api-key
    // because API-key restrictions (HTTP referrers / scoped APIs) cause Google Cloud
    // to reject valid Service Account RunReport requests with "are blocked".
    const requestAuth = {
      accessToken,
      apiKey: accessToken ? undefined : envApiKey || undefined,
    };

    const dailyRes = await callGa4RunReport(
      propertyId,
      {
        dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
        dimensions: [{ name: 'date' }],
        metrics: [
          { name: 'activeUsers' },
          { name: 'sessions' },
          { name: 'screenPageViews' },
          { name: 'averageSessionDuration' },
        ],
        orderBys: [{ dimension: { dimensionName: 'date' } }],
      },
      requestAuth
    );

    if (!dailyRes.ok) {
      const apiErrObj = (dailyRes.data.error as { message?: string; status?: string } | undefined) || {};
      const googleMsg = typeof apiErrObj.message === 'string' ? apiErrObj.message : `HTTP ${dailyRes.status}`;
      const isAuthMissing = dailyRes.status === 401 || dailyRes.status === 403 || !serviceAccount;
      const isBlockedOrDisabled = /blocked|has not been used|disabled/i.test(googleMsg);

      return {
        ...baseStatus,
        status: !serviceAccount && envApiKey ? 'api_key_requires_oauth' : 'error',
        message:
          isAuthMissing && !serviceAccount
            ? `Google Cloud responded (${googleMsg}). Google Analytics Data API (analyticsdata.googleapis.com) rejects API-key-only requests for private GA4 metrics—add GA4_SERVICE_ACCOUNT_JSON with Viewer access on your GA4 property.`
            : isBlockedOrDisabled
              ? `Google Cloud blocked this request (${googleMsg}). Open Google Cloud Console → APIs & Services → Library, search "Google Analytics Data API" (analyticsdata.googleapis.com), and make sure it is Enabled on your Service Account's project.`
              : `Google Analytics Data API error: ${googleMsg}`,
        realtime_active_users: null,
        totals: null,
        daily: [],
        top_pages: [],
        channels: [],
      };
    }

    const [pagesRes, channelsRes, realtimeUsers] = await Promise.all([
      callGa4RunReport(
        propertyId,
        {
          dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
          dimensions: [{ name: 'pagePath' }],
          metrics: [{ name: 'screenPageViews' }, { name: 'activeUsers' }],
          orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
          limit: 8,
        },
        requestAuth
      ),
      callGa4RunReport(
        propertyId,
        {
          dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
          dimensions: [{ name: 'sessionDefaultChannelGroup' }],
          metrics: [{ name: 'sessions' }, { name: 'activeUsers' }],
          orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
          limit: 6,
        },
        requestAuth
      ),
      callGa4RealtimeReport(propertyId, requestAuth),
    ]);

    type RawRow = {
      dimensionValues?: Array<{ value?: string }>;
      metricValues?: Array<{ value?: string }>;
    };

    const rawDailyRows = (Array.isArray(dailyRes.data.rows) ? dailyRes.data.rows : []) as RawRow[];
    let totalUsers = 0;
    let totalSessions = 0;
    let totalViews = 0;
    let weightedDurationSum = 0;

    const daily: Ga4DailyPoint[] = rawDailyRows.map((row) => {
      const ymd = String(row.dimensionValues?.[0]?.value || '');
      const formattedDate =
        ymd.length === 8 ? `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}` : ymd;
      const activeUsers = Number(row.metricValues?.[0]?.value ?? 0) || 0;
      const sessions = Number(row.metricValues?.[1]?.value ?? 0) || 0;
      const pageViews = Number(row.metricValues?.[2]?.value ?? 0) || 0;
      const avgDur = Number(row.metricValues?.[3]?.value ?? 0) || 0;

      totalUsers += activeUsers;
      totalSessions += sessions;
      totalViews += pageViews;
      weightedDurationSum += avgDur * sessions;

      return { date: formattedDate, activeUsers, sessions, pageViews };
    });

    const rawPageRows = (Array.isArray(pagesRes.data.rows) ? pagesRes.data.rows : []) as RawRow[];
    const top_pages: Ga4TopPage[] = rawPageRows.map((row) => ({
      path: String(row.dimensionValues?.[0]?.value || '/'),
      views: Number(row.metricValues?.[0]?.value ?? 0) || 0,
      activeUsers: Number(row.metricValues?.[1]?.value ?? 0) || 0,
    }));

    const rawChannelRows = (Array.isArray(channelsRes.data.rows) ? channelsRes.data.rows : []) as RawRow[];
    const channels: Ga4ChannelRow[] = rawChannelRows.map((row) => ({
      channel: String(row.dimensionValues?.[0]?.value || 'Direct'),
      sessions: Number(row.metricValues?.[0]?.value ?? 0) || 0,
      activeUsers: Number(row.metricValues?.[1]?.value ?? 0) || 0,
    }));

    return {
      ...baseStatus,
      status: 'connected',
      message: `Connected to Google Analytics Data API for the last ${days} days.`,
      realtime_active_users: realtimeUsers,
      totals: {
        active_users: totalUsers,
        sessions: totalSessions,
        page_views: totalViews,
        avg_session_seconds: totalSessions > 0 ? Math.round(weightedDurationSum / totalSessions) : 0,
      },
      daily,
      top_pages,
      channels,
    };
  } catch (err) {
    return {
      ...baseStatus,
      status: 'error',
      message: err instanceof Error ? err.message : 'Failed to reach Google Analytics Data API.',
      realtime_active_users: null,
      totals: null,
      daily: [],
      top_pages: [],
      channels: [],
    };
  }
}
