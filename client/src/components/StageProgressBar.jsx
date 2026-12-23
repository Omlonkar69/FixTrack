import { CheckIcon } from './Icons';

const STAGES = [
  { key: 'COLLECTION', label: 'Collection', desc: 'Received at counter' },
  { key: 'CHECKUP', label: 'Checkup', desc: 'Diagnosis & quote' },
  { key: 'REPAIRING', label: 'Repairing', desc: 'Work in progress' },
  { key: 'PICKUP', label: 'Pickup', desc: 'Ready to collect' },
];

export default function StageProgressBar({ status, repairOutcome }) {
  const isDelivered = status === 'DELIVERED';
  const isDeclined = repairOutcome === 'DECLINED';
  const activeIndex = isDelivered ? STAGES.length : STAGES.findIndex((s) => s.key === status);

  return (
    <div className="space-y-4">
      <nav aria-label="Repair progress">
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:gap-2">
          {STAGES.map((stage, index) => {
            const isSkipped = isDeclined && stage.key === 'REPAIRING';
            const isCompleted = !isSkipped && activeIndex > index;
            const isCurrent = !isSkipped && !isDelivered && activeIndex === index;

            return (
              <li
                key={stage.key}
                aria-current={isCurrent ? 'step' : undefined}
                className={`relative flex items-center gap-3 rounded-xl border p-3 transition-colors sm:flex-col sm:items-start sm:gap-2 ${
                  isCurrent
                    ? 'border-teal-500 bg-teal-50/70 ring-1 ring-teal-500/30 dark:border-teal-500 dark:bg-teal-950/50'
                    : isCompleted
                      ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/40'
                      : isSkipped
                        ? 'border-dashed border-slate-200 bg-slate-50 opacity-60 dark:border-slate-700 dark:bg-slate-800/50'
                        : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                }`}
              >
                <span
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCompleted
                      ? 'bg-emerald-600 text-white'
                      : isCurrent
                        ? 'bg-teal-600 text-white'
                        : isSkipped
                          ? 'bg-slate-200 text-slate-500 line-through dark:bg-slate-700 dark:text-slate-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {isCompleted ? <CheckIcon className="h-4 w-4" /> : index + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`text-sm font-bold ${
                        isCurrent
                          ? 'text-teal-900 dark:text-teal-200'
                          : isCompleted
                            ? 'text-emerald-900 dark:text-emerald-200'
                            : isSkipped
                              ? 'text-slate-500 line-through dark:text-slate-400'
                              : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isSkipped ? 'Skipped (quote declined)' : stage.desc}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </nav>

      {isDelivered && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckIcon className="h-3.5 w-3.5" />
          </span>
          Device Delivered — Repair ticket closed. Thank you for choosing FixTrack!
        </div>
      )}
    </div>
  );
}
