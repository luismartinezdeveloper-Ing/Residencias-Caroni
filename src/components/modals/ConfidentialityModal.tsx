import React, { useId, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, FileText, CheckCircle2, Building } from 'lucide-react';
import { useConfidentiality } from '../../context/ConfidentialityContext';
import { useModalA11y } from '../../hooks/useModalA11y';

export const ConfidentialityModal: React.FC = () => {
  const { isAuthModalOpen, closeAuthModal, authenticate } = useConfidentiality();
  const titleId = useId();
  const panelRef = useModalA11y<HTMLDivElement>(isAuthModalOpen, closeAuthModal);
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [successMode, setSuccessMode] = useState(false);

  if (!isAuthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Por favor indique su nombre o el titular para la atención privada.');
      return;
    }

    const success = await authenticate(name, code, org);
    if (success) {
      setSuccessMode(true);
      setTimeout(() => {
        setSuccessMode(false);
      }, 1000);
    } else {
      setError('Código no reconocido. Verifique su código o registre sus datos para solicitar acceso.');
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-[#0A0908]/75 backdrop-blur-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) closeAuthModal();
        }}
      >
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-lg bg-[#FAF8F5] border border-[#C9C4B5] rounded-2xl sm:rounded-3xl shadow-[0_24px_80px_rgba(27,24,19,0.35)] p-5 sm:p-8 max-h-[92dvh] overflow-y-auto overscroll-contain"
        >
          {/* Subtle Golden Hairline Top */}
          <div className="absolute top-0 left-1/4 right-1/4 h-[2px] bg-gradient-to-r from-transparent via-[#8C7452] to-transparent" />

          {/* Close button */}
          <button
            type="button"
            onClick={closeAuthModal}
            className="absolute top-3.5 right-3.5 w-10 h-10 flex items-center justify-center rounded-full text-[#8C8678] hover:text-[#1B1813] hover:bg-[#1B1813]/5 transition-colors cursor-pointer"
            aria-label="Cerrar"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="flex items-center space-x-3 mb-6 border-b border-[#C9C4B5] pb-4 pr-10">
            <div className="w-9 h-9 rounded-full bg-[#1B1813] text-[#EFEBE0] flex items-center justify-center shrink-0">
              <Building className="w-4 h-4 text-[#8C7452]" />
            </div>
            <div className="min-w-0">
              <span className="font-meta text-[10px] tracking-widest text-[#8C7452] uppercase block">
                Atención Privada
              </span>
              <h2 id={titleId} className="font-serif text-xl sm:text-2xl text-[#1B1813] font-normal leading-snug">
                Solicitud de Información & Cita Privada
              </h2>
            </div>
          </div>

          {successMode ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#8C7452]/20 text-[#8C7452] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <p className="font-serif text-lg text-[#1B1813]">Acceso concedido exitosamente</p>
              <p className="font-meta text-xs text-[#8C8678]">
                Cargando el generador de Carta de Intención de Reserva y presentación técnica...
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs sm:text-[13px] text-[#8C8678] font-sans leading-relaxed mb-6">
                Para coordinar una reunión privada con la dirección de <strong className="text-[#1B1813]">Añil Arquitectura</strong> o conocer las residencias disponibles, ingrese sus datos de contacto o su código de invitación privada.
              </p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block font-meta text-[10.5px] uppercase tracking-wider text-[#1B1813] mb-1">
                    Nombre del Titular o Representante *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Familia Rodríguez / Dr. Carlos Mendoza"
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#C9C4B5] px-3.5 py-2.5 text-base sm:text-xs text-[#1B1813] focus:outline-hidden focus:border-[#8C7452] transition-colors rounded-xl"
                  />
                </div>

                <div>
                  <label className="block font-meta text-[10.5px] uppercase tracking-wider text-[#1B1813] mb-1">
                    Empresa o Razón Social (Opcional)
                  </label>
                  <input
                    type="text"
                    value={org}
                    onChange={(e) => setOrg(e.target.value)}
                    placeholder="Ej. Inversiones Altamira C.A."
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#C9C4B5] px-3.5 py-2.5 text-base sm:text-xs text-[#1B1813] focus:outline-hidden focus:border-[#8C7452] transition-colors rounded-xl"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-meta text-[10.5px] uppercase tracking-wider text-[#1B1813]">
                      Código de Invitación Privada
                    </label>
                    <span className="font-meta text-[10px] text-[#8C7452]">
                      (Opcional)
                    </span>
                  </div>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Ingrese su código de invitación"
                    className="w-full min-h-[44px] bg-[#FFFFFF] border border-[#C9C4B5] px-3.5 py-2.5 text-base sm:text-xs font-mono tracking-wider text-[#1B1813] uppercase focus:outline-hidden focus:border-[#8C7452] transition-colors rounded-xl"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-[11px] text-[#8C7452] font-meta bg-[#EFEBE0] p-3 rounded-xl border border-[#8C7452]/40">
                    {error}
                  </p>
                )}

                <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="submit"
                    className="btn-apple btn-apple-ink flex-1 min-h-[46px] py-3 px-4 font-meta text-[11px] uppercase tracking-widest"
                  >
                    <span>Ver Información y Precios Privados</span>
                    <span>→</span>
                  </button>
                </div>
              </form>

              <div className="mt-6 pt-4 border-t border-[#C9C4B5]/60 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-meta text-[#8C8678]">
                <span className="flex items-center space-x-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#8C7452] shrink-0" />
                  <span>Confidencialidad y Atención Personalizada</span>
                </span>
                <span>Altamira · Caracas</span>
              </div>
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
