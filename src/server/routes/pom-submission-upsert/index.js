import { pomSubmissionUpsertController } from './controller.js'

/**
 * Sends a JSON batch to POST /pom-submissions/upsert-batch.
 * No auth options: the server-wide default requires a signed-in admin.
 */
export const pomSubmissionUpsert = {
  plugin: {
    name: 'pom-submission-upsert',
    register(server) {
      server.route({
        method: ['GET', 'POST'],
        path: '/pom-submission-upsert',
        ...pomSubmissionUpsertController
      })
    }
  }
}
