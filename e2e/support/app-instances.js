/**
 * The app instances Playwright starts, and the environment each one runs with.
 */

import { caseManagementStub } from './case-management-stub.js'
import { submitStub } from './submit-stub.js'
import { entraStub } from './entra-stub.js'
import { obligationsStub } from './obligations-stub.js'

function instance(port, env = {}) {
  return {
    port,
    url: `http://localhost:${port}`,
    logFile: `e2e/.logs/app-${port}.log`,
    env: {
      // NODE_ENV=test skips the in-process Vite dev server and keeps cookies
      // non-secure over plain http
      NODE_ENV: 'test',
      LOG_ENABLED: 'true',
      LOG_FORMAT: 'ecs',
      LOG_LEVEL: 'info',
      SESSION_COOKIE_SECURE: 'false',
      PORT: String(port),
      // Sign in against the local Entra stub, which accepts any client
      // secret. Both are the non-production defaults; set here so the suite
      // does not depend on them
      APP_BASE_URL: `http://localhost:${port}`,
      ENTRA_DISCOVERY_URI: entraStub.discoveryUri,
      ENTRA_CLIENT_SECRET: 'local-client-secret',
      OBLIGATIONS_API_URL: obligationsStub.url,
      CASE_MANAGEMENT_API_URL: caseManagementStub.url,
      SUBMIT_API_URL: submitStub.url,
      ...env
    }
  }
}

// Shared by the Redis-backed instances, as one CDP environment's tasks share it
const redis = { SESSION_CACHE_ENGINE: 'redis', REDIS_HOST: '127.0.0.1' }

export const shortSessionTtlMs = 8000

export const appInstances = {
  /** Default configuration: memory-backed sessions, production-like windows. */
  app: instance(3100),

  /**
   * A short absolute session limit, and a refresh on every request: the
   * stub's access tokens last an hour, well inside the early-refresh window.
   */
  shortSession: instance(3101, {
    SESSION_COOKIE_TTL: String(shortSessionTtlMs),
    ENTRA_EARLY_REFRESH_MS: String(2 * 60 * 60 * 1000)
  }),

  /** Two tasks of one service. Cookies are not port-specific, so a browser
   * signed in on one sends its session cookie to the other too. */
  taskA: instance(3102, redis),
  taskB: instance(3103, redis)
}
