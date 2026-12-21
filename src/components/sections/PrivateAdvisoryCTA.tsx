import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useIntl } from 'react-intl';
import { Mail, MapPin, MessageSquare, ArrowUpRight } from 'lucide-react';
import { BRAND_INFO } from '../../data/brandData';
import { trackConversionEvent } from '../../services/analyticsService';
import { useConfidentiality } from '../../context/ConfidentialityContext';

interface PrivateAdvisoryCTAProps {
  reduced: boolean;
  onRequestVisit: () => void;
  onOpenDossier: () => void;
}

export const PrivateAdvisoryCTA: React.FC<PrivateAdvisoryCTAProps> = ({ reduced, onRequestVisit, onOpenDossier }) => {
  const intl = useIntl();
  const night = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: night, offset: ['start end', 'start 20%'] });
  const scale = useTransform(scrollYProgress, [0, 1], [1.22, 1]);
  const { isAccredited } = useConfidentiality();
  const number = (import.meta.env.VITE_WHATSAPP_NUMBER ?? BRAND_INFO.contactWhatsApp).trim().replace(/^\+/, '');
  const whatsapp = number && /^[1-9]\d{7,14}$/.test(number)
    ? `https://wa.me/${number}?text=${encodeURIComponent(intl.formatMessage({ id: 'cta.whatsappText' }))}`
    : null;

  return (
    <section id="contacto" tabIndex={-1} aria-labelledby="contact-title" className="bg-[#1B1813] text-[#FAF9F6]">
      <div ref={night} className="relative isolate flex flex-col justify-end min-h-[calc(100svh-5rem)] overflow-hidden px-[5vw] pt-[36svh] pb-10 [@media(max-height:620px)]:pt-16 landscape:pt-6 landscape:pb-6 lg:pb-14">
        <motion.img
          loading="lazy"
          src="/imagen/exterior/caroni-noche-800.webp"
          srcSet="/imagen/exterior/caroni-noche-800.webp 800w, /imagen/exterior/caroni-noche-1600.webp 1600w"
          sizes="max(100vw, 175svh)"
          alt={intl.formatMessage({ id: 'project.night' })}
          className="absolute inset-0 -z-20 size-full object-cover object-[46%_20%]"
          style={{ scale: reduced ? 1 : scale }}
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1B1813] via-black/45 to-transparent landscape:bg-gradient-to-r landscape:from-black/85 landscape:via-black/40 landscape:to-transparent" />
        <p className="chapter text-white">06 · {intl.formatMessage({ id: 'header.nav.contacto' })}</p>
        <h2 id="contact-title" className="mt-4 max-w-[16ch] text-[clamp(2.75rem,min(12vw,11svh),7.5rem)] leading-[0.96] tracking-[-0.04em] max-lg:landscape:max-w-none max-lg:landscape:mt-3 max-lg:landscape:text-4xl">{intl.formatMessage({ id: 'cta.heading' })}</h2>
        <p className="mt-4 max-w-md text-sm sm:text-base leading-relaxed text-pretty">{intl.formatMessage({ id: 'cta.body' })}</p>
        <div className="mt-7 max-lg:landscape:mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <button type="button"
            onClick={() => {
              trackConversionEvent('cta_schedule_click', { section: 'contacto' });
              onRequestVisit();
            }}
            className="btn-apple btn-apple-glass gap-4 px-6 min-h-13">
            {intl.formatMessage({ id: 'cta.button.schedule' })} <ArrowUpRight aria-hidden="true" size={17} />
          </button>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener noreferrer"
              onClick={() => trackConversionEvent('cta_whatsapp_click', { section: 'contacto' })}
              className="btn-apple btn-apple-glass-dark px-5 min-h-13">
              <MessageSquare aria-hidden="true" size={16} /> {intl.formatMessage({ id: 'cta.button.whatsapp' })}
            </a>
          )}
        </div>
      </div>
      <div className="mx-[5vw] border-t border-[#8C7452]/60 py-9 grid gap-6 md:grid-cols-2 md:items-center">
        <address className="text-sm text-[#EFEBE0] not-italic">
          <p className="font-serif text-2xl text-white mb-3">Añil Arquitectura</p>
          <p className="flex items-start gap-3">
            <MapPin size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> {BRAND_INFO.location}
          </p>
          <a href={'mailto:' + BRAND_INFO.contactEmail} className="inline-flex gap-3 items-center min-h-11 hover:text-[#D8C29F]">
            <Mail size={16} aria-hidden="true" />{BRAND_INFO.contactEmail}
          </a>
          <p className="text-xs text-[#C9C4B5]">{intl.formatMessage({ id: 'cta.hours' })}</p>
        </address>
        <div className="md:text-right pr-12">
          <p className="text-xs text-[#D8C29F] leading-relaxed text-balance">
            {intl.formatMessage({ id: 'cta.badge.units' })} · {intl.formatMessage({ id: 'cta.badge.location' })} ·{' '}
            {intl.formatMessage({ id: 'cta.badge.delivery' }, { delivery: BRAND_INFO.delivery })}
          </p>
          {isAccredited ? (
            <p role="status" className="mt-3 text-sm">{intl.formatMessage({ id: 'dossier.success' })}</p>
          ) : (
            <button type="button" onClick={onOpenDossier} className="btn-apple btn-apple-glass-dark mt-3 min-h-11 px-5 text-sm">
              {intl.formatMessage({ id: 'cta.button.dossier' })}
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
