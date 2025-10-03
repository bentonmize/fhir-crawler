#!/usr/bin/env node

/**
 * FHIR Crawler - Main Entry Point
 * 
 * A web scraper that extracts FHIR API specifications from Epic's sandbox
 * and generates PDF documentation for each API.
 */

const { Command } = require('commander');
const path = require('path');
const fs = require('fs-extra');

// Import core modules
const ConfigManager = require('./config/config-manager');
const Logger = require('./utils/logger');
const BrowserManager = require('./core/browser-manager');
const ApiDiscovery = require('./core/api-discovery');
const PageProcessor = require('./core/page-processor');
const FileManager = require('./utils/file-manager');
const ErrorHandler = require('./utils/error-handler');

/**
 * Application class that orchestrates the FHIR crawling process
 */
class FhirCrawler {
  constructor() {
    this.config = null;
    this.logger = null;
    this.browserManager = null;
    this.apiDiscovery = null;
    this.pageProcessor = null;
    this.fileManager = null;
    this.errorHandler = null;
    this.startTime = null;
  }

  /**
   * Initialize the application with configuration and dependencies
   */
  async initialize(options = {}) {
    try {
      this.startTime = Date.now();
      
      // Load and validate configuration
      this.config = await ConfigManager.load(options);
      
      // Initialize logger
      this.logger = new Logger(this.config.logging);
      this.logger.info('FHIR Crawler starting...', { 
        version: process.env.npm_package_version || '1.0.0',
        nodeVersion: process.version 
      });

      // Initialize error handler
      this.errorHandler = new ErrorHandler(this.logger);

      // Initialize file manager
      this.fileManager = new FileManager(this.config.output, this.logger);
      await this.fileManager.initialize();

      // Initialize browser manager
      this.browserManager = new BrowserManager(this.config.browser, this.logger);
      await this.browserManager.initialize();

      // Initialize core processing modules
      this.apiDiscovery = new ApiDiscovery(this.config.epic, this.logger);
      this.pageProcessor = new PageProcessor(this.config, this.logger);

      this.logger.info('FHIR Crawler initialized successfully');

    } catch (error) {
      if (this.logger) {
        this.logger.error('Failed to initialize FHIR Crawler', { error: error.message });
      } else {
        console.error('Failed to initialize FHIR Crawler:', error.message);
      }
      throw error;
    }
  }

  /**
   * Main execution workflow
   */
  async run() {
    let apiCatalog = null;
    let processedApis = [];
    let errors = [];

    try {
      this.logger.info('Starting FHIR API discovery...');

      // Step 1: Discover all available APIs
      const page = await this.browserManager.createPage();
      apiCatalog = await this.apiDiscovery.discoverApis(page);
      await this.browserManager.closePage(page);

      this.logger.info('API discovery completed', { 
        totalApis: apiCatalog.apis.length,
        categories: apiCatalog.metadata.categories 
      });

      // Step 2: Process each API
      const totalApis = apiCatalog.apis.length;
      this.logger.info(`Starting processing of ${totalApis} APIs...`);

      for (let i = 0; i < totalApis; i++) {
        const api = apiCatalog.apis[i];
        const progress = `${i + 1}/${totalApis}`;
        
        try {
          this.logger.info(`Processing API: ${api.name} (${progress})`);
          
          const apiPage = await this.browserManager.createPage();
          const result = await this.pageProcessor.processApi(apiPage, api);
          await this.browserManager.closePage(apiPage);

          if (result.success) {
            processedApis.push({
              ...api,
              ...result,
              processedAt: new Date().toISOString()
            });
            this.logger.info(`Successfully processed API: ${api.name}`, {
              pdfPath: result.pdfPath,
              fileSize: result.fileSize
            });
          } else {
            errors.push({ api: api.name, error: result.error });
            this.logger.warn(`Failed to process API: ${api.name}`, { error: result.error });
          }

        } catch (error) {
          const errorMessage = await this.errorHandler.handleApiError(error, api);
          errors.push({ api: api.name, error: errorMessage });
          this.logger.error(`Error processing API: ${api.name}`, { error: errorMessage });
        }
      }

      // Step 3: Generate summary and index
      await this.generateSummary(apiCatalog, processedApis, errors);

      // Step 4: Report results
      this.reportResults(processedApis, errors);

    } catch (error) {
      this.logger.error('Critical error during execution', { error: error.message });
      throw error;
    }
  }

  /**
   * Generate processing summary and API index
   */
  async generateSummary(apiCatalog, processedApis, errors) {
    try {
      const summary = {
        execution: {
          startTime: this.startTime,
          endTime: Date.now(),
          duration: Date.now() - this.startTime,
          timestamp: new Date().toISOString()
        },
        statistics: {
          totalApis: apiCatalog.apis.length,
          successfulApis: processedApis.length,
          failedApis: errors.length,
          successRate: `${((processedApis.length / apiCatalog.apis.length) * 100).toFixed(1)}%`
        },
        processedApis: processedApis.map(api => ({
          name: api.name,
          category: api.category,
          pdfPath: api.pdfPath,
          fileSize: api.fileSize,
          processedAt: api.processedAt
        })),
        errors: errors,
        metadata: apiCatalog.metadata
      };

      await this.fileManager.saveSummary(summary);

      if (this.config.output.createIndex) {
        await this.fileManager.generateIndex(summary);
      }

      this.logger.info('Summary and index generated successfully');

    } catch (error) {
      this.logger.error('Failed to generate summary', { error: error.message });
    }
  }

  /**
   * Report final results to console and log
   */
  reportResults(processedApis, errors) {
    const totalApis = processedApis.length + errors.length;
    const successRate = ((processedApis.length / totalApis) * 100).toFixed(1);
    const duration = Math.round((Date.now() - this.startTime) / 1000);

    const summary = {
      'Total APIs': totalApis,
      'Successfully Processed': processedApis.length,
      'Failed': errors.length,
      'Success Rate': `${successRate}%`,
      'Duration': `${duration}s`,
      'Output Directory': path.resolve(this.config.output.directory)
    };

    this.logger.info('FHIR Crawler execution completed', summary);

    // Console output for user
    console.log('\\n🎉 FHIR Crawler Execution Summary:');
    console.log('=====================================');
    Object.entries(summary).forEach(([key, value]) => {
      console.log(`${key.padEnd(20)}: ${value}`);
    });

    if (errors.length > 0) {
      console.log('\\n❌ Failed APIs:');
      errors.forEach(error => {
        console.log(`  - ${error.api}: ${error.error}`);
      });
    }

    console.log(`\\n📁 All generated PDFs are available in: ${summary['Output Directory']}`);
  }

  /**
   * Cleanup resources and shutdown gracefully
   */
  async cleanup() {
    try {
      if (this.browserManager) {
        await this.browserManager.cleanup();
      }
      if (this.fileManager) {
        await this.fileManager.cleanup();
      }
      if (this.logger) {
        this.logger.info('FHIR Crawler shutdown completed');
      }
    } catch (error) {
      console.error('Error during cleanup:', error.message);
    }
  }
}

/**
 * CLI Command Setup
 */
async function setupCLI() {
  const program = new Command();

  program
    .name('fhir-crawler')
    .description('Extract FHIR API specifications from Epic sandbox and generate PDF documentation')
    .version('1.0.0');

  program
    .command('crawl')
    .description('Start the FHIR API crawling process')
    .option('-c, --config <path>', 'Configuration file path')
    .option('-o, --output <directory>', 'Output directory for generated PDFs')
    .option('--headless <boolean>', 'Run browser in headless mode', 'true')
    .option('--concurrent <number>', 'Maximum concurrent browser pages', '3')
    .option('--timeout <number>', 'Page load timeout in milliseconds', '30000')
    .option('--log-level <level>', 'Logging level (error, warn, info, debug)', 'info')
    .option('--dry-run', 'Discover APIs without generating PDFs')
    .action(async (options) => {
      const crawler = new FhirCrawler();
      
      // Handle graceful shutdown
      process.on('SIGINT', async () => {
        console.log('\\n🛑 Received interrupt signal, shutting down gracefully...');
        await crawler.cleanup();
        process.exit(0);
      });

      process.on('SIGTERM', async () => {
        console.log('\\n🛑 Received termination signal, shutting down gracefully...');
        await crawler.cleanup();
        process.exit(0);
      });

      try {
        await crawler.initialize(options);
        await crawler.run();
        await crawler.cleanup();
        process.exit(0);
      } catch (error) {
        console.error('❌ FHIR Crawler failed:', error.message);
        await crawler.cleanup();
        process.exit(1);
      }
    });

  program
    .command('validate')
    .description('Validate configuration without running the crawler')
    .option('-c, --config <path>', 'Configuration file path')
    .action(async (options) => {
      try {
        const config = await ConfigManager.load(options);
        console.log('✅ Configuration is valid');
        console.log(JSON.stringify(config, null, 2));
      } catch (error) {
        console.error('❌ Configuration validation failed:', error.message);
        process.exit(1);
      }
    });

  program.parse();
}

// Main execution
if (require.main === module) {
  setupCLI().catch(error => {
    console.error('Failed to start FHIR Crawler:', error.message);
    process.exit(1);
  });
}

module.exports = FhirCrawler;