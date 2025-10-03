/**
 * Page Processor
 * Handles navigation to and processing of individual API specification pages
 */
class PageProcessor {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  /**
   * Process a single API specification
   */
  async processApi(page, apiInfo) {
    try {
      this.logger.debug('Processing API', { api: apiInfo.name });

      // Navigate to API specification page
      await this.navigateToApi(page, apiInfo);

      // Wait for content to load completely
      await this.waitForContentLoad(page);

      // Validate page content
      const isValid = await this.validatePageContent(page);
      if (!isValid) {
        throw new Error('Incomplete API specification content');
      }

      // Generate PDF
      const pdfResult = await this.generatePdf(page, apiInfo);

      return {
        success: true,
        pdfPath: pdfResult.path,
        fileSize: pdfResult.size,
        metadata: await this.extractMetadata(page)
      };

    } catch (error) {
      this.logger.error('Failed to process API', { 
        api: apiInfo.name, 
        error: error.message 
      });
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Navigate to API specification page
   */
  async navigateToApi(page, apiInfo) {
    try {
      this.logger.debug('Navigating to API page', { 
        api: apiInfo.name, 
        url: apiInfo.url 
      });

      if (apiInfo.url.startsWith('http')) {
        // Direct URL navigation
        await page.goto(apiInfo.url, { 
          waitUntil: 'domcontentloaded',
          timeout: this.config.scraping.pageLoadTimeout 
        });
      } else {
        // Click navigation (for SPAs)
        await page.click(`[href="${apiInfo.url}"], [data-api="${apiInfo.name}"]`);
      }

      this.logger.debug('Navigation completed', { api: apiInfo.name });

    } catch (error) {
      this.logger.error('Navigation failed', { 
        api: apiInfo.name, 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Wait for API specification content to load completely
   */
  async waitForContentLoad(page) {
    try {
      this.logger.debug('Waiting for content load...');

      // Wait for network idle
      await page.waitForLoadState('networkidle', { 
        timeout: this.config.scraping.networkIdleTimeout 
      });

      // Wait for main content container
      await page.waitForSelector(this.config.epic.apiSelectors.contentContainer, {
        timeout: this.config.scraping.pageLoadTimeout
      }).catch(() => {
        this.logger.warn('Content container not found, proceeding anyway');
      });

      // Wait for all specification sections
      const sections = this.config.epic.apiSelectors.sections;
      for (const [sectionName, selector] of Object.entries(sections)) {
        try {
          await page.waitForSelector(selector, { timeout: 5000 });
          this.logger.debug(`Section loaded: ${sectionName}`);
        } catch {
          this.logger.warn(`Section not found: ${sectionName}`);
        }
      }

      // Additional stability wait
      await page.waitForTimeout(this.config.scraping.contentStabilityTimeout);

      this.logger.debug('Content load completed');

    } catch (error) {
      this.logger.warn('Content load timeout', { error: error.message });
      // Continue processing even if some content isn't loaded
    }
  }

  /**
   * Validate that all expected content is present
   */
  async validatePageContent(page) {
    try {
      this.logger.debug('Validating page content...');

      const validation = await page.evaluate((selectors) => {
        const results = {
          hasMainContent: false,
          sections: {},
          overallValid: false
        };

        // Check main content
        const mainContent = document.querySelector(selectors.contentContainer);
        results.hasMainContent = mainContent && mainContent.textContent.trim().length > 100;

        // Check individual sections
        for (const [name, selector] of Object.entries(selectors.sections)) {
          const element = document.querySelector(selector);
          results.sections[name] = element && element.textContent.trim().length > 0;
        }

        // Overall validation
        const hasRequiredSections = results.sections.request || results.sections.response;
        results.overallValid = results.hasMainContent && hasRequiredSections;

        return results;
      }, this.config.epic.apiSelectors);

      this.logger.debug('Content validation completed', validation);
      return validation.overallValid;

    } catch (error) {
      this.logger.warn('Content validation failed', { error: error.message });
      return false;
    }
  }

  /**
   * Generate PDF from the loaded page
   */
  async generatePdf(page, apiInfo) {
    try {
      this.logger.debug('Generating PDF', { api: apiInfo.name });

      // Prepare page for PDF generation
      await this.preparePage(page);

      // Generate filename
      const filename = this.generateFilename(apiInfo);
      const outputPath = `${this.config.output.directory}/pdfs/${filename}`;

      // Configure PDF options
      const pdfOptions = {
        ...this.config.pdf,
        path: outputPath,
        headerTemplate: this.config.pdf.headerTemplate.replace('{{apiName}}', apiInfo.name)
      };

      // Generate PDF
      await page.pdf(pdfOptions);

      // Get file size
      const fs = require('fs-extra');
      const stats = await fs.stat(outputPath);

      this.logger.debug('PDF generated successfully', { 
        api: apiInfo.name,
        path: outputPath,
        size: `${(stats.size / 1024 / 1024).toFixed(2)}MB`
      });

      return {
        path: outputPath,
        size: stats.size
      };

    } catch (error) {
      this.logger.error('PDF generation failed', { 
        api: apiInfo.name, 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Prepare page for optimal PDF generation
   */
  async preparePage(page) {
    // Remove unnecessary elements for PDF
    await page.addStyleTag({
      content: `
        .navigation, .sidebar, .header, .footer, 
        .ads, .social-media, .popup, .modal {
          display: none !important;
        }
        body {
          font-size: 12px !important;
          line-height: 1.4 !important;
        }
        pre, code {
          font-size: 10px !important;
          word-wrap: break-word !important;
        }
      `
    });

    // Wait for styles to apply
    await page.waitForTimeout(500);
  }

  /**
   * Generate standardized filename for PDF
   */
  generateFilename(apiInfo) {
    const timestamp = this.config.output.includeTimestamp 
      ? `_${new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5)}`
      : '';
    
    const safeName = apiInfo.name.replace(/[^a-zA-Z0-9]/g, '_');
    return `FHIR_${safeName}_R4${timestamp}.pdf`;
  }

  /**
   * Extract metadata from the API specification page
   */
  async extractMetadata(page) {
    try {
      const metadata = await page.evaluate(() => {
        return {
          title: document.title,
          description: document.querySelector('meta[name="description"]')?.content || '',
          lastModified: document.lastModified,
          url: window.location.href,
          contentLength: document.body.textContent.length
        };
      });

      return metadata;

    } catch (error) {
      this.logger.warn('Failed to extract metadata', { error: error.message });
      return {};
    }
  }
}

module.exports = PageProcessor;