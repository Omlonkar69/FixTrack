import { useMemo, useState } from 'react';
import { formatCurrency } from '../utils/formatters';

const PAYMENT_COLORS = {
  UPI: '#0d9488',
  CASH: '#f59e0b',
  CARD: '#0284c7',
  BANK_TRANSFER: '#6366f1',
  ONLINE_OTHER: '#8b5cf6',
  UNSPECIFIED: '#94a3b8',
};

const STAGE_BAR_COLORS = {
  COLLECTION: 'bg-slate-500 dark:bg-slate-400',
  CHECKUP: 'bg-sky-500 dark:bg-sky-400',
  REPAIRING: 'bg-amber-500 dark:bg-amber-400',
  PICKUP: 'bg-teal-500 dark:bg-teal-400',
  DELIVERED: 'bg-emerald-500 dark:bg-emerald-400',
};

export function CategoryBarChart({ categoryStats = [] }) {
  const [metric, setMetric] = useState('repairedCount'); // 'repairedCount' | 'totalCount' | 'revenue'

  const sorted = useMemo(() => {
    return [...categoryStats].sort(
      (a, b) => (b[metric] || 0) - (a[metric] || 0) || b.totalCount - a.totalCount
    );
  }, [categoryStats, metric]);

  const maxValue = Math.max(1, ...sorted.map((item) => Number(item[metric]) || 0));
  const totalMetric = sorted.reduce((sum, item) => sum + (Number(item[metric]) || 0), 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Most Repaired Device Categories
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Compare repair demand, total intake volume, and revenue by category
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
          {[
            { id: 'repairedCount', label: 'Repaired' },
            { id: 'totalCount', label: 'All Jobs' },
            { id: 'revenue', label: 'Revenue' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMetric(opt.id)}
              className={`rounded-lg px-2.5 py-1 transition-colors ${
                metric === opt.id
                  ? 'bg-white text-teal-800 shadow-xs dark:bg-slate-900 dark:text-teal-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {sorted.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No repair jobs recorded for this time range yet.
        </p>
      ) : (
        <ul className="mt-5 space-y-3.5" aria-label="Category repair breakdown">
          {sorted.map((item, idx) => {
            const value = Number(item[metric]) || 0;
            const widthPct = maxValue > 0 ? Math.max(value > 0 ? 4 : 0, (value / maxValue) * 100) : 0;
            const sharePct = totalMetric > 0 ? Math.round((value / totalMetric) * 100) : 0;
            const isTop = idx === 0 && value > 0;

            return (
              <li key={item.category} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      {item.category}
                    </span>
                    {isTop && (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-teal-800 uppercase dark:bg-teal-900/70 dark:text-teal-300">
                        Top
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2 font-mono text-xs">
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {metric === 'revenue' ? formatCurrency(value) : value}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">({sharePct}%)</span>
                  </div>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isTop
                        ? 'bg-gradient-to-r from-teal-600 to-emerald-500'
                        : 'bg-teal-500/80 dark:bg-teal-500/70'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {item.repairedCount} repaired &bull; {item.declinedCount} declined &bull; {item.activeCount} active &bull;{' '}
                  {formatCurrency(item.revenue)} collected
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function PaymentDonutChart({ paymentStats = [], paymentChannelSplit }) {
  const [metric, setMetric] = useState('count'); // 'count' | 'revenue'
  const [activeMethod, setActiveMethod] = useState(null);

  const slices = useMemo(() => {
    const items = paymentStats.map((item) => ({
      ...item,
      value: Number(item[metric]) || 0,
      color: PAYMENT_COLORS[item.method] || PAYMENT_COLORS.UNSPECIFIED,
    }));
    const unspecVal = Number(paymentChannelSplit?.unspecified?.[metric]) || 0;
    if (unspecVal > 0) {
      items.push({
        method: 'UNSPECIFIED',
        label: 'Unspecified',
        type: 'UNSPECIFIED',
        count: paymentChannelSplit.unspecified.count,
        revenue: paymentChannelSplit.unspecified.revenue,
        value: unspecVal,
        color: PAYMENT_COLORS.UNSPECIFIED,
      });
    }
    return items.filter((i) => i.value > 0);
  }, [paymentStats, paymentChannelSplit, metric]);

  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const radius = 64;
  const circumference = 2 * Math.PI * radius;

  const arcSegments = useMemo(() => {
    let offset = 0;
    return slices.map((slice) => {
      const fraction = total > 0 ? slice.value / total : 0;
      const dashLength = fraction * circumference;
      const segment = {
        ...slice,
        fraction,
        pct: Math.round(fraction * 100),
        dashArray: `${dashLength} ${Math.max(0, circumference - dashLength)}`,
        dashOffset: -offset,
      };
      offset += dashLength;
      return segment;
    });
  }, [slices, total, circumference]);

  const hovered = arcSegments.find((s) => s.method === activeMethod) || null;
  const onlineVal = Number(paymentChannelSplit?.online?.[metric]) || 0;
  const cashVal = Number(paymentChannelSplit?.cash?.[metric]) || 0;
  const unspecSplitVal = Number(paymentChannelSplit?.unspecified?.[metric]) || 0;
  const splitTotal = Math.max(1, onlineVal + cashVal + unspecSplitVal);
  const onlinePct = Math.round((onlineVal / splitTotal) * 100);
  const cashPct = Math.round((cashVal / splitTotal) * 100);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            Payment Method Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Online (UPI, Card, Bank) vs Cash transactions
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
          {[
            { id: 'count', label: 'Count' },
            { id: 'revenue', label: 'Revenue' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMetric(opt.id)}
              className={`rounded-lg px-2.5 py-1 transition-colors ${
                metric === opt.id
                  ? 'bg-white text-teal-800 shadow-xs dark:bg-slate-900 dark:text-teal-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {total === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No paid deliveries recorded in this time range yet.
        </p>
      ) : (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-1 items-center gap-6 sm:grid-cols-12">
            {/* Donut SVG */}
            <div className="relative mx-auto flex h-44 w-44 items-center justify-center sm:col-span-5">
              <svg
                viewBox="0 0 180 180"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label="Donut chart of payment methods"
              >
                <circle
                  cx="90"
                  cy="90"
                  r={radius}
                  fill="none"
                  strokeWidth="22"
                  className="stroke-slate-100 dark:stroke-slate-800"
                />
                {arcSegments.map((seg) => (
                  <circle
                    key={seg.method}
                    cx="90"
                    cy="90"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={activeMethod === seg.method ? 27 : 22}
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setActiveMethod(seg.method)}
                    onMouseLeave={() => setActiveMethod(null)}
                  >
                    <title>
                      {seg.label}: {metric === 'revenue' ? formatCurrency(seg.value) : `${seg.value} paid`} ({seg.pct}%)
                    </title>
                  </circle>
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  {hovered ? hovered.label : metric === 'revenue' ? 'Collected' : 'Paid Jobs'}
                </span>
                <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-white">
                  {hovered
                    ? metric === 'revenue'
                      ? formatCurrency(hovered.value)
                      : hovered.value
                    : metric === 'revenue'
                      ? formatCurrency(total)
                      : total}
                </span>
                {hovered && (
                  <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">
                    {hovered.pct}%
                  </span>
                )}
              </div>
            </div>

            {/* Legend */}
            <ul className="space-y-2.5 sm:col-span-7">
              {arcSegments.map((seg) => (
                <li
                  key={seg.method}
                  onMouseEnter={() => setActiveMethod(seg.method)}
                  onMouseLeave={() => setActiveMethod(null)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${
                    activeMethod === seg.method
                      ? 'border-teal-300 bg-teal-50/70 dark:border-teal-700 dark:bg-teal-950/50'
                      : 'border-slate-100 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                      aria-hidden="true"
                    />
                    <div>
                      <span className="font-extrabold text-slate-900 dark:text-slate-100">
                        {seg.label}
                      </span>
                      <span className="ml-1.5 text-[10px] font-bold text-slate-500 uppercase dark:text-slate-400">
                        {seg.type === 'CASH' ? 'Offline' : seg.type === 'ONLINE' ? 'Online' : ''}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="block font-extrabold text-slate-900 dark:text-white">
                      {metric === 'revenue' ? formatCurrency(seg.revenue) : `${seg.count} txn`}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {seg.pct}% &bull; {metric === 'revenue' ? `${seg.count} txn` : formatCurrency(seg.revenue)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Online vs Cash Stacked Bar */}
          <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-teal-700 dark:text-teal-300">
                Online: {onlinePct}% ({metric === 'revenue' ? formatCurrency(onlineVal) : `${onlineVal}`})
              </span>
              <span className="text-amber-700 dark:text-amber-300">
                Cash: {cashPct}% ({metric === 'revenue' ? formatCurrency(cashVal) : `${cashVal}`})
              </span>
            </div>
            <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              {onlineVal > 0 && (
                <div
                  className="h-full bg-teal-600 transition-all duration-500"
                  style={{ width: `${(onlineVal / splitTotal) * 100}%` }}
                />
              )}
              {cashVal > 0 && (
                <div
                  className="h-full bg-amber-500 transition-all duration-500"
                  style={{ width: `${(cashVal / splitTotal) * 100}%` }}
                />
              )}
              {unspecSplitVal > 0 && (
                <div
                  className="h-full bg-slate-400 transition-all duration-500"
                  style={{ width: `${(unspecSplitVal / splitTotal) * 100}%` }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export function MonthlyTrendChart({ monthlyTrend = [] }) {
  const [mode, setMode] = useState('jobs'); // 'jobs' | 'revenue'

  const maxVal = Math.max(
    1,
    ...monthlyTrend.map((m) =>
      mode === 'revenue' ? Number(m.revenue) || 0 : Math.max(m.jobsCreated || 0, m.repaired || 0)
    )
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            6-Month Activity Trend
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {mode === 'jobs'
              ? 'Devices logged vs repaired each month'
              : 'Monthly revenue collected from paid jobs'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-800">
          {[
            { id: 'jobs', label: 'Jobs' },
            { id: 'revenue', label: 'Revenue' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMode(opt.id)}
              className={`rounded-lg px-2.5 py-1 transition-colors ${
                mode === opt.id
                  ? 'bg-white text-teal-800 shadow-xs dark:bg-slate-900 dark:text-teal-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <div className="grid h-48 grid-cols-6 items-end gap-2 border-b border-slate-200 pb-2 dark:border-slate-700 sm:gap-4">
          {monthlyTrend.map((bucket) => {
            if (mode === 'revenue') {
              const rev = Number(bucket.revenue) || 0;
              const hPct = rev > 0 ? Math.max(6, (rev / maxVal) * 100) : 0;
              return (
                <div key={bucket.month} className="flex h-full min-h-0 flex-col items-center justify-end gap-1">
                  <span className="font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {rev > 0 ? formatCurrency(rev) : '₹0'}
                  </span>
                  <div className="flex min-h-0 w-full flex-1 items-end justify-center">
                    <div
                      title={`${bucket.label}: ${formatCurrency(rev)}`}
                      className="w-full max-w-10 rounded-t-lg bg-gradient-to-t from-teal-700 to-emerald-400 transition-all duration-500"
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                </div>
              );
            }

            const createdH = bucket.jobsCreated > 0 ? Math.max(6, (bucket.jobsCreated / maxVal) * 100) : 0;
            const repairedH = bucket.repaired > 0 ? Math.max(6, (bucket.repaired / maxVal) * 100) : 0;
            return (
              <div key={bucket.month} className="flex h-full min-h-0 flex-col items-center justify-end gap-1">
                <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {bucket.jobsCreated}/{bucket.repaired}
                </span>
                <div className="flex min-h-0 w-full flex-1 items-end justify-center gap-1">
                  <div
                    title={`${bucket.label}: ${bucket.jobsCreated} logged`}
                    className="w-3.5 rounded-t-md bg-slate-300 transition-all duration-500 dark:bg-slate-600 sm:w-5"
                    style={{ height: `${createdH}%` }}
                  />
                  <div
                    title={`${bucket.label}: ${bucket.repaired} repaired`}
                    className="w-3.5 rounded-t-md bg-teal-600 transition-all duration-500 dark:bg-teal-400 sm:w-5"
                    style={{ height: `${repairedH}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-2 grid grid-cols-6 gap-2 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 sm:gap-4">
          {monthlyTrend.map((bucket) => (
            <span key={bucket.month} className="truncate">
              {bucket.label}
            </span>
          ))}
        </div>

        {mode === 'jobs' && (
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" aria-hidden="true" />
              Logged
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-600 dark:bg-teal-400" aria-hidden="true" />
              Repaired
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

export function PipelineBarChart({ statusBreakdown = [] }) {
  const maxVal = Math.max(1, ...statusBreakdown.map((s) => s.count || 0));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
        Workflow Stage Distribution
      </h2>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
        Job count across the 4 repair stages and closed deliveries
      </p>

      <ul className="mt-5 space-y-3">
        {statusBreakdown.map((stage) => {
          const pct = stage.count > 0 ? Math.max(4, (stage.count / maxVal) * 100) : 0;
          return (
            <li key={stage.status} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700 dark:text-slate-200">{stage.label}</span>
                <span className="font-mono text-slate-900 dark:text-white">{stage.count}</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${STAGE_BAR_COLORS[stage.status] || 'bg-teal-500'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
