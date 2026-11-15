import { Dialog } from './Dialog.jsx';
import { getInstallPlatform } from '../lib/installPrompt.js';

function InstallSteps({ platform }) {
  if (platform === 'ios') {
    return (
      <ol className="install-guide__steps">
        <li>To stran odpri v Safariju.</li>
        <li>Tapni ikono za deljenje in izberi »Dodaj na začetni zaslon«.</li>
        <li>Vklopi »Odpri kot spletno aplikacijo«, če se prikaže, nato tapni »Dodaj«.</li>
      </ol>
    );
  }

  if (platform === 'android') {
    return (
      <ol className="install-guide__steps">
        <li>To stran odpri v Chromu.</li>
        <li>
          Tapni meni ⋮ in izberi »Dodaj na začetni zaslon« ali »Namesti in ustvari bližnjico«.
        </li>
        <li>Potrdi z »Dodaj« ali »Namesti«.</li>
      </ol>
    );
  }

  return (
    <div className="install-guide__platforms">
      <section>
        <h3>iPhone ali iPad</h3>
        <InstallSteps platform="ios" />
      </section>
      <section>
        <h3>Android</h3>
        <InstallSteps platform="android" />
      </section>
    </div>
  );
}

export function InstallShortcutDialog({ onClose }) {
  const platform = getInstallPlatform(window.navigator);

  return (
    <Dialog
      title="Sprobaj Znam kot aplikacijo"
      description="Dodaj Znam na začetni zaslon in ga odpri z enim dotikom."
      cancelLabel="Razumem"
      confirmLabel={null}
      role="dialog"
      className="install-guide"
      onCancel={onClose}
    >
      <InstallSteps platform={platform} />
    </Dialog>
  );
}
