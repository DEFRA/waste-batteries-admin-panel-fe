import convict from 'convict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import convictFormatWithValidator from 'convict-format-with-validator'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const fourHoursMs = 14400000
const oneWeekMs = 604800000

const isProduction = process.env.NODE_ENV === 'production'
const isTest = process.env.NODE_ENV === 'test'
const isDevelopment = process.env.NODE_ENV === 'development'

convict.addFormats(convictFormatWithValidator)

export const config = convict({
  serviceVersion: {
    doc: 'The service version, this variable is injected into your docker container in CDP environments',
    format: String,
    nullable: true,
    default: null,
    env: 'SERVICE_VERSION'
  },
  host: {
    doc: 'The IP address to bind',
    format: 'ipaddress',
    default: '0.0.0.0',
    env: 'HOST'
  },
  port: {
    doc: 'The port to bind.',
    format: 'port',
    default: 3003,
    env: 'PORT'
  },
  staticCacheTimeout: {
    doc: 'Static cache timeout in milliseconds',
    format: Number,
    default: oneWeekMs,
    env: 'STATIC_CACHE_TIMEOUT'
  },
  serviceName: {
    doc: 'Applications Service Name',
    format: String,
    default: 'waste-batteries-admin-panel-fe'
  },
  root: {
    doc: 'Project root',
    format: String,
    default: path.resolve(dirname, '../..')
  },
  assetPath: {
    doc: 'Asset path',
    format: String,
    default: '/public',
    env: 'ASSET_PATH'
  },
  isProduction: {
    doc: 'If this application running in the production environment',
    format: Boolean,
    default: isProduction
  },
  isDevelopment: {
    doc: 'If this application running in the development environment',
    format: Boolean,
    default: isDevelopment
  },
  isTest: {
    doc: 'If this application running in the test environment',
    format: Boolean,
    default: isTest
  },
  log: {
    enabled: {
      doc: 'Is logging enabled',
      format: Boolean,
      default: process.env.NODE_ENV !== 'test',
      env: 'LOG_ENABLED'
    },
    level: {
      doc: 'Logging level',
      format: ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'],
      default: 'info',
      env: 'LOG_LEVEL'
    },
    format: {
      doc: 'Format to output logs in.',
      format: ['ecs', 'pino-pretty'],
      default: isProduction ? 'ecs' : 'pino-pretty',
      env: 'LOG_FORMAT'
    },
    redact: {
      doc: 'Log paths to redact',
      format: Array,
      // Redacted in every environment — auth headers and cookies now carry
      // session material, which must never reach logs
      default: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers'
      ],
      env: 'LOG_REDACT'
    }
  },
  httpProxy: {
    doc: 'HTTP Proxy',
    format: String,
    nullable: true,
    default: null,
    env: 'HTTP_PROXY'
  },
  isSecureContextEnabled: {
    doc: 'Enable Secure Context',
    format: Boolean,
    default: isProduction,
    env: 'ENABLE_SECURE_CONTEXT'
  },
  session: {
    cache: {
      engine: {
        doc: 'backend cache is written to',
        format: ['redis', 'memory'],
        default: isProduction ? 'redis' : 'memory',
        env: 'SESSION_CACHE_ENGINE'
      },
      name: {
        doc: 'server side session cache name',
        format: String,
        default: 'session',
        env: 'SESSION_CACHE_NAME'
      },
      ttl: {
        doc: 'server side session cache ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_CACHE_TTL'
      }
    },
    cookie: {
      ttl: {
        doc: 'Session cookie ttl, also the hard limit on a signed-in session from sign-in',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_COOKIE_TTL'
      },
      password: {
        doc: 'session cookie password',
        format: String,
        default: 'the-password-must-be-at-least-32-characters-long',
        env: 'SESSION_COOKIE_PASSWORD',
        sensitive: true
      },
      secure: {
        doc: 'set secure flag on cookie',
        format: Boolean,
        default: isProduction,
        env: 'SESSION_COOKIE_SECURE'
      }
    }
  },
  auth: {
    requiredRole: {
      doc: 'Entra app role a signed-in user needs to use any route that does not opt out. Must match the role value on the App Registration',
      format: String,
      default: 'admin',
      env: 'ENTRA_REQUIRED_ROLE'
    },
    oidc: {
      clientId: {
        doc: 'Entra ID App Registration client (application) id',
        format: String,
        default: 'local-client-id',
        env: 'ENTRA_CLIENT_ID'
      },
      discoveryUri: {
        doc: 'Entra ID .well-known/openid-configuration URL, e.g. https://login.microsoftonline.com/<tenant-id>/v2.0/.well-known/openid-configuration. The default is the local Entra stub in compose.yml',
        format: 'url',
        default: 'http://localhost:3210/entra/.well-known/openid-configuration',
        env: 'ENTRA_DISCOVERY_URI'
      },
      externalBaseUrl: {
        doc: 'Public base URL of this service, used to build the callback URL, no trailing slash',
        format: 'url',
        default: 'http://localhost:3003',
        env: 'APP_BASE_URL'
      },
      scope: {
        doc: 'Space-separated scopes requested at sign-in. The obligations API requires the access token for api://<client-id>/Obligations.Read and the submissions API requires api://<client-id>/Submissions.Read',
        format: String,
        default: `openid profile email offline_access api://${process.env.ENTRA_CLIENT_ID || 'local-client-id'}/Obligations.Read api://${process.env.ENTRA_CLIENT_ID || 'local-client-id'}/Submissions.Read`,
        env: 'ENTRA_SCOPES'
      },
      responseMode: {
        doc: 'How Entra returns the sign-in response: form_post (recommended, needs HTTPS) or query. Null omits the parameter, which defaults to query',
        format: ['form_post', 'query'],
        nullable: true,
        default: isProduction ? 'form_post' : null,
        env: 'ENTRA_RESPONSE_MODE'
      },
      earlyRefreshMs: {
        doc: 'Refresh the access token when it is this close to expiry. The e2e tests set it above the token lifetime to refresh on every request',
        format: 'nat',
        default: 60_000,
        env: 'ENTRA_EARLY_REFRESH_MS'
      }
    },
    clientSecret: {
      doc: 'Entra ID App Registration client secret. Set as a CDP secret; required in production. The local default is only accepted by the Entra stub in compose.yml',
      format: String,
      nullable: true,
      default: isProduction ? null : 'local-client-secret',
      sensitive: true,
      env: 'ENTRA_CLIENT_SECRET'
    }
  },
  redis: {
    host: {
      doc: 'Redis cache host',
      format: String,
      default: '127.0.0.1',
      env: 'REDIS_HOST'
    },
    username: {
      doc: 'Redis cache username',
      format: String,
      default: '',
      env: 'REDIS_USERNAME'
    },
    password: {
      doc: 'Redis cache password',
      format: '*',
      default: '',
      sensitive: true,
      env: 'REDIS_PASSWORD'
    },
    keyPrefix: {
      doc: 'Redis cache key prefix name used to isolate the cached results across multiple clients',
      format: String,
      default: 'waste-batteries-admin-panel-fe:',
      env: 'REDIS_KEY_PREFIX'
    },
    useSingleInstanceCache: {
      doc: 'Connect to a single instance of redis instead of a cluster.',
      format: Boolean,
      default: !isProduction,
      env: 'USE_SINGLE_INSTANCE_CACHE'
    },
    useTLS: {
      doc: 'Connect to redis using TLS',
      format: Boolean,
      default: isProduction,
      env: 'REDIS_TLS'
    }
  },
  nunjucks: {
    watch: {
      doc: 'Reload templates when they are changed.',
      format: Boolean,
      default: isDevelopment
    },
    noCache: {
      doc: 'Use a cache and recompile templates each time',
      format: Boolean,
      default: isDevelopment
    }
  },
  tracing: {
    header: {
      doc: 'Which header to track',
      format: String,
      default: 'x-cdp-request-id',
      env: 'TRACING_HEADER'
    }
  },
  obligationsApi: {
    url: {
      doc: 'Base URL of waste-batteries-obligations-be, no trailing slash. Required: the app will not start without it',
      format: 'url',
      default: null,
      env: 'OBLIGATIONS_API_URL'
    }
  },
  submitApi: {
    url: {
      doc: 'Base URL of waste-batteries-submit-backend, no trailing slash',
      format: 'url',
      default: 'http://localhost:8086',
      env: 'SUBMIT_API_URL'
    }
  },
  caseManagementApi: {
    url: {
      doc: 'Base URL of waste-regulator-case-management, no trailing slash',
      format: 'url',
      default: 'http://localhost:8075',
      env: 'CASE_MANAGEMENT_API_URL'
    },
    clientId: {
      doc: 'Client id this service sends to the case management API in x-cdp-client-id. Must match the id the API key is registered for',
      format: String,
      default: 'frontend',
      env: 'CASE_MANAGEMENT_CLIENT_ID'
    },
    apiKey: {
      doc: 'API key sent to the case management API in x-cdp-auth-key. Set as a CDP secret; not needed against a local API running in Development',
      format: String,
      nullable: true,
      default: null,
      sensitive: true,
      env: 'CASE_MANAGEMENT_API_KEY'
    },
    nation: {
      doc: 'Nation whose cases are listed. The case management API only returns the cases of the nation it is sent',
      format: ['ENGLAND', 'WALES', 'SCOTLAND', 'N_IRELAND'],
      default: 'ENGLAND',
      env: 'CASE_MANAGEMENT_NATION'
    }
  },
  cdpUploader: {
    url: {
      doc: 'Base URL of the CDP uploader, no trailing slash. The default is the one in compose.yml',
      format: 'url',
      default: 'http://localhost:7337',
      env: 'CDP_UPLOADER_URL'
    },
    bucket: {
      doc: 'Full name of the S3 bucket the uploader delivers clean files to, e.g. dev-waste-batteries-admin-panel-uploads-c63f2 on CDP',
      format: String,
      default: 'waste-batteries-admin-panel-uploads',
      env: 'CDP_UPLOADER_BUCKET'
    }
  },
  s3: {
    region: {
      doc: 'AWS region of the uploads bucket',
      format: String,
      default: 'eu-west-2',
      env: 'AWS_REGION'
    },
    endpoint: {
      doc: 'S3 URL. CDP sets it to real S3 in every environment. Locally the default is floci in compose.yml',
      format: String,
      nullable: true,
      default: isProduction ? null : 'http://localhost:4567',
      env: 'S3_ENDPOINT'
    }
  }
})

config.validate({ allowed: 'strict' })
