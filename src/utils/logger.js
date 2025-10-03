const winston = require('winston');
const path = require('path');
const fs = require('fs-extra');

/**
 * Logger utility using Winston for comprehensive logging
 */
class Logger {
  constructor(config = {}) {
    this.config = {
      level: 'info',
      file: {
        enabled: true,
        filename: 'logs/fhir-crawler.log',
        maxsize: '10MB',
        maxFiles: 5
      },
      console: {
        enabled: true,
        colorize: true
      },
      ...config
    };

    this.winston = this.createLogger();
  }

  /**
   * Create Winston logger instance with configured transports
   */
  createLogger() {
    const transports = [];

    // Console transport
    if (this.config.console.enabled) {
      transports.push(new winston.transports.Console({
        level: this.config.level,
        format: winston.format.combine(
          winston.format.colorize({ all: this.config.console.colorize }),
          winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
          winston.format.printf(({ timestamp, level, message, ...meta }) => {
            const metaStr = Object.keys(meta).length > 0 ? ` ${JSON.stringify(meta)}` : '';
            return `${timestamp} [${level}]: ${message}${metaStr}`;
          })
        )
      }));
    }

    // File transport
    if (this.config.file.enabled) {
      // Ensure log directory exists
      const logDir = path.dirname(this.config.file.filename);
      fs.ensureDirSync(logDir);

      transports.push(new winston.transports.File({
        filename: this.config.file.filename,
        level: this.config.level,
        maxsize: this.parseSize(this.config.file.maxsize),
        maxFiles: this.config.file.maxFiles,
        format: winston.format.combine(
          winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
          winston.format.errors({ stack: true }),
          winston.format.json()
        )
      }));
    }

    return winston.createLogger({
      level: this.config.level,
      transports,
      exitOnError: false
    });
  }

  /**
   * Parse size string to bytes (e.g., "10MB" -> 10485760)
   */
  parseSize(sizeStr) {
    const units = {
      'KB': 1024,
      'MB': 1024 * 1024,
      'GB': 1024 * 1024 * 1024
    };

    const match = sizeStr.match(/^(\\d+)(KB|MB|GB)$/i);
    if (match) {
      const [, size, unit] = match;
      return parseInt(size) * units[unit.toUpperCase()];
    }

    return parseInt(sizeStr) || 10 * 1024 * 1024; // Default 10MB
  }

  /**
   * Log error level messages
   */
  error(message, meta = {}) {
    this.winston.error(message, meta);
  }

  /**
   * Log warning level messages
   */
  warn(message, meta = {}) {
    this.winston.warn(message, meta);
  }

  /**
   * Log info level messages
   */
  info(message, meta = {}) {
    this.winston.info(message, meta);
  }

  /**
   * Log debug level messages
   */
  debug(message, meta = {}) {
    this.winston.debug(message, meta);
  }

  /**
   * Create child logger with additional context
   */
  child(defaultMeta) {
    return {
      error: (message, meta = {}) => this.error(message, { ...defaultMeta, ...meta }),
      warn: (message, meta = {}) => this.warn(message, { ...defaultMeta, ...meta }),
      info: (message, meta = {}) => this.info(message, { ...defaultMeta, ...meta }),
      debug: (message, meta = {}) => this.debug(message, { ...defaultMeta, ...meta })
    };
  }
}

module.exports = Logger;