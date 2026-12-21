import React, { useId, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useModalA11y } from '../../hooks/useModalA11y';
import { Lock, Unlock, ShieldCheck, X, Sparkles, CheckCircle2, Building, Send, KeyRound, ExternalLink, Settings, Smartphone, Mail, User } from 'lucide-react';
import { useConfidentiality } from '../../context/ConfidentialityContext';
import { submitLeadToGoogleSheets } from '../../services/leadService';
import { CaroniIsotype } from '../ui/CaroniIsotype';
import { useIntl } from 'react-intl';
import { UNITS_DATA } from '../../data/brandData';
import type { UnitData } from '../../types/brand';

import { validateFullName, validateEmailAddress, validatePhoneNumber } from '../../utils/leadValidation';
import { trackConversionEvent } from '../../services/analyticsService';

interface LeadGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUnlocked: (unit?: UnitData) => void;
  selectedUnit?: UnitData;
}

const COUNTRY_CODES = [
  { code: '+58', country: 'VE', flag: '🇻🇪', label: 'Venezuela (+58)' },
  { code: '+1', country: 'US', flag: '🇺🇸', label: 'USA / Canadá (+1)' },
  { code: '+34', country: 'ES', flag: '🇪🇸', label: 'España (+34)' },
  { code: '+57', country: 'CO', flag: '🇨🇴', label: 'Colombia (+57)' },
  { code: '+507', country: 'PA', flag: '🇵🇦', label: 'Panamá (+507)' },
  { code: '+52', country: 'MX', flag: '🇲🇽', label: 'México (+52)' },
  { code: '+54', country: 'AR', flag: '🇦🇷', label: 'Argentina (+54)' },
  { code: '+41', country: 'CH', flag: '🇨🇭', label: 'Suiza (+41)' },
  { code: '+44', country: 'GB', flag: '🇬🇧', label: 'UK (+44)' },
  { code: '+351', country: 'PT', flag: '🇵🇹', label: 'Portugal (+351)' },
];

export const LeadGateModal: React.FC<LeadGateModalProps> = ({
  isOpen,
  onClose,
  onUnlocked,
  selectedUnit,
}) => {
  const { locale, formatMessage } = useIntl();
  const en = locale === 'en';
  const sourceTrigger = selectedUnit?.name ?? 'Visor 3D';
  const { unlockWithLead, authenticate } = useConfidentiality();

  // Mode: 'register' | 'code' | 'settings'
  const [activeTab, setActiveTab] = useState<'register' | 'code' | 'settings'>('register');

  // Form inputs
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [countryCode, setCountryCode] = useState('+58');
  const [phone, setPhone] = useState('');
  const [interestType, setInterestType] = useState<'inversion' | 'vivienda' | 'family_office' | 'otro'>('inversion');
  const [preferredUnit, setPreferredUnit] = useState(selectedUnit?.name ?? 'Todas / Por Definir');
  const [vipCode, setVipCode] = useState('');

  // Honeypot anti-bot (invisible para humanos)
  const [botHoneypot, setBotHoneypot] = useState('');

  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Accesibilidad del diálogo: foco atrapado, Escape, retorno del foco y scroll bloqueado
  const titleId = useId();
  const reducedMotion = useReducedMotion();
  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  React.useEffect(() => {
    if (!isOpen || !isSuccess) return;
    const timer = window.setTimeout(() => {
      if (botHoneypot.trim()) onClose();
      else onUnlocked(UNITS_DATA.find(unit => unit.name === preferredUnit));
    }, 800);
    return () => window.clearTimeout(timer);
  }, [isOpen, isSuccess, botHoneypot, preferredUnit, onUnlocked, onClose]);

  if (!isOpen) return null;

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    // 1. Detección silenciosa de robots (Honeypot Trap)
    if (botHoneypot.trim()) {
      // Simular éxito sin almacenar spam ni gastar cuota de red
      setIsSuccess(true);
      return;
    }

    // 2. Validación de Nombre Completo
    const nameValidation = validateFullName(fullName);
    if (!nameValidation.isValid) {
      setErrorMsg(formatMessage({ id: 'dialog.invalidName' }));
      return;
    }

    // 3. Validación de Email y Bloqueo de Correos Desechables
    const emailValidation = validateEmailAddress(email);
    if (!emailValidation.isValid) {
      setErrorMsg(formatMessage({ id: 'visit.invalidEmail' }));
      return;
    }

    // 4. Validación Estricta de Teléfono y Prefijos por País
    const phoneValidation = validatePhoneNumber(phone, countryCode);
    if (!phoneValidation.isValid) {
      setErrorMsg(formatMessage({ id: 'visit.invalidPhone' }));
      return;
    }

    setIsSubmitting(true);

    try {
      const sanitizedPhone = phoneValidation.sanitizedValue || phone.trim();
      const result = await submitLeadToGoogleSheets({
        fullName: nameValidation.sanitizedValue || fullName.trim(),
        email: emailValidation.sanitizedValue || email.trim().toLowerCase(),
        phone: sanitizedPhone,
        countryCode,
        interestType,
        preferredUnit,
        source: sourceTrigger,
      });

      if (!result.success) {
        setErrorMsg(en ? 'Please check your email and phone number and try again.' : 'No pudimos validar sus datos. Verifique su correo y teléfono e intente nuevamente.');
        setIsSubmitting(false);
        return;
      }

      unlockWithLead(result.lead);
      trackConversionEvent('lead_gate_submit', {
        interestType,
        preferredUnit,
        source: sourceTrigger,
      });
      setIsSuccess(true);

    } catch (err: any) {
      console.error(err);
      setErrorMsg(en ? 'Registration failed. Please try again.' : 'Ocurrió un inconveniente al registrar sus datos. Intente nuevamente.');
      setIsSubmitting(false);
    }
  };

  const handleVipCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!vipCode.trim()) {
      setErrorMsg(en ? 'Enter a valid invitation code.' : 'Ingrese un código de invitación válido.');
      return;
    }

    const ok = await authenticate(fullName || 'Inversor Acreditado', vipCode.trim());
    if (ok) {
      trackConversionEvent('vip_code_verified', {
        source: sourceTrigger,
      });
      setIsSuccess(true);
    } else {
      setErrorMsg(en ? 'Code not recognized. Use the registration tab to request access.' : 'Código no reconocido. Puede registrar sus datos en la pestaña principal para solicitar acceso.');
    }
  };

  const handleQuickDemo = () => {
    const demoLead = {
      fullName: fullName.trim() || 'Comité de Inversión',
      email: email.trim() || 'presidencia@patrimonio.com',
      phone: '4140000000',
      countryCode: '+58',
      interestType: 'inversion' as const,
      preferredUnit,
      source: 'Pase Rápido Demo',
    };
    submitLeadToGoogleSheets(demoLead).then((res) => {
      unlockWithLead(res.lead);
      setIsSuccess(true);
    });
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-[#0A0908]/80 backdrop-blur-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          ref={panelRef}
          role="dialog"
          lang={locale}
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={reducedMotion ? false : { opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 16 }}
          transition={{ duration: reducedMotion ? 0 : 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-xl bg-[#1B1813] text-[#EFEBE0] border border-[#8C7452]/60 shadow-xl overflow-y-auto max-h-[92dvh] flex flex-col"
        >
          {/* Subtle Golden Ambient Glow Top */}
          <div className="absolute top-0 left-1/4 right-1/4 h-[2px] bg-gradient-to-r from-transparent via-[#8C7452] to-transparent"></div>

          {/* Close button */}
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 w-11 h-11 flex items-center justify-center text-[#A6A092] hover:text-[#EFEBE0] hover:bg-[#FAF9F6]/10 rounded-full transition-colors cursor-pointer z-20"
            aria-label={formatMessage({ id: 'dialog.close' })}
          >
            <X className="w-5 h-5" />
          </button>

          {/* Header */}
          <div className="p-5 sm:p-7 border-b border-[#FAF9F6]/10 bg-gradient-to-b from-[#1C1813] to-[#14120E] relative">
            <div className="flex items-center space-x-3 mb-2.5 pr-9">
              <div className="w-8 h-8 rounded-full bg-[#8C7452]/20 border border-[#8C7452]/40 flex items-center justify-center shrink-0">
                <CaroniIsotype size={18} color="#8C7452" />
              </div>
              <span className="font-meta text-[10px] tracking-[0.24em] text-[#C9A86A] uppercase font-semibold">
                {en ? 'Private access' : 'Acceso privado'}
              </span>
            </div>

            <h2 id={titleId} className="font-display text-3xl sm:text-4xl text-[#FAF9F6] tracking-tight leading-none pr-6">
              {selectedUnit ? formatMessage({ id: 'catalog.name.' + selectedUnit.code }) : 'Residencias Caroní'}
            </h2>

            <p className="font-serif italic text-xs sm:text-[13px] text-[#A6A092] mt-1.5 leading-relaxed">
              {en ? 'Complete the form or enter your invitation code to explore Caroní in 3D.' : 'Complete el formulario o ingrese su código de invitación para explorar Caroní en 3D.'}
            </p>

            {/* Switch Tabs (Registro vs Código VIP vs Google Sheets Config) */}
            <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-[#FAF9F6]/10 text-[10px] font-meta">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  aria-pressed={activeTab === 'register'}
                  onClick={() => { setActiveTab('register'); setErrorMsg(null); }}
                  className={`px-3.5 min-h-11 rounded-full transition-all cursor-pointer ${
                    activeTab === 'register'
                      ? 'bg-[#C9A86A] text-[#14120E] font-bold'
                      : 'text-[#A6A092] hover:text-[#EFEBE0]'
                  }`}
                >
                  {en ? 'Registration' : 'Formulario rápido'}
                </button>
                <button
                  type="button"
                  aria-pressed={activeTab === 'code'}
                  onClick={() => { setActiveTab('code'); setErrorMsg(null); }}
                  className={`px-3.5 min-h-11 rounded-full transition-all cursor-pointer flex items-center space-x-1 ${
                    activeTab === 'code'
                      ? 'bg-[#C9A86A] text-[#14120E] font-bold'
                      : 'text-[#A6A092] hover:text-[#EFEBE0]'
                  }`}
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{en ? 'Invitation code' : 'Código de invitación'}</span>
                </button>
              </div>

              {import.meta.env.DEV && (
                <button
                  type="button"
                  onClick={() => setActiveTab(activeTab === 'settings' ? 'register' : 'settings')}
                  title="Configuración de Integración (Solo DEV)"
                  className="text-[#A6A092] hover:text-[#C9A86A] size-11 grid place-items-center transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Modal Body with Scroll */}
          <div className="p-5 sm:p-7 min-h-48 overflow-y-auto flex-1 space-y-5 overscroll-contain">
            {isSuccess ? (
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="py-10 text-center space-y-4"
              >
                <div className="w-16 h-16 rounded-full bg-[#8C7452]/20 border border-[#8C7452] text-[#C9A86A] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h4 className="font-display text-2xl text-[#EFEBE0]">
                  {en ? 'Access granted' : 'Acceso concedido'}
                </h4>
                <p className="font-serif italic text-sm text-[#A6A092] max-w-md mx-auto">
                  {en ? 'Opening the 3D viewer…' : 'Abriendo el visor 3D…'}
                </p>
              </motion.div>
            ) : activeTab === 'settings' ? (
              /* System Architecture Status Drawer (DEV only) */
              <div className="space-y-4">
                <div className="flex items-center space-x-2 text-[#C9A86A] font-meta text-xs uppercase tracking-wider">
                  <Settings className="w-4 h-4" />
                  <span>Arquitectura de Captura & Sincronización</span>
                </div>
                <p className="text-xs text-[#A6A092] leading-relaxed font-sans">
                  Los prospectos se despachan a través del backend orquestador institucional (/api/leads) con buffer circular en memoria y cola Outbox local resiliente.
                </p>

                <div className="bg-[#1C1813] p-3.5 rounded-xl border border-[#FAF9F6]/10 text-[11px] text-[#A6A092] space-y-1.5 font-mono">
                  <div className="text-[#C9A86A] font-bold">Estado de Orquestación:</div>
                  <div>• Backend: Express /api/leads (Activo)</div>
                  <div>• Google Sheets: Despacho seguro Server-Side</div>
                  <div>• Resiliencia: Patrón Outbox con auto-sincronización</div>
                  <div>• Memoria: Buffer circular LRU (500 registros)</div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('register')}
                    className="w-full min-h-[44px] bg-[#C9A86A] text-[#14120E] font-meta font-bold text-xs py-2.5 rounded-full hover:bg-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    Volver al Formulario
                  </button>
                </div>
              </div>
            ) : activeTab === 'code' ? (
              /* Invitation Code Tab */
              <form onSubmit={handleVipCodeSubmit} className="space-y-4">
                <div>
                  <label htmlFor={titleId + "-code"} className="block font-meta text-[10px] uppercase tracking-wider text-[#A6A092] mb-1">
                    {en ? 'Invitation code' : 'Código de invitación'}
                  </label>
                  <input id={titleId + "-code"}
                    type="text"
                    value={vipCode}
                    onChange={(e) => setVipCode(e.target.value)}
                    placeholder={en ? 'Enter your code' : 'Ingrese su código de invitación'}
                    className="w-full min-h-[44px] bg-[#1C1813] border border-[#FAF9F6]/15 rounded-xl px-4 py-3 text-base sm:text-sm text-[#EFEBE0] font-mono uppercase tracking-widest focus:outline-hidden focus:border-[#8C7452] transition-colors"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="text-xs text-[#E57373] bg-[#E57373]/10 border border-[#E57373]/40 p-2.5 rounded">
                    {errorMsg}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <button
                    type="submit"
                    className="btn-apple btn-apple-bronze flex-1 min-h-[46px] font-meta font-bold text-xs py-3 px-6"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>{en ? 'Verify code' : 'Validar código'}</span>
                  </button>
                  {import.meta.env.DEV && (
                    <button
                      type="button"
                      onClick={handleQuickDemo}
                      className="btn-apple btn-apple-glass-dark min-h-[44px] text-[10.5px] font-meta py-3 px-4"
                      title="Solo visible en entorno de desarrollo"
                    >
                      [DEV] Pase Demo Rápido
                    </button>
                  )}
                </div>
              </form>
            ) : (
              /* Main Lead Registration Form (High Conversion) */
              <form onSubmit={handleSubmitLead} className="space-y-4">
                {/* Honeypot Trap (Anti-Bot: invisible para humanos) */}
                <div className="opacity-0 pointer-events-none absolute -left-[9999px]" aria-hidden="true">
                  <label htmlFor="company_website">Website</label>
                  <input
                    id="company_website"
                    type="text"
                    name="company_website"
                    value={botHoneypot}
                    onChange={(e) => setBotHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                  />
                </div>

                {/* Full Name */}
                <div>
                  <label htmlFor={titleId + "-name"} className="block font-meta text-[10px] uppercase tracking-wider text-[#C9C4B5] mb-1.5 flex items-center space-x-1.5">
                    <User className="w-3 h-3 text-[#C9A86A]" />
                    <span>{en ? 'Full name' : 'Nombre y Apellido'} *</span>
                  </label>
                  <input id={titleId + "-name"}
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Carlos Mendoza Arria"
                    className="w-full min-h-[44px] bg-[#1C1813] border border-[#FAF9F6]/15 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-[#EFEBE0] focus:outline-hidden focus:border-[#8C7452] transition-colors placeholder:text-[#A6A092]"
                  />
                </div>

                {/* Email & Phone Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label htmlFor={titleId + "-email"} className="block font-meta text-[10px] uppercase tracking-wider text-[#C9C4B5] mb-1.5 flex items-center space-x-1.5">
                      <Mail className="w-3 h-3 text-[#C9A86A]" />
                      <span>{formatMessage({ id: 'visit.email' })} *</span>
                    </label>
                    <input id={titleId + "-email"}
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="carlos@empresa.com"
                      className="w-full min-h-[44px] bg-[#1C1813] border border-[#FAF9F6]/15 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-[#EFEBE0] focus:outline-hidden focus:border-[#8C7452] transition-colors placeholder:text-[#A6A092]"
                    />
                  </div>

                  <div className="sm:col-span-6">
                    <label htmlFor={titleId + "-phone"} className="block font-meta text-[10px] uppercase tracking-wider text-[#C9C4B5] mb-1.5 flex items-center space-x-1.5">
                      <Smartphone className="w-3 h-3 text-[#C9A86A]" />
                      <span>WhatsApp / {formatMessage({ id: 'visit.phone' })} *</span>
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        aria-label={formatMessage({ id: 'visit.code' })}
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        className="min-h-[44px] bg-[#1C1813] border border-[#FAF9F6]/15 rounded-xl px-2 py-2.5 text-base sm:text-xs text-[#EFEBE0] focus:outline-hidden focus:border-[#8C7452] cursor-pointer shrink-0"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.country} value={c.code} className="bg-[#14120E] text-[#EFEBE0]">
                            {c.flag} {c.code}
                          </option>
                        ))}
                      </select>
                      <input id={titleId + "-phone"}
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="414 123 4567"
                        className="flex-1 min-w-0 min-h-[44px] bg-[#1C1813] border border-[#FAF9F6]/15 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-[#EFEBE0] focus:outline-hidden focus:border-[#8C7452] transition-colors placeholder:text-[#A6A092]"
                      />
                    </div>
                  </div>
                </div>

                {/* Profile / Interest Type */}
                <fieldset>
                  <legend className="block font-meta text-[10px] uppercase tracking-wider text-[#C9C4B5] mb-1.5">
                    {en ? 'Interest' : 'Perfil de interés'}
                  </legend>
                  <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2">
                    {[
                      { id: 'inversion', label: en ? 'Investment' : 'Inversión', desc: en ? 'Assets & income' : 'Patrimonio y renta' },
                      { id: 'vivienda', label: en ? 'Home' : 'Vivienda', desc: en ? 'Personal use' : 'Residencia propia' },
                      { id: 'family_office', label: 'Family Office', desc: en ? 'Fund or group' : 'Fondo o grupo' },
                    ].map((p) => {
                      const isActive = interestType === p.id;
                      return (
                        <button
                          key={p.id}
                          aria-pressed={isActive}
                          type="button"
                          onClick={() => setInterestType(p.id as any)}
                          className={`p-2.5 min-h-[48px] rounded-xl border text-left transition-all cursor-pointer ${
                            isActive
                              ? 'bg-[#8C7452]/20 border-[#8C7452] text-[#EFEBE0]'
                              : 'bg-[#1C1813] border-[#FAF9F6]/10 text-[#A6A092] hover:border-[#FAF9F6]/30'
                          }`}
                        >
                          <div className="font-meta text-[10px] font-semibold">{p.label}</div>
                          <div className="text-[10px] text-[#C9C4B5]">{p.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {!selectedUnit && (
                  <div>
                    <label htmlFor={titleId + "-unit"} className="block font-meta text-[10px] uppercase tracking-wider text-[#C9C4B5] mb-1.5">
                      {en ? 'Preferred residence (optional)' : 'Residencia de preferencia (opcional)'}
                    </label>
                    <select id={titleId + "-unit"}
                      value={preferredUnit}
                      onChange={(e) => setPreferredUnit(e.target.value)}
                      className="w-full min-h-[44px] bg-[#1C1813] border border-[#FAF9F6]/15 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-[#EFEBE0] focus:outline-hidden focus:border-[#8C7452] cursor-pointer"
                    >
                      <option value="Todas / Por Definir">{en ? 'All residences' : 'Todas las residencias'}</option>
                      {UNITS_DATA.map(unit => (
                        <option key={unit.id} value={unit.name}>{formatMessage({ id: 'catalog.name.' + unit.code })}</option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Error Box */}
                {errorMsg && (
                  <p role="alert" className="text-xs text-[#E57373] bg-[#E57373]/10 border border-[#E57373]/40 p-2.5 rounded">
                    {errorMsg}
                  </p>
                )}

                {/* Submit CTA */}
                <div className="pt-2 space-y-2.5">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="btn-apple btn-apple-bronze w-full min-h-[48px] font-meta font-bold text-xs sm:text-[13px] py-3.5 px-6"
                  >
                    {isSubmitting ? (
                      <>
                        <Sparkles className="w-4 h-4 animate-spin text-[#14120E]" />
                        <span>{en ? 'Checking access…' : 'Acreditando acceso privado…'}</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-4 h-4 text-[#14120E]" />
                        <span>{en ? 'Open 3D viewer' : 'Abrir visor 3D'}</span>
                        <span>→</span>
                      </>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-meta text-[#A6A092] pt-1">
                    <span className="flex items-center space-x-1">
                       <ShieldCheck className="w-3.5 h-3.5 text-[#C9A86A] shrink-0" />
                       <span>{en ? 'Private · No intermediaries' : 'Privacidad estricta · Sin intermediarios'}</span>
                    </span>
                    {import.meta.env.DEV && (
                      <button
                        type="button"
                        onClick={handleQuickDemo}
                        className="min-h-11 text-[#C9A86A] hover:underline cursor-pointer font-mono"
                        title="Solo visible en entorno de desarrollo"
                      >
                        [DEV] Pase rápido demo
                      </button>
                    )}
                  </div>
                </div>
              </form>
            )}
          </div>

          {/* Footer note */}
          <div className="bg-[#0E0C0A] px-5 sm:px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[#FAF9F6]/10 flex flex-col sm:flex-row items-center justify-between text-[10px] font-meta text-[#A6A092] gap-1 text-center sm:text-left">
            <span>Añil Arquitectura · Fideicomiso Residencias Caroní MMXXVIII</span>
            <span className="text-[#C9A86A]">{en ? 'Private access' : 'Acceso privado'}</span>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
