import { useEffect, useState } from 'react';

// Start in the theme the OS asks for; fall back to light where matchMedia is missing.
function prefersDark() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

export default function App() {
  const [count, setCount] = useState(0);
  const [dark, setDark] = useState(prefersDark);

  // The theme lives on <html> so the whole page, including the body background, follows it.
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  return (
    <div className="app">
      <header className="header">
        <h1>Hello UI</h1>
        {/* Fixed label + aria-pressed: screen readers announce "Dark mode, toggle button, pressed". */}
        <button
          type="button"
          className="theme-toggle"
          aria-pressed={dark}
          onClick={() => setDark((d) => !d)}
        >
          <span aria-hidden="true">{dark ? '☾' : '☀'}</span> Dark mode
        </button>
      </header>
      <main className="content">
        <button type="button" className="counter" onClick={() => setCount((c) => c + 1)}>
          Count is {count}
        </button>
      </main>
    </div>
  );
}
