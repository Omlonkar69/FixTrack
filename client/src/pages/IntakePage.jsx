import { useEffect, useId, useRef, useState } from 'react';
import api, { getErrorMessage } from '../api/axios';
import StickerModal from '../components/StickerModal';
import { AlertTriangleIcon, CameraIcon, PlusIcon, XIcon } from '../components/Icons';
import {
  DEVICE_CATEGORIES,
  inferDeviceCategory,
  PHONE_REGEX,
  sanitizePhoneInput,
} from '../utils/formatters';

const PRESET_ACCESSORIES = ['Charger', 'Remote', 'Power Cable', 'Bag / Case', 'Memory Card'];

export default function IntakePage() {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [phoneHint, setPhoneHint] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [deviceCategory, setDeviceCategory] = useState('Other');
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [reportedIssue, setReportedIssue] = useState('');
  const [accessories, setAccessories] = useState([]);
  const [accessoryDraft, setAccessoryDraft] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdJob, setCreatedJob] = useState(null);

  const fileInputRef = useRef(null);
  const nameId = useId();
  const phoneId = useId();
  const deviceId = useId();
  const categoryId = useId();
  const issueId = useId();
  const accessoryId = useId();
  const photoId = useId();

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const addAccessory = (raw) => {
    const clean = String(raw || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (clean.length === 0) return;

    setAccessories((prev) => {
      const existingLower = new Set(prev.map((a) => a.toLowerCase()));
      const additions = clean.filter((a) => !existingLower.has(a.toLowerCase()));
      return [...prev, ...additions];
    });
  };

  const handleAccessoryKeyDown = (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      if (accessoryDraft.trim()) {
        addAccessory(accessoryDraft);
        setAccessoryDraft('');
      }
    }
  };

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please capture or select a JPEG, PNG, or WebP image.');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Device photo must be 5MB or smaller.');
      event.target.value = '';
      return;
    }

    setError('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearPhoto = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhotoFile(null);
    setPreviewUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const resetForm = () => {
    setCustomerName('');
    setCustomerPhone('');
    setPhoneHint('');
    setDeviceName('');
    setDeviceCategory('Other');
    setCategoryTouched(false);
    setReportedIssue('');
    setAccessories([]);
    setAccessoryDraft('');
    clearPhoto();
  };

  const handlePhoneChange = (event) => {
    const { digits, hadInvalidChars, tooLong } = sanitizePhoneInput(event.target.value);
    setCustomerPhone(digits);
    if (hadInvalidChars) {
      setPhoneHint('Only integer digits (0–9) are allowed.');
    } else if (tooLong) {
      setPhoneHint('Mobile number is capped at exactly 10 digits.');
    } else {
      setPhoneHint('');
    }
  };

  const handleDeviceNameChange = (event) => {
    const nextName = event.target.value;
    setDeviceName(nextName);
    if (!categoryTouched) {
      setDeviceCategory(inferDeviceCategory(nextName));
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    if (!customerName.trim() || !customerPhone.trim() || !deviceName.trim() || !reportedIssue.trim()) {
      setError('Please fill in all required customer and device details.');
      return;
    }

    if (!PHONE_REGEX.test(customerPhone)) {
      setError('Mobile number must be strictly 10 integer digits (0–9 only, no spaces or symbols).');
      document.getElementById(phoneId)?.focus();
      return;
    }

    if (!photoFile) {
      setError('Please capture or upload a device photo before submitting.');
      document.getElementById(photoId)?.focus();
      return;
    }

    const finalAccessories = [...accessories];
    if (accessoryDraft.trim()) {
      const extra = accessoryDraft
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      const lowerSet = new Set(finalAccessories.map((a) => a.toLowerCase()));
      for (const item of extra) {
        if (!lowerSet.has(item.toLowerCase())) finalAccessories.push(item);
      }
    }

    const formData = new FormData();
    formData.append('customerName', customerName.trim());
    formData.append('customerPhone', customerPhone);
    formData.append('deviceName', deviceName.trim());
    formData.append('deviceCategory', deviceCategory);
    formData.append('reportedIssue', reportedIssue.trim());
    formData.append('accessoriesLeft', JSON.stringify(finalAccessories));
    formData.append('devicePhoto', photoFile);

    setSubmitting(true);
    try {
      const res = await api.post('/jobs', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setCreatedJob(res.data.data);
      resetForm();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not log repair intake.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6">
        <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800 uppercase dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
          Quick Intake
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
          Log New Device Drop-Off
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Capture a clear device photo and submit to generate the physical sticker ID.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
        >
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6"
      >
        {/* Photo Capture */}
        <div>
          <label htmlFor={photoId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
            Device Photo <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
          </label>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            JPEG, PNG, or WebP up to 5MB. On mobile, opens rear camera.
          </p>

          <input
            ref={fileInputRef}
            id={photoId}
            name="devicePhoto"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoChange}
            className="sr-only"
          />

          {previewUrl ? (
            <div className="relative mt-2 overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
              <img
                src={previewUrl}
                alt="Preview of captured device"
                className="max-h-72 w-full object-cover"
              />
              <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900">
                <span className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {photoFile?.name}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Retake
                  </button>
                  <button
                    type="button"
                    onClick={clearPhoto}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <label
              htmlFor={photoId}
              className="mt-2 flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-teal-400 bg-teal-50/40 px-4 py-6 text-center transition-colors hover:bg-teal-50 dark:border-teal-700 dark:bg-teal-950/25 dark:hover:bg-teal-950/45"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-teal-600 text-white shadow-xs">
                <CameraIcon className="h-6 w-6" />
              </span>
              <span className="text-sm font-extrabold text-teal-900 dark:text-teal-200">
                Tap to Capture or Upload Photo
              </span>
              <span className="text-xs font-medium text-teal-700 dark:text-teal-400">
                Include visible scratches, cracks, or model labels
              </span>
            </label>
          )}
        </div>

        {/* Customer Info */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor={nameId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
              Customer Name <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
            </label>
            <input
              id={nameId}
              name="customerName"
              type="text"
              autoComplete="name"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g., Aarav Mehta"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={phoneId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
                Mobile Number (10 digits) <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
              </label>
              <span
                className={`font-mono text-xs font-bold ${
                  customerPhone.length === 10
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {customerPhone.length}/10
              </span>
            </div>
            <input
              id={phoneId}
              name="customerPhone"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{10}"
              minLength={10}
              maxLength={10}
              autoComplete="tel-national"
              required
              value={customerPhone}
              onChange={handlePhoneChange}
              placeholder="9876543210"
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono text-base tracking-wide text-slate-900 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
            {phoneHint ? (
              <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">{phoneHint}</p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Strictly integers only — no +91, spaces, or dashes.
              </p>
            )}
          </div>
        </div>

        {/* Device Details */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
          <div className="sm:col-span-7">
            <label htmlFor={deviceId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
              Device Name / Model <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
            </label>
            <input
              id={deviceId}
              name="deviceName"
              type="text"
              required
              value={deviceName}
              onChange={handleDeviceNameChange}
              placeholder='e.g., Sony Bravia 43" LED TV'
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>

          <div className="sm:col-span-5">
            <label htmlFor={categoryId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
              Device Category <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
            </label>
            <select
              id={categoryId}
              name="deviceCategory"
              value={deviceCategory}
              onChange={(e) => {
                setCategoryTouched(true);
                setDeviceCategory(e.target.value);
              }}
              className="mt-1.5 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            >
              {DEVICE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor={issueId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
            Reported Issue <span className="text-rose-600 dark:text-rose-400" aria-hidden="true">*</span>
          </label>
          <textarea
            id={issueId}
            name="reportedIssue"
            rows={3}
            required
            value={reportedIssue}
            onChange={(e) => setReportedIssue(e.target.value)}
            placeholder="Describe what the customer reported..."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
          />
        </div>

        {/* Accessories Tag Input */}
        <div>
          <label htmlFor={accessoryId} className="block text-sm font-bold text-slate-800 dark:text-slate-200">
            Accessories Left Behind
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id={accessoryId}
              name="accessoriesDraft"
              type="text"
              value={accessoryDraft}
              onChange={(e) => setAccessoryDraft(e.target.value)}
              onKeyDown={handleAccessoryKeyDown}
              placeholder="Type and press Enter (e.g., Charger, Remote)"
              className="min-h-12 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
            <button
              type="button"
              onClick={() => {
                if (accessoryDraft.trim()) {
                  addAccessory(accessoryDraft);
                  setAccessoryDraft('');
                }
              }}
              className="inline-flex min-h-12 items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <PlusIcon className="h-4 w-4" />
              Add
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {PRESET_ACCESSORIES.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => addAccessory(preset)}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
              >
                + {preset}
              </button>
            ))}
          </div>

          {accessories.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {accessories.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white dark:bg-teal-600"
                >
                  {item}
                  <button
                    type="button"
                    aria-label={`Remove ${item}`}
                    onClick={() => setAccessories((prev) => prev.filter((a) => a !== item))}
                    className="rounded-full p-0.5 text-slate-300 hover:bg-slate-700 hover:text-white dark:text-white/80 dark:hover:bg-teal-700"
                  >
                    <XIcon className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Saving Intake...
            </>
          ) : (
            'Log Device & Generate Sticker ID'
          )}
        </button>
      </form>

      <StickerModal job={createdJob} onClose={() => setCreatedJob(null)} />
    </main>
  );
}
