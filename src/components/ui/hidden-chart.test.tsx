import { render, waitFor } from '@testing-library/react';
import { HiddenChart } from './hidden-chart';

describe('HiddenChart', () => {
  it('is aria-hidden and takes everything inside out of the tab order, even what a chart adds later', async () => {
    const { container } = render(
      <HiddenChart className="h-10">
        <g data-testid="early" tabIndex={0} />
        <button data-testid="btn">x</button>
      </HiddenChart>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root.querySelector('[data-testid=early]')).toHaveAttribute('tabindex', '-1');
    expect(root.querySelector('[data-testid=btn]')).toHaveAttribute('tabindex', '-1');

    const late = document.createElement('div');
    late.setAttribute('tabindex', '0');
    root.appendChild(late);
    await waitFor(() => expect(late).toHaveAttribute('tabindex', '-1'));
  });
});
