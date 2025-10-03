/**
 * Error Handler
 * Provides robust error handling and retry mechanisms
 */
class ErrorHandler {
  constructor(logger) {
    this.logger = logger;
    this.retryDelays = [2000, 5000, 10000]; // 2s, 5s, 10s
  }

  /**
   * Execute operation with retry logic
   */
  async withRetry(operation, maxRetries = 3, context = {}) {
    let lastError;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        this.logger.debug('Executing operation', { 
          attempt, 
          maxRetries, 
          context 
        });
        
        const result = await operation();
        
        if (attempt > 1) {
          this.logger.info('Operation succeeded after retry', { 
            attempt, 
            context 
          });
        }
        
        return result;

      } catch (error) {
        lastError = error;
        
        this.logger.warn('Operation failed', { 
          attempt, 
          maxRetries, 
          error: error.message, 
          context 
        });

        // Don't retry on certain errors
        if (this.isNonRetryableError(error)) {
          this.logger.error('Non-retryable error encountered', { 
            error: error.message, 
            context 
          });
          throw error;
        }

        // Don't wait after last attempt
        if (attempt < maxRetries) {
          const delay = this.calculateDelay(attempt);
          this.logger.debug('Waiting before retry', { delay, attempt });
          await this.sleep(delay);
        }
      }
    }

    this.logger.error('Operation failed after all retries', { 
      maxRetries, 
      error: lastError.message, 
      context 
    });
    
    throw lastError;
  }

  /**
   * Handle API-specific errors
   */
  async handleApiError(error, apiInfo) {
    const errorContext = {
      api: apiInfo.name,
      url: apiInfo.url,
      category: apiInfo.category
    };

    this.logger.error('API processing error', { 
      ...errorContext, 
      error: error.message,
      stack: error.stack
    });

    // Categorize error for better handling
    if (error.name === 'TimeoutError') {
      return `Timeout while processing ${apiInfo.name}: ${error.message}`;
    } else if (error.message.includes('net::ERR_')) {
      return `Network error for ${apiInfo.name}: ${error.message}`;
    } else if (error.message.includes('Navigation')) {
      return `Navigation failed for ${apiInfo.name}: ${error.message}`;
    } else {
      return `Processing error for ${apiInfo.name}: ${error.message}`;
    }
  }

  /**
   * Handle page-level errors
   */
  async handlePageError(error, context = {}) {
    this.logger.error('Page error encountered', { 
      error: error.message,
      context,
      stack: error.stack
    });

    // Add page error recovery logic here
    return `Page error: ${error.message}`;
  }

  /**
   * Handle network errors
   */
  async handleNetworkError(error) {
    this.logger.error('Network error encountered', { 
      error: error.message,
      stack: error.stack
    });

    return `Network error: ${error.message}`;
  }

  /**
   * Handle timeout errors
   */
  async handleTimeoutError(error) {
    this.logger.error('Timeout error encountered', { 
      error: error.message,
      stack: error.stack
    });

    return `Timeout error: ${error.message}`;
  }

  /**
   * Check if error should not be retried
   */
  isNonRetryableError(error) {
    const nonRetryablePatterns = [
      'Authentication failed',
      'Access denied',
      'Not found',
      'Invalid configuration',
      'ENOTFOUND',
      'ECONNREFUSED'
    ];

    return nonRetryablePatterns.some(pattern => 
      error.message.includes(pattern)
    );
  }

  /**
   * Calculate retry delay with exponential backoff and jitter
   */
  calculateDelay(attempt) {
    const baseDelay = this.retryDelays[attempt - 1] || this.retryDelays[this.retryDelays.length - 1];
    const jitter = Math.random() * 1000; // 0-1s randomization
    return baseDelay + jitter;
  }

  /**
   * Sleep utility
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Generate error report summary
   */
  generateErrorReport(errors) {
    const report = {
      totalErrors: errors.length,
      errorsByType: {},
      errorsByApi: {},
      timestamp: new Date().toISOString()
    };

    errors.forEach(error => {
      // Group by error type
      const errorType = this.categorizeError(error.error);
      report.errorsByType[errorType] = (report.errorsByType[errorType] || 0) + 1;

      // Group by API
      if (error.api) {
        report.errorsByApi[error.api] = error.error;
      }
    });

    return report;
  }

  /**
   * Categorize error for reporting
   */
  categorizeError(errorMessage) {
    if (errorMessage.includes('Timeout')) return 'Timeout';
    if (errorMessage.includes('Network')) return 'Network';
    if (errorMessage.includes('Navigation')) return 'Navigation';
    if (errorMessage.includes('PDF')) return 'PDF Generation';
    return 'Other';
  }
}

module.exports = ErrorHandler;