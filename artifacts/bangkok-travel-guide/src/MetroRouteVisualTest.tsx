import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider } from './i18n/LanguageProvider';
import { MetroMapPlanner } from './components/MetroMapPlanner';

function TestPage() {
  useEffect(() => {
    const output = document.querySelector<HTMLPreElement>('#test-results');
    const setOutput = (text: string) => { if (output) output.textContent = text; };
    const choose = async (field: 'from' | 'to', station: string) => {
      const input = document.querySelector<HTMLInputElement>(`#metro-${field}-station`);
      if (!input) throw new Error(`Missing ${field} input`);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, station);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        const options = Array.from(document.querySelectorAll<HTMLElement>(`#metro-${field}-station-list [role="option"]`));
        const option = options.find((item) => item.textContent?.toLowerCase().includes(station.toLowerCase()));
        if (option) {
          option.click();
          await new Promise((resolve) => setTimeout(resolve, 250));
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(`Suggestion not found for ${station}`);
    };
    const measure = (label: string) => {
      const art = document.querySelector<HTMLElement>('[data-testid="image-bangkok-transit-network"]');
      const svg = art?.querySelector('svg');
      return {
        route: label,
        lines: art?.getAttribute('data-active-lines') ?? 'none',
        paths: svg?.querySelectorAll('g[data-selected-route-segments] path').length ?? 0,
        endpoints: svg?.querySelectorAll('g[data-route-endpoint-markers] rect').length ?? 0,
      };
    };
    void (async () => {
      try {
        await choose('from', 'Ekkamai');
        await choose('to', 'Hua Lamphong');
        await new Promise((resolve) => setTimeout(resolve, 300));
        const results = [measure('Ekkamai → Hua Lamphong')];
        await choose('from', 'Krung Thep Aphiwat');
        await choose('to', 'Taling Chan');
        await new Promise((resolve) => setTimeout(resolve, 300));
        results.push(measure('Krung Thep Aphiwat → Taling Chan'));
        setOutput(JSON.stringify(results, null, 2));
      } catch (error) {
        setOutput(`Test error: ${error instanceof Error ? error.message : String(error)}`);
      }
    })();
  }, []);

  return <LanguageProvider><QueryClientProvider client={new QueryClient()}><MetroMapPlanner /></QueryClientProvider></LanguageProvider>;
}

createRoot(document.querySelector('#root')!).render(<TestPage />);
