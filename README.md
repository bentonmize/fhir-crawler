# FHIR API Specification Crawler

A powerful web scraper that extracts FHIR API specifications from Epic's sandbox environment and generates comprehensive PDF documentation for each API.

## 🎯 Purpose

This tool navigates to https://fhir.epic.com/Sandbox, discovers all available FHIR API specifications, waits for JavaScript to fully load all content (request/response schemas, error codes, examples), and generates high-quality PDF documents for each API specification.

## ✨ Features

- **Automated Discovery**: Automatically finds all FHIR APIs from Epic's sandbox
- **JavaScript Handling**: Robust waiting strategies for dynamic content loading
- **PDF Generation**: High-quality PDF documents with proper formatting
- **Batch Processing**: Processes all APIs automatically with configurable concurrency
- **Error Handling**: Comprehensive error handling and retry mechanisms
- **Progress Reporting**: Real-time progress updates and detailed logging
- **Index Generation**: Creates HTML index of all generated documentation
- **CLI Interface**: Easy-to-use command-line interface for all operations
- **Efficient Search**: Targeted API filtering (e.g., "Condition.Search" returns 9 results vs 21+ with broad search)
- **Precise Category Matching**: Distinguishes between similar APIs like "Problems" vs "Care Plan Problem"

## 🎯 CLI Usage

### Quick Commands

```bash
# Discover available APIs with efficient filtering
node cli.js discover --filter "Condition.Search" --gui

# Scrape specific API and generate PDF
node cli.js scrape "Condition.Search (Problems) (R4)" --pdf

# Batch process multiple APIs
node cli.js batch --category "Condition.Search" --pdf --output ./pdfs
```

### CLI Options

- `--gui`: Run with visible browser
- `--verbose`: Enable detailed logging
- `--pdf`: Generate PDF output
- `--screenshot`: Take screenshots
- `--output <dir>`: Specify output directory

### Example Output

```
📊 Discovery Results:
Search term: "Condition.Search"
APIs found: 9

8. Condition.Search (Problems) (R4)
   Category: Problems
   🎯 TARGET API
```

## 📁 Output Structure

All generated files are organized in the `output/` directory:

```
output/
├── README.md                   # Output directory guide
├── pdfs/                       # Generated PDF documentation
│   ├── Condition.Search Problems R4.pdf
│   └── Patient.Read R4.pdf
├── screenshots/                # Page screenshots
│   ├── Condition.Search Problems R4.png
│   └── Patient.Read R4.png
├── logs/                       # Application logs
│   └── fhir-crawler.log
└── batch-results.json         # Batch processing results
```

Files are automatically organized by type for easy access and management.

## 🚀 Quick Start

### Prerequisites

- Node.js 16+ and npm 8+
- Sufficient disk space for PDF files (typically 100MB+ total)

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd fhir-crawler

# Install dependencies
npm install

# Install Playwright browsers
npx playwright install chromium
```

### Basic Usage

```bash
# Run the crawler with default settings
npm start crawl

# Run with custom output directory
npm start crawl --output ./my-fhir-docs

# Run in non-headless mode for debugging
npm start crawl --headless false

# Validate configuration
npm start validate
```

## 📖 Usage Examples

### Standard Operation
```bash
npm start crawl
```
This will:
1. Navigate to Epic FHIR Sandbox
2. Discover all available APIs
3. Generate PDF for each API specification
4. Create an HTML index of all documentation
5. Save everything to `./output/`

### Custom Configuration
```bash
npm start crawl \
  --output ./fhir-documentation \
  --concurrent 2 \
  --timeout 45000 \
  --log-level debug
```

### Using Configuration File
```bash
# Create custom config
cp src/config/default.json my-config.json
# Edit my-config.json as needed

# Run with custom config
npm start crawl --config my-config.json
```

## ⚙️ Configuration

### Command Line Options

| Option | Description | Default |
|--------|-------------|---------|
| `--config <path>` | Configuration file path | Built-in defaults |
| `--output <dir>` | Output directory | `./output` |
| `--headless <bool>` | Run browser in headless mode | `true` |
| `--concurrent <num>` | Max concurrent pages | `3` |
| `--timeout <ms>` | Page load timeout | `30000` |
| `--log-level <level>` | Logging level | `info` |

### Configuration File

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
    "pageLoadTimeout": 30000
  },
  "output": {
    "directory": "./output",
    "pdfFormat": "A4",
    "includeTimestamp": true
  }
}
```

See `src/config/default.json` for complete configuration options.

## 📁 Output Structure

```
output/
├── pdfs/                           # Generated PDF files
│   ├── FHIR_Patient_R4_2025-10-02_143000.pdf
│   ├── FHIR_Observation_R4_2025-10-02_143015.pdf
│   └── ...
├── metadata/                       # Processing metadata
│   └── processing-summary.json     # Execution summary
├── logs/                          # Log files
│   └── fhir-crawler.log
└── index.html                     # API documentation index
```

## 🛠️ Development

### Project Structure

```
src/
├── config/                 # Configuration management
├── core/                   # Core crawling modules
│   ├── browser-manager.js  # Browser lifecycle
│   ├── api-discovery.js    # API discovery engine
│   └── page-processor.js   # Page processing
├── utils/                  # Utility modules
│   ├── logger.js          # Logging utilities
│   ├── error-handler.js   # Error handling
│   └── file-manager.js    # File operations
└── index.js               # Main entry point
```

### Development Commands

```bash
# Development mode with auto-restart
npm run dev

# Run tests
npm test
npm run test:watch
npm run test:coverage

# Code quality
npm run lint
npm run lint:fix
npm run format

# Clean output
npm run clean
```

### Testing

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test
npm test -- --testNamePattern="ConfigManager"
```

## 🔧 Troubleshooting

### Common Issues

**Browser Launch Fails**
```bash
# Install Playwright browsers
npx playwright install chromium
```

**Memory Issues**
- Reduce `maxConcurrent` in configuration
- Increase system memory or use swap

**Network Timeouts**
- Increase `pageLoadTimeout` and `timeout` values
- Check network connectivity
- Verify Epic sandbox is accessible

**PDF Generation Fails**
- Ensure sufficient disk space
- Check write permissions in output directory
- Review browser console for JavaScript errors

### Debug Mode

```bash
# Run with debug logging and visible browser
npm start crawl --headless false --log-level debug
```

### Log Analysis

Logs are saved to `output/logs/fhir-crawler.log` with detailed information about:
- API discovery process
- Page loading status
- PDF generation results
- Error details and retry attempts

## 📊 Performance

### Typical Performance
- **Discovery**: 10-30 seconds
- **Per API**: 15-45 seconds (depending on content complexity)
- **Total Time**: 15-45 minutes for complete API set
- **Output Size**: 100-500MB total

### Optimization Tips
- Use appropriate `maxConcurrent` setting (2-4 recommended)
- Ensure stable network connection
- Run on machine with sufficient RAM (4GB+ recommended)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow existing code style (ESLint + Prettier)
- Add tests for new functionality
- Update documentation as needed
- Ensure all tests pass before submitting

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

- **Issues**: Report bugs and request features on GitHub Issues
- **Documentation**: Additional documentation in `pm/phase1/` directory
- **Logs**: Check `output/logs/` for detailed execution information

## 🔄 Version History

- **1.0.0**: Initial release with full FHIR API crawling capability

---

*Built with ❤️ for the healthcare developer community*
