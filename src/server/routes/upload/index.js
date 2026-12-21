import { uploadController, uploadStatusController } from './controller.js'

/**
 * Upload the NPWD workbook through the CDP uploader (EB-381). The form posts
 * to the uploader, not to this app.
 * Default auth: signed in with the required role.
 */
export const upload = {
  plugin: {
    name: 'upload',
    register(server) {
      server.route([
        { method: 'GET', path: '/upload', ...uploadController },
        {
          method: 'GET',
          path: '/upload/status/{ref}',
          ...uploadStatusController
        }
      ])
    }
  }
}
