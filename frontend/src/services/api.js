import axios from 'axios';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'adstra_crm_token';
export const USER_STORAGE_KEY = 'adstra_crm_user';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach DRF Token header to every outgoing request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Token ${token}`;
  }
  return config;
});

// Broadcast unauthorized events so AuthContext cleanly redirects to /login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const isLoginRequest = error.config?.url?.includes('/auth/login/');
      if (!isLoginRequest) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);
        window.dispatchEvent(new Event('auth:unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

/** Extracts a readable error message and optional field error map from DRF responses. */
export function parseApiError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error.response) {
    return {
      message: 'Unable to reach the server. Please make sure the Django backend is running.',
      fields: {},
    };
  }
  const data = error.response.data;
  if (!data) {
    return { message: fallback, fields: {} };
  }
  if (typeof data === 'string') {
    return { message: data, fields: {} };
  }
  if (data.detail) {
    return { message: Array.isArray(data.detail) ? data.detail[0] : data.detail, fields: {} };
  }
  if (data.non_field_errors) {
    return {
      message: Array.isArray(data.non_field_errors) ? data.non_field_errors[0] : data.non_field_errors,
      fields: {},
    };
  }

  const fields = {};
  const messages = [];
  Object.entries(data).forEach(([key, value]) => {
    const msg = Array.isArray(value) ? value[0] : String(value);
    fields[key] = msg;
    messages.push(msg);
  });

  return {
    message: messages[0] || fallback,
    fields,
  };
}

export const authApi = {
  login: (username, password) => api.post('/auth/login/', { username, password }),
  logout: () => api.post('/auth/logout/'),
  me: () => api.get('/auth/me/'),
};

export const usersApi = {
  list: () => api.get('/users/'),
};

export const dashboardApi = {
  stats: () => api.get('/dashboard/stats/'),
};

export const leadsApi = {
  list: (params) => api.get('/leads/', { params }),
  get: (id) => api.get(`/leads/${id}/`),
  create: (payload) => api.post('/leads/', payload),
  update: (id, payload) => api.patch(`/leads/${id}/`, payload),
  remove: (id) => api.delete(`/leads/${id}/`),
  updateStatus: (id, status, note = '') => api.patch(`/leads/${id}/status/`, { status, note }),
  activities: (id) => api.get(`/leads/${id}/activities/`),
  followUps: (id) => api.get(`/leads/${id}/follow-ups/`),
  addFollowUp: (id, payload) => api.post(`/leads/${id}/follow-ups/`, payload),
  updateFollowUp: (followUpId, payload) => api.patch(`/follow-ups/${followUpId}/`, payload),
  deleteFollowUp: (followUpId) => api.delete(`/follow-ups/${followUpId}/`),
  importCsv: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/leads/import-csv/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  exportCsv: (params) => api.get('/leads/export-csv/', { params, responseType: 'blob' }),
};

export default api;
