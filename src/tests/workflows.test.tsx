import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('new barcode workflows', () => {
  it('retains different captions and duplicate codes as distinct printed labels', () => {
    render(<App />);
    const input = screen.getByLabelText(/one value per line/i);
    fireEvent.change(input, { target: { value: 'ITEM-001\tFirst label\nITEM-001\tSecond label' } });
    expect(document.querySelectorAll('.print-root .print-label')).toHaveLength(2);
    const labels = Array.from(document.querySelectorAll('.print-root .print-label'));
    expect(labels[0].textContent).toContain('First label');
    expect(labels[1].textContent).toContain('Second label');
    expect(screen.getByRole('button', { name: 'Download all SVG (ZIP)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download all PNG (ZIP)' })).toBeTruthy();
  });

  it('allows users to generate numbered code sequences', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Prefix'), { target: { value: 'BOX-' } });
    fireEvent.change(screen.getByLabelText('Start'), { target: { value: '42' } });
    fireEvent.change(screen.getByLabelText('Count (max 1,000)'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate sequence' }));
    expect((screen.getByLabelText(/one value per line/i) as HTMLTextAreaElement).value)
      .toBe('BOX-0042\nBOX-0043\nBOX-0044');
  });

  it('switches the preview and print to two columns in entry order', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText(/one value per line/i), {
      target: { value: 'LABEL-1\nLABEL-2\nLABEL-3\nLABEL-4\nLABEL-5' },
    });
    const button = screen.getByRole('button', { name: 'Two columns' });
    const squarePreset = screen.getByRole('button', { name: '40 × 40 mm labels' });
    const preview = screen.getByRole('region', { name: 'Barcode preview results' });
    expect(squarePreset.nextElementSibling).toBe(button);

    fireEvent.click(button);

    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(preview).toHaveClass('preview-grid--two-columns');
    expect(screen.getByLabelText('Columns per page')).toHaveValue(2);
    const labels = [...document.querySelectorAll<HTMLElement>('.print-root .print-label')];
    expect(labels.map(label => [
      label.querySelector('.print-text')?.textContent,
      label.style.left,
      label.style.top,
    ])).toEqual([
      ['LABEL-1', '10mm', '10mm'],
      ['LABEL-2', '100mm', '10mm'],
      ['LABEL-3', '10mm', '90mm'],
      ['LABEL-4', '100mm', '90mm'],
      ['LABEL-5', '10mm', '170mm'],
    ]);

    fireEvent.click(squarePreset);
    fireEvent.click(button);
    fireEvent.change(screen.getByLabelText('Paper size'), { target: { value: '4x6' } });
    expect(screen.getByRole('alert')).toHaveTextContent('The label grid does not fit on this page.');
    expect(screen.getByRole('button', { name: /^Print/ })).toBeDisabled();

    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(preview).not.toHaveClass('preview-grid--two-columns');
    expect(screen.getByLabelText('Columns per page')).toHaveValue(1);
    expect(screen.getByRole('button', { name: /^Print/ })).toBeEnabled();
  });

  it('prevents invalid entries from becoming printable barcodes and preserves source line references', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'EAN-13' }));
    fireEvent.change(screen.getByLabelText(/one value per line/i), { target: { value: '\n4006381333930\tInvalid label' } });
    expect(screen.getByText('Line 2')).toBeTruthy();
    expect(document.querySelectorAll('.print-root .print-label')).toHaveLength(0);
  });
});
