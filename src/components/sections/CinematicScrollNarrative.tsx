import React, { useRef, useState, useEffect } from 'react';
import { useIntl } from 'react-intl';
import { getMediaAssetUrl } from '../../config/mediaConfig';
import { trackConversionEvent } from '../../services/analyticsService';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
} from 'lucide-react';

/**
 * Residencias Caroní · Altamira, Caracas
 * Hero Cinemático Principal (Ancho Total de Borde a Borde · Proporción 16:9 Natural sin Zoom)
 * Arquitectura: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Desarrollo & Experiencia Interactiva: Ing. Luis Martinez (luismartinez.developer@gmail.com)
 */

const MASTER_FILM_SRC = getMediaAssetUrl('/videos/residencias_caroni_master_film.mp4?v=residencias_caroni_hero_v9');
const MOBILE_ADAPTIVE_FILM_SRC = getMediaAssetUrl('/videos/residencias_caroni_master_film_mobile.mp4?v=residencias_caroni_hero_v9');
const MASTER_FILM_POSTER = getMediaAssetUrl('/videos/residencias_caroni_4k_poster.webp?v=sr_4k_v2');

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

function shouldPreferLightweightStream(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { connection?: NetworkInformationLike };
  const conn = nav.connection;
  if (conn) {
    if (conn.saveData) return true;
    if (conn.effectiveType && /^(slow-2g|2g|3g)$/i.test(conn.effectiveType)) return true;
    if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 1.5) return true;
  }
  return false;
}

interface CinematicScrollNarrativeProps {
  onOpen3DModal?: () => void;
  onPrefetch3D?: () => void;
  onExploreElevation?: () => void;
  onVideoEnded?: () => void;
  onVideoPlay?: () => void;
}

export const CinematicScrollNarrative: React.FC<CinematicScrollNarrativeProps> = ({
  onVideoEnded,
  onVideoPlay,
}) => {
  const intl = useIntl();
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const userPausedRef = useRef<boolean>(false);
  const isHeroInViewRef = useRef<boolean>(true);
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [isPlaying, setIsPlaying] = useState<boolean>(!prefersReducedMotion);
  const [isAudioActive, setIsAudioActive] = useState<boolean>(false);
  const [isLightweightStream, setIsLightweightStream] = useState<boolean>(() => shouldPreferLightweightStream());
  const [activeVideoSrc, setActiveVideoSrc] = useState<string>(() =>
    shouldPreferLightweightStream() ? MOBILE_ADAPTIVE_FILM_SRC : MASTER_FILM_SRC
  );

  // Audio Context Ref (ambient fallback)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  useEffect(() => {
    const preferEco = shouldPreferLightweightStream();
    trackConversionEvent('video_adaptive_stream', {
      tier: preferEco ? 'eco_540p' : 'hd_1080p',
    });
  }, []);

  // Pausar automáticamente el video cuando el hero sale del viewport para liberar decodificación GPU/CPU
  // al explorar la Galería, Planos o la Maqueta 3D, y reanudarlo suavemente al volver.
  useEffect(() => {
    const target = sectionRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const vid = videoRef.current;
        if (!vid) return;
        for (const entry of entries) {
          const visible = entry.isIntersecting && entry.intersectionRatio > 0.1;
          isHeroInViewRef.current = visible;
          if (!visible) {
            if (!vid.paused) {
              vid.pause();
            }
          } else if (!userPausedRef.current && !prefersReducedMotion && !vid.ended) {
            vid.play().then(() => setIsPlaying(true)).catch(() => {});
          }
        }
      },
      { threshold: [0, 0.12] }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  // Precarga preventiva y auto-recuperación silenciosa sin destruir el nodo <video> al actualizar la fuente
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    vid.defaultMuted = true;
    if (!isAudioActive) {
      vid.muted = true;
    }

    const previousTime = vid.currentTime || 0;

    const attemptPlay = () => {
      if (!vid || userPausedRef.current || prefersReducedMotion || !isHeroInViewRef.current) return;
      if (previousTime > 0.5 && vid.currentTime < 0.5) {
        try {
          vid.currentTime = previousTime;
        } catch {
          // Ignorar si aún no está listo para seek
        }
      }
      vid.play().then(() => {
        setIsPlaying(true);
        onVideoPlay?.();
      }).catch(() => {
        setIsPlaying(!vid.paused);
      });
    };

    const handleStallOrError = () => {
      if (!vid || userPausedRef.current || !isHeroInViewRef.current) return;
      if (vid.paused && !vid.ended) {
        setTimeout(() => {
          vid.play().then(() => setIsPlaying(true)).catch(() => {});
        }, 350);
      }
    };

    const handleFirstInteraction = () => {
      if (vid && vid.paused && !vid.ended && !userPausedRef.current && !prefersReducedMotion && isHeroInViewRef.current) {
        vid.play().then(() => {
          setIsPlaying(true);
          onVideoPlay?.();
        }).catch(() => {});
      }
    };

    if (vid.readyState >= 2) {
      attemptPlay();
    } else {
      vid.addEventListener('canplay', attemptPlay, { once: true });
      vid.load();
    }

    vid.addEventListener('stalled', handleStallOrError);
    window.addEventListener('touchstart', handleFirstInteraction, { once: true, passive: true });
    window.addEventListener('scroll', handleFirstInteraction, { once: true, passive: true });

    return () => {
      vid.removeEventListener('canplay', attemptPlay);
      vid.removeEventListener('stalled', handleStallOrError);
      window.removeEventListener('touchstart', handleFirstInteraction);
      window.removeEventListener('scroll', handleFirstInteraction);
    };
  }, [activeVideoSrc, prefersReducedMotion]);

  // Audio Toggle: activa el audio nativo del video o la atmósfera ambiental
  const toggleAudio = () => {
    const vid = videoRef.current;
    const nextAudioState = !isAudioActive;
    setIsAudioActive(nextAudioState);

    if (vid) {
      vid.muted = !nextAudioState;
      if (nextAudioState) {
        vid.volume = 0.9;
      }
    }

    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (nextAudioState) {
        if (!audioCtxRef.current) {
          const ctx = new AudioContextClass();
          audioCtxRef.current = ctx;

          const masterGain = ctx.createGain();
          masterGain.gain.setValueAtTime(0.06, ctx.currentTime);
          masterGain.connect(ctx.destination);
          gainNodeRef.current = masterGain;

          const osc1 = ctx.createOscillator();
          osc1.type = 'sine';
          osc1.frequency.setValueAtTime(55, ctx.currentTime);

          const osc2 = ctx.createOscillator();
          osc2.type = 'sine';
          osc2.frequency.setValueAtTime(82.4, ctx.currentTime);

          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(320, ctx.currentTime);

          osc1.connect(filter);
          osc2.connect(filter);
          filter.connect(masterGain);

          osc1.start();
          osc2.start();
        } else if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume();
        }

        if (gainNodeRef.current && audioCtxRef.current) {
          gainNodeRef.current.gain.linearRampToValueAtTime(0.08, audioCtxRef.current.currentTime + 1);
        }
      } else {
        if (gainNodeRef.current && audioCtxRef.current) {
          gainNodeRef.current.gain.linearRampToValueAtTime(0.001, audioCtxRef.current.currentTime + 0.4);
          setTimeout(() => {
            if (audioCtxRef.current?.state === 'running') {
              audioCtxRef.current.suspend();
            }
          }, 450);
        }
      }
    } catch (e) {
      console.warn('Web Audio note:', e);
    }
  };

  const handleVideoEnded = () => {
    setIsPlaying(false);
    onVideoEnded?.();
  };

  const handleVideoPlay = () => {
    setIsPlaying(true);
    onVideoPlay?.();
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (vid) {
      if (vid.ended) {
        userPausedRef.current = false;
        vid.currentTime = 0;
        vid.play().catch(() => {});
        setIsPlaying(true);
        onVideoPlay?.();
      } else if (vid.paused) {
        userPausedRef.current = false;
        vid.play().catch(() => {});
        setIsPlaying(true);
        onVideoPlay?.();
      } else {
        userPausedRef.current = true;
        vid.pause();
        setIsPlaying(false);
      }
    } else {
      setIsPlaying(!isPlaying);
    }
  };

  return (
    <section ref={sectionRef} id="obra" className="relative w-full bg-[#070706] text-[#FAF8F5]">
      {/* Encabezado principal solo para lectores de pantalla y buscadores: no altera el diseño */}
      <h1 className="sr-only">{intl.formatMessage({ id: 'hero.srOnlyTitle' })}</h1>

      {/* ========================================================================= */}
      {/* HERO CINEMÁTICO — ANCHO TOTAL DE BORDE A BORDE · PROPORCIÓN 16:9 NATURAL */}
      {/* ========================================================================= */}
      <div className="relative w-full aspect-video bg-[#070706] overflow-hidden select-none">
        {/* Master Film 1080p HD con aceleración GPU nativa (sin filtros SVG que degraden el códec) */}
        <video
          ref={videoRef}
          src={activeVideoSrc}
          poster={MASTER_FILM_POSTER}
          autoPlay={!prefersReducedMotion}
          loop
          muted={!isAudioActive}
          playsInline
          preload={isLightweightStream ? 'metadata' : 'auto'}
          onEnded={handleVideoEnded}
          onPlay={handleVideoPlay}
          onPause={() => setIsPlaying(false)}
          onError={() => {
            if (activeVideoSrc !== MASTER_FILM_SRC) {
              setIsLightweightStream(false);
              setActiveVideoSrc(MASTER_FILM_SRC);
            }
          }}
          className="w-full h-full object-cover object-center block"
        />

        {/* Sutil viñeta inferior para fundir de forma elegante con la sección siguiente */}
        <div className="absolute inset-x-0 bottom-0 h-20 sm:h-24 bg-gradient-to-t from-[#070706] to-transparent pointer-events-none" />

        {/* Controles Flotantes Discretos de Cine (Esquina Superior Derecha) */}
        <div className="absolute top-4 sm:top-6 right-4 sm:right-6 z-30 flex items-center space-x-2 pointer-events-auto">

          {/* Audio Toggle */}
          <button
            type="button"
            onClick={toggleAudio}
            className={`h-10 sm:h-9 flex items-center justify-center space-x-1.5 px-3.5 rounded-full border backdrop-blur-md text-[10px] font-mono tracking-wider uppercase transition-all cursor-pointer shadow-lg ${
              isAudioActive
                ? 'bg-[#C9A86A] text-[#070706] border-[#C9A86A] font-bold shadow-[#C9A86A]/20'
                : 'bg-black/60 text-white/90 border-white/20 hover:text-white hover:bg-black/80 hover:border-white/40'
            }`}
            title={
              isAudioActive
                ? intl.formatMessage({ id: 'hero.audio.muteTitle' })
                : intl.formatMessage({ id: 'hero.audio.unmuteTitle' })
            }
          >
            {isAudioActive ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {isAudioActive
                ? intl.formatMessage({ id: 'hero.audio.on' })
                : intl.formatMessage({ id: 'hero.audio.off' })}
            </span>
          </button>

          {/* Play/Pause Button */}
          <button
            type="button"
            onClick={togglePlay}
            className="w-10 h-10 sm:w-9 sm:h-9 bg-black/60 hover:bg-black/80 backdrop-blur-md text-white/90 hover:text-white rounded-full border border-white/20 hover:border-white/40 flex items-center justify-center transition-all cursor-pointer shadow-lg"
            title={
              isPlaying
                ? intl.formatMessage({ id: 'hero.pauseTitle' })
                : intl.formatMessage({ id: 'hero.playTitle' })
            }
            aria-label={
              isPlaying
                ? intl.formatMessage({ id: 'hero.pauseTitle' })
                : intl.formatMessage({ id: 'hero.playTitle' })
            }
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </section>
  );
};


