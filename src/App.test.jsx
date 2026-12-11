import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from './App.jsx';

describe('App', () => {
  it('ST-001: shows the header', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: 'Hello UI' })).toBeInTheDocument();
  });

  it('ST-002: counter starts at 0 and goes up by 1 on each click', async () => {
    const user = userEvent.setup();
    render(<App />);
    const counter = screen.getByRole('button', { name: 'Count is 0' });
    await user.click(counter);
    await user.click(counter);
    expect(counter).toHaveTextContent('Count is 2');
  });

  it('ST-003: dark-mode toggle switches the page theme and back', async () => {
    const user = userEvent.setup();
    render(<App />);
    const toggle = screen.getByRole('button', { name: 'Dark mode' });
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await user.click(toggle);
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });
});
