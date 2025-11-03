// src/config/api.js
import { GATEWAY_URL } from './appEnv';

export const HEALTH_URL = `${GATEWAY_URL}/health`;
export const INGEST_URL = `${GATEWAY_URL}/ingest`;
export const SCAN_URL   = `${GATEWAY_URL}/scan-receipt`;
