import { pomImportController, pomImportPostController } from './controller.js'

/**
 * Temporary test page for the NPWD POM import parser (EB-382): upload the
 * workbook and see the submissions or errors. Nothing is saved.
 * Default auth: signed in with the required role.
 */
export const pomImport = {
  plugin: {
    name: 'pom-import',
    register(server) {
      server.route([
        { method: 'GET', path: '/pom-import', ...pomImportController },
        { method: 'POST', path: '/pom-import', ...pomImportPostController }
      ])
    }
  }
}
