import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api/axios';
import {
  CategoryBarChart,
  MonthlyTrendChart,
  PaymentDonutChart,
  PipelineBarChart,
} from '../components/AnalyticsCharts';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  RefreshIcon,
  StarIcon,
  ThumbsUpIcon,
  TrendingUpIcon,
  WalletIcon,
  WrenchIcon,
} from '../components/Icons';
import { formatCurrency, formatDate } from '../utils/formatters';

const RANGE_OPTIONS = [
  { id: 'all', label: 'All Time' },
  { id: '12m', label: '12 Months' },
  { id: '90d', label: '90 Days' },
  { id: '30d', label: '30 Days' },
];

export default function AnalyticsPage() {
  const [range, setRange] = useState('all');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async (selectedRange, { isRefresh = false } = {}) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/analytics', { params: { range: selectedRange } });
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load analytics data.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics(range);
  }, [range, loadAnalytics]);

  const summary = data?.summary || {};
  const approval = data?.approvalBreakdown || { pending: 0, approved: 0, declined: 0 };
  const totalApprovals = Math.max(1, approval.approved + approval.declined + approval.pending);
  const feedbackSummary = data?.feedbackSummary || {
    averageRating: null,
    totalFeedback: 0,
    ratingDistribution: [5, 4, 3, 2, 1].map((r) => ({ rating: r, count: 0 })),
    recentFeedback: [],
  };
  const maxRatingCount = Math.max(
    1,
    ...(feedbackSummary.ratingDistribution || []).map((r) => r.count || 0)
  );

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 hover:underline dark:text-teal-400"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            Back to Admin Dashboard
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Analytics Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            Track most repaired device categories, payment methods (UPI/Cash/Online), quote approvals, and customer feedback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Date range"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs dark:border-slate-700 dark:bg-slate-900"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  range === opt.id
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => loadAnalytics(range, { isRefresh: true })}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshIcon className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading repair analytics...
        </div>
      ) : data ? (
        <div className="mt-6 space-y-6">
          {/* KPI Summary Row */}
          <section aria-label="Key performance metrics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 shadow-xs dark:border-teal-800/80 dark:bg-teal-950/35 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-teal-800 uppercase dark:text-teal-300">
                  Most Repaired
                </span>
                <WrenchIcon className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              </div>
              <p className="mt-2 truncate text-xl font-extrabold text-teal-950 dark:text-teal-100 sm:text-2xl">
                {data.topRepairedCategory?.category || '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                {data.topRepairedCategory
                  ? `${data.topRepairedCategory.count} repaired job(s)`
                  : 'No completed repairs yet'}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs dark:border-emerald-800/80 dark:bg-emerald-950/35 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-800 uppercase dark:text-emerald-300">
                  Total Revenue
                </span>
                <WalletIcon className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-emerald-950 dark:text-emerald-100 sm:text-3xl">
                {formatCurrency(summary.totalRevenue || 0)}
              </p>
              <p className="mt-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Avg. {formatCurrency(summary.averageTicketValue || 0)} &bull; {summary.paidJobsCount || 0} paid
              </p>
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 shadow-xs dark:border-sky-800/80 dark:bg-sky-950/35 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-sky-800 uppercase dark:text-sky-300">
                  Quote Approval
                </span>
                <ThumbsUpIcon className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-sky-950 dark:text-sky-100 sm:text-3xl">
                {summary.approvalRate !== null && summary.approvalRate !== undefined
                  ? `${summary.approvalRate}%`
                  : '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-sky-700 dark:text-sky-400">
                {approval.approved} approved &bull; {approval.declined} declined
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs dark:border-amber-800/80 dark:bg-amber-950/35 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-800 uppercase dark:text-amber-300">
                  Customer Rating
                </span>
                <StarIcon className="h-5 w-5 text-amber-500" filled />
              </div>
              <p className="mt-2 font-mono text-2xl font-extrabold text-amber-950 dark:text-amber-100 sm:text-3xl">
                {feedbackSummary.averageRating !== null ? `${feedbackSummary.averageRating}/5` : '—'}
              </p>
              <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
                {feedbackSummary.totalFeedback} review(s) submitted
              </p>
            </div>
          </section>

          {/* Primary Charts: Categories + Payments */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <CategoryBarChart categoryStats={data.categoryStats} />
            <PaymentDonutChart
              paymentStats={data.paymentStats}
              paymentChannelSplit={data.paymentChannelSplit}
            />
          </div>

          {/* Trend + Pipeline & Approvals */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <MonthlyTrendChart monthlyTrend={data.monthlyTrend} />
            </div>

            <div className="space-y-6 lg:col-span-5">
              <PipelineBarChart statusBreakdown={data.statusBreakdown} />

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <TrendingUpIcon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  Customer Permission Responses
                </h2>
                <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  {approval.approved > 0 && (
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${(approval.approved / totalApprovals) * 100}%` }}
                    />
                  )}
                  {approval.declined > 0 && (
                    <div
                      className="h-full bg-rose-500"
                      style={{ width: `${(approval.declined / totalApprovals) * 100}%` }}
                    />
                  )}
                  {approval.pending > 0 && (
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${(approval.pending / totalApprovals) * 100}%` }}
                    />
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-emerald-50 p-2 dark:bg-emerald-950/40">
                    <dt className="font-bold text-emerald-700 dark:text-emerald-300">Approved</dt>
                    <dd className="mt-0.5 font-mono text-base font-extrabold text-emerald-900 dark:text-emerald-100">
                      {approval.approved}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-rose-50 p-2 dark:bg-rose-950/40">
                    <dt className="font-bold text-rose-700 dark:text-rose-300">Declined</dt>
                    <dd className="mt-0.5 font-mono text-base font-extrabold text-rose-900 dark:text-rose-100">
                      {approval.declined}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-amber-50 p-2 dark:bg-amber-950/40">
                    <dt className="font-bold text-amber-700 dark:text-amber-300">Pending</dt>
                    <dd className="mt-0.5 font-mono text-base font-extrabold text-amber-900 dark:text-amber-100">
                      {approval.pending}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>

          {/* Customer Feedback Ratings + Recent Reviews */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Customer Feedback &amp; Ratings
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Distribution */}
              <div className="space-y-4 lg:col-span-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-center dark:border-amber-800 dark:bg-amber-950/35">
                  <p className="font-mono text-4xl font-extrabold text-amber-900 dark:text-amber-200">
                    {feedbackSummary.averageRating !== null ? feedbackSummary.averageRating : '—'}
                  </p>
                  <div className="mt-1 flex items-center justify-center gap-1 text-amber-500">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <StarIcon
                        key={star}
                        className="h-4 w-4"
                        filled={
                          feedbackSummary.averageRating !== null &&
                          star <= Math.round(feedbackSummary.averageRating)
                        }
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Based on {feedbackSummary.totalFeedback} customer review(s)
                  </p>
                </div>

                <ul className="space-y-2">
                  {(feedbackSummary.ratingDistribution || []).map((row) => {
                    const widthPct = row.count > 0 ? Math.max(5, (row.count / maxRatingCount) * 100) : 0;
                    return (
                      <li key={row.rating} className="flex items-center gap-2.5 text-xs">
                        <span className="inline-flex w-8 items-center gap-0.5 font-mono font-bold text-slate-700 dark:text-slate-300">
                          {row.rating}
                          <StarIcon className="h-3 w-3 text-amber-500" filled />
                        </span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-amber-400 transition-all duration-500"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        <span className="w-6 text-right font-mono font-bold text-slate-600 dark:text-slate-400">
                          {row.count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Recent Reviews */}
              <div className="lg:col-span-8">
                {feedbackSummary.recentFeedback?.length > 0 ? (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {feedbackSummary.recentFeedback.map((fb) => (
                      <li key={`${fb.jobId}-${fb.submittedAt}`} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <Link
                                to={`/jobs/${fb.jobId}`}
                                className="font-mono text-xs font-extrabold text-teal-700 hover:underline dark:text-teal-400"
                              >
                                {fb.ticketId}
                              </Link>
                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                {fb.deviceName}
                              </span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {fb.deviceCategory}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {fb.customerName} &bull; {formatDate(fb.submittedAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-0.5 text-amber-500" aria-label={`${fb.rating} out of 5 stars`}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <StarIcon key={star} className="h-3.5 w-3.5" filled={star <= fb.rating} />
                            ))}
                          </div>
                        </div>
                        {fb.comment && (
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                            &ldquo;{fb.comment}&rdquo;
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No customer feedback submitted yet in this date range.
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
