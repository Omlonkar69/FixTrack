import { useState } from 'react';
import { getAssetUrl } from '../api/axios';
import { ImageIcon } from './Icons';

export default function DevicePhoto({ src, alt, className = 'h-48 w-full object-cover' }) {
  const [failed, setFailed] = useState(false);
  const resolved = getAssetUrl(src);

  if (!resolved || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 border border-dashed border-slate-300 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500 ${className}`}
      >
        <ImageIcon className="h-8 w-8" />
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Device photo</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
