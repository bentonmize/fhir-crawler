const fs = require('fs-extra');
const path = require('path');
const { configSchema } = require('./schema');

/**
 * Configuration Manager
 * Handles loading, validation, and merging of configuration from multiple sources
 */
class ConfigManager {
  /**
   * Load configuration from multiple sources with priority:
   * 1. Command line arguments
   * 2. Environment variables
   * 3. Configuration file
   * 4. Default values
   */
  static async load(options = {}) {
    try {
      // Start with default configuration
      const defaultConfigPath = path.join(__dirname, 'default.json');
      let config = await fs.readJson(defaultConfigPath);

      // Override with custom config file if provided
      if (options.config) {
        const customConfigPath = path.resolve(options.config);
        if (await fs.pathExists(customConfigPath)) {
          const customConfig = await fs.readJson(customConfigPath);
          config = this.mergeConfigs(config, customConfig);
        } else {
          throw new Error(`Configuration file not found: ${customConfigPath}`);
        }
      }

      // Override with environment variables
      config = this.applyEnvironmentVariables(config);

      // Override with command line options
      config = this.applyCommandLineOptions(config, options);

      // Validate final configuration
      const { error, value } = configSchema.validate(config, { 
        abortEarly: false,
        allowUnknown: false 
      });

      if (error) {
        throw new Error(`Configuration validation failed: ${error.details.map(d => d.message).join(', ')}`);
      }

      return value;

    } catch (error) {
      throw new Error(`Failed to load configuration: ${error.message}`);
    }
  }

  /**
   * Deep merge two configuration objects
   */
  static mergeConfigs(target, source) {
    const result = { ...target };
    
    for (const key in source) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        result[key] = this.mergeConfigs(target[key] || {}, source[key]);
      } else {
        result[key] = source[key];
      }
    }
    
    return result;
  }

  /**
   * Apply environment variable overrides
   */
  static applyEnvironmentVariables(config) {
    const envMappings = {
      'FHIR_CRAWLER_HEADLESS': 'browser.headless',
      'FHIR_CRAWLER_TIMEOUT': 'browser.timeout',
      'FHIR_CRAWLER_OUTPUT_DIR': 'output.directory',
      'FHIR_CRAWLER_MAX_CONCURRENT': 'scraping.maxConcurrent',
      'FHIR_CRAWLER_LOG_LEVEL': 'logging.level',
      'FHIR_CRAWLER_BASE_URL': 'epic.baseUrl'
    };

    const result = { ...config };

    Object.entries(envMappings).forEach(([envVar, configPath]) => {
      const value = process.env[envVar];
      if (value !== undefined) {
        this.setNestedProperty(result, configPath, this.parseValue(value));
      }
    });

    return result;
  }

  /**
   * Apply command line option overrides
   */
  static applyCommandLineOptions(config, options) {
    const result = { ...config };
    
    const optionMappings = {
      'output': 'output.directory',
      'headless': 'browser.headless',
      'concurrent': 'scraping.maxConcurrent',
      'timeout': 'browser.timeout',
      'logLevel': 'logging.level'
    };

    Object.entries(optionMappings).forEach(([option, configPath]) => {
      if (options[option] !== undefined) {
        this.setNestedProperty(result, configPath, this.parseValue(options[option]));
      }
    });

    return result;
  }

  /**
   * Set nested property using dot notation
   */
  static setNestedProperty(obj, path, value) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    const target = keys.reduce((current, key) => {
      if (!current[key]) current[key] = {};
      return current[key];
    }, obj);
    
    target[lastKey] = value;
  }

  /**
   * Parse string values to appropriate types
   */
  static parseValue(value) {
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (!isNaN(value) && !isNaN(parseFloat(value))) {
      return parseFloat(value);
    }
    return value;
  }

  /**
   * Validate configuration against schema
   */
  static async validate(config) {
    const { error, value } = configSchema.validate(config, { 
      abortEarly: false,
      allowUnknown: false 
    });

    if (error) {
      throw new Error(`Configuration validation failed: ${error.details.map(d => d.message).join(', ')}`);
    }

    return value;
  }
}

module.exports = ConfigManager;