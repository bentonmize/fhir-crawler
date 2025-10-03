# FHIR Crawler System Architecture

## System Overview

The FHIR Crawler is designed as a modular, event-driven Node.js application that automates the discovery and PDF generation of FHIR API specifications from Epic's sandbox environment.

## High-Level Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   CLI Entry     │    │  Configuration  │    │     Logger      │
│     Point       │───▶│    Manager      │───▶│   & Monitor     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                        │                        │
         ▼                        ▼                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│    Browser      │    │   API Discovery │    │  Error Handler  │
│    Manager      │───▶│     Engine      │───▶│  & Retry Logic  │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                        │                        │
         ▼                        ▼                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Page          │    │   PDF           │    │   File          │
│   Processor     │───▶│   Generator     │───▶│   Manager       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## Core Components

### 1. CLI Entry Point (`src/index.js`)
**Responsibility**: Application bootstrap and command-line interface

```javascript
// Core functionality
- Parse command-line arguments
- Load configuration
- Initialize logging
- Orchestrate the scraping workflow
- Handle application lifecycle
```

**Key Functions**:
- `main()`: Primary entry point
- `parseArguments()`: CLI argument processing
- `initializeApp()`: Application setup
- `runScraper()`: Main workflow execution

### 2. Configuration Manager (`src/config/config-manager.js`)
**Responsibility**: Centralized configuration handling

```javascript
// Configuration sources (priority order)
1. Command-line arguments
2. Environment variables
3. Config files (config.json)
4. Default values
```

**Configuration Schema**:
```json
{
  "browser": {
    "headless": true,
    "timeout": 30000,
    "viewport": { "width": 1920, "height": 1080 }
  },
  "scraping": {
    "maxConcurrent": 3,
    "retryAttempts": 3,
    "retryDelay": 2000,
    "pageLoadTimeout": 30000
  },
  "output": {
    "directory": "./output",
    "pdfFormat": "A4",
    "includeTimestamp": true
  },
  "epic": {
    "baseUrl": "https://fhir.epic.com/Sandbox",
    "apiSelectors": {
      "apiList": ".api-list-container",
      "apiLink": "a[data-api-name]",
      "loadingIndicator": ".loading-spinner"
    }
  }
}
```

### 3. Browser Manager (`src/core/browser-manager.js`)
**Responsibility**: Browser lifecycle and instance management

```javascript
class BrowserManager {
  async initialize()     // Start browser with configuration
  async createPage()     // Create new page instance
  async closePage(page)  // Clean up page resources
  async cleanup()        // Close browser and cleanup
  isHealthy()           // Check browser health status
}
```

**Features**:
- Browser instance pooling
- Page lifecycle management
- Memory leak prevention
- Health monitoring
- Graceful shutdown

### 4. API Discovery Engine (`src/core/api-discovery.js`)
**Responsibility**: Discover and catalog all available FHIR APIs

```javascript
class ApiDiscovery {
  async discoverApis()           // Main discovery workflow
  async loadSandboxPage()        // Navigate to Epic sandbox
  async waitForPageLoad()        // Ensure complete loading
  async extractApiList()         // Extract API names and URLs
  async validateApiAccess()      // Test API accessibility
}
```

**Discovery Workflow**:
1. Navigate to Epic FHIR Sandbox
2. Wait for JavaScript to load API list
3. Extract API names and navigation paths
4. Validate each API is accessible
5. Return structured API catalog

**API Catalog Structure**:
```javascript
{
  apis: [
    {
      name: "Patient",
      displayName: "Patient API",
      url: "/api/patient",
      category: "Clinical",
      priority: 1
    }
  ],
  metadata: {
    discoveredAt: "2025-10-02T14:30:00Z",
    totalCount: 25,
    categories: ["Clinical", "Administrative", "Financial"]
  }
}
```

### 5. Page Processor (`src/core/page-processor.js`)
**Responsibility**: Navigate to and process individual API specification pages

```javascript
class PageProcessor {
  async processApi(apiInfo)        // Main processing workflow
  async navigateToApi()            // Navigate to API spec page
  async waitForContentLoad()       // Wait for complete content loading
  async validatePageContent()      // Ensure all sections are present
  async extractMetadata()          // Extract API metadata
}
```

**Content Loading Strategy**:
```javascript
// Multi-level waiting strategy
await page.waitForLoadState('networkidle');  // No network activity
await page.waitForSelector('.api-spec-content', { timeout: 30000 });
await page.waitForFunction(() => {
  // Custom condition to check if all content is loaded
  const sections = ['request', 'response', 'errors', 'examples'];
  return sections.every(section => 
    document.querySelector(`[data-section="${section}"]`)
  );
});
```

### 6. PDF Generator (`src/core/pdf-generator.js`)
**Responsibility**: Convert loaded pages to high-quality PDF documents

```javascript
class PdfGenerator {
  async generatePdf(page, apiInfo)  // Main PDF generation
  async configurePage()             // Set page for PDF capture
  async optimizeForPdf()           // Apply PDF-specific styling
  async generateFilename()         // Create standardized filename
  async savePdf()                  // Save to configured location
}
```

**PDF Configuration**:
```javascript
const pdfOptions = {
  format: 'A4',
  margin: { top: '1in', right: '1in', bottom: '1in', left: '1in' },
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div style="font-size:9px;margin-left:1cm;">FHIR API: {{apiName}}</div>',
  footerTemplate: '<div style="font-size:9px;margin-left:1cm;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>'
};
```

**File Naming Convention**:
```
FHIR_{API_NAME}_{VERSION}_{TIMESTAMP}.pdf
Examples:
- FHIR_Patient_R4_20251002_143000.pdf
- FHIR_Observation_R4_20251002_143015.pdf
```

### 7. Error Handler & Retry Logic (`src/utils/error-handler.js`)
**Responsibility**: Robust error handling and recovery mechanisms

```javascript
class ErrorHandler {
  async withRetry(operation, maxRetries = 3)  // Retry wrapper
  async handlePageError(error, context)      // Page-specific errors
  async handleNetworkError(error)            // Network-related errors
  async handleTimeoutError(error)            // Timeout handling
  generateErrorReport()                      // Error summary
}
```

**Retry Strategy**:
```javascript
// Exponential backoff with jitter
const retryDelays = [2000, 5000, 10000]; // 2s, 5s, 10s
const jitter = Math.random() * 1000;     // 0-1s randomization

// Retry conditions
- Network timeouts
- Page load failures  
- PDF generation errors
- Temporary server errors (5xx)

// Non-retry conditions
- Authentication errors (401, 403)
- Not found errors (404)
- Client errors (4xx except 429)
- Invalid configuration
```

### 8. Logger & Monitor (`src/utils/logger.js`)
**Responsibility**: Comprehensive logging and monitoring

```javascript
// Log Levels and Usage
logger.info('API discovery completed', { apiCount: 25 });
logger.warn('Retry attempt', { attempt: 2, maxRetries: 3 });
logger.error('PDF generation failed', { api: 'Patient', error: err.message });
logger.debug('Page content loaded', { sections: ['request', 'response'] });
```

**Log Structure**:
```json
{
  "timestamp": "2025-10-02T14:30:00.123Z",
  "level": "info",
  "message": "API processing completed",
  "context": {
    "api": "Patient",
    "duration": 5432,
    "pdfSize": "2.3MB",
    "sessionId": "abc123"
  }
}
```

### 9. File Manager (`src/utils/file-manager.js`)
**Responsibility**: File system operations and organization

```javascript
class FileManager {
  async createOutputDirectory()      // Ensure output directory exists
  async generateUniqueFilename()     // Handle filename conflicts
  async savePdf(buffer, filename)    // Save PDF with error handling
  async generateIndex()              // Create API index file
  async cleanup()                    // Clean up temporary files
}
```

**Output Directory Structure**:
```
output/
├── pdfs/
│   ├── FHIR_Patient_R4_20251002_143000.pdf
│   ├── FHIR_Observation_R4_20251002_143015.pdf
│   └── ...
├── metadata/
│   ├── api-catalog.json
│   ├── processing-log.json
│   └── error-report.json
└── index.html                    // Generated API index
```

## Data Flow

### 1. Initialization Flow
```
CLI Args → Config Manager → Logger → Browser Manager → Ready State
```

### 2. Discovery Flow
```
Epic Sandbox → API Discovery → API Catalog → Validation → Processed List
```

### 3. Processing Flow
```
API Queue → Page Processor → Content Validation → PDF Generator → File Save
```

### 4. Error Flow
```
Error Detection → Error Handler → Retry Logic → Recovery/Failure Report
```

## Key Design Patterns

### 1. Strategy Pattern
- Multiple wait strategies for different content types
- Different PDF generation strategies for various API layouts
- Configurable retry strategies

### 2. Observer Pattern
- Event-driven progress reporting
- Real-time log streaming
- Status updates during processing

### 3. Factory Pattern
- Browser instance creation
- Page processor instances
- PDF generator configuration

### 4. Chain of Responsibility
- Error handling hierarchy
- Content validation pipeline
- Configuration resolution chain

## Performance Considerations

### 1. Concurrency Management
- Limit concurrent browser pages (default: 3)
- Queue-based processing for large API sets
- Memory monitoring and cleanup

### 2. Resource Optimization
- Page instance reuse where possible
- Efficient memory management
- Background cleanup processes

### 3. Caching Strategy
- API catalog caching
- Page content caching for retries
- Configuration caching

## Security Considerations

### 1. Network Security
- Validate SSL certificates
- Handle rate limiting respectfully
- User-agent identification

### 2. File System Security
- Validate output paths
- Prevent directory traversal
- Secure temporary file handling

### 3. Error Information
- Sanitize error messages
- Avoid exposing sensitive configuration
- Secure logging practices

## Monitoring & Observability

### 1. Metrics Collection
- Processing times per API
- Success/failure rates
- Resource usage statistics
- PDF file sizes and quality metrics

### 2. Health Checks
- Browser instance health
- Memory usage monitoring
- Disk space availability
- Network connectivity

### 3. Alerting
- Processing failures
- Resource exhaustion
- Configuration errors
- Quality degradation

## Scalability Considerations

### 1. Horizontal Scaling
- Stateless design for easy scaling
- Configurable concurrency limits
- Distributed processing capability

### 2. Vertical Scaling
- Memory-efficient design
- CPU optimization for PDF generation
- Disk I/O optimization

---
*Architecture Version: 1.0*
*Created: October 2, 2025*
*Next: Implementation Setup*