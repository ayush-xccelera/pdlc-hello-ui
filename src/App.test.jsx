import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

function setup() {
  const user = userEvent.setup();
  render(<App />);
  return { user, input: screen.getByLabelText('Price') };
}

describe('App', () => {
  it('ST-001 AC-1: typing a price shows the 15% discount and the price after discount', async () => {
    const { user, input } = setup();
    await user.type(input, '200');
    expect(screen.getByTestId('discount')).toHaveTextContent('−30.00');
    expect(screen.getByTestId('final')).toHaveTextContent('170.00');
  });

  it('ST-001 AC-2: updates as the price changes, with cent rounding', async () => {
    const { user, input } = setup();
    await user.type(input, '99.99');
    expect(screen.getByTestId('discount')).toHaveTextContent('−15.00');
    expect(screen.getByTestId('final')).toHaveTextContent('84.99');
  });

  it('ST-001 AC-3: accepts a comma as the decimal separator', async () => {
    const { user, input } = setup();
    await user.type(input, '12,50');
    expect(screen.getByTestId('final')).toHaveTextContent('10.62');
    expect(screen.getByTestId('discount')).toHaveTextContent('−1.88');
  });

  it('ST-002 AC-1: an empty field shows no result and no error', () => {
    const { input } = setup();
    expect(screen.queryByTestId('final')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('ST-002 AC-2: invalid input shows an error instead of a result', async () => {
    const { user, input } = setup();
    await user.type(input, '-5');
    expect(screen.queryByTestId('final')).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(/enter a number like 199\.99/i);
  });

  it('ST-002 AC-3: Clear empties the field and the result', async () => {
    const { user, input } = setup();
    await user.type(input, '50');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input).toHaveValue('');
    expect(screen.queryByTestId('final')).not.toBeInTheDocument();
  });

  it('ST-003 AC-1: phone-friendly field: decimal keypad, labelled, result announced', () => {
    const { input } = setup();
    expect(input).toHaveAttribute('inputmode', 'decimal');
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('heading', { level: 1, name: '15% Discount' })).toBeInTheDocument();
    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});
