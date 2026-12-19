import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { BRAND_INFO } from '../../data/brandData';
import { trackResidenceStep } from '../../services/analyticsService';
import type { UnitData } from '../../types/brand';
import { validateEmailAddress, validateFullName, validatePhoneNumber } from '../../utils/leadValidation';
import { PrivateDialog, PrivateField } from './PrivateDialog';

interface VisitModalProps {
  unit?: UnitData;
  onClose: () => void;
}

export default function VisitModal({ unit, onClose }: VisitModalProps) {
  const { formatMessage, locale } = useIntl();
  const [status, setStatus] = useState<'idle' | 'pending' | 'sent'>('idle');
  const [error, setError] = useState('');

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = validateFullName(String(form.get('name')));
    const email = validateEmailAddress(String(form.get('email')));
    const countryCode = String(form.get('countryCode')).trim().replace(/^\+?/, '+');
    const phone = validatePhoneNumber(String(form.get('phone')), countryCode);
    if (!name.isValid) return setError('dialog.invalidName');
    if (!email.isValid) return setError('visit.invalidEmail');
    if (!/^\+[1-9]\d{0,2}$/.test(countryCode) || !phone.isValid) return setError('visit.invalidPhone');

    setError('');
    setStatus('pending');
    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: name.sanitizedValue,
          email: email.sanitizedValue,
          phone: phone.sanitizedValue,
          countryCode,
          interestType: 'private_visit',
          unitInterest: unit?.name ?? BRAND_INFO.name,
          source: 'Private visit · ' + locale,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!response.ok || !(await response.json()).success) throw new Error('Visit not confirmed');
      setStatus('sent');
    } catch {
      setError('visit.failed');
      setStatus('idle');
      return;
    }
    if (unit) trackResidenceStep('residence_visit_requested', locale, unit.id);
  }

  return (
    <PrivateDialog title={formatMessage({ id: 'cta.button.schedule' })} onClose={onClose}>
      {status === 'sent' ? (
        <p role="status">{formatMessage({ id: 'visit.success' })}</p>
      ) : (
        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          {unit && <p className="font-medium">{formatMessage({ id: 'catalog.name.' + unit.code })}</p>}
          <p>{formatMessage({ id: 'visit.intro' })}</p>
          <PrivateField name="name" autoComplete="name" required maxLength={120} label={formatMessage({ id: 'dialog.name' })} />
          <PrivateField name="email" type="email" autoComplete="email" required maxLength={254} label={formatMessage({ id: 'visit.email' })} />
          <div className="grid grid-cols-[6rem_1fr] gap-3">
            <PrivateField name="countryCode" type="tel" autoComplete="tel-country-code" required maxLength={4} defaultValue="+58" label={formatMessage({ id: 'visit.code' })} />
            <PrivateField name="phone" type="tel" autoComplete="tel-national" required maxLength={32} label={formatMessage({ id: 'visit.phone' })} />
          </div>
          {error && (
            <p role="alert" className="text-red-800">
              {formatMessage({ id: error })}{' '}
              {error === 'visit.failed' && <a href={'mailto:' + BRAND_INFO.contactEmail} className="underline">{BRAND_INFO.contactEmail}</a>}
            </p>
          )}
          <button type="submit" disabled={status === 'pending'} className="btn-apple btn-apple-ink w-full min-h-12">
            {formatMessage({ id: status === 'pending' ? 'dialog.pending' : 'visit.send' })}
          </button>
        </form>
      )}
    </PrivateDialog>
  );
}
