const JOB_STATUSES = ['COLLECTION', 'CHECKUP', 'REPAIRING', 'PICKUP', 'DELIVERED'];
const PAYMENT_STATUSES = ['UNPAID', 'PAID'];
const PAYMENT_METHODS = ['UPI', 'CASH', 'CARD', 'BANK_TRANSFER', 'ONLINE_OTHER'];
const APPROVAL_DECISIONS = ['PENDING', 'APPROVED', 'DECLINED'];
const DEVICE_CATEGORIES = [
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

const NOTIFICATION_TYPES = [
  'STATUS_UPDATE',
  'QUOTE_READY',
  'CUSTOMER_APPROVAL',
  'PICKUP_REMINDER',
  'POLICY_EXPIRED',
  'UNTOUCHED_ALERT',
  'FEEDBACK',
];

const PAYMENT_METHOD_LABELS = {
  UPI: 'UPI',
  CASH: 'Cash',
  CARD: 'Card',
  BANK_TRANSFER: 'Bank Transfer',
  ONLINE_OTHER: 'Other Online',
};

const STATUS_LABELS = {
  COLLECTION: 'Collection',
  CHECKUP: 'Checkup',
  REPAIRING: 'Repairing',
  PICKUP: 'Ready for Pickup',
  DELIVERED: 'Delivered',
};

const PHONE_REGEX = /^\d{10}$/;

const getPaymentChannel = (method) => {
  if (!method) return 'UNSPECIFIED';
  return method === 'CASH' ? 'CASH' : 'ONLINE';
};

const inferDeviceCategory = (deviceName = '') => {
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

const formatINR = (value) => {
  const amount = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
};

module.exports = {
  JOB_STATUSES,
  PAYMENT_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  APPROVAL_DECISIONS,
  DEVICE_CATEGORIES,
  NOTIFICATION_TYPES,
  STATUS_LABELS,
  PHONE_REGEX,
  getPaymentChannel,
  inferDeviceCategory,
  formatINR,
};
