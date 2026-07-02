import { vi, beforeEach } from 'vitest';

// Mock browser environment for CodeMirror
vi.stubGlobal('document', {
  documentElement: {
    style: {
      webkitFontSmoothing: 'auto'
    }
  },
  body: {
    appendChild: vi.fn(),
    removeChild: vi.fn()
  },
  createElement: vi.fn(() => ({
    style: {},
    setAttribute: vi.fn(),
    textContent: '',
    closest: vi.fn(),
    querySelector: vi.fn()
  }))
});

vi.stubGlobal('window', {
  getComputedStyle: vi.fn(() => ({}))
});

// Setup test environment
beforeEach(() => {
  vi.clearAllMocks();
});