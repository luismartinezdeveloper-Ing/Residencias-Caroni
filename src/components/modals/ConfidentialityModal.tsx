import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { useConfidentiality } from '../../context/ConfidentialityContext';
import { PrivateDialog, PrivateField } from './PrivateDialog';

export function ConfidentialityModal() {
  const { closeAuthModal, authenticate } = useConfidentiality();
  const { formatMessage } = useIntl();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    const code = String(form.get('code')).trim();
    if (!name || !code) {
      setError('dossier.missing');
      return;
    }
    setError('');
    setPending(true);
    if (!await authenticate(name, code, String(form.get('org')))) {
      setError('dossier.failed');
      setPending(false);
    }
  }

  return (
    <PrivateDialog title={formatMessage({ id: 'dossier.title' })} onClose={closeAuthModal}>
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <p>{formatMessage({ id: 'dossier.intro' })}</p>
        <PrivateField name="name" autoComplete="name" required label={formatMessage({ id: 'dialog.name' })} />
        <PrivateField name="org" autoComplete="organization" label={formatMessage({ id: 'dossier.org' })} />
        <PrivateField name="code" autoComplete="off" required label={formatMessage({ id: 'dossier.code' })} />
        {error && <p role="alert" className="text-red-800">{formatMessage({ id: error })}</p>}
        <button type="submit" disabled={pending} className="btn-apple btn-apple-ink w-full min-h-12">
          {formatMessage({ id: pending ? 'dialog.pending' : 'dossier.verify' })}
        </button>
      </form>
    </PrivateDialog>
  );
}
