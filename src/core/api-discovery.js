/**
 * API Discovery Engine
 * Discovers and catalogs all available FHIR APIs from Epic sandbox
 */
class ApiDiscovery {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
  }

  /**
   * Main discovery workflow
   */
  async discoverApis(page) {
    try {
      this.logger.info('Starting API discovery...', { baseUrl: this.config.baseUrl });

      // Navigate to Epic FHIR Sandbox
      await this.loadSandboxPage(page);

      // Wait for complete page loading
      await this.waitForPageLoad(page);

      // Extract API list
      const apis = await this.extractApiList(page);

      // Validate API access
      const validatedApis = await this.validateApiAccess(page, apis);

      // Build catalog
      const catalog = this.buildCatalog(validatedApis);

      this.logger.info('API discovery completed', { 
        totalApis: catalog.apis.length,
        categories: catalog.metadata.categories 
      });

      return catalog;

    } catch (error) {
      this.logger.error('API discovery failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Navigate to Epic FHIR Sandbox
   */
  async loadSandboxPage(page) {
    try {
      this.logger.debug('Loading Epic FHIR Specifications page...');
      
      // Go directly to the specifications page (discovered in testing)
      await page.goto('https://fhir.epic.com/Specifications', { 
        waitUntil: 'domcontentloaded',
        timeout: 60000 
      });

      this.logger.debug('Specifications page loaded');

    } catch (error) {
      this.logger.error('Failed to load specifications page', { error: error.message });
      throw error;
    }
  }

  /**
   * Wait for complete page loading including JavaScript
   */
  async waitForPageLoad(page) {
    try {
      this.logger.debug('Waiting for complete page load...');

      // Wait for network idle
      await page.waitForLoadState('networkidle', { timeout: 60000 });

      // Wait for loading indicators to disappear
      await page.waitForFunction(() => {
        const loadingElements = document.querySelectorAll('.loading, .spinner, [data-loading="true"]');
        return loadingElements.length === 0;
      }, { timeout: 30000 }).catch(() => {
        this.logger.warn('Loading indicators timeout - proceeding anyway');
      });

      // Additional stability wait for dynamic content
      await page.waitForTimeout(5000);

      this.logger.debug('Page load completed');

    } catch (error) {
      this.logger.error('Page load timeout', { error: error.message });
      throw error;
    }
  }

  /**
   * Extract API list from the loaded page
   */
  async discoverR4APIs(searchTerm = null) {
    try {
      this.logger.info('Starting R4 API discovery...');
      
      await this.browserManager.navigateToPage('https://fhir.epic.com/Specifications');
      const page = this.browserManager.getCurrentPage();
      
      // Wait for the page to load completely
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(5000); // Additional wait for any dynamic content
      
      // Use search functionality - default to more specific search if no term provided
      const effectiveSearchTerm = searchTerm || 'Condition.Search';
      this.logger.info(`Searching for APIs with term: ${effectiveSearchTerm}`);
      await this.performSearch(page, effectiveSearchTerm);
      
      // Extract all API links that contain "R4"
      const apis = await page.evaluate(() => {
        /* global document */
        const links = Array.from(document.querySelectorAll('a, .api-item, .specification-item')).filter(element => {
          const text = element.textContent.trim();
          return text.includes('(R4)') && text.trim().length > 0;
        });
        
        return links.map(link => ({
          name: link.textContent.trim(),
          url: link.href || null,
          category: link.textContent.trim().match(/\(([^)]+)\)\s*\(R4\)/)?.[1] || 'Unknown',
          element: `${link.tagName}${link.className ? `.${link.className}` : ''}`
        }));
      });
      
      this.logger.info(`Discovered ${apis.length} R4 APIs`);
      return apis;
      
    } catch (error) {
      this.logger.error('Failed to discover R4 APIs', { error: error.message });
      throw error;
    }
  }

  async discoverSpecificAPIs(apiType = 'Condition.Search') {
    try {
      this.logger.info(`Starting specific API discovery for: ${apiType}`);
      
      await this.browserManager.navigateToPage('https://fhir.epic.com/Specifications');
      const page = this.browserManager.getCurrentPage();
      
      // Wait for the page to load completely
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(5000);
      
      // Use targeted search for efficiency
      this.logger.info(`Performing targeted search for: ${apiType}`);
      await this.performSearch(page, apiType);
      
      // Extract APIs matching the search
      const apis = await page.evaluate((searchType) => {
        /* global document */
        const st = (searchType || '').toLowerCase();
        const links = Array.from(document.querySelectorAll('a, .api-item, .specification-item')).filter(element => {
          const text = (element.textContent || '').trim();
          const lower = text.toLowerCase();
          return lower.includes(st) && lower.includes('(r4)') && text.length > 0;
        });

        return links.map(link => {
          const text = (link.textContent || '').trim();
          const lower = text.toLowerCase();
          return {
            name: text,
            url: link.href || null,
            category: (text.match(/\(([^)]+)\)\s*\(R4\)/)?.[1]) || 'Unknown',
            element: `${link.tagName}${link.className ? `.${link.className}` : ''}`,
            isTarget: lower.includes(st)
          };
        });
      }, apiType);
      
      this.logger.info(`Discovered ${apis.length} ${apiType} R4 APIs`);
      
      // Log the found APIs for visibility
      apis.forEach((api, index) => {
        this.logger.info(`${index + 1}. ${api.name} (Category: ${api.category})`);
      });
      
      return apis;
      
    } catch (error) {
      this.logger.error(`Failed to discover ${apiType} APIs`, { error: error.message });
      throw error;
    }
  }

  async performSearch(page, searchTerm) {
    try {
      // Look for search field
      const searchField = await page.locator('input[type="text"], input[type="search"], input[placeholder*="search" i], input[placeholder*="filter" i]').first();
      
      if (await searchField.count() > 0) {
        this.logger.info('Found search field, performing search...');
        await searchField.click();
        await searchField.clear();
        await searchField.fill(searchTerm);
        
        // Try pressing Enter or look for search button
        try {
          await page.keyboard.press('Enter');
        } catch (e) {
          // If Enter doesn't work, look for search button
          const searchButton = page.locator('button[type="submit"], .search-button, [aria-label*="search" i]').first();
          if (await searchButton.count() > 0) {
            await searchButton.click();
          }
        }
        
        // Wait for search results
        await page.waitForTimeout(3000);
        this.logger.info('Search completed');
      } else {
        this.logger.warn('No search field found');
      }
    } catch (error) {
      this.logger.error('Search failed', { error: error.message });
    }
  }

  async findSpecificAPI(apiName, exactMatch = true) {
    try {
      this.logger.info(`Looking for specific API: ${apiName}`);
      
      const page = this.browserManager.getCurrentPage();
      
      // First try exact text match
      let targetElement = page.locator(`text="${apiName}"`);
      let count = await targetElement.count();

      // If exact match not found, or exactMatch is false, try case-insensitive regex
      if (count === 0) {
        const escapedName = apiName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        // Use case-insensitive regex to match various capitalization
        targetElement = page.locator(`text=/${escapedName}/i`);
        count = await targetElement.count();
      }
      
      if (count > 0) {
        this.logger.info(`Found ${count} matches for API: ${apiName}`);
        return targetElement.first();
      } else {
        this.logger.warn(`API not found: ${apiName}`);
        return null;
      }
      
    } catch (error) {
      this.logger.error('Failed to find specific API', { error: error.message });
      throw error;
    }
  }

  async clickAPI(apiElement) {
    try {
      if (!apiElement) {
        throw new Error('No API element provided');
      }
      
      this.logger.info('Clicking on API element...');
      await apiElement.click();
      
      const page = this.browserManager.getCurrentPage();
      await page.waitForLoadState('networkidle', { timeout: 15000 });
      await page.waitForTimeout(3000);
      
      this.logger.info('API page loaded');
      return page.url();
      
    } catch (error) {
      this.logger.error('Failed to click API', { error: error.message });
      throw error;
    }
  }

  /**
   * Validate that APIs are accessible
   */
  async validateApiAccess(page, apis) {
    try {
      this.logger.debug('Validating API access...');

      const validatedApis = [];

      for (const api of apis) {
        try {
          // TODO: Implement API validation logic
          // For now, mark all as valid
          validatedApis.push({
            ...api,
            accessible: true,
            category: this.categorizeApi(api.name),
            priority: this.prioritizeApi(api.name)
          });

        } catch (error) {
          this.logger.warn('API validation failed', { 
            api: api.name, 
            error: error.message 
          });
        }
      }

      this.logger.debug('API validation completed', { 
        total: apis.length,
        validated: validatedApis.length 
      });

      return validatedApis;

    } catch (error) {
      this.logger.error('API validation failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Categorize API based on name
   */
  categorizeApi(name) {
    const categories = {
      'Clinical': ['Patient', 'Observation', 'Condition', 'Procedure', 'Medication'],
      'Administrative': ['Organization', 'Practitioner', 'Location', 'Schedule'],
      'Financial': ['Coverage', 'Claim', 'ExplanationOfBenefit']
    };

    for (const [category, keywords] of Object.entries(categories)) {
      if (keywords.some(keyword => name.includes(keyword))) {
        return category;
      }
    }

    return 'Other';
  }

  /**
   * Prioritize API based on importance
   */
  prioritizeApi(name) {
    const highPriority = ['Patient', 'Observation', 'Condition'];
    const mediumPriority = ['Procedure', 'Medication', 'Practitioner'];

    if (highPriority.some(keyword => name.includes(keyword))) return 1;
    if (mediumPriority.some(keyword => name.includes(keyword))) return 2;
    return 3;
  }

  /**
   * Build structured API catalog
   */
  buildCatalog(apis) {
    const categories = [...new Set(apis.map(api => api.category))];
    
    return {
      apis: apis.sort((a, b) => a.priority - b.priority),
      metadata: {
        discoveredAt: new Date().toISOString(),
        totalCount: apis.length,
        categories,
        source: 'https://fhir.epic.com/Specifications'
      }
    };
  }
}

module.exports = ApiDiscovery;