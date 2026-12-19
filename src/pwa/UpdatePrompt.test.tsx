import { act, fireEvent, render, screen } from '@testing-library/react';
import { createUpdateController, type WbLike } from './register';
import { UpdatePrompt } from './UpdatePrompt';

function make() {
  const handlers: Record<string, Array<() => void>> = {};
  const wb: WbLike = {
    addEventListener: (t, cb) => void (handlers[t] ??= []).push(cb),
    register: () => Promise.resolve(),
    messageSkipWaiting: vi.fn(),
  };
  const reload = vi.fn();
  const controller = createUpdateController(() => wb, reload);
  return { controller, wb, reload, emit: (t: string) => handlers[t]?.forEach((cb) => cb()) };
}

describe('UpdatePrompt', () => {
  it('renders nothing until an update is waiting', async () => {
    const { controller } = make();
    await controller.start();
    render(<UpdatePrompt controller={controller} />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('offers «به‌روزرسانی» and «بعداً»; later hides it without touching the worker', async () => {
    const { controller, wb, emit } = make();
    await controller.start();
    render(<UpdatePrompt controller={controller} />);
    act(() => emit('waiting'));
    expect(screen.getByRole('status')).toHaveTextContent('نسخهٔ جدید');
    fireEvent.click(screen.getByRole('button', { name: 'بعداً' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(wb.messageSkipWaiting).not.toHaveBeenCalled();
  });

  it('update reloads only after the click', async () => {
    const { controller, wb, reload, emit } = make();
    await controller.start();
    render(<UpdatePrompt controller={controller} />);
    act(() => emit('waiting'));
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'به‌روزرسانی' }));
    expect(wb.messageSkipWaiting).toHaveBeenCalled();
    act(() => emit('controlling'));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
