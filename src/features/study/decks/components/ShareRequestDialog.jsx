import { useState } from 'react';
import { Dialog } from '../../shared/components/Dialog.jsx';

// Pojavno okno, ki prejemnika vpraša, ali sprejme deljen komplet.
export function ShareRequestDialog({ request, onRespond }) {
  const [busy, setBusy] = useState(false);

  const respond = async (accept) => {
    if (busy) return;
    setBusy(true);
    try {
      await onRespond(request.id, accept);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Nova zahteva za deljenje"
      description={`${request.fromEmail} ti želi deliti komplet »${request.deckName}«.`}
      confirmLabel={busy ? 'Sprejemam …' : 'Sprejmi'}
      cancelLabel="Zavrni"
      dismissable={false}
      onConfirm={() => respond(true)}
      onCancel={() => respond(false)}
    />
  );
}
