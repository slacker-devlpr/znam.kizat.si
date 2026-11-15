import { Dialog } from './Dialog.jsx';

function InstallSteps() {
  return (
    <ol className="install-guide__steps">
      <li>To stran odpri v Safariju.</li>
      <li>Tapni ikono za deljenje in izberi »Dodaj na začetni zaslon«.</li>
      <li>Vklopi »Odpri kot spletno aplikacijo«, če se prikaže, nato tapni »Dodaj«.</li>
    </ol>
  );
}

export function InstallShortcutDialog({ onClose }) {
  return (
    <Dialog
      title="Sprobaj Znam kot aplikacijo"
      description="Dodaj Znam na začetni zaslon in ga odpri z enim dotikom."
      cancelLabel="Razumem"
      cancelButtonClassName="btn--primary"
      confirmLabel={null}
      role="dialog"
      className="install-guide"
      onCancel={onClose}
    >
      <InstallSteps />
    </Dialog>
  );
}
