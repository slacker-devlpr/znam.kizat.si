// Enoten zaslon za nalaganje brez vidnega besedila.
// Uporabljata ga App (preverjanje seje) in AppShell (branje kompletov).
import { Spinner } from './Spinner.jsx';

export function LoadingScreen() {
  return (
    <div className="app">
      <div className="app-state">
        <Spinner size="md" />
      </div>
    </div>
  );
}
