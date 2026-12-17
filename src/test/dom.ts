import { screen, within } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * Verifies the shared current-condition label for precipitation conditions:
 * the backward-looking period, condition and amount stay together.
 */
export function expectSharedCondition(
  period: string,
  condition: string,
  amount: string | RegExp,
): void {
  const block = document.querySelector('.condition-block--precip');
  expect(block).not.toBeNull();
  expect(block).toHaveTextContent(period);
  expect(block).toHaveTextContent(condition);
  expect(block).toHaveTextContent(amount);
  expect(block).toHaveTextContent(/Opady:/);
}

/**
 * Verifies a current-panel definition-list measurement by its visible label,
 * keeping the label, value and unit association explicit without relying on
 * CSS classes.
 */
export function expectMeasurement(label: string, expected: string | RegExp): void {
  const panel = document.querySelector('.current-panel');
  expect(panel).not.toBeNull();
  const labelElement = within(panel as HTMLElement).getByText(label);
  const term = labelElement.closest('dt');
  expect(term).not.toBeNull();
  const definition = term?.parentElement?.querySelector('dd');
  expect(definition).not.toBeNull();
  expect(definition).toHaveTextContent(expected);
}

// Re-exported for callers that already use screen queries in shared helpers.
export { screen };
