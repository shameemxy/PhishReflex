import axios from 'axios';

const SESSION_KEY = 'phishreflex.session';

export const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000' });

// The stored role only chooses which screen to show. The API enforces access.
export const loadSession = () => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY));
  } catch {
    return null;
  }
};
export const saveSession = ({ access_token, username, role }) =>
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ token: access_token, username, role }));
export const clearSession = () => sessionStorage.removeItem(SESSION_KEY);

api.interceptors.request.use((config) => {
  const token = loadSession()?.token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 401 && loadSession()) {
    clearSession();
    window.dispatchEvent(new Event('auth:logout'));
  }
  return Promise.reject(error);
});
