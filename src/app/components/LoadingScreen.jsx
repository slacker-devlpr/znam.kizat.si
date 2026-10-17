// Enoten zaslon za nalaganje brez vidnega besedila.
// Uporabljata ga App (preverjanje seje) in AppShell (branje kompletov).
export function LoadingScreen() {
  return (
    <div className="app">
      <div className="app-state" role="status" aria-label="Nalaganje">
        <span className="app-state__spinner" aria-hidden="true" />
      </div>
    </div>
  );
}
