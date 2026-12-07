import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Globe,
  IndianRupee,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { adminApi, type AdminAnalyticsOverviewPayload } from '../../lib/adminApi.ts';

type DayWindow = 7 | 14 | 30 | 90;

function formatDurationSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0s';
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function DailyBarChart({
  title,
  subtitle,
  points,
  accentHex,
}: {
  title: string;
  subtitle: string;
  points: Array<{ label: string; value: number }>;
  accentHex: string;
}) {
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  const chartHeight = 124;
  const barWidth = 12;
  const gap = 5;
  const visible = points.slice(-16);
  const svgWidth = Math.max(200, visible.length * (barWidth + gap));

  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold text-[#1A1D3D] sm:text-sm">{title}</h3>
          <p className="mt-0.5 text-[11px] text-[#5F6368] sm:text-xs">{subtitle}</p>
        </div>
        <span className="shrink-0 rounded-md bg-[#F8F9FA] px-2 py-1 text-[10.5px] font-semibold text-[#1A1D3D] tabular-nums sm:text-[11px]">
          Peak: {Math.max(0, ...points.map((p) => p.value))}
        </span>
      </div>

      <div className="mt-3 w-full">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight + 20}`}
          className="h-32 w-full sm:h-44"
          role="img"
          aria-label={title}
        >
          {[0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = Math.round(chartHeight - chartHeight * ratio);
            return (
              <line
                key={ratio}
                x1={0}
                y1={y}
                x2={svgWidth}
                y2={y}
                stroke="#EAECEF"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
            );
          })}
          {visible.map((point, idx) => {
            const x = idx * (barWidth + gap) + 2;
            const barH = point.value > 0 ? Math.max(6, Math.round((point.value / maxVal) * (chartHeight - 10))) : 3;
            const y = chartHeight - barH;
            const showDate = idx === 0 || idx === visible.length - 1 || idx % 5 === 0;
            return (
              <g key={`${point.label}-${idx}`}>
                <title>{`${point.label}: ${point.value}`}</title>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={barH}
                  rx={3}
                  fill={point.value > 0 ? accentHex : '#E5E7EB'}
                />
                {showDate && (
                  <text
                    x={x + barWidth / 2}
                    y={chartHeight + 14}
                    textAnchor="middle"
                    fontSize={8}
                    fill="#6B7280"
                  >
                    {point.label.slice(5)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function AdminAnalyticsModule() {
  const [days, setDays] = useState<DayWindow>(30);
  const [data, setData] = useState<AdminAnalyticsOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [propertyInput, setPropertyInput] = useState('');
  const [testingGa4, setTestingGa4] = useState(false);

  const loadAnalytics = useCallback(async (targetDays: DayWindow) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAnalyticsOverview(targetDays);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics(days);
  }, [days, loadAnalytics]);

  async function handleTestGa4(e: FormEvent) {
    e.preventDefault();
    const cleaned = propertyInput.trim();
    if (cleaned && !/^\d{4,20}$/.test(cleaned.replace(/^properties\//i, ''))) {
      const looksLikeMeasurement = /^(G-|GTM-)?[A-Z0-9]{6,14}$/i.test(cleaned) && /[a-z]/i.test(cleaned);
      setError(
        looksLikeMeasurement
          ? `"${cleaned}" is a GA4 Measurement / Tag ID. The Google Analytics Data API needs your numeric Property ID (digits only, e.g. 412345678) from Google Analytics → Admin → Property Details.`
          : 'Enter a valid numeric GA4 Property ID (4–20 digits, e.g., 412345678).'
      );
      return;
    }
    setTestingGa4(true);
    setError(null);
    try {
      const res = await adminApi.checkGa4Connection({
        property_id: cleaned || undefined,
        days,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to test Google Analytics Data API.');
    } finally {
      setTestingGa4(false);
    }
  }

  const ga4 = data?.ga4;
  const platform = data?.platform;

  return (
    <div className="min-w-0 w-full space-y-4 sm:space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-2.5 sm:gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F3D1EC] bg-[#FDF2FA] text-[#8A1C7C] sm:h-10 sm:w-10">
            <BarChart3 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#1A1D3D] sm:text-base">
              Website &amp; GA4 Analytics
            </h2>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#5F6368] sm:text-xs">
              Live Google Analytics Data API metrics alongside exam attempts &amp; revenue.
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-nowrap sm:justify-end sm:shrink-0">
          <div className="inline-flex flex-1 items-center rounded-lg border border-[#E5E7EB] bg-[#F8F9FA] p-0.5 sm:flex-initial">
            {([7, 14, 30, 90] as DayWindow[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setDays(opt)}
                className={`flex-1 rounded-md px-2 py-1.5 text-center text-xs font-semibold transition cursor-pointer sm:flex-initial sm:px-2.5 ${
                  days === opt
                    ? 'bg-[#8A1C7C] text-white'
                    : 'text-[#4B5563] hover:text-[#1A1D3D]'
                }`}
              >
                {opt}d
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void loadAnalytics(days)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1D3D] transition hover:bg-[#F8F9FA] whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5 sm:py-2"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#5F6368] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FECACA] bg-white px-3.5 py-3 text-xs font-medium leading-relaxed text-[#B91C1C] [overflow-wrap:anywhere]">
          {error}
        </div>
      )}

      {/* Live Supabase Platform KPIs */}
      {loading && !platform ? (
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 text-center text-xs text-[#5F6368]">
          Loading platform &amp; exam analytics…
        </div>
      ) : platform ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#5F6368] sm:text-xs">
              <span>Students</span>
              <Users className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C] sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
              {platform.registered_students}
            </div>
            <div className="mt-1 text-[11px] leading-tight text-[#15803D] tabular-nums sm:text-xs">
              {platform.active_test_takers} active takers
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#5F6368] sm:text-xs">
              <span>Attempts ({days}d)</span>
              <Activity className="h-3.5 w-3.5 shrink-0 text-[#2563EB] sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
              {platform.window_attempts}
            </div>
            <div className="mt-1 text-[11px] leading-tight text-[#5F6368] tabular-nums sm:text-xs">
              {platform.total_attempts_all_time} all-time
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#5F6368] sm:text-xs">
              <span>Completion</span>
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#0F766E] sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
              {platform.completion_rate_pct}%
            </div>
            <div className="mt-1 text-[11px] leading-tight text-[#5F6368] tabular-nums sm:text-xs">
              {platform.window_submitted} submitted
            </div>
          </div>

          <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[#5F6368] sm:text-xs">
              <span>Paid Revenue</span>
              <IndianRupee className="h-3.5 w-3.5 shrink-0 text-[#8A1C7C] sm:h-4 sm:w-4" />
            </div>
            <div className="mt-1.5 text-xl font-bold text-[#1A1D3D] tabular-nums sm:mt-2 sm:text-2xl">
              ₹{platform.paid_revenue_inr.toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-[11px] leading-tight text-[#5F6368] tabular-nums sm:text-xs">
              {platform.paid_orders} orders · {platform.active_entitlements} passes
            </div>
          </div>
        </div>
      ) : null}

      {/* Google Analytics Data API Connection & Traffic Card */}
      <div className="min-w-0 space-y-3.5 rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:space-y-4 sm:p-5">
        <div className="flex flex-col justify-between gap-2.5 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-[#2563EB]" />
            <h3 className="text-xs font-semibold text-[#1A1D3D] sm:text-sm">
              Google Analytics Data API
            </h3>
            {ga4 && (
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  ga4.status === 'connected'
                    ? 'bg-[#ECFDF3] text-[#15803D]'
                    : ga4.status === 'api_key_requires_oauth'
                      ? 'bg-[#FFFBEB] text-[#B45309]'
                      : 'bg-[#F3F4F6] text-[#4B5563]'
                }`}
              >
                {ga4.status === 'connected' ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Connected
                  </>
                ) : ga4.status === 'api_key_requires_oauth' ? (
                  <>
                    <KeyRound className="h-3 w-3" />
                    Service Account Needed
                  </>
                ) : (
                  'Setup Required'
                )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#5F6368] sm:gap-2 sm:text-[11px]">
            <span className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-2 py-1 font-mono">
              {ga4?.gtm_container_id || 'GTM-WX3VFSKP'}
            </span>
            <span className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-2 py-1">
              Key: {ga4?.has_api_key ? 'On' : 'Off'}
            </span>
            <span className="rounded-md border border-[#E5E7EB] bg-[#F8F9FA] px-2 py-1">
              OAuth: {ga4?.has_service_account ? 'On' : 'Off'}
            </span>
          </div>
        </div>

        {ga4 && ga4.status !== 'connected' && (
          <p className="rounded-lg border border-[#EAECEF] bg-[#F9FAFB] px-3 py-2.5 text-[11.5px] leading-relaxed text-[#374151] [overflow-wrap:anywhere] sm:px-3.5 sm:text-xs">
            {ga4.message}
          </p>
        )}

        {ga4?.status === 'connected' && ga4.totals && (
          <div className="space-y-3.5 sm:space-y-4">
            {/* Compact Realtime Banner on mobile, card on desktop */}
            <div className="flex items-center justify-between rounded-xl border border-[#F3D1EC] bg-[#FDF2FA] px-3.5 py-2.5 sm:hidden">
              <span className="text-xs font-medium text-[#8A1C7C]">Realtime Active Users</span>
              <span className="text-lg font-bold text-[#1A1D3D] tabular-nums">
                {ga4.realtime_active_users ?? 0}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
              <div className="hidden rounded-xl border border-[#F3D1EC] bg-[#FDF2FA] p-4 sm:block">
                <div className="text-[11px] font-medium text-[#8A1C7C]">Realtime Active</div>
                <div className="mt-1 text-2xl font-bold text-[#1A1D3D] tabular-nums">
                  {ga4.realtime_active_users ?? 0}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:p-4">
                <div className="text-[11px] font-medium text-[#5F6368]">Active Users ({days}d)</div>
                <div className="mt-1 text-lg font-bold text-[#1A1D3D] tabular-nums sm:text-2xl">
                  {ga4.totals.active_users.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:p-4">
                <div className="text-[11px] font-medium text-[#5F6368]">Sessions ({days}d)</div>
                <div className="mt-1 text-lg font-bold text-[#1A1D3D] tabular-nums sm:text-2xl">
                  {ga4.totals.sessions.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:p-4">
                <div className="text-[11px] font-medium text-[#5F6368]">Page Views ({days}d)</div>
                <div className="mt-1 text-lg font-bold text-[#1A1D3D] tabular-nums sm:text-2xl">
                  {ga4.totals.page_views.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-[#E5E7EB] bg-white p-3 sm:p-4">
                <div className="text-[11px] font-medium text-[#5F6368]">Avg Session Time</div>
                <div className="mt-1 text-lg font-bold text-[#1A1D3D] tabular-nums sm:text-2xl">
                  {formatDurationSeconds(ga4.totals.avg_session_seconds)}
                </div>
              </div>
            </div>

            <div className="grid gap-3.5 lg:grid-cols-2 lg:gap-4">
              <DailyBarChart
                title={`GA4 Daily Page Views (${days}d)`}
                subtitle="Fetched from Google Analytics Data API"
                points={ga4.daily.map((d) => ({ label: d.date, value: d.pageViews }))}
                accentHex="#2563EB"
              />
              <div className="min-w-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
                <h4 className="text-xs font-semibold text-[#1A1D3D] sm:text-sm">Top Landing &amp; Exam Pages</h4>
                <div className="mt-2.5 divide-y divide-[#EAECEF] sm:hidden">
                  {ga4.top_pages.map((p) => (
                    <div key={p.path} className="flex items-center justify-between gap-2.5 py-2 text-xs">
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#1A1D3D]">
                        {p.path}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-[#2563EB]">
                        {p.views}v · {p.activeUsers}u
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 hidden overflow-x-auto sm:block">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] text-[11px] uppercase text-[#5F6368]">
                      <tr>
                        <th className="py-2 pr-3">Page Path</th>
                        <th className="py-2 pr-3 text-right">Views</th>
                        <th className="py-2 text-right">Users</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAECEF]">
                      {ga4.top_pages.map((p) => (
                        <tr key={p.path}>
                          <td className="py-2 pr-3 font-mono text-[11px] text-[#1A1D3D]">{p.path}</td>
                          <td className="py-2 pr-3 text-right font-semibold tabular-nums">{p.views}</td>
                          <td className="py-2 text-right tabular-nums text-[#5F6368]">{p.activeUsers}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleTestGa4(e)} className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:gap-2.5">
          <div className="min-w-0 flex-1">
            <label htmlFor="ga4-property-id" className="sr-only">
              GA4 Property ID
            </label>
            <input
              id="ga4-property-id"
              type="text"
              inputMode="numeric"
              value={propertyInput}
              onChange={(e) => setPropertyInput(e.target.value)}
              placeholder={
                ga4?.property_id_configured
                  ? `Property ID (${ga4.property_id_masked}) — test another ID`
                  : 'Numeric GA4 Property ID (e.g. 412345678)'
              }
              className="w-full rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827] outline-none focus:border-[#8A1C7C] sm:px-3.5"
            />
          </div>
          <button
            type="submit"
            disabled={testingGa4}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1A1D3D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#111329] whitespace-nowrap cursor-pointer sm:w-auto"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {testingGa4 ? 'Checking API…' : 'Test GA4 API Connection'}
          </button>
        </form>

        {ga4 && ga4.status !== 'connected' && (
          <div className="rounded-lg border border-[#E5E7EB] bg-[#FCFCFD] px-3 py-2.5 text-[11px] leading-relaxed text-[#4B5563] [overflow-wrap:anywhere] sm:px-3.5 sm:py-3 sm:text-[11.5px]">
            <span className="font-semibold text-[#1A1D3D]">Setup guide:</span>{' '}
            1) Numeric <strong>GA4_PROPERTY_ID</strong>: Google Analytics &rarr; Admin &rarr; Property Details (not <code>G-Q8KSKZMVKB</code>).{' '}
            2) Add your service-account email as <strong>Viewer</strong> in GA4 Property Access Management and enable <strong>Google Analytics Data API</strong> in Google Cloud Console.
          </div>
        )}
      </div>

      {/* Charts + Top Mock Tests */}
      {platform ? (
        <div className="space-y-4 sm:space-y-6">
          <div className="grid gap-3.5 lg:grid-cols-2 lg:gap-6">
            <DailyBarChart
              title={`Daily CBT Exam Attempts (${days}d)`}
              subtitle="Live student exam starts synced from Supabase"
              points={platform.daily_series.map((d) => ({ label: d.date, value: d.attempts }))}
              accentHex="#8A1C7C"
            />
            <DailyBarChart
              title={`New Student Registrations (${days}d)`}
              subtitle="Unique verified student signups per day"
              points={platform.daily_series.map((d) => ({ label: d.date, value: d.signups }))}
              accentHex="#0F766E"
            />
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-5">
            <div>
              <h3 className="flex items-center gap-2 text-xs font-semibold text-[#1A1D3D] sm:text-sm">
                <TrendingUp className="h-4 w-4 shrink-0 text-[#8A1C7C]" />
                Most Attempted Mock Tests
              </h3>
              <p className="mt-0.5 text-[11px] text-[#5F6368] sm:text-xs">
                Top {platform.published_tests} published tests ranked by live student attempt volume.
              </p>
            </div>

            {/* Mobile compact stacked list */}
            <div className="mt-3 divide-y divide-[#EAECEF] sm:hidden">
              {platform.top_tests.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#5F6368]">
                  No mock test attempts recorded yet.
                </div>
              ) : (
                platform.top_tests.map((test) => (
                  <div key={test.exam_id} className="flex items-start justify-between gap-2.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-xs font-medium leading-snug text-[#1A1D3D]">
                        {test.exam_name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5F6368] tabular-nums">
                        {test.attempts} attempts · {test.submitted} submitted
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-[#FDF2FA] px-2 py-1 text-[11px] font-semibold text-[#8A1C7C] tabular-nums">
                      {test.avg_score_pct}% avg
                    </span>
                  </div>
                ))
              )}
            </div>

            {/* Desktop table */}
            <div className="mt-4 hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#5F6368]">
                  <tr>
                    <th className="py-2 pr-3">Mock Test</th>
                    <th className="py-2 pr-3 text-right">Attempts</th>
                    <th className="py-2 pr-3 text-right">Submitted</th>
                    <th className="py-2 text-right">Avg Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECEF]">
                  {platform.top_tests.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-[#5F6368]">
                        No mock test attempts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    platform.top_tests.map((test) => (
                      <tr key={test.exam_id} className="hover:bg-[#F8F9FA]">
                        <td className="py-2.5 pr-3 font-medium text-[#1A1D3D]">{test.exam_name}</td>
                        <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">{test.attempts}</td>
                        <td className="py-2.5 pr-3 text-right tabular-nums text-[#4B5563]">{test.submitted}</td>
                        <td className="py-2.5 text-right font-semibold tabular-nums text-[#8A1C7C]">
                          {test.avg_score_pct}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
