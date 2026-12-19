import { createUpdateController, type WbLike } from './register';

class FakeWb implements WbLike {
  handlers: Record<string, Array<() => void>> = {};
  skipCalls = 0;
  registerImpl: () => Promise<unknown> = () => Promise.resolve();
  addEventListener(type: 'waiting' | 'controlling', cb: () => void) {
    (this.handlers[type] ??= []).push(cb);
  }
  register() {
    return this.registerImpl();
  }
  messageSkipWaiting() {
    this.skipCalls++;
  }
  emit(type: 'waiting' | 'controlling') {
    for (const cb of this.handlers[type] ?? []) cb();
  }
}

function setup() {
  const wb = new FakeWb();
  const reload = vi.fn();
  const c = createUpdateController(() => wb, reload);
  return { wb, reload, c };
}

describe('createUpdateController', () => {
  it('starts without an update and notifies subscribers when one is waiting', async () => {
    const { wb, c } = setup();
    const seen: boolean[] = [];
    c.subscribe(() => seen.push(c.getSnapshot()));
    await c.start();
    expect(c.getSnapshot()).toBe(false);
    wb.emit('waiting');
    expect(c.getSnapshot()).toBe(true);
    expect(seen).toEqual([true]);
  });

  it('never reloads by itself: a waiting update and even a controlling event from another tab do nothing', async () => {
    const { wb, reload, c } = setup();
    await c.start();
    wb.emit('waiting');
    wb.emit('controlling');
    expect(reload).not.toHaveBeenCalled();
  });

  it('apply() asks the waiting worker to activate and reloads only once it controls the page', async () => {
    const { wb, reload, c } = setup();
    await c.start();
    wb.emit('waiting');
    c.apply();
    expect(wb.skipCalls).toBe(1);
    expect(reload).not.toHaveBeenCalled();
    wb.emit('controlling');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('dismiss() hides the prompt; a later waiting event shows it again', async () => {
    const { wb, c } = setup();
    await c.start();
    wb.emit('waiting');
    c.dismiss();
    expect(c.getSnapshot()).toBe(false);
    wb.emit('waiting');
    expect(c.getSnapshot()).toBe(true);
  });

  it('a failing registration is swallowed (the app keeps working without offline support)', async () => {
    const { wb, c } = setup();
    wb.registerImpl = () => Promise.reject(new Error('SecurityError'));
    await expect(c.start()).resolves.toBeUndefined();
    expect(c.getSnapshot()).toBe(false);
  });

  it('start() twice registers once', async () => {
    const wb = new FakeWb();
    const create = vi.fn(() => wb);
    const c = createUpdateController(create, vi.fn());
    await c.start();
    await c.start();
    expect(create).toHaveBeenCalledTimes(1);
  });
});
