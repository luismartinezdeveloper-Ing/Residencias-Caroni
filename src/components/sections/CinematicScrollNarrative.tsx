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

const MASTER_FILM_SRC = getMediaAssetUrl('/videos/residencias_caroni_master_film.mp4?v=residencias_caroni_hero_v8');
const MOBILE_ADAPTIVE_FILM_SRC = getMediaAssetUrl('/videos/residencias_caroni_master_film_mobile.mp4?v=residencias_caroni_hero_v8');
const MASTER_FILM_POSTER = getMediaAssetUrl('/videos/residencias_caroni_master_film_poster.webp');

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
    if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 2.5) return true;
  }
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

interface ServerSrCalibration {
  casStrength: number;
  unsharpLuma: number;
  contrast: number;
  saturation: number;
  svgKernelMatrix: string;
  aiModelUsed: string;
  diagnosticReport: string;
  targetResolution: string;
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
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(false);
  const [isLightweightStream, setIsLightweightStream] = useState<boolean>(() => shouldPreferLightweightStream());
  const [activeVideoSrc, setActiveVideoSrc] = useState<string>(() =>
    shouldPreferLightweightStream() ? MOBILE_ADAPTIVE_FILM_SRC : MASTER_FILM_SRC
  );
  const [activePosterSrc, setActivePosterSrc] = useState<string>(MASTER_FILM_POSTER);
  const [srCalibration, setSrCalibration] = useState<ServerSrCalibration>({
    casStrength: 0.65,
    unsharpLuma: 0.75,
    contrast: 1.04,
    saturation: 1.05,
    svgKernelMatrix: '0 -0.16 0 -0.16 1.64 -0.16 0 -0.16 0',
    aiModelUsed: 'lanczos-cas-4k',
    diagnosticReport:
      'Super-Resolution 4K UHD (3840x2160) activa: reducción de artefactos H.264 y realce de micro-texturas arquitectónicas.',
    targetResolution: '3840x2160',
  });

  // Audio Context Ref (ambient fallback)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const mobile =
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(
          navigator.userAgent || ''
        ) || (typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 1);
      setIsMobileDevice(mobile);
    }

    const preferEco = shouldPreferLightweightStream();
    trackConversionEvent('video_adaptive_stream', {
      tier: preferEco ? 'eco_540p' : 'hd_1080p',
    });
  }, []);

  // Sincronización con el servicio de pre-procesamiento Super-Resolution 4K por IA en el servidor
  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) return;

    let cancelled = false;
    fetch('/api/video/upscale/status', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.calibration) {
          setSrCalibration((prev) => ({
            ...prev,
            ...data.calibration,
          }));
        }
        if (data.posterUrl) {
          setActivePosterSrc(getMediaAssetUrl(data.posterUrl));
        }
        if (!shouldPreferLightweightStream() && data.is4kFileReady && data.videoUrl) {
          setActiveVideoSrc(getMediaAssetUrl(data.videoUrl));
        }
      })
      .catch(() => {
        // Mantiene silenciosamente la calibración Super-Resolution local
      });

    return () => {
      cancelled = true;
    };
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

  // Clases de post-procesado óptico calibradas silenciosamente para el master film
  const videoOpticalClass = isMobileDevice
    ? 'contrast-[1.04] saturate-[1.05] brightness-[1.01] will-change-transform'
    : 'contrast-[1.04] saturate-[1.05] brightness-[1.01] [filter:url(#caroni-cinema-sharpen)_contrast(1.03)_saturate(1.04)] will-change-transform';

  return (
    <section ref={sectionRef} id="obra" className="relative w-full bg-[#070706] text-[#FAF8F5]">
      {/* Encabezado principal solo para lectores de pantalla y buscadores: no altera el diseño */}
      <h1 className="sr-only">{intl.formatMessage({ id: 'hero.srOnlyTitle' })}</h1>

      {/* Filtro SVG de convolución óptica calibrado dinámicamente por el servicio IA Super-Resolution del servidor */}
      <svg className="sr-only pointer-events-none" width="0" height="0" aria-hidden="true">
        <defs>
          <filter id="caroni-cinema-sharpen" colorInterpolationFilters="sRGB">
            <feConvolveMatrix
              order="3 3"
              preserveAlpha="true"
              kernelMatrix={srCalibration.svgKernelMatrix}
            />
          </filter>
        </defs>
      </svg>

      {/* ========================================================================= */}
      {/* HERO CINEMÁTICO — ADAPTATIVO RESPONSIVE (MÓVIL 62dvh · DESKTOP 16:9 MAX 100dvh) */}
      {/* ========================================================================= */}
      <div className="relative w-full h-[64dvh] sm:h-[72dvh] md:h-auto md:aspect-video max-h-[100dvh] bg-[#070706] overflow-hidden select-none">
        {/* Master Film adaptativo (540p faststart para redes lentas/móvil · 1080p/4K para fibra/escritorio) */}
        <video
          ref={videoRef}
          src={activeVideoSrc}
          poster={activePosterSrc}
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
          className={`w-full h-full object-cover object-center block transform-gpu transition-[filter] duration-500 ${videoOpticalClass}`}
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


