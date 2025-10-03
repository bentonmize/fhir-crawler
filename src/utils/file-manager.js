const fs = require('fs-extra');
const path = require('path');

/**
 * File Manager
 * Handles file system operations and output organization
 */
class FileManager {
  constructor(config, logger) {
    this.config = config;
    this.logger = logger;
    this.outputDir = path.resolve(config.directory);
  }

  /**
   * Initialize output directory structure
   */
  async initialize() {
    try {
      this.logger.debug('Initializing output directory structure...');

      // Create main directories
      await fs.ensureDir(this.outputDir);
      await fs.ensureDir(path.join(this.outputDir, 'pdfs'));
      await fs.ensureDir(path.join(this.outputDir, 'metadata'));
      await fs.ensureDir(path.join(this.outputDir, 'logs'));

      this.logger.info('Output directory structure created', { 
        outputDir: this.outputDir 
      });

    } catch (error) {
      this.logger.error('Failed to initialize output directory', { 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Save processing summary
   */
  async saveSummary(summary) {
    try {
      const summaryPath = path.join(this.outputDir, 'metadata', 'processing-summary.json');
      await fs.writeJson(summaryPath, summary, { spaces: 2 });
      
      this.logger.debug('Processing summary saved', { path: summaryPath });

    } catch (error) {
      this.logger.error('Failed to save processing summary', { 
        error: error.message 
      });
      throw error;
    }
  }

  /**
   * Generate HTML index of all processed APIs
   */
  async generateIndex(summary) {
    try {
      this.logger.debug('Generating API index...');

      const html = this.buildIndexHtml(summary);
      const indexPath = path.join(this.outputDir, 'index.html');
      
      await fs.writeFile(indexPath, html, 'utf8');
      
      this.logger.info('API index generated', { path: indexPath });

    } catch (error) {
      this.logger.error('Failed to generate index', { error: error.message });
      throw error;
    }
  }

  /**
   * Build HTML content for the index page
   */
  buildIndexHtml(summary) {
    const { statistics, processedApis, errors, execution } = summary;
    
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FHIR API Documentation Index</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 40px; background-color: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 30px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        h1 { color: #333; border-bottom: 3px solid #007acc; padding-bottom: 10px; }
        h2 { color: #007acc; margin-top: 30px; }
        .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin: 20px 0; }
        .stat-card { background: #f8f9fa; padding: 20px; border-radius: 6px; text-align: center; border-left: 4px solid #007acc; }
        .stat-value { font-size: 2em; font-weight: bold; color: #007acc; }
        .stat-label { font-size: 0.9em; color: #666; margin-top: 5px; }
        .api-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px; margin: 20px 0; }
        .api-card { background: white; border: 1px solid #ddd; border-radius: 6px; padding: 20px; transition: transform 0.2s; }
        .api-card:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
        .api-name { font-size: 1.2em; font-weight: bold; color: #333; margin-bottom: 10px; }
        .api-category { display: inline-block; background: #e3f2fd; color: #1976d2; padding: 4px 8px; border-radius: 4px; font-size: 0.8em; margin-bottom: 10px; }
        .api-link { display: inline-block; background: #007acc; color: white; padding: 8px 16px; border-radius: 4px; text-decoration: none; font-size: 0.9em; }
        .api-link:hover { background: #005999; }
        .error-list { background: #ffebee; border-left: 4px solid #f44336; padding: 15px; border-radius: 4px; }
        .error-item { margin: 5px 0; }
        .timestamp { color: #666; font-size: 0.9em; margin-top: 20px; text-align: center; }
        .success { color: #4caf50; }
        .error { color: #f44336; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🏥 FHIR API Documentation Index</h1>
        
        <div class="stats">
            <div class="stat-card">
                <div class="stat-value">${statistics.totalApis}</div>
                <div class="stat-label">Total APIs</div>
            </div>
            <div class="stat-card">
                <div class="stat-value success">${statistics.successfulApis}</div>
                <div class="stat-label">Successfully Processed</div>
            </div>
            <div class="stat-card">
                <div class="stat-value error">${statistics.failedApis}</div>
                <div class="stat-label">Failed</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${statistics.successRate}</div>
                <div class="stat-label">Success Rate</div>
            </div>
        </div>

        <h2>📚 Available API Documentation</h2>
        <div class="api-grid">
            ${processedApis.map(api => `
                <div class="api-card">
                    <div class="api-name">${api.name}</div>
                    <div class="api-category">${api.category}</div>
                    <div style="margin: 10px 0; font-size: 0.9em; color: #666;">
                        Size: ${(api.fileSize / 1024 / 1024).toFixed(2)}MB<br>
                        Generated: ${new Date(api.processedAt).toLocaleString()}
                    </div>
                    <a href="${path.relative(this.outputDir, api.pdfPath)}" class="api-link" target="_blank">
                        📄 View PDF Documentation
                    </a>
                </div>
            `).join('')}
        </div>

        ${errors.length > 0 ? `
            <h2>⚠️ Processing Errors</h2>
            <div class="error-list">
                ${errors.map(error => `
                    <div class="error-item">
                        <strong>${error.api}</strong>: ${error.error}
                    </div>
                `).join('')}
            </div>
        ` : ''}

        <div class="timestamp">
            Generated on ${new Date(execution.timestamp).toLocaleString()}<br>
            Processing completed in ${Math.round(execution.duration / 1000)}s
        </div>
    </div>
</body>
</html>`;
  }

  /**
   * Clean up temporary files
   */
  async cleanup() {
    try {
      this.logger.debug('Cleaning up temporary files...');
      
      // Add cleanup logic here if needed
      
      this.logger.debug('File cleanup completed');

    } catch (error) {
      this.logger.warn('Error during file cleanup', { error: error.message });
    }
  }
}

module.exports = FileManager;