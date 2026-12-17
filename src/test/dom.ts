import { screen } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * Verifies the shared current-condition label for precipitation conditions:
 * the backward-looking period, condition and amount stay in one line.
 */
export function expectSharedCondition(
  period: string,
  condition: string,
  amount: string | RegExp,
): void {
  const line = document.querySelector('.condition-shared');
  expect(line).not.toBeNull();
  expect(line).toHaveTextContent(period);
  expect(line).toHaveTextContent(condition);
  expect(line).toHaveTextContent(amount);
  expect(line).toHaveTextContent(/Opady:/);
}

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
