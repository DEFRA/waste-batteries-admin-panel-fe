import { about } from '../routes/about/index.js'
import { authTest } from '../routes/auth-test/index.js'
import { authRoutes } from '../routes/auth/index.js'
import { health } from '../routes/health/index.js'
import { home } from '../routes/home/index.js'
import { obligationCalculations } from '../routes/obligation-calculations/index.js'
import { pomSubmissionUpsert } from '../routes/pom-submission-upsert/index.js'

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
        obligationCalculations,
        pomSubmissionUpsert,
        authTest,
        authRoutes
      ])
    }
  }
}
