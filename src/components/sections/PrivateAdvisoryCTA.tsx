import React from 'react';
import { useIntl } from 'react-intl';
import { Mail, MapPin, MessageSquare, ArrowUpRight } from 'lucide-react';
import { BRAND_INFO } from '../../data/brandData';
import { trackConversionEvent } from '../../services/analyticsService';
import { useConfidentiality } from '../../context/ConfidentialityContext';

interface PrivateAdvisoryCTAProps {
  onRequestVisit: () => void;
  onOpenDossier: () => void;
}

export const PrivateAdvisoryCTA: React.FC<PrivateAdvisoryCTAProps> = ({ onRequestVisit, onOpenDossier }) => {
  const intl = useIntl();
  const { isAccredited } = useConfidentiality();
  const number = (import.meta.env.VITE_WHATSAPP_NUMBER ?? BRAND_INFO.contactWhatsApp).trim().replace(/^\+/, '');
  const whatsapp = number && /^[1-9]\d{7,14}$/.test(number)
    ? `https://wa.me/${number}?text=${encodeURIComponent(intl.formatMessage({ id: 'cta.whatsappText' }))}`
    : null;

  return (
    <section id="contacto" tabIndex={-1} className="grid lg:grid-cols-2 bg-[#1B1813] text-[#FAF9F6]">
      <div className="relative aspect-video max-lg:landscape:order-last lg:aspect-auto">
        <img
          loading="lazy"
          src="/imagen/exterior/caroni-noche-800.webp"
          srcSet="/imagen/exterior/caroni-noche-800.webp 800w, /imagen/exterior/caroni-noche-1600.webp 1600w"
          sizes="(min-width: 1024px) 50vw, 100vw"
          alt={intl.formatMessage({ id: 'project.night' })}
          className="absolute inset-0 size-full object-cover"
        />
      </div>
      <div className="py-12 max-lg:landscape:pt-5 lg:py-16 px-[5vw] self-center max-w-3xl">
        <p className="chapter text-[#D8C29F]">05 · {intl.formatMessage({ id: 'header.nav.contacto' })}</p>
        <h2 className="chapter-title mt-6 max-lg:landscape:mt-3 max-lg:landscape:text-3xl">{intl.formatMessage({ id: 'cta.heading' })}</h2>
        <p className="mt-5 text-[15px] text-[#EFEBE0] leading-relaxed">{intl.formatMessage({ id: 'cta.body' })}</p>
        <p className="mt-4 text-xs text-[#D8C29F]">
          {intl.formatMessage({ id: 'cta.badge.units' })} · {intl.formatMessage({ id: 'cta.badge.location' })} ·{' '}
          {intl.formatMessage({ id: 'cta.badge.delivery' }, { delivery: BRAND_INFO.delivery })}
        </p>
        <div className="my-7 max-lg:landscape:mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <button type="button"
            onClick={() => {
              trackConversionEvent('cta_schedule_click', { section: 'contacto' });
              onRequestVisit();
            }}
            className="flex items-center justify-center gap-4 px-6 min-h-13 bg-[#FAF9F6] text-[#1B1813] cursor-pointer hover:bg-[#EFEBE0] font-medium">
            {intl.formatMessage({ id: 'cta.button.schedule' })} <ArrowUpRight aria-hidden="true" size={17} />
          </button>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer"
              onClick={() => trackConversionEvent('cta_whatsapp_click', { section: 'contacto' })}
              className="flex gap-2 items-center min-h-11 hover:text-[#D8C29F]">
              <MessageSquare aria-hidden="true" size={16} /> {intl.formatMessage({ id: 'cta.button.whatsapp' })}
            </a>
          )}
        </div>
        <address className="border-t border-[#8C7452]/60 pt-5 text-sm text-[#EFEBE0] not-italic">
          <p className="font-serif text-2xl text-white mb-3">Añil Arquitectura</p>
          <p className="flex items-start gap-3">
            <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> {BRAND_INFO.location}
          </p>
          <a href={'mailto:' + BRAND_INFO.contactEmail} className="inline-flex gap-3 items-center min-h-11 hover:text-[#D8C29F]">
            <Mail size={16} aria-hidden="true" />{BRAND_INFO.contactEmail}
          </a>
          <p className="text-xs text-[#C9C4B5]">{intl.formatMessage({ id: 'cta.hours' })}</p>
        </address>
        {isAccredited ? (
          <p role="status" className="mt-3 text-sm">{intl.formatMessage({ id: 'dossier.success' })}</p>
        ) : (
          <button type="button" onClick={onOpenDossier} className="mt-3 min-h-11 cursor-pointer text-sm underline underline-offset-4 hover:text-[#D8C29F]">
            {intl.formatMessage({ id: 'cta.button.dossier' })}
          </button>
        )}
      </div>
    </section>
  );
};
