import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';

// jsdom has no <dialog> modal API; emulate the parts the app relies on.
if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
}

// Recharts' ResponsiveContainer needs ResizeObserver, which jsdom lacks. Charts render nothing at 0×0;
// the tests assert on the accessible text tables instead.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
