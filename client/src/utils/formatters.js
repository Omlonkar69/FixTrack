const DAY_MS = 24 * 60 * 60 * 1000;

export const PHONE_REGEX = /^\d{10}$/;

export const DEVICE_CATEGORIES = [
  'Smartphone',
  'Laptop',
  'Tablet',
  'TV / Monitor',
  'Kitchen Appliance',
  'Audio / Speaker',
  'Camera',
  'Gaming Console',
  'Other',
];

export const PAYMENT_METHODS = [
  { value: 'UPI', label: 'UPI', channel: 'Online', hint: 'GPay, PhonePe, Paytm, BHIM' },
  { value: 'CASH', label: 'Cash', channel: 'Cash', hint: 'Paid in cash at counter' },
  { value: 'CARD', label: 'Card', channel: 'Online', hint: 'Debit / Credit card swipe or tap' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer', channel: 'Online', hint: 'NEFT / IMPS / RTGS' },
  { value: 'ONLINE_OTHER', label: 'Other Online', channel: 'Online', hint: 'Wallet or payment link' },
];

export const PAYMENT_METHOD_LABELS = Object.fromEntries(
  PAYMENT_METHODS.map((m) => [m.value, m.label])
);

export const PAYMENT_METHOD_CHANNELS = Object.fromEntries(
  PAYMENT_METHODS.map((m) => [m.value, m.channel])
);

export const NOTIFICATION_TYPE_LABELS = {
  STATUS_UPDATE: 'Status Update',
  QUOTE_READY: 'Quotation Ready',
  CUSTOMER_APPROVAL: 'Customer Permission',
  PICKUP_REMINDER: 'Pickup Reminder',
  POLICY_EXPIRED: 'Policy Notice',
  UNTOUCHED_ALERT: 'Untouched Alert',
  FEEDBACK: 'Feedback',
};

export const RATING_LABELS = {
  1: '1/5 — Poor',
  2: '2/5 — Fair',
  3: '3/5 — Good',
  4: '4/5 — Very Good',
  5: '5/5 — Excellent',
};

export const sanitizePhoneInput = (rawValue) => {
  const raw = String(rawValue ?? '');
  const hadInvalidChars = /[^\d]/.test(raw);
  const digits = raw.replace(/\D/g, '').slice(0, 10);
  return { digits, hadInvalidChars, tooLong: raw.replace(/\D/g, '').length > 10 };
};

export const inferDeviceCategory = (deviceName = '') => {
  const name = String(deviceName).toLowerCase();
  if (/\b(ipad|tab|tablet|kindle|surface\s*go)\b/.test(name)) return 'Tablet';
  if (/\b(iphone|pixel|redmi|oneplus|vivo|oppo|realme|poco|smartphone|phone|mobile|moto|nokia|samsung\s+galaxy\s+[asmz])\b/.test(name)) {
    return 'Smartphone';
  }
  if (/\b(laptop|macbook|inspiron|thinkpad|ideapad|pavilion|envy|vivobook|zenbook|xps|latitude|notebook|chromebook)\b/.test(name)) {
    return 'Laptop';
  }
  if (/\b(tv|television|bravia|oled|qled|led\s+tv|monitor|display|projector)\b/.test(name)) {
    return 'TV / Monitor';
  }
  if (/\b(microwave|oven|mixer|grinder|blender|toaster|kettle|induction|refrigerator|fridge|washer|washing\s+machine|ac|air\s+conditioner|heater|iron)\b/.test(name)) {
    return 'Kitchen Appliance';
  }
  if (/\b(speaker|soundbar|amplifier|amp|headphone|earbud|airpod|subwoofer|woofer|audio|radio|home\s+theater)\b/.test(name)) {
    return 'Audio / Speaker';
  }
  if (/\b(camera|dslr|mirrorless|gopro|canon|nikon|fujifilm|camcorder)\b/.test(name)) {
    return 'Camera';
  }
  if (/\b(ps3|ps4|ps5|playstation|xbox|nintendo|switch|steam\s*deck|console)\b/.test(name)) {
    return 'Gaming Console';
  }
  return 'Other';
};

export const formatCurrency = (value) => {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
};

export const formatDate = (value, options = {}) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  });
};

export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
};

export const toDateInputValue = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const getDaysRemaining = (deadline) => {
  if (!deadline) return null;
  const target = new Date(deadline).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / DAY_MS);
};

export const isJobOverdue = (job) => {
  if (!job?.estimatedCompletionDate) return false;
  if (job.status === 'PICKUP' || job.status === 'DELIVERED') return false;
  return new Date(job.estimatedCompletionDate).getTime() < Date.now();
};

export const isJobStale = (job) => {
  if (!job?.updatedAt || job.status === 'DELIVERED') return false;
  return Date.now() - new Date(job.updatedAt).getTime() > 3 * DAY_MS;
};

export const isUntouchedCollection = (job) => {
  if (!job || job.status !== 'COLLECTION' || !job.createdAt) return false;
  return Date.now() - new Date(job.createdAt).getTime() > DAY_MS;
};

export const getInitials = (name) => {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const STATUS_LABELS = {
  COLLECTION: 'Collection',
  CHECKUP: 'Checkup',
  REPAIRING: 'Repairing',
  PICKUP: 'Ready for Pickup',
  DELIVERED: 'Delivered',
};

export const STATUS_ORDER = ['COLLECTION', 'CHECKUP', 'REPAIRING', 'PICKUP', 'DELIVERED'];

export const getHomeRouteForRole = (role) => {
  if (role === 'admin') return '/dashboard';
  if (role === 'staff') return '/intake';
  return '/track';
};
