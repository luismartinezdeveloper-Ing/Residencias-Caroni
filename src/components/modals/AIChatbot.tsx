import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Send,
  Loader2,
  MessageSquare,
  Minus,
  Maximize2,
  WifiOff,
} from 'lucide-react';
import { UnitData } from '../../types/brand';
import { useResponsiveChat } from '../../hooks/useResponsiveChat';
import { SSEStreamParser } from '../../utils/sseParser';
import { useModalA11y } from '../../hooks/useModalA11y';
import { getDomainFallbackReply } from '../../utils/aiDomainFallback';
import { useIntl } from 'react-intl';
import { BRAND_INFO } from '../../data/brandData';
import { trackConversionEvent } from '../../services/analyticsService';

interface AIChatbotProps {
  isOpen: boolean;
  onClose: () => void;
  selectedUnit?: UnitData;
  openRequest?: number;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export const AIChatbot: React.FC<AIChatbotProps> = ({ isOpen, onClose, selectedUnit, openRequest }) => {
  const { isMobile } = useResponsiveChat();
  const { formatMessage, locale: language } = useIntl();
  const locale = language === 'en' ? 'en' : 'es';
  const en = locale === 'en';
  const subject = selectedUnit ? formatMessage({ id: 'catalog.name.' + selectedUnit.code }) : BRAND_INFO.name;
  const [isMinimized, setIsMinimized] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );

  // Panel expandido: en escritorio es una ventana flotante (no modal) y en teléfono ocupa toda la
  // pantalla (modal). Escape lo cierra; el foco se atrapa y el scroll se bloquea solo en teléfono.
  const panelRef = useModalA11y<HTMLDivElement>(isOpen && !isMinimized, onClose, {
    trap: isMobile,
    lockScroll: isMobile,
  });

  // Text Chat State
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoadingText, setIsLoadingText] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatAbortControllerRef = useRef<AbortController | null>(null);

  // Monitor PWA network connectivity for immediate offline catalog fallback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Handle modal lifecycle
  useEffect(() => {
    return () => chatAbortControllerRef.current?.abort();
  }, [isOpen]);

  useEffect(() => {
    setIsMinimized(false);
  }, [isOpen, openRequest]);

  // Initial welcome message (Apple-style clean greeting, short and precise)
  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: en
            ? `What would you like to know about ${subject}? I can help with floor plans, areas and finishes.`
            : `¿Qué le gustaría saber sobre ${subject}? Puedo orientarle sobre planos, superficies y acabados.`,
        },
      ]);
    }
  }, [isOpen, messages.length, en, subject]);

  // Auto-scroll chat messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [messages, isLoadingText]);

  // Send Text Message
  const executeSendMessage = async (textToSend: string) => {
    const cleanText = textToSend.trim();
    if (!cleanText || isLoadingText) return;

    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    chatAbortControllerRef.current = abortController;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: cleanText,
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputValue('');
    setIsLoadingText(true);

    const assistantMessageId = (Date.now() + 1).toString();
    const browserOffline = isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false);

    trackConversionEvent('advisor_message_sent', {
      offline: browserOffline,
      locale,
      unitId: selectedUnit?.id,
    });

    // Offline PWA Fallback inmediato basado en catálogo verificado (sin esperar timeout de red)
    if (browserOffline) {
      const offlineReply = getDomainFallbackReply(cleanText, selectedUnit?.name, locale);
      setMessages((prev) => [
        ...prev,
        { id: assistantMessageId, role: 'assistant', content: offlineReply },
      ]);
      setIsLoadingText(false);
      return;
    }

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: abortController.signal,
        body: JSON.stringify({
          history: newMessages,
          locale,
          // El servidor construye el contexto a partir del id de la unidad
          unitId: selectedUnit?.id,
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Fallback to local domain advisor');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      const sseParser = new SSEStreamParser();

      setMessages((prev) => [
        ...prev,
        { id: assistantMessageId, role: 'assistant', content: '' },
      ]);

      let done = false;
      let receivedAnyText = false;
      const appendPayloads = (payloads: string[]) => {
        for (const payload of payloads) {
          try {
            const data = JSON.parse(payload);
            if (data.text) {
              receivedAnyText = true;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, content: msg.content + data.text }
                    : msg
                )
              );
            }
          } catch {
            // ignore partial json
          }
        }
      };

      while (!done) {
        const { value, done: readerDone } = await reader.read();
        done = readerDone;
        if (value) {
          const chunkStr = decoder.decode(value, { stream: true });
          const payloads = sseParser.feed(chunkStr);
          appendPayloads(payloads);
        }
      }

      // Flush remaining SSE buffer
      const finalPayloads = sseParser.flush();
      appendPayloads(finalPayloads);

      if (!receivedAnyText) {
        const localReply = getDomainFallbackReply(cleanText, selectedUnit?.name, locale);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMessageId ? { ...msg, content: localReply } : msg
          )
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return;
      }
      const localFallbackReply = getDomainFallbackReply(cleanText, selectedUnit?.name, locale);
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === assistantMessageId);
        if (exists) {
          return prev.map((msg) =>
            msg.id === assistantMessageId && !msg.content.trim()
              ? { ...msg, content: localFallbackReply }
              : msg
          );
        }
        return [
          ...prev,
          {
            id: assistantMessageId,
            role: 'assistant',
            content: localFallbackReply,
          },
        ];
      });
    } finally {
      if (chatAbortControllerRef.current === abortController) {
        chatAbortControllerRef.current = null;
      }
      setIsLoadingText(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSendMessage(inputValue);
  };

  return (
    <AnimatePresence>
      {isOpen &&
        (isMinimized ? (
          /* Apple-style Minimized Floating Capsule */
          <motion.div
            key="minimized-advisor-pill"
            initial={{ opacity: 0, y: 15, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.94 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className={`fixed z-[999999] pointer-events-auto bg-white/85 backdrop-blur-2xl text-[#1B1813] border border-white/80 shadow-[0_16px_40px_rgba(27,24,19,0.12),0_1px_3px_rgba(0,0,0,0.05)] rounded-full p-2 sm:px-4 sm:py-2.5 flex items-center justify-between sm:justify-start gap-3 transition-all ${
              isMobile
                ? 'bottom-[max(env(safe-area-inset-bottom),0.75rem)] inset-x-3'
                : 'bottom-5 right-5'
            }`}
          >
            <button
              type="button"
              onClick={() => setIsMinimized(false)}
              className="flex items-center min-h-11 gap-2.5 cursor-pointer hover:bg-white transition-opacity min-w-0"
              title={formatMessage({ id: 'advisor.aria' })}
            >
              <div className="w-8 h-8 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] border border-black/[0.04] flex items-center justify-center shrink-0">
                <MessageSquare className="w-4 h-4 text-[#8C7452]" />
              </div>
              <div className="flex flex-col text-left min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-semibold text-xs sm:text-sm text-[#1B1813]">
                    {en ? 'Advisor' : 'Asesor'}
                  </span>
                  {/* Apple-style pulsing indicator dot */}
                  <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                  </span>
                </div>
                <span className="font-meta text-[10px] text-[#5A554A] tracking-wider uppercase truncate max-w-[150px] sm:max-w-[200px]">
                  {subject}
                </span>
              </div>
            </button>

            <div className="flex items-center gap-1.5 pl-2 border-l border-black/[0.08] shrink-0">
              <button
                onClick={() => setIsMinimized(false)}
                className="w-11 h-11 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[#5A554A] hover:text-[#1B1813] flex items-center justify-center transition-all cursor-pointer"
                aria-label={en ? 'Expand advisor' : 'Maximizar Asesor'}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onClose}
                className="w-11 h-11 rounded-full bg-black/[0.04] hover:bg-rose-700 hover:text-white text-[#5A554A] flex items-center justify-center transition-all cursor-pointer"
                aria-label={en ? 'Close advisor' : 'Cerrar Asesor'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ) : (
          /* Apple-style Translucent White Glass Modal */
          <motion.div
            key="expanded-advisor-modal"
            ref={panelRef}
            role="dialog"
            aria-modal={isMobile ? true : undefined}
            aria-label={formatMessage({ id: 'advisor.title' })}
            initial={{ opacity: 0, y: 20, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.96 }}
            transition={{ type: 'spring', damping: 26, stiffness: 220 }}
            className={`fixed z-[999999] pointer-events-auto flex flex-col bg-white/80 backdrop-blur-3xl shadow-[0_24px_60px_rgba(27,24,19,0.12),0_2px_8px_rgba(0,0,0,0.04)] overflow-hidden transition-all ${
              isMobile
                ? 'inset-0 w-full h-[100dvh] max-h-[100dvh] rounded-none border-none'
                : 'bottom-5 right-5 w-[420px] max-w-[calc(100vw-32px)] h-[min(590px,calc(100dvh-40px))] max-h-[90dvh] border border-white/70 rounded-3xl'
            }`}
          >
            {/* Apple Frosted Glass Header */}
            <div
              className={`bg-white/70 backdrop-blur-2xl px-4 sm:px-5 py-3.5 flex items-center justify-between shrink-0 border-b border-black/[0.05] sticky top-0 z-30 ${
                isMobile ? 'pt-[max(env(safe-area-inset-top),0.85rem)]' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.06)] border border-black/[0.04] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4 text-[#8C7452]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg sm:text-xl tracking-tight text-[#1B1813] truncate">
                      {locale === 'en' ? 'Advisor' : 'Asesor'}
                    </h2>
                    {isOffline ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-600/30 text-[9px] font-meta uppercase tracking-wider text-amber-800"
                        title={
                          locale === 'en'
                            ? 'PWA Offline Mode · Verified Local Catalog'
                            : 'Modo Offline PWA · Catálogo Local Verificado'
                        }
                      >
                        <WifiOff className="w-2.5 h-2.5" />
                        <span>{locale === 'en' ? 'Offline Catalog' : 'Catálogo Offline'}</span>
                      </span>
                    ) : (
                      /* Pure minimal online indicator dot */
                      <span
                        className="relative flex h-1.5 w-1.5 shrink-0"
                        title={locale === 'en' ? 'Online' : 'En línea'}
                      >
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                      </span>
                    )}
                  </div>
                  <p className="font-meta text-[10px] text-[#5A554A] tracking-widest uppercase truncate">
                    {subject}
                  </p>
                </div>
              </div>

              {/* Minimalist Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => setIsMinimized(true)}
                  className="w-11 h-11 rounded-full bg-black/[0.04] hover:bg-black/[0.08] text-[#5A554A] hover:text-[#1B1813] flex items-center justify-center transition-all cursor-pointer"
                  aria-label={en ? 'Minimize advisor' : 'Minimizar Asesor'}
                >
                  <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
                <button
                  onClick={onClose}
                  className="w-11 h-11 rounded-full bg-black/[0.04] hover:bg-rose-700 hover:text-white text-[#5A554A] flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                  aria-label={en ? 'Close advisor' : 'Cerrar Asesor'}
                >
                  <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            </div>

            {/* Apple-style Translucent Message Stream */}
            <div className="flex-1 min-h-0 px-4 py-4 overflow-y-auto space-y-3.5 bg-gradient-to-b from-white/30 via-[#FAF9F6]/50 to-white/60 scrollbar-thin">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-4 py-3 text-[13px] leading-relaxed whitespace-pre-wrap font-sans transition-all ${
                      msg.role === 'user'
                        ? 'bg-[#1B1813] text-[#FAF9F6] rounded-2xl rounded-tr-xs shadow-[0_2px_8px_rgba(27,24,19,0.12)]'
                        : 'bg-white/95 backdrop-blur-md border border-black/[0.05] text-[#1B1813] rounded-2xl rounded-tl-xs shadow-[0_2px_12px_rgba(0,0,0,0.03)]'
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}
              {isLoadingText && (
                <div className="flex justify-start">
                  <div className="bg-white/90 backdrop-blur-md border border-black/[0.05] rounded-2xl rounded-tl-xs px-4 py-2.5 shadow-2xs flex items-center gap-2.5">
                    <Loader2 className="w-3.5 h-3.5 text-[#8C7452] animate-spin" />
                    <span className="text-[10px] sm:text-xs text-[#5A554A] font-meta uppercase tracking-wider">
                      Escribiendo respuesta...
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <a className="px-5 min-h-11 flex items-center text-sm text-[#453A2C] underline underline-offset-4 bg-white/90"
              href={'mailto:' + BRAND_INFO.contactEmail + '?subject=' + encodeURIComponent(subject)}>
              {en ? 'Email the Añil team' : 'Escribir al equipo de Añil'}
            </a>
            <form
              onSubmit={handleFormSubmit}
              className={`p-3.5 bg-white/70 backdrop-blur-2xl border-t border-black/[0.05] shrink-0 sticky bottom-0 z-30 ${
                isMobile ? 'pb-[max(env(safe-area-inset-bottom),0.85rem)]' : ''
              }`}
            >
              <div className="relative flex items-center">
                <input
                  type="text"
                  aria-label={locale === 'en' ? 'Question about Residencias Caroní' : 'Consulta sobre Residencias Caroní'}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={
                    locale === 'en'
                      ? 'Ask about Residencias Caroní...'
                      : 'Escriba su consulta sobre Residencias Caroní...'
                  }
                  className="w-full min-h-[44px] bg-white/90 border border-black/[0.08] focus:border-[#8C7452] focus:ring-2 focus:ring-[#8C7452]/10 rounded-full pl-4 pr-12 py-2.5 text-base sm:text-sm text-[#1B1813] placeholder-[#5A554A] transition-all shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)]"
                  disabled={isLoadingText}
                />
                <button
                  type="submit"
                  disabled={!inputValue.trim() || isLoadingText}
                  className="absolute right-0 w-11 h-11 rounded-full bg-[#1B1813] hover:bg-[#705536] text-white disabled:bg-black/10 disabled:text-black/30 flex items-center justify-center transition-all cursor-pointer shadow-sm active:scale-95"
                  aria-label={en ? 'Send question' : 'Enviar consulta'}
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </motion.div>
        ))}
    </AnimatePresence>
  );
};
