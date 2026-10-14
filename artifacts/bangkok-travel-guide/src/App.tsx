import { Route, Switch } from 'wouter';
import Home from './pages/Home';

function NotFound() {
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#f3efdf', color: '#28574f', textAlign: 'center' }}>
      <div>
        <p style={{ font: '11px var(--app-font-mono)', letterSpacing: '.12em', color: '#bd704e' }}>A WRONG TURN</p>
        <h1 style={{ font: '500 42px var(--app-font-serif)' }}>This page isn’t on the map.</h1>
        <a href="/" style={{ color: '#28574f' }}>Back to the Bangkok guide</a>
      </div>
    </main>
  );
}

function App() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default App;
