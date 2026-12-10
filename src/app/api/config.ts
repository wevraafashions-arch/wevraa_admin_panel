/// <reference path="../../vite-env.d.ts" />

/**
 * API base URL. In production, set VITE_API_BASE_URL in .env
 * e.g. VITE_API_BASE_URL=https://your-api.example.com
 */
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') ||
  'https://wevra-backend-459651677009.asia-south1.run.app';

export const API_VERSION = 'v1';
export const API_PREFIX = `${API_BASE_URL}/api/${API_VERSION}`;
