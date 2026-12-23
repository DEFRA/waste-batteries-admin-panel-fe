import { about } from '../routes/about/index.js'
import { authTest } from '../routes/auth-test/index.js'
import { authRoutes } from '../routes/auth/index.js'
import { caseDetail } from '../routes/case-detail/index.js'
import { cases } from '../routes/cases/index.js'
import { health } from '../routes/health/index.js'
import { home } from '../routes/home/index.js'
import { obligationDetail } from '../routes/obligation-detail/index.js'
import { obligations } from '../routes/obligations/index.js'
import { pomImport } from '../routes/pom-import/index.js'
import { upload } from '../routes/upload/index.js'

export const router = {
  plugin: {
    name: 'router',
    async register(server) {
      // Health-check route. Used by platform to check if service is running, do not remove!
      await server.register([health])

      // Application specific routes, add your own routes here
      await server.register([
        home,
        about,
        authTest,
        authRoutes,
        cases,
        caseDetail,
        obligations,
        obligationDetail,
        pomImport,
        upload
      ])
    }
  }
}
