import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api'
});

// Automatically handle multipart/form-data boundaries vs application/json
api.interceptors.request.use((config) => {
  if (config.data instanceof FormData) {
    // Let browser automatically set multipart/form-data with proper boundary
    delete config.headers['Content-Type'];
  } else if (!config.headers['Content-Type']) {
    config.headers['Content-Type'] = 'application/json';
  }
  return config;
});

export default api;
