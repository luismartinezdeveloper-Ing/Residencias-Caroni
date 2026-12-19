import React from 'react';
import { useIntl } from 'react-intl';
import { Calendar, Mail, MapPin, MessageSquare, ArrowRight, ShieldCheck, Clock } from 'lucide-react';
import { BRAND_INFO } from '../../data/brandData';
import { CaroniIsotype } from '../ui/CaroniIsotype';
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
    <section id="contacto" tabIndex={-1} className="w-full bg-[#1B1813] text-[#EFEBE0] py-14 sm:py-20 lg:py-24 border-t border-[#8C7452]/40 relative overflow-hidden">
      {/* Background Architectural Grid Pattern */}
      <div 
        className="absolute inset-0 opacity-[0.03] pointer-events-none" 
        style={{ 
          backgroundImage: 'radial-gradient(#FAF9F6 1px, transparent 1px)', 
          backgroundSize: '24px 24px' 
        }} 
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
          
          {/* Left Column: Brand Message & Exclusivity Statement */}
          <div className="lg:col-span-7 space-y-5 sm:space-y-6">
            <div className="flex items-center space-x-3">
              <span className="w-6 h-[1px] bg-[#8C7452]" aria-hidden="true" />
              <span className="font-meta text-[10px] sm:text-[11px] tracking-[0.22em] text-[#C9A86A] uppercase font-semibold">
                {intl.formatMessage({ id: 'cta.eyebrow' })}
              </span>
            </div>

            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-[#FAF9F6] font-normal leading-[1.14] tracking-tight [text-wrap:balance]">
              {intl.formatMessage({ id: 'cta.heading' })}
            </h2>

            <p className="font-sans text-sm sm:text-[15px] text-[#C9C4B5] leading-relaxed max-w-2xl font-light">
              {intl.formatMessage({ id: 'cta.bodyPrefix' })}{' '}
              <strong className="text-white font-medium">Residencias Caroní</strong>{' '}
              {intl.formatMessage({ id: 'cta.bodyMiddle' })}{' '}
              <strong className="text-white font-medium">Añil Arquitectura</strong>
              {intl.formatMessage({ id: 'cta.bodySuffix' })}
            </p>

            {/* Key Project Facts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="bg-[#FAF9F6]/5 border border-[#FAF9F6]/10 px-3.5 py-3 rounded-xl flex items-center space-x-3">
                <ShieldCheck className="w-4 h-4 text-[#C9A86A] shrink-0" aria-hidden="true" />
                <span className="font-meta text-[10px] text-[#EFEBE0]/90 tracking-[0.14em] uppercase leading-snug">
                  {intl.formatMessage({ id: 'cta.badge.units' })}
                </span>
              </div>
              <div className="bg-[#FAF9F6]/5 border border-[#FAF9F6]/10 px-3.5 py-3 rounded-xl flex items-center space-x-3">
                <MapPin className="w-4 h-4 text-[#C9A86A] shrink-0" aria-hidden="true" />
                <span className="font-meta text-[10px] text-[#EFEBE0]/90 tracking-[0.14em] uppercase leading-snug">
                  {intl.formatMessage({ id: 'cta.badge.location' })}
                </span>
              </div>
              <div className="bg-[#FAF9F6]/5 border border-[#FAF9F6]/10 px-3.5 py-3 rounded-xl flex items-center space-x-3">
                <Clock className="w-4 h-4 text-[#C9A86A] shrink-0" aria-hidden="true" />
                <span className="font-meta text-[10px] text-[#EFEBE0]/90 tracking-[0.14em] uppercase leading-snug">
                  {intl.formatMessage(
                    { id: 'cta.badge.delivery' },
                    { delivery: BRAND_INFO.delivery }
                  )}
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Direct Advisory Action Card */}
          <div className="lg:col-span-5">
            <div className="bg-[#24201A] border border-[#8C7452]/40 rounded-2xl p-5 sm:p-8 space-y-6 shadow-2xl relative">
              <div className="flex items-center justify-between gap-3 border-b border-[#FAF9F6]/10 pb-4">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-display text-lg sm:text-xl text-[#FAF9F6]">
                    {intl.formatMessage({ id: 'cta.card.title' })}
                  </div>
                  <div className="font-meta text-[10px] text-[#9E9788] tracking-[0.18em] uppercase truncate">
                    {intl.formatMessage({ id: 'cta.card.subtitle' })}
                  </div>
                </div>
                <CaroniIsotype size={28} color="#8C7452" className="shrink-0" />
              </div>

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    trackConversionEvent('cta_schedule_click', { section: 'contacto' });
                    onRequestVisit();
                  }}
                  className="btn-apple bg-[#C9A86A] hover:bg-[#DEC38F] text-[#14120E] w-full min-h-[46px] font-meta text-[11px] uppercase tracking-widest py-3.5 px-5 font-bold"
                >
                  <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{intl.formatMessage({ id: 'cta.button.schedule' })}</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>

                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackConversionEvent('cta_whatsapp_click', { section: 'contacto' })}
                    className="btn-apple btn-apple-glass-dark w-full min-h-[44px] font-meta text-[10.5px] uppercase tracking-wider py-3 px-4"
                  >
                    <MessageSquare className="w-4 h-4 text-[#C9A86A] shrink-0" aria-hidden="true" />
                    <span>{intl.formatMessage({ id: 'cta.button.whatsapp' })}</span>
                  </a>
                )}
                {isAccredited ? (
                  <p role="status" className="text-center text-sm">{intl.formatMessage({ id: 'dossier.success' })}</p>
                ) : (
                  <button type="button" onClick={onOpenDossier} className="w-full min-h-11 cursor-pointer text-sm underline underline-offset-4">
                    {intl.formatMessage({ id: 'cta.button.dossier' })}
                  </button>
                )}
              </div>

              {/* Direct Institutional Information */}
              <div className="pt-4 border-t border-[#FAF9F6]/10 space-y-2.5 text-xs font-sans text-[#9E9788]">
                <div className="flex items-start space-x-2.5">
                  <MapPin className="w-3.5 h-3.5 text-[#C9A86A] shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="text-[#C9C4B5] leading-relaxed">{BRAND_INFO.location}</span>
                </div>
                <div className="flex items-center space-x-2.5">
                  <Mail className="w-3.5 h-3.5 text-[#C9A86A] shrink-0" aria-hidden="true" />
                  <a href={'mailto:' + BRAND_INFO.contactEmail} className="inline-flex items-center min-h-11 text-[#C9C4B5] hover:text-white transition-colors cursor-pointer break-all">
                    {BRAND_INFO.contactEmail}
                  </a>
                </div>
              </div>

              <div className="text-center pt-1">
                <span className="font-meta text-[10px] text-[#9E9788] tracking-[0.16em] uppercase leading-relaxed block">
                  {intl.formatMessage({ id: 'cta.hours' })}
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};
