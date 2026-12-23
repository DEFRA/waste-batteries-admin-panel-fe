import { config } from '#/config/config.js'

export const callerOf = (request) => ({
  userId: request.auth.credentials.id,
  traceId: request.headers[config.get('tracing.header')]
})
