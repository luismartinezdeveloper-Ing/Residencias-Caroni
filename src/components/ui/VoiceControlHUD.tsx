import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useIntl } from 'react-intl';
import { Mic, Check } from 'lucide-react';
import { VoiceFeedback, VoiceNavigationCommand } from '../../utils/voiceNavigationController';

interface VoiceControlHUDProps {
  isListening: boolean;
  isSupported: boolean;
  feedback: VoiceFeedback | null;
  lastCommand: VoiceNavigationCommand | null;
  onToggleListening: () => void;
  className?: string;
  contextMode?: 'building';
}

export const VoiceControlHUD: React.FC<VoiceControlHUDProps> = ({
  isListening,
  isSupported,
  feedback,
  onToggleListening,
  className = '',
}) => {
  const intl = useIntl();

  if (!isSupported) {
    return null;
  }

  return (
    <div className={`relative ${className}`}>
      {/* Main Microphone Button & Live Speech Indicator (Solo Iconos · Cristal Hero Transparente) */}
      <div className="flex items-center gap-1 rounded-full bg-black/30 backdrop-blur-xl border border-white/18 p-0.5 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
        <motion.button
          type="button"
          onClick={onToggleListening}
          whileTap={{ scale: 0.94 }}
          className={`relative w-8 h-8 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
            isListening
              ? 'bg-rose-600/90 text-white border border-rose-400 shadow-[0_2px_12px_rgba(225,29,72,0.4)]'
              : 'text-[#C9A86A] hover:text-white hover:bg-white/12 border border-transparent hover:border-white/25'
          }`}
          aria-pressed={isListening}
          aria-label={
            isListening
              ? intl.formatMessage({ id: 'voice.stopTitle' })
              : intl.formatMessage({ id: 'voice.startTitle' })
          }
          title={
            isListening
              ? intl.formatMessage({ id: 'voice.stopTitle' })
              : intl.formatMessage({ id: 'voice.startTitle' })
          }
        >
          {isListening && (
            <span className="absolute -inset-1 rounded-full border border-rose-400 animate-ping opacity-60 pointer-events-none" />
          )}

          {isListening ? (
            <Mic className="w-4 h-4 text-white animate-pulse" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
        </motion.button>
      </div>

      {/* Floating Active Voice Feedback Pill */}
      <AnimatePresence>
        {isListening && feedback && feedback.transcript && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="absolute top-12 left-0 sm:left-auto sm:right-0 min-w-[220px] max-w-xs z-50 bg-[#1B1813]/95 backdrop-blur-xl border border-rose-500/40 rounded-2xl p-3 shadow-2xl text-left"
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-rose-400 uppercase tracking-wider mb-1">
              <span>{intl.formatMessage({ id: 'voice.detected' })}</span>
              <span className="tabular-nums">
                {Math.round(feedback.confidence * 100)}% {intl.formatMessage({ id: 'voice.confidence' })}
              </span>
            </div>

            <div className="font-serif text-xs text-[#FAF9F6] italic leading-snug">
              "{feedback.transcript}"
            </div>

            {feedback.matchedCommand && (
              <div className="mt-2 pt-2 border-t border-[#8C7452]/30 flex items-center gap-1.5 text-[10px] font-meta text-emerald-300">
                <Check className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {('label' in feedback.matchedCommand && feedback.matchedCommand.label) ||
                    ('unitName' in feedback.matchedCommand && feedback.matchedCommand.unitName) ||
                    intl.formatMessage({ id: 'voice.executed' })}
                </span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
