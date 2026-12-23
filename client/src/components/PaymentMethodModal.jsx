import { useEffect, useId, useRef, useState } from 'react';
import { formatCurrency, PAYMENT_METHODS } from '../utils/formatters';
import { CheckIcon, CreditCardIcon, SmartphoneIcon, WalletIcon, XIcon } from './Icons';

const getMethodIcon = (value) => {
  if (value === 'UPI') return <SmartphoneIcon className="h-5 w-5" />;
  if (value === 'CASH') return <WalletIcon className="h-5 w-5" />;
  return <CreditCardIcon className="h-5 w-5" />;
};

export default function PaymentMethodModal({
  open,
  job,
  initialNote = '',
  submitting = false,
  onClose,
  onConfirm,
}) {
  const [selectedMethod, setSelectedMethod] = useState('UPI');
  const [paymentStatus, setPaymentStatus] = useState('PAID');
  const [note, setNote] = useState(initialNote);
  const dialogRef = useRef(null);
  const titleId = useId();
  const noteId = useId();

  useEffect(() => {
    if (open) {
      setSelectedMethod('UPI');
      setPaymentStatus('PAID');
      setNote(initialNote || '');
    }
  }, [open, initialNote]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) {
      return undefined;
    }

    let pressedOutside = false;
    const isOutside = (event) => {
      const r = dialog.getBoundingClientRect();
      return (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      );
    };

    const handlePointerDown = (event) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const handleClose = () => {
    if (dialogRef.current) dialogRef.current.returnValue = '';
    onClose();
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    onConfirm({
      paymentStatus,
      paymentMethod: paymentStatus === 'PAID' ? selectedMethod : undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="w-[min(94vw,32rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      {job && (
        <form onSubmit={handleSubmit} className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                <CheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 id={titleId} className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Confirm Delivery &amp; Payment
                </h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {job.ticketId} &bull; {job.deviceName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close payment modal"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 dark:border-teal-800 dark:bg-teal-950/40">
            <span className="text-xs font-bold tracking-wide text-teal-800 uppercase dark:text-teal-300">
              Total Amount Due
            </span>
            <span className="font-mono text-xl font-extrabold text-teal-950 dark:text-teal-100">
              {formatCurrency(job.totalQuote || 0)}
            </span>
          </div>

          <fieldset className="mt-4">
            <legend className="text-sm font-bold text-slate-800 dark:text-slate-200">
              How did the customer pay?
            </legend>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PAYMENT_METHODS.map((method) => {
                const active = paymentStatus === 'PAID' && selectedMethod === method.value;
                return (
                  <label
                    key={method.value}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 transition-colors ${
                      active
                        ? 'border-teal-600 bg-teal-50/70 text-teal-950 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-100'
                        : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:border-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={method.value}
                      checked={active}
                      onChange={() => {
                        setPaymentStatus('PAID');
                        setSelectedMethod(method.value);
                      }}
                      className="sr-only"
                    />
                    <span
                      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        active
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {getMethodIcon(method.value)}
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="flex items-center gap-1.5 text-sm font-extrabold">
                        {method.label}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            method.channel === 'Cash'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                              : 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-300'
                          }`}
                        >
                          {method.channel}
                        </span>
                      </span>
                      <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {method.hint}
                      </span>
                    </span>
                  </label>
                );
              })}

              <label
                className={`flex cursor-pointer items-center gap-3 rounded-xl border-2 p-3 transition-colors ${
                  paymentStatus === 'UNPAID'
                    ? 'border-slate-600 bg-slate-100 text-slate-900 dark:border-slate-400 dark:bg-slate-800 dark:text-slate-100'
                    : 'border-dashed border-slate-300 bg-slate-50 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-slate-600'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="UNPAID"
                  checked={paymentStatus === 'UNPAID'}
                  onChange={() => setPaymentStatus('UNPAID')}
                  className="sr-only"
                />
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-xs font-extrabold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  ₹0
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block text-sm font-extrabold">No Charge / Unpaid</span>
                  <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                    Returned without payment
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          <div className="mt-4">
            <label htmlFor={noteId} className="block text-xs font-bold text-slate-700 uppercase dark:text-slate-300">
              Handover Note (optional)
            </label>
            <input
              id={noteId}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Paid via UPI ref #4281, tested with customer"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>

          <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckIcon className="h-4 w-4" />
              {submitting
                ? 'Saving...'
                : paymentStatus === 'PAID'
                  ? `Mark Delivered (${PAYMENT_METHODS.find((m) => m.value === selectedMethod)?.label})`
                  : 'Mark Delivered (Unpaid)'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
