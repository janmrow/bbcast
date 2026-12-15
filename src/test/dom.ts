import { screen } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * Verifies a definition-list measurement by its visible label, keeping the
 * label, value and unit association explicit without relying on CSS classes.
 */
export function expectMeasurement(label: string, expected: string | RegExp): void {
  const term = screen.getByText(label);
  expect(term.tagName).toBe('DT');
  const definition = term.parentElement?.querySelector('dd');
  expect(definition).not.toBeNull();
  expect(definition).toHaveTextContent(expected);
}
