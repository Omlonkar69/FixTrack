import { useCallback, useEffect, useId, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getErrorMessage } from '../api/axios';
import DevicePhoto from '../components/DevicePhoto';
import PaymentMethodModal from '../components/PaymentMethodModal';
import StageProgressBar from '../components/StageProgressBar';
import StatusBadge, {
  ApprovalBadge,
  OutcomeBadge,
  PaymentBadge,
} from '../components/StatusBadge';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  BellIcon,
  CheckIcon,
  CreditCardIcon,
  PackageIcon,
  ShieldIcon,
  StarIcon,
} from '../components/Icons';
import {
  DEVICE_CATEGORIES,
  formatCurrency,
  formatDate,
  formatDateTime,
  getDaysRemaining,
  inferDeviceCategory,
  NOTIFICATION_TYPE_LABELS,
  PAYMENT_METHOD_CHANNELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  RATING_LABELS,
  STATUS_LABELS,
  toDateInputValue,
} from '../utils/formatters';

export default function JobDetailPage() {
  const { id } = useParams();
  const [job, setJob] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(null);

  // Quote form state
  const [diagnosedIssue, setDiagnosedIssue] = useState('');
  const [deviceCategory, setDeviceCategory] = useState('Other');
  const [partCost, setPartCost] = useState('0');
  const [laborCost, setLaborCost] = useState('0');
  const [estimatedCompletionDate, setEstimatedCompletionDate] = useState('');
  const [waitingForParts, setWaitingForParts] = useState(false);
  const [partNeeded, setPartNeeded] = useState('');
  const [savingQuote, setSavingQuote] = useState(false);

  // Transition state
  const [transitionNote, setTransitionNote] = useState('');
  const [verbalPermissionConfirmed, setVerbalPermissionConfirmed] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);

  // Payment modal & post-delivery payment update state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPaymentMethod, setEditingPaymentMethod] = useState('UPI');
  const [savingPayment, setSavingPayment] = useState(false);

  const diagId = useId();
  const categoryId = useId();
  const partCostId = useId();
  const laborCostId = useId();
  const etaId = useId();
  const waitPartsId = useId();
  const partNeededId = useId();
  const noteId = useId();
  const verbalId = useId();
  const paymentSelectId = useId();

  const hydrateForm = (jobData) => {
    setDiagnosedIssue(jobData.diagnosedIssue || '');
    setDeviceCategory(
      jobData.deviceCategory && jobData.deviceCategory !== 'Other'
        ? jobData.deviceCategory
        : inferDeviceCategory(jobData.deviceName)
    );
    setPartCost(String(jobData.partCost ?? 0));
    setLaborCost(String(jobData.laborCost ?? 0));
    setEstimatedCompletionDate(toDateInputValue(jobData.estimatedCompletionDate));
    setWaitingForParts(Boolean(jobData.waitingForParts));
    setPartNeeded(jobData.partNeeded || '');
    setEditingPaymentMethod(jobData.paymentMethod || 'UPI');
  };

  const fetchJob = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const res = await api.get(`/jobs/${id}`);
      const { job: jobData, notifications: jobNotifications } = res.data.data;
      setJob(jobData);
      setNotifications(jobNotifications || []);
      hydrateForm(jobData);
    } catch (err) {
      if (!silent) {
        setError(getErrorMessage(err, 'Could not load repair job details.'));
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [id]);

  useEffect(() => {
    fetchJob();
  }, [fetchJob]);

  const liveTotalQuote =
    Math.round(((Number(partCost) || 0) + (Number(laborCost) || 0)) * 100) / 100;

  const handleSaveQuote = async (event) => {
    event.preventDefault();
    setFeedback(null);
    setSavingQuote(true);
    try {
      const payload = {
        diagnosedIssue: diagnosedIssue.trim(),
        deviceCategory,
        partCost: Math.max(0, Number(partCost) || 0),
        laborCost: Math.max(0, Number(laborCost) || 0),
        estimatedCompletionDate: estimatedCompletionDate || null,
        waitingForParts,
        partNeeded: partNeeded.trim() || null,
      };
      await api.patch(`/jobs/${id}/quote`, payload);
      await fetchJob({ silent: true });
      setFeedback({ type: 'success', message: 'Quote and diagnosis updated. Customer notified if quote changed.' });
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Could not update quote.') });
    } finally {
      setSavingQuote(false);
    }
  };

  const handleTransition = async (status, extra = {}) => {
    setFeedback(null);
    setTransitioning(true);
    try {
      const res = await api.patch(`/jobs/${id}/status`, {
        status,
        note: extra.note ?? (transitionNote.trim() || undefined),
        paymentStatus: extra.paymentStatus,
        paymentMethod: extra.paymentMethod,
        customerPermissionConfirmed: extra.customerPermissionConfirmed,
      });
      await fetchJob({ silent: true });
      setTransitionNote('');
      setVerbalPermissionConfirmed(false);
      setPaymentModalOpen(false);
      const methodSuffix =
        status === 'DELIVERED' && extra.paymentMethod
          ? ` — Paid via ${PAYMENT_METHOD_LABELS[extra.paymentMethod] || extra.paymentMethod}`
          : '';
      setFeedback({
        type: 'success',
        message: `Moved ticket ${res.data.data.ticketId} to ${STATUS_LABELS[status] || status}${methodSuffix}. Customer notified immediately.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Could not update repair status.'),
      });
    } finally {
      setTransitioning(false);
    }
  };

  const handleRecordPayment = async (event) => {
    event.preventDefault();
    setFeedback(null);
    setSavingPayment(true);
    try {
      await api.patch(`/jobs/${id}/payment`, {
        paymentStatus: 'PAID',
        paymentMethod: editingPaymentMethod,
      });
      await fetchJob({ silent: true });
      setFeedback({
        type: 'success',
        message: `Payment method recorded as ${PAYMENT_METHOD_LABELS[editingPaymentMethod] || editingPaymentMethod}. Customer receipt notification sent.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Could not update payment method.') });
    } finally {
      setSavingPayment(false);
    }
  };

  const handleAcknowledge = async () => {
    setFeedback(null);
    setAcknowledging(true);
    try {
      const res = await api.patch(`/jobs/${id}/acknowledge`);
      setJob(res.data.data);
      setFeedback({ type: 'success', message: 'Staff intake acknowledged.' });
    } catch (err) {
      setFeedback({ type: 'error', message: getErrorMessage(err, 'Could not acknowledge job.') });
    } finally {
      setAcknowledging(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12 text-center text-sm font-semibold text-slate-600 dark:text-slate-300">
        Loading job details...
      </main>
    );
  }

  if (error || !job) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-700 hover:underline dark:text-teal-400">
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
          {error || 'Repair job not found.'}
        </div>
      </main>
    );
  }

  const daysRemaining = job.pickupDeadline ? getDaysRemaining(job.pickupDeadline) : null;
  const isDelivered = job.status === 'DELIVERED';
  const approval = job.customerApproval || { decision: 'PENDING', note: '', source: 'ONLINE' };
  const approvalDecision = approval.decision || 'PENDING';
  const canStartRepair =
    approvalDecision === 'APPROVED' ||
    (approvalDecision === 'PENDING' && verbalPermissionConfirmed);
  const canDeclineToPickup =
    approvalDecision === 'DECLINED' ||
    (approvalDecision === 'PENDING' && verbalPermissionConfirmed);
  const resolvedCategory =
    job.deviceCategory && job.deviceCategory !== 'Other'
      ? job.deviceCategory
      : inferDeviceCategory(job.deviceName);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          Back to Dashboard
        </Link>

        {!job.isAcknowledgedByAdmin && (
          <button
            type="button"
            disabled={acknowledging}
            onClick={handleAcknowledge}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
          >
            <CheckIcon className="h-4 w-4" />
            {acknowledging ? 'Acknowledging...' : 'Acknowledge Staff Drop-Off'}
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`mt-4 rounded-xl border px-4 py-3 text-sm font-semibold ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Header Overview */}
      <section className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="bg-slate-100 dark:bg-slate-800 md:col-span-4">
            <DevicePhoto
              src={job.devicePhotoUrl}
              alt={job.deviceName}
              className="h-60 w-full object-cover md:h-full md:min-h-64"
            />
          </div>
          <div className="p-5 sm:p-6 md:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-bold text-amber-300 dark:bg-amber-300 dark:text-slate-950">
                {job.ticketId}
              </span>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {resolvedCategory}
              </span>
              <StatusBadge status={job.status} />
              <OutcomeBadge outcome={job.repairOutcome} />
              <PaymentBadge status={job.paymentStatus} method={job.paymentMethod} />
            </div>

            <h1 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-white">{job.deviceName}</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{job.reportedIssue}</p>

            <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm dark:border-slate-800 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-bold text-slate-500 uppercase dark:text-slate-400">Customer</dt>
                <dd className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">{job.customerName}</dd>
                <dd className="font-mono text-xs text-teal-700 dark:text-teal-400">
                  <a href={`tel:${job.customerPhone}`} className="hover:underline">
                    {job.customerPhone}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-slate-500 uppercase dark:text-slate-400">Registered By</dt>
                <dd className="mt-0.5 font-bold text-slate-900 dark:text-slate-100">
                  {job.registeredBy?.name || 'Unknown'}
                </dd>
                <dd className="text-xs text-slate-500 capitalize dark:text-slate-400">
                  {job.registeredBy?.role || ''} &bull; {formatDate(job.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-bold text-slate-500 uppercase dark:text-slate-400">Accessories</dt>
                <dd className="mt-1 flex flex-wrap gap-1.5">
                  {job.accessoriesLeft?.length > 0 ? (
                    job.accessoriesLeft.map((item, idx) => (
                      <span
                        key={`${item}-${idx}`}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {item}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-slate-500 dark:text-slate-400">None</span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Progress */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <StageProgressBar status={job.status} repairOutcome={job.repairOutcome} />

        {job.status === 'PICKUP' && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
              job.isPolicyExpired || (daysRemaining !== null && daysRemaining <= 0)
                ? 'border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-200'
                : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            <ShieldIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {job.isPolicyExpired || (daysRemaining !== null && daysRemaining <= 0)
                ? `30-day pickup policy expired on ${formatDate(job.pickupDeadline)}.`
                : `Ready since ${formatDate(job.readyAt)}. Pickup deadline: ${formatDate(job.pickupDeadline)} (${daysRemaining} day(s) left).`}
            </span>
          </div>
        )}
      </section>

      {/* Workflow Transitions + Quote Editor */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Quote & Parts Form */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6 lg:col-span-7">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Diagnosis, Quote &amp; Parts</h2>
          <form onSubmit={handleSaveQuote} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label htmlFor={diagId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Diagnosed Issue
                </label>
                <textarea
                  id={diagId}
                  rows={3}
                  disabled={isDelivered}
                  value={diagnosedIssue}
                  onChange={(e) => setDiagnosedIssue(e.target.value)}
                  placeholder="Technical diagnosis shared with the customer..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor={categoryId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Category
                </label>
                <select
                  id={categoryId}
                  disabled={isDelivered}
                  value={deviceCategory}
                  onChange={(e) => setDeviceCategory(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
                >
                  {DEVICE_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor={partCostId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Part Cost (₹)
                </label>
                <input
                  id={partCostId}
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={isDelivered}
                  value={partCost}
                  onChange={(e) => setPartCost(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm font-bold text-slate-900 focus:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>

              <div>
                <label htmlFor={laborCostId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Labor Cost (₹)
                </label>
                <input
                  id={laborCostId}
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={isDelivered}
                  value={laborCost}
                  onChange={(e) => setLaborCost(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 font-mono text-sm font-bold text-slate-900 focus:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
                />
              </div>

              <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 dark:border-teal-800 dark:bg-teal-950/50">
                <p className="text-xs font-bold text-teal-800 uppercase dark:text-teal-300">Total Quote</p>
                <p className="mt-1 font-mono text-xl font-extrabold text-teal-950 dark:text-teal-100">
                  {formatCurrency(liveTotalQuote)}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor={etaId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                Estimated Completion Date
              </label>
              <input
                id={etaId}
                type="date"
                disabled={isDelivered}
                value={estimatedCompletionDate}
                onChange={(e) => setEstimatedCompletionDate(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-900 focus:bg-white disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 dark:border-amber-800 dark:bg-amber-950/35">
              <div className="flex items-center gap-2.5">
                <input
                  id={waitPartsId}
                  type="checkbox"
                  disabled={isDelivered}
                  checked={waitingForParts}
                  onChange={(e) => setWaitingForParts(e.target.checked)}
                  className="h-5 w-5 rounded border-amber-400 accent-amber-600"
                />
                <label htmlFor={waitPartsId} className="flex items-center gap-1.5 text-sm font-extrabold text-amber-950 dark:text-amber-200">
                  <PackageIcon className="h-4 w-4 text-amber-700 dark:text-amber-400" />
                  Waiting for market parts
                </label>
              </div>

              <div className="mt-3">
                <label htmlFor={partNeededId} className="block text-xs font-bold text-amber-900 uppercase dark:text-amber-300">
                  Exact Part Needed
                </label>
                <input
                  id={partNeededId}
                  type="text"
                  disabled={isDelivered}
                  value={partNeeded}
                  onChange={(e) => setPartNeeded(e.target.value)}
                  placeholder="e.g., OEM Display Flex Cable (Model S8)"
                  className="mt-1 min-h-11 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 disabled:opacity-60 dark:border-amber-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {!isDelivered && (
              <button
                type="submit"
                disabled={savingQuote}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
              >
                {savingQuote ? 'Saving Quote...' : 'Save Quote & Diagnosis'}
              </button>
            )}
          </form>
        </section>

        {/* Stage Transitions & Payment Record */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6 lg:col-span-5">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Next Stage Action</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Every stage update notifies the customer immediately and logs in the audit trail.
          </p>

          {/* Customer Permission Status Box */}
          {(job.status === 'CHECKUP' || approvalDecision !== 'PENDING') && (
            <div
              className={`mt-4 rounded-xl border p-3.5 text-xs ${
                approvalDecision === 'APPROVED'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/45 dark:text-emerald-200'
                  : approvalDecision === 'DECLINED'
                    ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-200'
                    : 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold uppercase tracking-wide">Customer Permission</span>
                <ApprovalBadge decision={approvalDecision} />
              </div>
              {approvalDecision === 'PENDING' ? (
                <p className="mt-1.5 leading-relaxed">
                  Waiting for customer to approve or decline the quotation on the public{' '}
                  <strong className="font-bold">/track</strong> page.
                </p>
              ) : (
                <div className="mt-1.5 space-y-1">
                  <p>
                    Source:{' '}
                    <strong>
                      {approval.source === 'SHOP_RECORDED' ? 'Recorded by shop (phone/in-person)' : 'Online via Track page'}
                    </strong>
                    {approval.respondedAt ? ` • ${formatDateTime(approval.respondedAt)}` : ''}
                  </p>
                  {approval.note && <p className="italic">&ldquo;{approval.note}&rdquo;</p>}
                </div>
              )}
            </div>
          )}

          {!isDelivered ? (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor={noteId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Transition Note (optional, shared with customer)
                </label>
                <textarea
                  id={noteId}
                  rows={2}
                  value={transitionNote}
                  onChange={(e) => setTransitionNote(e.target.value)}
                  placeholder="Add a brief note visible in the timeline & notification..."
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                />
              </div>

              {job.status === 'COLLECTION' && (
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() => handleTransition('CHECKUP')}
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-sky-700 disabled:opacity-60"
                >
                  Move to Checkup
                </button>
              )}

              {job.status === 'CHECKUP' && (
                <div className="space-y-3">
                  {approvalDecision === 'PENDING' && (
                    <label
                      htmlFor={verbalId}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <input
                        id={verbalId}
                        type="checkbox"
                        checked={verbalPermissionConfirmed}
                        onChange={(e) => setVerbalPermissionConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-teal-600"
                      />
                      <span>
                        Customer confirmed verbally / by phone (no online response yet)
                      </span>
                    </label>
                  )}

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={transitioning || !canStartRepair}
                      onClick={() =>
                        handleTransition('REPAIRING', {
                          customerPermissionConfirmed:
                            approvalDecision === 'PENDING' ? verbalPermissionConfirmed : undefined,
                        })
                      }
                      className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Accept Quote → Start Repairing
                    </button>
                    <button
                      type="button"
                      disabled={transitioning || !canDeclineToPickup}
                      onClick={() =>
                        handleTransition('PICKUP', {
                          customerPermissionConfirmed:
                            approvalDecision === 'PENDING' ? verbalPermissionConfirmed : undefined,
                        })
                      }
                      className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-extrabold text-rose-800 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
                    >
                      <AlertTriangleIcon className="h-4 w-4" />
                      Reject Quote → Move to Pickup (Declined)
                    </button>
                  </div>
                </div>
              )}

              {job.status === 'REPAIRING' && (
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() => handleTransition('PICKUP')}
                  className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-teal-700 disabled:opacity-60"
                >
                  Complete Repair → Ready for Pickup
                </button>
              )}

              {job.status === 'PICKUP' && (
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() => setPaymentModalOpen(true)}
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  <CheckIcon className="h-4 w-4" />
                  Mark Delivered &amp; Paid
                </button>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-extrabold">
                    <CreditCardIcon className="h-4 w-4" />
                    Final Payment Entry
                  </span>
                  <PaymentBadge status={job.paymentStatus} method={job.paymentMethod} />
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-emerald-200/80 pt-3 text-xs dark:border-emerald-800/80">
                  <div>
                    <dt className="font-bold text-emerald-800/80 uppercase dark:text-emerald-400">Payment Method</dt>
                    <dd className="mt-0.5 text-sm font-extrabold">
                      {job.paymentMethod
                        ? `${PAYMENT_METHOD_LABELS[job.paymentMethod] || job.paymentMethod} (${PAYMENT_METHOD_CHANNELS[job.paymentMethod] || 'Online'})`
                        : 'Not recorded'}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-bold text-emerald-800/80 uppercase dark:text-emerald-400">Amount</dt>
                    <dd className="mt-0.5 font-mono text-sm font-extrabold">
                      {formatCurrency(job.totalQuote || 0)}
                    </dd>
                  </div>
                  {job.paidAt && (
                    <div className="col-span-2">
                      <dt className="font-bold text-emerald-800/80 uppercase dark:text-emerald-400">Paid On</dt>
                      <dd className="mt-0.5 font-semibold">{formatDateTime(job.paidAt)}</dd>
                    </div>
                  )}
                </dl>

                <form onSubmit={handleRecordPayment} className="mt-3 flex flex-col gap-2 border-t border-emerald-200/80 pt-3 sm:flex-row dark:border-emerald-800/80">
                  <label htmlFor={paymentSelectId} className="sr-only">
                    Payment method used
                  </label>
                  <select
                    id={paymentSelectId}
                    value={editingPaymentMethod}
                    onChange={(e) => setEditingPaymentMethod(e.target.value)}
                    className="min-h-10 flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-bold text-slate-900 dark:border-emerald-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label} ({m.channel})
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={savingPayment}
                    className="inline-flex min-h-10 items-center justify-center rounded-lg bg-emerald-700 px-3 text-xs font-extrabold text-white hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {savingPayment
                      ? 'Saving...'
                      : job.paymentMethod
                        ? 'Update Method'
                        : 'Save Payment Method'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Customer Feedback Card */}
          {(job.feedback?.rating || isDelivered) && (
            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                <StarIcon className="h-4 w-4 text-amber-500" filled={Boolean(job.feedback?.rating)} />
                Customer Feedback
              </h3>
              {job.feedback?.rating ? (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-800 dark:bg-amber-950/35">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-amber-500" aria-label={`${job.feedback.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <StarIcon key={star} className="h-4 w-4" filled={star <= job.feedback.rating} />
                      ))}
                      <span className="ml-1.5 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                        {RATING_LABELS[job.feedback.rating] || `${job.feedback.rating}/5`}
                      </span>
                    </div>
                    {job.feedback.submittedAt && (
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {formatDate(job.feedback.submittedAt)}
                      </span>
                    )}
                  </div>
                  {job.feedback.comment ? (
                    <p className="mt-2 text-sm text-slate-800 dark:text-slate-200">&ldquo;{job.feedback.comment}&rdquo;</p>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">No written comment provided.</p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No feedback submitted yet. The customer can submit a rating on the Track page.
                </p>
              )}
            </div>
          )}

          {/* Customer/Admin Notifications */}
          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
              <BellIcon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Notifications Log ({notifications.length})
            </h3>
            {notifications.length > 0 ? (
              <ul className="mt-3 max-h-60 space-y-2 overflow-y-auto">
                {notifications.map((n) => (
                  <li key={n._id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/70">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 font-bold uppercase ${
                            n.recipientRole === 'ADMIN'
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-300'
                              : 'bg-teal-100 text-teal-900 dark:bg-teal-900/60 dark:text-teal-300'
                          }`}
                        >
                          {n.recipientRole}
                        </span>
                        {n.type && (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                            {NOTIFICATION_TYPE_LABELS[n.type] || n.type}
                          </span>
                        )}
                      </div>
                      <span className="text-slate-500 dark:text-slate-400">{formatDateTime(n.sentAt)}</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-800 dark:text-slate-200">{n.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No notifications sent yet.</p>
            )}
          </div>
        </section>
      </div>

      {/* Audit History */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Status Audit History</h2>
        <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
          {[...(job.statusHistory || [])].reverse().map((entry, idx) => (
            <li key={`${entry.status}-${idx}`} className="relative">
              <span
                className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-teal-600 ring-4 ring-white dark:ring-slate-900"
                aria-hidden="true"
              />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {STATUS_LABELS[entry.status] || entry.status}
                  {entry.updatedBy?.name ? (
                    <span className="ml-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                      by {entry.updatedBy.name}
                    </span>
                  ) : null}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {formatDateTime(entry.updatedAt)}
                </span>
              </div>
              {entry.note && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{entry.note}</p>}
            </li>
          ))}
        </ol>
      </section>

      <PaymentMethodModal
        open={paymentModalOpen}
        job={job}
        initialNote={transitionNote}
        submitting={transitioning}
        onClose={() => setPaymentModalOpen(false)}
        onConfirm={(payload) => handleTransition('DELIVERED', payload)}
      />
    </main>
  );
}
