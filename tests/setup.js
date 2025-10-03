// Test setup file
// This file is executed before each test file

// Global test configuration
global.testTimeout = 30000;

// Mock console methods to reduce noise during testing
const originalConsole = global.console;
global.console = {
  ...originalConsole,
  log: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: originalConsole.error // Keep error for actual test failures
};

// Restore console after each test
afterEach(() => {
  jest.clearAllMocks();
});