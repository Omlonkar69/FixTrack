import { useEffect, useId, useRef } from 'react';
import { CheckIcon, PrinterIcon, XIcon } from './Icons';

export default function StickerModal({ job, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const isOpen = Boolean(job);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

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
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="w-[min(92vw,30rem)] rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      {job && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                <CheckIcon className="h-5 w-5" />
              </span>
              <div>
                <h1 id={titleId} className="text-lg font-extrabold text-slate-900 dark:text-white">
                  Intake Logged Successfully
                </h1>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Physical sticker tag ready
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close sticker dialog"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <XIcon className="h-5 w-5" />
            </button>
          </div>

          <div
            id="printable-sticker"
            className="mt-5 rounded-2xl border-4 border-slate-900 bg-amber-300 p-6 text-center text-slate-950 shadow-inner"
          >
            <p className="text-xs font-extrabold tracking-[0.22em] uppercase">
              FixTrack Repair Sticker
            </p>
            <p className="mt-2 font-mono text-5xl font-bold tracking-tight sm:text-6xl">
              {job.ticketId}
            </p>
            <div className="mt-4 border-t-2 border-dashed border-slate-900/50 pt-3 text-left text-xs font-bold">
              <p className="truncate">Device: {job.deviceName}</p>
              <p className="mt-0.5 truncate">Customer: {job.customerName}</p>
              {job.accessoriesLeft?.length > 0 && (
                <p className="mt-0.5 truncate">
                  Accessories: {job.accessoriesLeft.join(', ')}
                </p>
              )}
            </div>
          </div>

          <p className="mt-4 rounded-xl bg-slate-100 px-4 py-3 text-sm font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Write <strong className="font-mono font-bold text-slate-950 dark:text-amber-300">{job.ticketId}</strong> on a
            physical sticker and attach it clearly to the device before shelving.
          </p>

          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <PrinterIcon className="h-4 w-4" />
              Print Tag
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white"
            >
              Done — New Intake
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
