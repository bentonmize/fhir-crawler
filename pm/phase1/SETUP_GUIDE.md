# FHIR Crawler - Development Environment Setup

## Quick Start Guide

This guide will get you up and running with the FHIR Crawler development environment in under 5 minutes.

### Prerequisites Check

Before starting, ensure you have:
- Node.js 16+ installed (`node --version`)
- npm 8+ installed (`npm --version`)
- Git installed
- At least 2GB free disk space

### Setup Steps

1. **Install Dependencies**
   ```bash
   cd /Users/bm0918/Workspace/Code/fhir-crawler
   npm install
   ```

2. **Install Playwright Browser**
   ```bash
   npx playwright install chromium
   ```

3. **Verify Configuration**
   ```bash
   npm start validate
   ```

4. **Run Tests** (optional but recommended)
   ```bash
   npm test
   ```

5. **Test Run** (dry run to verify everything works)
   ```bash
   npm start crawl --dry-run
   ```

### Quick Test

To verify the setup is working:

```bash
# Run a quick test with debug output
npm start crawl --headless false --log-level debug --output ./test-output
```

This will:
- Open a visible browser window
- Show detailed logging
- Attempt to discover APIs from Epic FHIR Sandbox
- Generate PDFs in `./test-output/`

### Development Workflow

1. **Start Development**
   ```bash
   npm run dev
   ```

2. **Run Linting**
   ```bash
   npm run lint
   ```

3. **Run Tests**
   ```bash
   npm run test:watch
   ```

### Next Steps

After setup is complete:

1. ✅ **Environment Setup** - You are here!
2. 🔄 **API Discovery Implementation** - Next priority
3. 🔄 **PDF Generation Enhancement** - Following step
4. 🔄 **Testing & Validation** - Final step

### Troubleshooting

**If `npm install` fails:**
```bash
rm -rf node_modules package-lock.json
npm cache clean --force
npm install
```

**If Playwright installation fails:**
```bash
npx playwright install --force chromium
```

**If tests fail:**
- Check Node.js version: `node --version` (should be 16+)
- Check file permissions in project directory
- Review test output for specific errors

### Project Status

✅ **Completed:**
- Project structure created
- Configuration system implemented
- Core module architecture designed
- Development tools configured
- Basic testing framework setup

🔄 **Next Priority:**
- API Discovery implementation
- Epic FHIR Sandbox integration
- Content loading verification

### Useful Commands

```bash
# Full test suite
npm test

# Watch mode for development
npm run test:watch

# Code formatting
npm run format

# Linting
npm run lint:fix

# Clean generated files
npm run clean

# Validate configuration
npm start validate
```

---
*Setup Complete! Ready for development.* 🚀