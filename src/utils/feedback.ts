/**
 * Triggers silent tactile vibration feedback on supported devices.
 * Audio feedback is intentionally omitted per application requirements.
 */
export function triggerHaptic(kind: 'success' | 'error'): void {
  try {
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      navigator.vibrate(kind === 'error' ? [80, 50, 80] : 50);
    }
  } catch {
    // Ignore unsupported or blocked vibration calls
  }
}
