const ConfigManager = require('../../src/config/config-manager');

describe('ConfigManager', () => {
  describe('load', () => {
    test('should load default configuration', async () => {
      const config = await ConfigManager.load();
      
      expect(config).toBeDefined();
      expect(config.browser).toBeDefined();
      expect(config.scraping).toBeDefined();
      expect(config.output).toBeDefined();
      expect(config.epic).toBeDefined();
    });

    test('should apply command line overrides', async () => {
      const config = await ConfigManager.load({
        headless: false,
        concurrent: 5
      });
      
      expect(config.browser.headless).toBe(false);
      expect(config.scraping.maxConcurrent).toBe(5);
    });
  });

  describe('mergeConfigs', () => {
    test('should merge nested objects', () => {
      const target = { a: { b: 1, c: 2 } };
      const source = { a: { b: 3, d: 4 } };
      
      const result = ConfigManager.mergeConfigs(target, source);
      
      expect(result.a.b).toBe(3);
      expect(result.a.c).toBe(2);
      expect(result.a.d).toBe(4);
    });
  });

  describe('parseValue', () => {
    test('should parse boolean strings', () => {
      expect(ConfigManager.parseValue('true')).toBe(true);
      expect(ConfigManager.parseValue('false')).toBe(false);
    });

    test('should parse numeric strings', () => {
      expect(ConfigManager.parseValue('123')).toBe(123);
      expect(ConfigManager.parseValue('123.45')).toBe(123.45);
    });

    test('should return string for non-parseable values', () => {
      expect(ConfigManager.parseValue('hello')).toBe('hello');
    });
  });
});