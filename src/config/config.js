import convict from 'convict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import convictFormatWithValidator from 'convict-format-with-validator'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const twentySecondsMs = 20000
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
    default: 3000,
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
    default: 'waste-disposal-fee-frontend'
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
      default: isProduction
        ? ['req.headers.authorization', 'req.headers.cookie', 'res.headers']
        : [],
      env: 'LOG_REDACT'
    }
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
        doc: 'Session cookie ttl',
        format: Number,
        default: fourHoursMs,
        env: 'SESSION_COOKIE_TTL'
      },
      password: {
        doc: 'Encrypts the session and sign-in cookies, at least 32 characters. Required in production, so a missing secret stops the app starting instead of using a public password',
        format: String,
        default: isProduction
          ? null
          : 'the-password-must-be-at-least-32-characters-long',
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
      default: 'waste-disposal-fee-frontend:',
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
  appBaseUrl: {
    doc: 'Public base URL of this frontend, used to build the sign-in redirect URI. Required in production',
    format: String,
    default: isProduction ? null : 'http://localhost:3000',
    env: 'APP_BASE_URL'
  },
  relativeYearStartingMonth: {
    doc: 'Month (1-12) the relative year starts in',
    format: 'int',
    default: 4,
    env: 'RELATIVE_YEAR_STARTING_MONTH'
  },
  entraId: {
    authority: {
      doc: 'Entra ID authority, i.e. https://login.microsoftonline.com/{tenant-id}',
      format: String,
      default: '',
      env: 'ENTRA_ID_AUTHORITY'
    },
    clientId: {
      doc: 'Entra ID client ID of this frontend',
      format: String,
      default: '',
      env: 'ENTRA_ID_CLIENT_ID'
    },
    clientSecret: {
      doc: 'Entra ID client secret of this frontend. Only used locally: in production, the app uses its federated credential',
      format: String,
      default: '',
      env: 'ENTRA_ID_CLIENT_SECRET',
      sensitive: true
    },
    federatedCredentialsAudience: {
      doc: 'Audience of the federated credential on the app registration, which production asks AWS STS for',
      format: String,
      default: 'waste-disposal-fee-frontend',
      env: 'FEDERATED_CREDENTIALS_AUDIENCE'
    },
    apiScope: {
      doc: 'Calculator API scopes, space separated, e.g. api://{api-client-id}/.default',
      format: String,
      default: '',
      env: 'ENTRA_ID_API_SCOPE'
    },
    requiredRole: {
      doc: "App role a user needs on this frontend's app registration to use the service",
      format: String,
      default: 'SASuperUser',
      env: 'ENTRA_ID_REQUIRED_ROLE'
    }
  },
  accessRequestInstructionsUrl: {
    doc: 'Page explaining how to request access, linked from the access denied page',
    format: String,
    default:
      'https://eaflood.atlassian.net/wiki/pages/viewpage.action?pageId=6494654381',
    env: 'ACCESS_REQUEST_INSTRUCTIONS_URL'
  },
  calculatorApi: {
    baseUrl: {
      doc: 'EPR Calculator API base URL. Required in production',
      format: String,
      default: isProduction ? null : 'https://localhost:7265',
      env: 'CALCULATOR_API_BASE_URL'
    }
  },
  outboundRequestTimeout: {
    doc: 'Milliseconds to wait for the Calculator API or Entra ID to respond, before giving up',
    format: 'nat',
    default: twentySecondsMs,
    env: 'OUTBOUND_REQUEST_TIMEOUT'
  }
})

config.validate({ allowed: 'strict' })
