const { chromium } = require('playwright');

/**
 * Browser Manager
 * Handles browser lifecycle, page creation, and resource management
 */
class BrowserManager {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.browser = null;
    this.pages = new Set();
    this.currentPage = null;
    this.isInitialized = false;
  }

  /**
   * Initialize browser instance
   */
  async initialize() {
    try {
      this.logger.info('Initializing browser...', { 
        headless: this.config.headless,
        viewport: this.config.viewport 
      });

      this.browser = await chromium.launch({
        headless: this.config.headless,
        timeout: this.config.timeout,
        slowMo: this.config.slowMo,
        devtools: this.config.devtools
      });

      this.isInitialized = true;
      this.logger.info('Browser initialized successfully');

    } catch (error) {
      this.logger.error('Failed to initialize browser', { error: error.message });
      throw error;
    }
  }

  /**
   * Create a new page instance
   */
  async createPage() {
    if (!this.isInitialized) {
      throw new Error('Browser not initialized');
    }

    try {
      const page = await this.browser.newPage();
      
      // Set viewport
      await page.setViewportSize(this.config.viewport);
      
      // Track page for cleanup
      this.pages.add(page);
      
      this.logger.debug('New page created', { totalPages: this.pages.size });
      return page;

    } catch (error) {
      this.logger.error('Failed to create page', { error: error.message });
      throw error;
    }
  }

  /**
   * Close a specific page
   */
  async closePage(page) {
    try {
      if (page && !page.isClosed()) {
        await page.close();
        this.pages.delete(page);
        this.logger.debug('Page closed', { totalPages: this.pages.size });
      }
    } catch (error) {
      this.logger.warn('Error closing page', { error: error.message });
    }
  }

  /**
   * Navigate to a URL (creates page if needed)
   */
  async navigateToPage(url) {
    try {
      let page = this.currentPage;
      
      if (!page || page.isClosed()) {
        page = await this.createPage();
        this.currentPage = page;
      }

      this.logger.debug('Navigating to URL', { url });
      await page.goto(url, { 
        waitUntil: 'domcontentloaded',
        timeout: this.config.timeout || 60000
      });

      return page;
    } catch (error) {
      this.logger.error('Navigation failed', { url, error: error.message });
      throw error;
    }
  }

  /**
   * Get current page instance
   */
  getCurrentPage() {
    if (!this.currentPage || this.currentPage.isClosed()) {
      throw new Error('No active page available');
    }
    return this.currentPage;
  }

  /**
   * Check if browser is healthy
   */
  isHealthy() {
    return this.isInitialized && this.browser && this.browser.isConnected();
  }

  /**
   * Cleanup all resources
   */
  async cleanup() {
    try {
      this.logger.info('Cleaning up browser resources...');

      // Close all pages
      const closePromises = Array.from(this.pages).map(page => this.closePage(page));
      await Promise.all(closePromises);

      // Close browser
      if (this.browser) {
        await this.browser.close();
        this.browser = null;
      }

      this.isInitialized = false;
      this.logger.info('Browser cleanup completed');

    } catch (error) {
      this.logger.error('Error during browser cleanup', { error: error.message });
    }
  }
}

module.exports = BrowserManager;