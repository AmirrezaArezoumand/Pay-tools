import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { useFocusTrap } from './focus-trap';

function Demo({ active }: { active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, active);
  return (
    <>
      <button>بیرون</button>
      <div ref={ref}><button>اول</button><button>دوم</button></div>
    </>
  );
}

describe('useFocusTrap', () => {
  it('moves focus inside when activated and wraps Tab / Shift+Tab', () => {
    render(<Demo active />);
    const [, first, second] = screen.getAllByRole('button');
    expect(first).toHaveFocus();
    second!.focus();
    fireEvent.keyDown(second!, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first!, { key: 'Tab', shiftKey: true });
    expect(second).toHaveFocus();
  });
  it('does nothing while inactive and returns focus to the opener on deactivate', () => {
    const { rerender } = render(<Demo active={false} />);
    const outside = screen.getByText('بیرون');
    outside.focus();
    rerender(<Demo active />);
    expect(screen.getByText('اول')).toHaveFocus();
    rerender(<Demo active={false} />);
    expect(outside).toHaveFocus();
  });
});
