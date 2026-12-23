import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getErrorMessage } from '../api/axios';
import DevicePhoto from '../components/DevicePhoto';
import NotificationBell from '../components/NotificationBell';
import StatusBadge, { ApprovalBadge, OutcomeBadge, PaymentBadge } from '../components/StatusBadge';
import {
  AlertTriangleIcon,
  BarChartIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  InboxIcon,
  PackageIcon,
  RefreshIcon,
  SearchIcon,
  StarIcon,
  XIcon,
} from '../components/Icons';
import {
  formatCurrency,
  formatDate,
  inferDeviceCategory,
  isJobOverdue,
  isJobStale,
  isUntouchedCollection,
} from '../utils/formatters';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'COLLECTION', label: 'Collection' },
  { value: 'CHECKUP', label: 'Checkup' },
  { value: 'REPAIRING', label: 'Repairing' },
  { value: 'PICKUP', label: 'Ready for Pickup' },
  { value: 'DELIVERED', label: 'Delivered' },
];

export default function DashboardPage() {
  const [allJobs, setAllJobs] = useState([]);
  const [filteredJobs, setFilteredJobs] = useState([]);
  const [partsJobs, setPartsJobs] = useState([]);
  const [attentionJobs, setAttentionJobs] = useState([]);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'parts' | 'attention'
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [runningReminders, setRunningReminders] = useState(false);
  const [acknowledgingId, setAcknowledgingId] = useState('');
  const [toast, setToast] = useState(null);
  const [bellRefreshKey, setBellRefreshKey] = useState(0);

  const searchInputId = useId();
  const statusSelectId = useId();

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadSummaryData = useCallback(async () => {
    try {
      const [jobsRes, partsRes, overdueRes, staleRes] = await Promise.all([
        api.get('/jobs'),
        api.get('/jobs/parts-list'),
        api.get('/jobs', { params: { overdue: 'true' } }),
        api.get('/jobs', { params: { stale: 'true' } }),
      ]);

      const jobsList = jobsRes.data?.data || [];
      setAllJobs(jobsList);
      setPartsJobs(partsRes.data?.data || []);

      const mergedMap = new Map();
      for (const job of overdueRes.data?.data || []) {
        mergedMap.set(job._id, job);
      }
      for (const job of staleRes.data?.data || []) {
        mergedMap.set(job._id, job);
      }
      setAttentionJobs(Array.from(mergedMap.values()));
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFilteredJobs = useCallback(async (search, status) => {
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (status) params.status = status;
      const res = await api.get('/jobs', { params });
      setFilteredJobs(res.data?.data || []);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to filter repair jobs.'));
    }
  }, []);

  useEffect(() => {
    loadSummaryData();
  }, [loadSummaryData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFilteredJobs(searchTerm, statusFilter);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchTerm, statusFilter, loadFilteredJobs]);

  const unacknowledgedJobs = useMemo(
    () => allJobs.filter((job) => job.isAcknowledgedByAdmin === false),
    [allJobs]
  );

  const kpis = useMemo(
    () => ({
      untouched: allJobs.filter(isUntouchedCollection).length,
      waitingParts: partsJobs.length,
      overdue: allJobs.filter(isJobOverdue).length,
      readyPickup: allJobs.filter((j) => j.status === 'PICKUP').length,
    }),
    [allJobs, partsJobs]
  );

  const handleAcknowledge = async (jobId, ticketId) => {
    setAcknowledgingId(jobId);
    setError('');
    try {
      await api.patch(`/jobs/${jobId}/acknowledge`);
      setAllJobs((prev) =>
        prev.map((j) => (j._id === jobId ? { ...j, isAcknowledgedByAdmin: true } : j))
      );
      setFilteredJobs((prev) =>
        prev.map((j) => (j._id === jobId ? { ...j, isAcknowledgedByAdmin: true } : j))
      );
      setAttentionJobs((prev) =>
        prev.map((j) => (j._id === jobId ? { ...j, isAcknowledgedByAdmin: true } : j))
      );
      showToast('success', `Acknowledged staff intake ${ticketId}.`);
    } catch (err) {
      showToast('error', getErrorMessage(err, 'Could not acknowledge job.'));
    } finally {
      setAcknowledgingId('');
    }
  };

  const handleRunReminders = async () => {
    setRunningReminders(true);
    try {
      const res = await api.post('/admin/run-reminders');
      const { customerRemindersSent, policyExpiredCount, adminUntouchedAlertsSent } =
        res.data?.data || {};
      showToast(
        'success',
        `Reminders sent — Customer: ${customerRemindersSent ?? 0}, Policy expired: ${policyExpiredCount ?? 0}, Admin alerts: ${adminUntouchedAlertsSent ?? 0}.`
      );
      setBellRefreshKey((prev) => prev + 1);
      loadSummaryData();
    } catch (err) {
      showToast('error', getErrorMessage(err, 'Failed to run daily reminders.'));
    } finally {
      setRunningReminders(false);
    }
  };

  const displayedJobs =
    activeTab === 'all' ? filteredJobs : activeTab === 'parts' ? partsJobs : attentionJobs;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Admin Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            Manage shop queue, quotes, parts shopping list, and pickup policy alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/analytics"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-bold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
          >
            <BarChartIcon className="h-4 w-4" />
            Analytics
          </Link>

          <button
            type="button"
            disabled={runningReminders}
            onClick={handleRunReminders}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 shadow-xs transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshIcon className={`h-4 w-4 ${runningReminders ? 'animate-spin' : ''}`} />
            {runningReminders ? 'Running...' : 'Run Daily Reminders'}
          </button>

          <NotificationBell refreshKey={bellRefreshKey} />

          <Link
            to="/intake"
            className="inline-flex min-h-11 items-center rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-teal-700"
          >
            + New Intake
          </Link>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div
          role={toast.type === 'error' ? 'alert' : 'status'}
          className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
            toast.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
            className="rounded-md p-1 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Pinned Top Alert Banner for Unreviewed Helper Drop-offs */}
      {unacknowledgedJobs.length > 0 && (
        <section
          aria-label="Unreviewed staff intakes"
          className="mt-6 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 shadow-xs dark:border-amber-700 dark:bg-amber-950/35 sm:p-5"
        >
          <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
            <AlertTriangleIcon className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <h2 className="text-sm font-extrabold uppercase tracking-wide">
              Unreviewed / New Devices Logged by Staff ({unacknowledgedJobs.length})
            </h2>
          </div>

          <ul className="mt-3 divide-y divide-amber-200 rounded-xl bg-white/90 ring-1 ring-amber-300 dark:divide-slate-800 dark:bg-slate-900 dark:ring-amber-800">
            {unacknowledgedJobs.map((job) => (
              <li
                key={job._id}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/jobs/${job._id}`}
                      className="font-mono text-sm font-extrabold text-slate-900 hover:text-teal-700 hover:underline dark:text-white dark:hover:text-teal-400"
                    >
                      {job.ticketId}
                    </Link>
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{job.deviceName}</span>
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/60 dark:text-amber-300">
                      Logged by {job.registeredBy?.name || 'Staff'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-slate-400">
                    {job.customerName} &bull; {job.reportedIssue}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Link
                    to={`/jobs/${job._id}`}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Inspect
                  </Link>
                  <button
                    type="button"
                    disabled={acknowledgingId === job._id}
                    onClick={() => handleAcknowledge(job._id, job.ticketId)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                  >
                    <CheckIcon className="h-3.5 w-3.5" />
                    {acknowledgingId === job._id ? 'Saving...' : 'Acknowledge'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* KPI Summary Cards */}
      <section aria-label="Shop summary metrics" className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setStatusFilter('COLLECTION');
          }}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase dark:text-slate-400">Untouched &gt;24h</span>
            <InboxIcon className="h-5 w-5 text-slate-500 dark:text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-slate-900 dark:text-white">{kpis.untouched}</p>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">In Collection</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('parts')}
          className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 text-left shadow-xs transition-colors hover:border-amber-300 dark:border-amber-800/80 dark:bg-amber-950/30 dark:hover:border-amber-700 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-amber-800 uppercase dark:text-amber-300">Waiting for Parts</span>
            <PackageIcon className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-amber-900 dark:text-amber-200">{kpis.waitingParts}</p>
          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">Open shopping list</p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attention')}
          className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 text-left shadow-xs transition-colors hover:border-rose-300 dark:border-rose-800/80 dark:bg-rose-950/30 dark:hover:border-rose-700 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-800 uppercase dark:text-rose-300">Overdue Jobs</span>
            <ClockIcon className="h-5 w-5 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-rose-900 dark:text-rose-200">{kpis.overdue}</p>
          <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-400">Past est. completion</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setStatusFilter('PICKUP');
          }}
          className="rounded-2xl border border-teal-200 bg-teal-50/40 p-4 text-left shadow-xs transition-colors hover:border-teal-300 dark:border-teal-800/80 dark:bg-teal-950/30 dark:hover:border-teal-700 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-teal-800 uppercase dark:text-teal-300">Ready for Pickup</span>
            <CheckIcon className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          </div>
          <p className="mt-2 font-mono text-3xl font-extrabold text-teal-900 dark:text-teal-200">{kpis.readyPickup}</p>
          <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">30-day policy active</p>
        </button>
      </section>

      {/* Tabs & Filters */}
      <section className="mt-8 rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 pt-3 dark:border-slate-800 sm:px-6">
          <div role="tablist" aria-label="Job views" className="flex gap-1 overflow-x-auto">
            {[
              { id: 'all', label: `All Jobs (${allJobs.length})` },
              { id: 'parts', label: `Market Parts List (${partsJobs.length})` },
              { id: 'attention', label: `Overdue / Stale (${attentionJobs.length})` },
            ].map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 px-3 pb-3 pt-1 text-sm font-bold whitespace-nowrap transition-colors ${
                    selected
                      ? 'border-teal-600 text-teal-800 dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab === 'all' && (
          <div className="border-b border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 sm:px-6">
            <search>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="relative sm:col-span-8">
                  <label htmlFor={searchInputId} className="sr-only">
                    Search jobs by ticket ID, customer name, or phone
                  </label>
                  <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    id={searchInputId}
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by Ticket ID, customer name, or phone..."
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor={statusSelectId} className="sr-only">
                    Filter by status
                  </label>
                  <select
                    id={statusSelectId}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value || 'all'} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </search>
          </div>
        )}

        {/* Content */}
        {loading ? (
          <div className="p-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
            Loading repair jobs...
          </div>
        ) : displayedJobs.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">No jobs match this view.</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeTab === 'parts'
                ? 'No devices are currently flagged as waiting for market parts.'
                : activeTab === 'attention'
                  ? 'No overdue or stale (>3 days untouched) jobs right now.'
                  : 'Try clearing your search or status filter.'}
            </p>
          </div>
        ) : activeTab === 'parts' ? (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {partsJobs.map((job) => (
              <li key={job._id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 sm:px-6">
                <Link to={`/jobs/${job._id}`} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <DevicePhoto
                      src={job.devicePhotoUrl}
                      alt={job.deviceName}
                      className="h-14 w-14 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                          {job.ticketId}
                        </span>
                        <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{job.deviceName}</span>
                      </div>
                      <p className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                        <PackageIcon className="h-3.5 w-3.5" />
                        Part Needed: {job.partNeeded || 'Unspecified part — open job to update'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {job.customerName} &bull; Est. {formatDate(job.estimatedCompletionDate)}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-bold text-teal-700 dark:text-teal-400">
                    Open <ChevronRightIcon className="h-4 w-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-xs font-bold tracking-wide text-slate-500 uppercase dark:bg-slate-800/70 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 sm:px-6">Device / Ticket</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Status &amp; Flags</th>
                  <th className="px-4 py-3">Quote</th>
                  <th className="px-4 py-3">Logged By</th>
                  <th className="px-4 py-3 text-right sm:px-6">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                {displayedJobs.map((job) => {
                  const overdue = isJobOverdue(job);
                  const stale = isJobStale(job);
                  return (
                    <tr key={job._id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                      <td className="px-4 py-3.5 sm:px-6">
                        <div className="flex items-center gap-3">
                          <DevicePhoto
                            src={job.devicePhotoUrl}
                            alt={job.deviceName}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover"
                          />
                          <div className="min-w-0">
                            <span className="block font-mono text-xs font-extrabold text-teal-800 dark:text-teal-400">
                              {job.ticketId}
                            </span>
                            <span className="block max-w-[200px] truncate font-bold text-slate-900 dark:text-slate-100">
                              {job.deviceName}
                            </span>
                            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {job.deviceCategory && job.deviceCategory !== 'Other'
                                ? job.deviceCategory
                                : inferDeviceCategory(job.deviceName)}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{job.customerName}</p>
                        <p className="font-mono text-xs text-slate-500 dark:text-slate-400">{job.customerPhone}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <StatusBadge status={job.status} />
                          <OutcomeBadge outcome={job.repairOutcome} />
                          {job.status === 'CHECKUP' && (
                            <ApprovalBadge decision={job.customerApproval?.decision} />
                          )}
                          {job.feedback?.rating > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800">
                              <StarIcon className="h-3 w-3 text-amber-500" filled />
                              {job.feedback.rating}/5
                            </span>
                          )}
                          {!job.isAcknowledgedByAdmin && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-900/60 dark:text-amber-300">
                              Unreviewed
                            </span>
                          )}
                          {job.waitingForParts && job.status === 'REPAIRING' && (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-700">
                              Waiting Part
                            </span>
                          )}
                          {overdue && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                              Overdue
                            </span>
                          )}
                          {stale && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                              Stale &gt;3d
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {job.totalQuote > 0 ? formatCurrency(job.totalQuote) : '—'}
                        </p>
                        {(job.status === 'DELIVERED' || job.paymentStatus === 'PAID') && (
                          <div className="mt-1">
                            <PaymentBadge status={job.paymentStatus} method={job.paymentMethod} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                        <p className="font-semibold text-slate-800 dark:text-slate-200">
                          {job.registeredBy?.name || 'Unknown'}
                        </p>
                        <p>{formatDate(job.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-right sm:px-6">
                        <Link
                          to={`/jobs/${job._id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
                        >
                          Manage
                          <ChevronRightIcon className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
