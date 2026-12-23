import { useCallback, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { API_BASE_URL, getErrorMessage } from '../api/axios';
import DevicePhoto from '../components/DevicePhoto';
import StageProgressBar from '../components/StageProgressBar';
import StatusBadge, {
  ApprovalBadge,
  OutcomeBadge,
  PaymentBadge,
} from '../components/StatusBadge';
import {
  AlertTriangleIcon,
  BellIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  PackageIcon,
  SearchIcon,
  ShieldIcon,
  StarIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  XIcon,
} from '../components/Icons';
import {
  formatCurrency,
  formatDate,
  formatDateTime,
  getDaysRemaining,
  NOTIFICATION_TYPE_LABELS,
  PAYMENT_METHOD_CHANNELS,
  PAYMENT_METHOD_LABELS,
  PHONE_REGEX,
  RATING_LABELS,
  sanitizePhoneInput,
  STATUS_LABELS,
} from '../utils/formatters';

export default function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [ticketId, setTicketId] = useState(() => searchParams.get('ticket') || '');
  const [phone, setPhone] = useState(() => sanitizePhoneInput(searchParams.get('phone') || '').digits);
  const [phoneHint, setPhoneHint] = useState('');
  const [result, setResult] = useState(null);
  const [activeLookup, setActiveLookup] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveBanner, setLiveBanner] = useState('');

  // Customer approval state
  const [approvalNote, setApprovalNote] = useState('');
  const [confirmingDecision, setConfirmingDecision] = useState(null); // 'APPROVED' | 'DECLINED' | null
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [approvalFeedback, setApprovalFeedback] = useState(null);

  // Customer feedback state
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState(null);

  const ticketInputId = useId();
  const phoneInputId = useId();
  const ticketErrorId = useId();
  const phoneErrorId = useId();
  const approvalNoteId = useId();
  const feedbackCommentId = useId();

  const lookupJob = useCallback(
    async (rawTicket, rawPhone, { silent = false } = {}) => {
      const cleanTicket = String(rawTicket || '').trim().toUpperCase();
      const { digits: cleanPhone } = sanitizePhoneInput(rawPhone);

      if (!silent) {
        const nextErrors = {};
        if (!cleanTicket) nextErrors.ticketId = 'Please enter your Ticket ID (e.g., FIX-101).';
        if (!PHONE_REGEX.test(cleanPhone)) {
          nextErrors.phone = 'Enter a strictly 10-digit integer mobile number (0–9 only).';
        }
        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
          document.getElementById(nextErrors.ticketId ? ticketInputId : phoneInputId)?.focus();
          return;
        }
        setLoading(true);
        setError('');
        setApprovalFeedback(null);
        setConfirmingDecision(null);
        setFeedbackNotice(null);
      }

      try {
        const res = await api.get(`/track/${encodeURIComponent(cleanTicket)}`, {
          params: { phone: cleanPhone },
        });
        setResult(res.data.data);
        setActiveLookup({ ticketId: cleanTicket, phone: cleanPhone });
        if (!silent) {
          setSearchParams({ ticket: cleanTicket, phone: cleanPhone }, { replace: true });
        }
      } catch (err) {
        if (!silent) {
          setResult(null);
          setActiveLookup(null);
          setError(getErrorMessage(err, 'Unable to find a matching repair ticket.'));
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [phoneInputId, setSearchParams, ticketInputId]
  );

  useEffect(() => {
    const initialTicket = searchParams.get('ticket');
    const initialPhone = searchParams.get('phone');
    if (initialTicket && initialPhone && !result && !loading && !error) {
      lookupJob(initialTicket, initialPhone);
    }
    // Only auto-run once on initial mount if URL contains query params
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to real-time SSE status notifications when tracking a ticket
  useEffect(() => {
    if (!activeLookup || typeof EventSource === 'undefined') {
      setLiveConnected(false);
      return undefined;
    }

    const url = `${API_BASE_URL}/track/${encodeURIComponent(activeLookup.ticketId)}/stream?phone=${encodeURIComponent(activeLookup.phone)}`;
    const source = new EventSource(url);

    source.addEventListener('connected', () => {
      setLiveConnected(true);
    });

    source.addEventListener('update', (event) => {
      try {
        const payload = JSON.parse(event.data || '{}');
        if (payload.type === 'STATUS_UPDATE' && payload.status) {
          setLiveBanner(
            `Live Update: Your device is now in ${STATUS_LABELS[payload.status] || payload.status}.`
          );
        } else if (payload.type === 'QUOTE_READY') {
          setLiveBanner('Live Update: Your repair quotation has been updated! Check details below.');
        } else if (payload.type === 'PAYMENT_UPDATED') {
          setLiveBanner('Live Update: Your payment receipt details were updated.');
        } else if (payload.type === 'CUSTOMER_APPROVAL') {
          setLiveBanner('Live Update: Your quotation decision has been recorded.');
        }
      } catch {
        setLiveBanner('Live Update: Your repair ticket was just updated.');
      }
      lookupJob(activeLookup.ticketId, activeLookup.phone, { silent: true });
    });

    source.onerror = () => {
      setLiveConnected(false);
    };

    return () => {
      setLiveConnected(false);
      source.close();
    };
  }, [activeLookup, lookupJob]);

  const handlePhoneChange = (event) => {
    const { digits, hadInvalidChars, tooLong } = sanitizePhoneInput(event.target.value);
    setPhone(digits);
    if (hadInvalidChars) {
      setPhoneHint('Only digits (0–9) are allowed.');
    } else if (tooLong) {
      setPhoneHint('Mobile number must be exactly 10 digits.');
    } else {
      setPhoneHint('');
    }
    if (fieldErrors.phone) {
      setFieldErrors((prev) => ({ ...prev, phone: '' }));
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setLiveBanner('');
    lookupJob(ticketId, phone);
  };

  const handleApprovalSubmit = async (decision) => {
    if (!activeLookup) return;
    setSubmittingApproval(true);
    setApprovalFeedback(null);
    try {
      await api.post(`/track/${encodeURIComponent(activeLookup.ticketId)}/approval`, {
        phone: activeLookup.phone,
        decision,
        note: approvalNote.trim() || undefined,
      });
      setApprovalNote('');
      setConfirmingDecision(null);
      setApprovalFeedback({
        type: 'success',
        message:
          decision === 'APPROVED'
            ? 'Thank you! You approved the repair quote. The shop has been notified to begin work.'
            : 'Your decision to decline the quote was recorded. The shop will prepare your device for pickup.',
      });
      await lookupJob(activeLookup.ticketId, activeLookup.phone, { silent: true });
    } catch (err) {
      setApprovalFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Could not submit your decision. Please try again.'),
      });
    } finally {
      setSubmittingApproval(false);
    }
  };

  const handleFeedbackSubmit = async (event) => {
    event.preventDefault();
    if (!activeLookup) return;
    if (rating < 1 || rating > 5) {
      setFeedbackNotice({ type: 'error', message: 'Please select a star rating from 1 to 5.' });
      return;
    }

    setSubmittingFeedback(true);
    setFeedbackNotice(null);
    try {
      await api.post(`/track/${encodeURIComponent(activeLookup.ticketId)}/feedback`, {
        phone: activeLookup.phone,
        rating,
        comment: feedbackComment.trim() || undefined,
      });
      setRating(0);
      setHoverRating(0);
      setFeedbackComment('');
      setFeedbackNotice({
        type: 'success',
        message: 'Thank you for sharing your feedback with FixTrack!',
      });
      await lookupJob(activeLookup.ticketId, activeLookup.phone, { silent: true });
    } catch (err) {
      setFeedbackNotice({
        type: 'error',
        message: getErrorMessage(err, 'Could not submit feedback. Please try again.'),
      });
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const daysRemaining = result?.pickupDeadline ? getDaysRemaining(result.pickupDeadline) : null;
  const isPickupExpired =
    result?.status === 'PICKUP' &&
    (result.isPolicyExpired || (daysRemaining !== null && daysRemaining <= 0));
  const approval = result?.customerApproval || { decision: 'PENDING' };
  const canRespondToQuote =
    result?.status === 'CHECKUP' &&
    approval.decision === 'PENDING' &&
    ((Number(result.totalQuote) || 0) > 0 || Boolean(result.diagnosedIssue));
  const displayRating = hoverRating || rating;

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold tracking-wide text-teal-800 uppercase dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
          Live Repair Status
        </span>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
          Track Your Device
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-300 sm:text-base">
          Enter the Sticker ID on your receipt (like <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">FIX-101</span>)
          and your 10-digit mobile number given during drop-off.
        </p>
      </section>

      <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <search>
          <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label htmlFor={ticketInputId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                Ticket ID <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
              </label>
              <input
                id={ticketInputId}
                name="ticketId"
                type="text"
                required
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="FIX-101"
                value={ticketId}
                aria-invalid={Boolean(fieldErrors.ticketId)}
                aria-describedby={fieldErrors.ticketId ? ticketErrorId : undefined}
                onChange={(e) => {
                  setTicketId(e.target.value.toUpperCase());
                  if (fieldErrors.ticketId) {
                    setFieldErrors((prev) => ({ ...prev, ticketId: '' }));
                  }
                }}
                className={`mt-1.5 min-h-12 w-full rounded-xl border bg-slate-50 px-3.5 py-2.5 font-mono text-base font-semibold tracking-wide text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:bg-white dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 ${
                  fieldErrors.ticketId ? 'border-rose-500' : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.ticketId && (
                <p id={ticketErrorId} className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {fieldErrors.ticketId}
                </p>
              )}
            </div>

            <div className="sm:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={phoneInputId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                  Mobile Number <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
                </label>
                <span
                  className={`font-mono text-xs font-bold ${
                    phone.length === 10
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {phone.length}/10
                </span>
              </div>
              <input
                id={phoneInputId}
                name="phone"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{10}"
                minLength={10}
                maxLength={10}
                autoComplete="tel-national"
                required
                placeholder="9876543210"
                value={phone}
                aria-invalid={Boolean(fieldErrors.phone)}
                aria-describedby={fieldErrors.phone ? phoneErrorId : undefined}
                onChange={handlePhoneChange}
                className={`mt-1.5 min-h-12 w-full rounded-xl border bg-slate-50 px-3.5 py-2.5 font-mono text-base tracking-wide text-slate-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900 ${
                  fieldErrors.phone ? 'border-rose-500' : 'border-slate-300 dark:border-slate-700'
                }`}
              />
              {fieldErrors.phone ? (
                <p id={phoneErrorId} className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {fieldErrors.phone}
                </p>
              ) : phoneHint ? (
                <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {phoneHint}
                </p>
              ) : null}
            </div>

            <div className="flex items-end sm:col-span-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : (
                  <SearchIcon className="h-4 w-4" />
                )}
                <span>{loading ? 'Checking' : 'Track'}</span>
              </button>
            </div>
          </form>
        </search>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
          >
            <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {result && (
        <div className="mt-8 space-y-6">
          {/* Live SSE Banner */}
          {liveBanner && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-bold text-teal-900 shadow-xs dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200"
            >
              <div className="flex items-center gap-2">
                <BellIcon className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <span>{liveBanner}</span>
              </div>
              <button
                type="button"
                aria-label="Dismiss update banner"
                onClick={() => setLiveBanner('')}
                className="rounded-md p-1 hover:bg-teal-100 dark:hover:bg-teal-900/60"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 30-day pickup countdown banner */}
          {result.status === 'PICKUP' && (
            <section
              className={`rounded-2xl border p-5 ${
                isPickupExpired
                  ? 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/45 dark:text-rose-200'
                  : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-3">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      isPickupExpired ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                    }`}
                  >
                    <ShieldIcon className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold">
                      {isPickupExpired
                        ? '30-Day Pickup Window Has Expired'
                        : `Ready for Pickup — ${daysRemaining} day(s) left`}
                    </h2>
                    <p className="mt-1 text-sm opacity-90">
                      {isPickupExpired
                        ? `The 30-day pickup deadline (${formatDate(result.pickupDeadline)}) has passed. Please contact the shop immediately regarding your device.`
                        : `Marked ready on ${formatDate(result.readyAt)}. Please collect your device by ${formatDate(result.pickupDeadline)}.`}
                    </p>
                  </div>
                </div>
                {!isPickupExpired && daysRemaining !== null && (
                  <div className="shrink-0 rounded-xl bg-white/80 px-4 py-2 text-center ring-1 ring-amber-300 dark:bg-slate-900/80 dark:ring-amber-700">
                    <span className="block font-mono text-2xl font-extrabold text-amber-900 dark:text-amber-300">
                      {daysRemaining}
                    </span>
                    <span className="block text-[11px] font-bold tracking-wide text-amber-700 uppercase dark:text-amber-400">
                      days left
                    </span>
                  </div>
                )}
              </div>
              <p className="mt-3 border-t border-current/15 pt-3 text-xs font-medium opacity-85">
                <strong>Shop Policy Disclaimer:</strong> Under our 30-day pickup policy, FixTrack is
                not responsible for loss, damage, or storage liability for devices left uncollected
                more than 30 days after being marked Ready for Pickup.
              </p>
            </section>
          )}

          {/* Customer Quotation Permission Card */}
          {result.status === 'CHECKUP' && (
            <section
              aria-label="Repair quotation permission"
              className={`rounded-2xl border-2 p-5 shadow-sm sm:p-6 ${
                approval.decision === 'APPROVED'
                  ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/35'
                  : approval.decision === 'DECLINED'
                    ? 'border-rose-300 bg-rose-50/70 dark:border-rose-800 dark:bg-rose-950/35'
                    : 'border-teal-400 bg-teal-50/60 dark:border-teal-700 dark:bg-teal-950/35'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
                  {approval.decision === 'PENDING'
                    ? 'Your Permission Needed: Proceed with Repair?'
                    : 'Quotation Decision Recorded'}
                </h2>
                <ApprovalBadge decision={approval.decision} />
              </div>

              {approvalFeedback && (
                <div
                  role={approvalFeedback.type === 'error' ? 'alert' : 'status'}
                  className={`mt-3 rounded-xl border px-4 py-2.5 text-sm font-semibold ${
                    approvalFeedback.type === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  }`}
                >
                  {approvalFeedback.message}
                </div>
              )}

              {canRespondToQuote ? (
                <div className="mt-3 space-y-4">
                  <p className="text-sm text-slate-700 dark:text-slate-200">
                    Based on our technician&apos;s checkup, the total estimated repair cost is{' '}
                    <strong className="font-mono text-base font-extrabold text-slate-950 dark:text-white">
                      {result.totalQuote > 0 ? formatCurrency(result.totalQuote) : '₹0 (No charge / warranty)'}
                    </strong>
                    . Please confirm whether you want us to proceed to the repair stage.
                  </p>

                  <div>
                    <label htmlFor={approvalNoteId} className="block text-xs font-bold text-slate-700 uppercase dark:text-slate-300">
                      Optional Note for Shop
                    </label>
                    <textarea
                      id={approvalNoteId}
                      rows={2}
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder="Any instruction or reason (optional)..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                    />
                  </div>

                  {confirmingDecision ? (
                    <div className="rounded-xl border border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {confirmingDecision === 'APPROVED'
                          ? `Confirm approving the ${formatCurrency(result.totalQuote)} repair quote?`
                          : 'Confirm declining this repair quote? Your device will be prepared for pickup unrepaired.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={submittingApproval}
                          onClick={() => handleApprovalSubmit(confirmingDecision)}
                          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2 text-sm font-extrabold text-white disabled:opacity-60 ${
                            confirmingDecision === 'APPROVED'
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          <CheckIcon className="h-4 w-4" />
                          {submittingApproval
                            ? 'Submitting...'
                            : confirmingDecision === 'APPROVED'
                              ? 'Yes, Approve Repair'
                              : 'Yes, Decline Repair'}
                        </button>
                        <button
                          type="button"
                          disabled={submittingApproval}
                          onClick={() => setConfirmingDecision(null)}
                          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingDecision('APPROVED')}
                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-emerald-700"
                      >
                        <ThumbsUpIcon className="h-4 w-4" />
                        Approve Repair ({formatCurrency(result.totalQuote)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingDecision('DECLINED')}
                        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-rose-300 bg-white px-4 py-2.5 text-sm font-extrabold text-rose-700 transition-colors hover:bg-rose-50 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/60"
                      >
                        <ThumbsDownIcon className="h-4 w-4" />
                        Decline Repair
                      </button>
                    </div>
                  )}
                </div>
              ) : approval.decision !== 'PENDING' ? (
                <div className="mt-2.5 text-sm text-slate-800 dark:text-slate-200">
                  <p>
                    You{' '}
                    <strong>{approval.decision === 'APPROVED' ? 'approved' : 'declined'}</strong>{' '}
                    the repair quotation
                    {approval.respondedAt ? ` on ${formatDateTime(approval.respondedAt)}` : ''}.
                    {approval.source === 'SHOP_RECORDED' ? ' (Recorded verbally by shop)' : ''}
                  </p>
                  {approval.note && (
                    <p className="mt-1 italic text-slate-600 dark:text-slate-300">
                      &ldquo;{approval.note}&rdquo;
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Our technician is still preparing your diagnosis and quotation. You will be notified
                  as soon as it is ready to approve or decline.
                </p>
              )}
            </section>
          )}

          {/* Device Overview Card */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="bg-slate-100 dark:bg-slate-800 md:col-span-5">
                <DevicePhoto
                  src={result.devicePhotoUrl}
                  alt={result.deviceName}
                  className="h-56 w-full object-cover md:h-full md:min-h-64"
                />
              </div>

              <div className="flex flex-col justify-between p-5 sm:p-6 md:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-sm font-bold text-amber-300 dark:bg-amber-300 dark:text-slate-950">
                        {result.ticketId}
                      </span>
                      {result.deviceCategory && (
                        <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {result.deviceCategory}
                        </span>
                      )}
                      <StatusBadge status={result.status} />
                      <OutcomeBadge outcome={result.repairOutcome} />
                      {result.status !== 'CHECKUP' && approval.decision !== 'PENDING' && (
                        <ApprovalBadge decision={approval.decision} />
                      )}
                    </div>
                    {liveConnected && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
                        <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" aria-hidden="true" />
                        Live
                      </span>
                    )}
                  </div>

                  <h2 className="mt-3 text-2xl font-extrabold text-slate-900 dark:text-white">
                    {result.deviceName}
                  </h2>

                  <div className="mt-4 space-y-3">
                    <div>
                      <p className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                        Diagnosed Issue
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-200">
                        {result.diagnosedIssue || 'Pending technician diagnosis.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-start gap-2">
                      <PackageIcon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                      <div>
                        <p className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                          Accessories Left Behind
                        </p>
                        {result.accessoriesLeft?.length > 0 ? (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {result.accessoriesLeft.map((item, idx) => (
                              <span
                                key={`${item}-${idx}`}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">None recorded</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 space-y-3">
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/70">
                    <div>
                      <p className="text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                        Total Repair Quote
                      </p>
                      <p className="mt-0.5 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
                        {result.totalQuote > 0 ? formatCurrency(result.totalQuote) : 'Pending'}
                      </p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1 text-xs font-bold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                        <ClockIcon className="h-3.5 w-3.5" />
                        Est. Completion
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-800 dark:text-slate-100">
                        {result.estimatedCompletionDate
                          ? formatDate(result.estimatedCompletionDate)
                          : 'To be confirmed'}
                      </p>
                    </div>
                  </div>

                  {/* Final Payment Entry (shown when Delivered or Paid) */}
                  {(result.status === 'DELIVERED' || result.paymentStatus === 'PAID') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm dark:border-emerald-800 dark:bg-emerald-950/40">
                      <div className="flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                        <CreditCardIcon className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                        <span>
                          Payment:{' '}
                          {result.paymentMethod
                            ? `${PAYMENT_METHOD_LABELS[result.paymentMethod] || result.paymentMethod} (${PAYMENT_METHOD_CHANNELS[result.paymentMethod] || 'Online'})`
                            : result.paymentStatus === 'PAID'
                              ? 'Paid'
                              : 'Unpaid / No charge'}
                        </span>
                      </div>
                      <PaymentBadge status={result.paymentStatus} method={result.paymentMethod} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 4-Stage Progress Bar */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <h2 className="mb-4 text-base font-extrabold text-slate-900 dark:text-white">Repair Progress</h2>
            <StageProgressBar status={result.status} repairOutcome={result.repairOutcome} />
          </section>

          {/* Customer Feedback (only after DELIVERED) */}
          {result.status === 'DELIVERED' && (
            <section
              aria-label="Customer feedback"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6"
            >
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <StarIcon className="h-5 w-5 text-amber-500" filled={Boolean(result.feedback)} />
                {result.feedback ? 'Thank You for Your Feedback!' : 'Rate Your Repair Experience'}
              </h2>

              {feedbackNotice && (
                <div
                  role={feedbackNotice.type === 'error' ? 'alert' : 'status'}
                  className={`mt-3 rounded-xl border px-4 py-2.5 text-sm font-semibold ${
                    feedbackNotice.type === 'error'
                      ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                  }`}
                >
                  {feedbackNotice.message}
                </div>
              )}

              {result.feedback ? (
                <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-800 dark:bg-amber-950/35">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-amber-500" aria-label={`${result.feedback.rating} out of 5 stars`}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <StarIcon key={star} className="h-5 w-5" filled={star <= result.feedback.rating} />
                      ))}
                      <span className="ml-2 text-sm font-extrabold text-amber-900 dark:text-amber-200">
                        {RATING_LABELS[result.feedback.rating] || `${result.feedback.rating}/5`}
                      </span>
                    </div>
                    {result.feedback.submittedAt && (
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Submitted {formatDateTime(result.feedback.submittedAt)}
                      </span>
                    )}
                  </div>
                  {result.feedback.comment && (
                    <p className="mt-2.5 text-sm text-slate-800 dark:text-slate-200">
                      &ldquo;{result.feedback.comment}&rdquo;
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleFeedbackSubmit} className="mt-4 space-y-4">
                  <fieldset>
                    <legend className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      How satisfied are you with our repair service?
                    </legend>
                    <div
                      className="mt-2 flex flex-wrap items-center gap-2"
                      onMouseLeave={() => setHoverRating(0)}
                    >
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = star <= displayRating;
                        return (
                          <label
                            key={star}
                            onMouseEnter={() => setHoverRating(star)}
                            className={`inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-50 text-amber-500 dark:border-amber-600 dark:bg-amber-950/60'
                                : 'border-slate-200 bg-slate-50 text-slate-400 hover:border-amber-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500'
                            }`}
                          >
                            <input
                              type="radio"
                              name="rating"
                              value={star}
                              checked={rating === star}
                              onChange={() => setRating(star)}
                              className="sr-only"
                              aria-label={`${star} star${star > 1 ? 's' : ''}`}
                            />
                            <StarIcon className="h-6 w-6" filled={active} />
                          </label>
                        );
                      })}
                      {displayRating > 0 && (
                        <span className="ml-2 text-sm font-bold text-amber-800 dark:text-amber-300">
                          {RATING_LABELS[displayRating]}
                        </span>
                      )}
                    </div>
                  </fieldset>

                  <div>
                    <label htmlFor={feedbackCommentId} className="block text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Comments (optional)
                    </label>
                    <textarea
                      id={feedbackCommentId}
                      rows={3}
                      maxLength={1000}
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      placeholder="Share how the repair, speed, pricing, or communication went..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingFeedback || rating === 0}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-extrabold text-white transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                  </button>
                </form>
              )}
            </section>
          )}

          {/* Timeline & Notifications */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Status History</h2>
              {result.statusHistory?.length > 0 ? (
                <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
                  {[...result.statusHistory].reverse().map((entry, idx) => (
                    <li key={`${entry.status}-${idx}`} className="relative">
                      <span
                        className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-teal-600 ring-4 ring-white dark:ring-slate-900"
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {STATUS_LABELS[entry.status] || entry.status}
                        </span>
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {formatDateTime(entry.updatedAt)}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{entry.note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">No updates recorded yet.</p>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <BellIcon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Notifications &amp; Updates ({result.notifications?.length || 0})
              </h2>
              {result.notifications?.length > 0 ? (
                <ul className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1">
                  {result.notifications.map((note, idx) => (
                    <li
                      key={`${note.sentAt}-${idx}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/70"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {note.type && (
                          <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-teal-900 uppercase dark:bg-teal-900/60 dark:text-teal-300">
                            {NOTIFICATION_TYPE_LABELS[note.type] || note.type}
                          </span>
                        )}
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {formatDateTime(note.sentAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                        {note.message}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                  No notifications have been sent for this ticket yet.
                </p>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
