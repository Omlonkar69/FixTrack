import { PAYMENT_METHOD_LABELS, STATUS_LABELS } from '../utils/formatters';

const STATUS_STYLES = {
  COLLECTION: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
  CHECKUP: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  REPAIRING: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  PICKUP: 'bg-teal-50 text-teal-800 border-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  DELIVERED: 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
};

export default function StatusBadge({ status }) {
  const style =
    STATUS_STYLES[status] ||
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

export function OutcomeBadge({ outcome }) {
  if (!outcome || outcome === 'PENDING') return null;
  if (outcome === 'DECLINED') {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700 whitespace-nowrap dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
        Quote Declined
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
      Repaired
    </span>
  );
}

export function ApprovalBadge({ decision }) {
  if (!decision || decision === 'PENDING') {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 whitespace-nowrap dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
        Permission Pending
      </span>
    );
  }
  if (decision === 'APPROVED') {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
        Customer Approved
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 whitespace-nowrap dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
      Customer Declined
    </span>
  );
}

export function PaymentBadge({ status, method }) {
  if (status === 'PAID') {
    const methodLabel = method ? PAYMENT_METHOD_LABELS[method] || method : null;
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 whitespace-nowrap dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
        PAID{methodLabel ? ` · ${methodLabel}` : ''}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
      UNPAID
    </span>
  );
}
