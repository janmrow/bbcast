import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

beforeEach(() => {
  if (typeof document !== 'undefined') {
    try {
      window.localStorage.clear();
    } catch {
      // A test may intentionally replace storage with a blocked implementation.
    }
    delete document.documentElement.dataset.theme;
  }
});

afterEach(() => {
  if (typeof document !== 'undefined') {
    cleanup();
    try {
      window.localStorage.clear();
    } catch {
      // A test may intentionally leave storage blocked until its own cleanup.
    }
    delete document.documentElement.dataset.theme;
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
