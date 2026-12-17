/**
 * Replaces `window.localStorage`. `null` simulates a browser that refuses to
 * expose storage at all, which throws on property access.
 */
export function installStorage(replacement: Storage | null): () => void {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');

  if (replacement === null) {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError');
      },
    });
  } else {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      writable: true,
      value: replacement,
    });
  }

  return () => {
    if (originalDescriptor !== undefined) {
      Object.defineProperty(window, 'localStorage', originalDescriptor);
      return;
    }
    delete (window as unknown as Record<string, unknown>).localStorage;
  };
}
