import { useEffect, useRef, type ComponentProps } from 'react';

/**
 * Wrapper for a decorative chart (the data is also available as a table/list).
 * aria-hidden content must not contain focusable elements, and Recharts renders some with tabindex="0",
 * so everything inside is taken out of the tab order — including what the chart adds after measuring.
 */
export function HiddenChart({ children, ...props }: Omit<ComponentProps<'div'>, 'aria-hidden'>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fix = () => el.querySelectorAll('[tabindex]:not([tabindex="-1"]), a[href]:not([tabindex="-1"]), button:not([tabindex="-1"])').forEach((n) => n.setAttribute('tabindex', '-1'));
    fix();
    const mo = new MutationObserver(fix);
    mo.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['tabindex'] });
    return () => mo.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden="true" {...props}>
      {children}
    </div>
  );
}
