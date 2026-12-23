import axios from 'axios';

export const TOKEN_KEY = 'fixtrack_token';
export const USER_KEY = 'fixtrack_user';

const rawApiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim();
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, '');
export const SERVER_ORIGIN = API_BASE_URL.replace(/\/api$/i, '');

export const getAssetUrl = (assetPath) => {
  if (!assetPath) return '';
  if (/^https?:\/\//i.test(assetPath) || assetPath.startsWith('data:') || assetPath.startsWith('blob:')) {
    return assetPath;
  }
  return `${SERVER_ORIGIN}${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
};

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = String(error.config?.url || '');
    const isAuthAttempt =
      requestUrl.includes('/auth/login') || requestUrl.includes('/auth/google');
    const pathname = window.location.pathname;
    const isPublicRoute =
      pathname === '/' || pathname.startsWith('/login') || pathname.startsWith('/track');

    if (status === 401 && !isAuthAttempt) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new Event('fixtrack:unauthorized'));

      if (!isPublicRoute) {
        window.location.replace('/login');
      }
    }

    return Promise.reject(error);
  }
);

export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    return data.errors.map((e) => e.message).join(' ');
  }
  if (error?.message === 'Network Error') {
    return 'Unable to reach the FixTrack server. Please check that the API is running.';
  }
  return fallback;
};

export default api;
