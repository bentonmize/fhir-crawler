#!/usr/bin/env node

/**
 * FHIR Crawler CLI Tool
 * 
 * Usage:
 *   fhir-crawler discover [options]           - Discover APIs
 *   fhir-crawler scrape <api-name> [options] - Scrape specific API
 *   fhir-crawler batch [options]             - Batch process APIs
 * 
 * Examples:
 *   fhir-crawler discover --filter "Condition.Search"
 *   fhir-crawler scrape "Condition.Search (Problems) (R4)"
 *   fhir-crawler batch --category "Condition.Search" --output ./pdfs
 */

const { program } = require('commander');
const path = require('path');
const fs = require('fs').promises;

// Import our modules
const BrowserManager = require('./src/core/browser-manager');
const ApiDiscovery = require('./src/core/api-discovery');
const Logger = require('./src/utils/logger');

class FHIRCrawlerCLI {
  constructor() {
    this.logger = null;
    this.browserManager = null;
    this.apiDiscovery = null;
  }

  async initialize(options = {}) {
    // Setup logger
    this.logger = new Logger({ 
      level: options.verbose ? 'debug' : 'info',
      console: true 
    });

    // Setup browser manager
    const browserConfig = {
      headless: !options.gui,
      timeout: parseInt(options.timeout) || 60000,
      slowMo: parseInt(options.slowMo) || 100,
      devtools: false,
      viewport: { width: 1920, height: 1080 }
    };

    this.browserManager = new BrowserManager(browserConfig, this.logger);
    
    // Setup API discovery
    this.apiDiscovery = new ApiDiscovery({}, this.logger);
    this.apiDiscovery.browserManager = this.browserManager;

    // Initialize browser
    await this.browserManager.initialize();
    
    this.logger.info('FHIR Crawler initialized successfully');
  }

  async cleanup() {
    if (this.browserManager) {
      await this.browserManager.cleanup();
    }
  }

  /**
   * Discover APIs command
   */
  async discoverAPIs(options) {
    try {
      this.logger.info('Starting API discovery...', { filter: options.filter });

      const searchTerm = options.filter || 'Condition.Search';
      const apis = await this.apiDiscovery.discoverSpecificAPIs(searchTerm);

      console.log(`\\n📊 Discovery Results:`);
      console.log(`═══════════════════════════════════════`);
      console.log(`Search term: "${searchTerm}"`);
      console.log(`APIs found: ${apis.length}`);
      console.log('');

      apis.forEach((api, index) => {
        const isTarget = api.name.includes('(Problems)') && !api.name.includes('Care Plan');
        console.log(`${index + 1}. ${api.name}`);
        console.log(`   Category: ${api.category}`);
        console.log(`   ${isTarget ? '🎯 TARGET API' : '📋 Available'}`);
        console.log('');
      });

      // Save results if requested
      if (options.output) {
        const outputPath = path.resolve(options.output);
        await fs.writeFile(outputPath, JSON.stringify(apis, null, 2));
        console.log(`✅ Results saved to: ${outputPath}`);
      }

      return apis;

    } catch (error) {
      this.logger.error('Discovery failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Scrape specific API command
   */
  async scrapeAPI(apiName, options) {
    try {
      this.logger.info('Starting API scrape...', { apiName });

      // First discover to find the API
      const searchParts = apiName.includes('.') ? apiName.split('.') : ['Condition', 'Search'];
      const searchTerm = apiName.includes('.') ? `${searchParts[0]}.${searchParts[1]}` : 'Condition.Search';
      const apis = await this.apiDiscovery.discoverSpecificAPIs(searchTerm);

      // Find the exact API
      // Case-insensitive match: prefer exact-case match but fallback to case-insensitive
      let targetAPI = apis.find(api => api.name === apiName);
      if (!targetAPI) {
        const lower = apiName.toLowerCase();
        targetAPI = apis.find(api => (api.name || '').toLowerCase() === lower);
      }
      
      if (!targetAPI) {
        console.log(`❌ API not found: "${apiName}"`);
        console.log('\\nAvailable APIs:');
        apis.forEach((api, i) => {
          console.log(`${i + 1}. "${api.name}"`);
        });
        return;
      }

      console.log(`\\n🎯 Found target API: "${targetAPI.name}"`);
      console.log(`Category: ${targetAPI.category}`);

      // Find and click the API
      // Try to find element by the exact name, then try case-insensitive locator
      let apiElement = await this.apiDiscovery.findSpecificAPI(apiName, true);
      if (!apiElement) {
        apiElement = await this.apiDiscovery.findSpecificAPI(apiName, false);
      }
      
      if (!apiElement) {
        throw new Error(`Could not locate API element for: ${apiName}`);
      }

      console.log('✅ API element located');

      // Navigate to the API page
      const apiUrl = await this.apiDiscovery.clickAPI(apiElement);
      console.log(`✅ Navigated to: ${apiUrl}`);

      // Wait for page to fully load
      const page = this.browserManager.getCurrentPage();
      await page.waitForLoadState('networkidle', { timeout: 15000 });
      await page.waitForTimeout(3000);

      // Get page content info
      const pageInfo = await page.evaluate(() => {
        /* global document, window */
        return {
          title: document.title,
          url: window.location.href,
          contentLength: document.body.innerText.length,
          codeBlocks: document.querySelectorAll('pre, code').length,
          tables: document.querySelectorAll('table').length,
          headings: Array.from(document.querySelectorAll('h1, h2, h3, h4')).slice(0, 5).map(h => h.textContent.trim())
        };
      });

      console.log('\\n📋 Page Content Analysis:');
      console.log(`Content Length: ${pageInfo.contentLength} characters`);
      console.log(`Code Blocks: ${pageInfo.codeBlocks}`);
      console.log(`Tables: ${pageInfo.tables}`);
      console.log('Main Headings:');
      pageInfo.headings.forEach((h, i) => {
        if (h) console.log(`  ${i + 1}. ${h}`);
      });

      // Generate PDF if requested
      if (options.pdf) {
        const pdfDir = options.output ? path.join(options.output, 'pdfs') : './output/pdfs';
        await this.generatePDF(page, apiName, pdfDir);
      }

      // Take screenshot if requested
      if (options.screenshot) {
        const screenshotDir = options.output ? path.join(options.output, 'screenshots') : './output/screenshots';
        await fs.mkdir(screenshotDir, { recursive: true });
        const screenshotPath = path.join(screenshotDir, `${this.sanitizeFileName(apiName)}.png`);
        await page.screenshot({ path: screenshotPath, fullPage: true });
        console.log(`📸 Screenshot saved: ${screenshotPath}`);
      }

      return pageInfo;

    } catch (error) {
      this.logger.error('Scrape failed', { error: error.message, apiName });
      throw error;
    }
  }

  /**
   * Generate PDF from current page
   */
  async generatePDF(page, apiName, outputDir = './output/pdfs') {
    try {
      console.log('\\n📄 Generating PDF...');

      // Ensure output directory exists
      await fs.mkdir(outputDir, { recursive: true });

      // Style the page for better PDF output
      await page.addStyleTag({
        content: `
          .navbar, .navigation, .sidebar, .header, .footer, .menu, .breadcrumb { display: none !important; }
          body { font-size: 11px !important; line-height: 1.3 !important; margin: 0 !important; }
          pre, code { font-size: 9px !important; white-space: pre-wrap !important; word-break: break-all !important; }
          table { font-size: 10px !important; }
          h1, h2, h3, h4 { margin-top: 10px !important; margin-bottom: 5px !important; }
          .api-content { padding: 20px !important; }
        `
      });

      await page.waitForTimeout(1000);

      const fileName = `${this.sanitizeFileName(apiName)}.pdf`;
      const filePath = path.join(outputDir, fileName);

      await page.pdf({
        path: filePath,
        format: 'A4',
        margin: { top: '0.75in', right: '0.75in', bottom: '0.75in', left: '0.75in' },
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: `<div style="font-size:8px;margin-left:1cm;font-weight:bold;">FHIR API: ${apiName}</div>`,
        footerTemplate: '<div style="font-size:8px;margin-left:1cm;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
        preferCSSPageSize: false
      });

      console.log(`✅ PDF generated: ${filePath}`);
      return filePath;

    } catch (error) {
      this.logger.error('PDF generation failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Batch process APIs command
   */
  async batchProcess(options) {
    try {
      console.log('🚀 Starting batch processing...');

      const searchTerm = options.category || 'Condition.Search';
      const discoveredApis = await this.apiDiscovery.discoverSpecificAPIs(searchTerm);

      // Build API list from user input if provided
      let apisToProcess = discoveredApis;
      if (options.apisFile || options.apis) {
        let requested = [];
        if (options.apisFile) {
          const filePath = path.resolve(options.apisFile);
          try {
            const raw = await fs.readFile(filePath, 'utf8');
            requested = raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
          } catch (err) {
            throw new Error(`Could not read apis-file: ${filePath} - ${err.message}`);
          }
        }

        if (options.apis) {
          const fromArg = options.apis.split(',').map(s => s.trim()).filter(Boolean);
          requested = requested.concat(fromArg);
        }

        // Match requested API names against discovered APIs
        const notFound = [];
        apisToProcess = requested.map(name => {
          const lower = name.toLowerCase();
          const match = discoveredApis.find(a => (a.name || '').toLowerCase() === lower);
          if (!match) notFound.push(name);
          return match || { name };
        });

        if (notFound.length) {
          this.logger.info('Some requested APIs were not found in discovery', { notFound });
          console.log('\n⚠️ The following requested APIs were not found in discovery:');
          notFound.forEach(n => console.log(`  - ${n}`));
          console.log('\nThe crawler will still attempt to process the provided names.');
        }
      }

  console.log(`\n📊 Batch Processing Plan:`);
  console.log(`APIs to process: ${apisToProcess.length}`);
      console.log(`Output directory: ${options.output || './output'}`);
      console.log(`Generate PDFs: ${options.pdf ? 'Yes' : 'No'}`);
      console.log('');

      // Create output directory structure
      const outputDir = options.output || './output';
      await fs.mkdir(outputDir, { recursive: true });
      await fs.mkdir(path.join(outputDir, 'pdfs'), { recursive: true });
      await fs.mkdir(path.join(outputDir, 'screenshots'), { recursive: true });

      const results = [];
      let processed = 0;

      for (const api of apisToProcess) {
        try {
          console.log(`\n[${processed + 1}/${apisToProcess.length}] Processing: "${api.name}"`);
          
          const result = await this.scrapeAPI(api.name, {
            pdf: options.pdf,
            screenshot: options.screenshot,
            output: outputDir
          });

          results.push({
            api: api.name,
            status: 'success',
            ...result
          });

          processed++;
          console.log(`✅ Completed: "${api.name}"`);

        } catch (error) {
          console.log(`❌ Failed: "${api.name}" - ${error.message}`);
          results.push({
            api: api.name,
            status: 'error',
            error: error.message
          });
        }

        // Brief pause between requests
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      // Save batch results
      const resultsPath = path.join(outputDir, 'batch-results.json');
      await fs.writeFile(resultsPath, JSON.stringify(results, null, 2));

  console.log(`\n🎉 Batch processing complete!`);
  console.log(`Processed: ${processed}/${apisToProcess.length} APIs`);
      console.log(`Results saved: ${resultsPath}`);

      return results;

    } catch (error) {
      this.logger.error('Batch processing failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Sanitize filename for cross-platform compatibility
   */
  sanitizeFileName(name) {
    return name
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/\\s+/g, '_')
      .replace(/[()]/g, '')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }
}

// CLI Setup
program
  .name('fhir-crawler')
  .description('FHIR API specification crawler and PDF generator')
  .version('1.0.0');

// Global options
program
  .option('--gui', 'Run with visible browser (non-headless)')
  .option('--verbose', 'Enable verbose logging')
  .option('--timeout <ms>', 'Request timeout in milliseconds', '60000')
  .option('--slow-mo <ms>', 'Slow down operations by ms', '100');

// Discover command
program
  .command('discover')
  .description('Discover available FHIR APIs')
  .option('-f, --filter <term>', 'Filter APIs by search term', 'Condition.Search')
  .option('-o, --output <file>', 'Save results to JSON file')
  .action(async (options) => {
    const cli = new FHIRCrawlerCLI();
    try {
      await cli.initialize(program.opts());
      await cli.discoverAPIs(options);
    } catch (error) {
      console.error('❌ Discovery failed:', error.message);
      process.exit(1);
    } finally {
      await cli.cleanup();
    }
  });

// Scrape command
program
  .command('scrape <api-name>')
  .description('Scrape a specific FHIR API')
  .option('--pdf', 'Generate PDF output (saved to output/pdfs/)')
  .option('--screenshot', 'Take screenshot (saved to output/screenshots/)')
  .option('-o, --output <dir>', 'Base output directory', './output')
  .action(async (apiName, options) => {
    const cli = new FHIRCrawlerCLI();
    try {
      await cli.initialize(program.opts());
      await cli.scrapeAPI(apiName, options);
    } catch (error) {
      console.error('❌ Scrape failed:', error.message);
      process.exit(1);
    } finally {
      await cli.cleanup();
    }
  });

// Batch command
program
  .command('batch')
  .description('Batch process multiple APIs')
  .option('-c, --category <term>', 'API category to process', 'Condition.Search')
  .option('-l, --apis-file <file>', 'Path to newline-separated file containing API names to process')
  .option('--apis <list>', 'Comma-separated list of API names to process')
  .option('--pdf', 'Generate PDF for each API (saved to output/pdfs/)')
  .option('--screenshot', 'Take screenshot for each API (saved to output/screenshots/)')
  .option('-o, --output <dir>', 'Base output directory', './output')
  .action(async (options) => {
    const cli = new FHIRCrawlerCLI();
    try {
      await cli.initialize(program.opts());
      await cli.batchProcess(options);
    } catch (error) {
      console.error('❌ Batch processing failed:', error.message);
      process.exit(1);
    } finally {
      await cli.cleanup();
    }
  });

// Handle unknown commands
program.on('command:*', () => {
  console.error('Invalid command: %s\\nSee --help for a list of available commands.', program.args.join(' '));
  process.exit(1);
});

// Parse arguments
program.parse();

module.exports = FHIRCrawlerCLI;