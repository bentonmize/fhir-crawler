const Joi = require('joi');

/**
 * Configuration validation schema using Joi
 */
const configSchema = Joi.object({
  browser: Joi.object({
    headless: Joi.boolean().default(true),
    timeout: Joi.number().min(5000).max(120000).default(30000),
    viewport: Joi.object({
      width: Joi.number().min(800).max(4000).default(1920),
      height: Joi.number().min(600).max(3000).default(1080)
    }).default(),
    slowMo: Joi.number().min(0).max(5000).default(0),
    devtools: Joi.boolean().default(false)
  }).default(),

  scraping: Joi.object({
    maxConcurrent: Joi.number().min(1).max(10).default(3),
    retryAttempts: Joi.number().min(0).max(10).default(3),
    retryDelay: Joi.number().min(500).max(30000).default(2000),
    pageLoadTimeout: Joi.number().min(5000).max(120000).default(30000),
    networkIdleTimeout: Joi.number().min(1000).max(30000).default(5000),
    contentStabilityTimeout: Joi.number().min(500).max(10000).default(2000)
  }).default(),

  output: Joi.object({
    directory: Joi.string().default('./output'),
    pdfFormat: Joi.string().valid('A4', 'A3', 'Letter', 'Legal').default('A4'),
    includeTimestamp: Joi.boolean().default(true),
    createIndex: Joi.boolean().default(true),
    preserveMetadata: Joi.boolean().default(true)
  }).default(),

  epic: Joi.object({
    baseUrl: Joi.string().uri().required(),
    apiSelectors: Joi.object({
      apiList: Joi.string().default('.api-list-container'),
      apiLink: Joi.string().default('a[data-api-name]'),
      loadingIndicator: Joi.string().default('.loading-spinner'),
      contentContainer: Joi.string().default('.api-spec-content'),
      sections: Joi.object({
        request: Joi.string().default("[data-section='request']"),
        response: Joi.string().default("[data-section='response']"),
        errors: Joi.string().default("[data-section='errors']"),
        examples: Joi.string().default("[data-section='examples']")
      }).default()
    }).default(),
    waitStrategies: Joi.object({
      networkIdle: Joi.boolean().default(true),
      domContentLoaded: Joi.boolean().default(true),
      customConditions: Joi.boolean().default(true)
    }).default()
  }).required(),

  pdf: Joi.object({
    format: Joi.string().valid('A4', 'A3', 'Letter', 'Legal').default('A4'),
    margin: Joi.object({
      top: Joi.string().default('1in'),
      right: Joi.string().default('1in'),
      bottom: Joi.string().default('1in'),
      left: Joi.string().default('1in')
    }).default(),
    printBackground: Joi.boolean().default(true),
    displayHeaderFooter: Joi.boolean().default(true),
    headerTemplate: Joi.string().allow(''),
    footerTemplate: Joi.string().allow(''),
    scale: Joi.number().min(0.1).max(2.0).default(1.0),
    preferCSSPageSize: Joi.boolean().default(false)
  }).default(),

  logging: Joi.object({
    level: Joi.string().valid('error', 'warn', 'info', 'debug').default('info'),
    file: Joi.object({
      enabled: Joi.boolean().default(true),
      filename: Joi.string().default('logs/fhir-crawler.log'),
      maxsize: Joi.string().default('10MB'),
      maxFiles: Joi.number().min(1).max(20).default(5)
    }).default(),
    console: Joi.object({
      enabled: Joi.boolean().default(true),
      colorize: Joi.boolean().default(true)
    }).default()
  }).default(),

  performance: Joi.object({
    memoryLimit: Joi.string().default('2GB'),
    timeoutWarning: Joi.number().min(5000).max(60000).default(20000),
    progressReporting: Joi.boolean().default(true)
  }).default()
});

module.exports = { configSchema };