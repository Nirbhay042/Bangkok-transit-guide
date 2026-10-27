import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LanguageProvider } from './i18n/LanguageProvider';
import { MetroMapPlanner } from './components/MetroMapPlanner';

const queryClient = new QueryClient();

function TestPage() {
  useEffect(() => {
    const output = document.querySelector<HTMLPreElement>('#test-results');
    const setProgress = (message: string) => {
      if (output) output.textContent = message;
    };
    const choose = async (field: 'from' | 'to', station: string) => {
      const input = document.querySelector<HTMLInputElement>(`#metro-${field}-station`);
      if (!input) throw new Error(`Missing ${field} input`);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, station);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      const optionsSelector = `#metro-${field}-station-list [role="option"]`;
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline) {
        const options = Array.from(document.querySelectorAll<HTMLElement>(optionsSelector));
        const option = options.find((candidate) => candidate.textContent?.toLowerCase().includes(station.toLowerCase()));
        if (option) {
          option.click();
          await new Promise((resolve) => setTimeout(resolve, 200));
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error(`No suggestion for ${station}`);
    };
    const measure = (label: string) => {
      const art = document.querySelector<HTMLElement>('[data-testid="image-bangkok-transit-network"]');
      const svg = art?.querySelector('svg');
      return {
        test: label,
        activeLines: art?.getAttribute('data-active-lines') ?? 'none',
        routePaths: svg?.querySelectorAll('g[data-selected-route-segments] path').length ?? 0,
        endpointCards: svg?.querySelectorAll('g[data-route-endpoint-markers] rect').length ?? 0,
      };
    };
    const run = async () => {
      try {
        await choose('from', 'Ekkamai');
        await choose('to', 'Hua Lamphong');
        await new Promise((resolve) => setTimeout(resolve, 400));
        const results = [measure('Ekkamai → Hua Lamphong')];
        await choose('from', 'Krung Thep Aphiwat');
        await choose('to', 'Taling Chan');
        await new Promise((resolve) => setTimeout(resolve, 400));
        results.push(measure('Krung Thep Aphiwat → Taling Chan'));
        setProgress(JSON.stringify(results, null, 2));
      } catch (error) {
        setProgress(`Visual check failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    };
    void run();
  }, []);

  return (
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <MetroMapPlanner />
      </QueryClientProvider>
    </LanguageProvider>
  );
}

createRoot(document.querySelector('#root')!).render(<TestPage />);
