import React, { useEffect, useRef, useState } from 'react';
import widths from '../../data/imageWidths.json';
import { getMediaAssetUrl } from '../../config/mediaConfig';

export interface ModernImageSources {
  webp: string;
  fallback: string;
  hasModernVariants: boolean;
}

/**
 * Deriva la variante WebP conservando los parámetros de versión (?v=...)
 * y aplicando la resolución de CDN configurada en mediaConfig.
 */
export function getModernImageSources(src: string): ModernImageSources {
  if (!src) {
    return { webp: '', fallback: '', hasModernVariants: false };
  }

  const isRasterSiblingCandidate = /\.(jpe?g|png)(\?.*)?$/i.test(src);
  if (!isRasterSiblingCandidate || /^(blob:|data:)/i.test(src)) {
    const resolved = getMediaAssetUrl(src);
    return {
      webp: resolved,
      fallback: resolved,
      hasModernVariants: false,
    };
  }

  const webpPath = src.replace(/\.(jpe?g|png)(\?.*)?$/i, '.webp$2');

  return {
    webp: getMediaAssetUrl(webpPath),
    fallback: getMediaAssetUrl(src),
    hasModernVariants: true,
  };
}

function webpCandidates(src: string, webp: string) {
  const key = src.split('?')[0];
  const sizes = (widths as Record<string, number[]>)[key];
  if (!sizes) return webp;
  return sizes.map((width, i) => {
    const url = i === sizes.length - 1 ? webp : webp.replace(/\.webp(?=\?|$)/, `-${width}.webp`);
    return `${url} ${width}w`;
  }).join(', ');
}

export interface OptimizedPictureProps {
  src: string;
  alt: string;
  sizes?: string;
  fallbackSrc?: string;
  priority?: boolean;
  rootMargin?: string;
  className?: string;
  pictureClassName?: string;
  wrapperClassName?: string;
  style?: React.CSSProperties;
  imgRef?: React.RefObject<HTMLImageElement | null> | React.RefCallback<HTMLImageElement>;
  draggable?: boolean;
  disableWrapper?: boolean;
  onLoad?: React.ReactEventHandler<HTMLImageElement>;
  onMouseMove?: React.MouseEventHandler<HTMLImageElement>;
  onMouseEnter?: React.MouseEventHandler<HTMLImageElement>;
  onMouseLeave?: React.MouseEventHandler<HTMLImageElement>;
}

/**
 * OptimizedPicture — Carga Diferida con IntersectionObserver + Formatos AVIF/WebP (<picture>)
 * Incluye fetchPriority, detección instantánea de imágenes ya cacheadas y respaldo visual sin imágenes rotas.
 * Residencias Caroní · Ingeniería de Software: Ing. Luis Martinez
 */
export const OptimizedPicture: React.FC<OptimizedPictureProps> = ({
  src,
  alt,
  sizes,
  fallbackSrc,
  priority = false,
  rootMargin = '250px 0px',
  className = '',
  pictureClassName,
  wrapperClassName = 'relative w-full h-full',
  style,
  imgRef,
  draggable = false,
  disableWrapper = false,
  onLoad,
  onMouseMove,
  onMouseEnter,
  onMouseLeave,
}) => {
  const observerTargetRef = useRef<HTMLDivElement>(null);
  const imgNodeRef = useRef<HTMLImageElement | null>(null);
  const [isInView, setIsInView] = useState<boolean>(
    () => priority || typeof IntersectionObserver === 'undefined'
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(() => priority);
  const [useFallbackOnly, setUseFallbackOnly] = useState<boolean>(false);
  const [hasFailed, setHasFailed] = useState<boolean>(false);

  const sources = getModernImageSources(src);
  const resolvedPictureClassName =
    pictureClassName ?? (disableWrapper ? 'contents' : 'block w-full h-full');

  useEffect(() => {
    setUseFallbackOnly(false);
    setHasFailed(false);
    const node = imgNodeRef.current;
    if (priority || (node && node.complete && node.naturalWidth > 0)) {
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
    }
  }, [src, priority]);

  useEffect(() => {
    if (priority) {
      setIsInView(true);
      return;
    }

    if (isInView) return;

    if (typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }

    const target = observerTargetRef.current;
    if (!target) {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            setIsInView(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        rootMargin,
        threshold: 0.01,
      }
    );

    observer.observe(target);

    return () => observer.disconnect();
  }, [priority, rootMargin, isInView]);

  const assignImgRef = (node: HTMLImageElement | null) => {
    imgNodeRef.current = node;
    if (node && node.complete && node.naturalWidth > 0) {
      setIsLoaded(true);
    }
    if (!imgRef) return;
    if (typeof imgRef === 'function') {
      imgRef(node);
    } else {
      (imgRef as React.MutableRefObject<HTMLImageElement | null>).current = node;
    }
  };

  const handleImageLoad: React.ReactEventHandler<HTMLImageElement> = (e) => {
    setIsLoaded(true);
    setHasFailed(false);
    onLoad?.(e);
  };

  const handleImageError: React.ReactEventHandler<HTMLImageElement> = () => {
    if (sources.hasModernVariants && !useFallbackOnly) {
      setUseFallbackOnly(true);
      return;
    }
    setHasFailed(true);
    setIsLoaded(true);
  };

  const pictureElement = hasFailed ? (
    <div
      role="img"
      aria-label={alt}
      className="absolute inset-0 w-full h-full flex flex-col items-center justify-center bg-[#EFEBE0] text-[#75603F] p-6 text-center"
    >
      <span className="font-mono text-[10px] tracking-[0.22em] uppercase text-[#695333]">
        RESIDENCIAS CARONÍ · ALTAMIRA
      </span>
      <span className="font-display text-sm text-[#1B1813]/80 mt-1.5 max-w-xs">{alt}</span>
    </div>
  ) : (
    <picture
      key={`${src}:${useFallbackOnly ? 'fallback' : 'modern'}`}
      className={resolvedPictureClassName}
    >
      {sources.hasModernVariants && !useFallbackOnly && (
        <source type="image/webp" srcSet={sizes ? webpCandidates(src, sources.webp) : sources.webp} sizes={sizes} />
      )}
      <img
        ref={assignImgRef}
        src={fallbackSrc || sources.fallback}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        draggable={draggable}
        onLoad={handleImageLoad}
        onError={handleImageError}
        onMouseMove={onMouseMove}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        style={style}
        className={`${className} transition-opacity duration-300 ${
          isLoaded || priority || disableWrapper ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </picture>
  );

  if (disableWrapper) {
    return pictureElement;
  }

  return (
    <div ref={observerTargetRef} className={wrapperClassName}>
      {!isLoaded && !priority && !hasFailed && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#EFEBE0] via-[#E5DFD0] to-[#EFEBE0] animate-pulse pointer-events-none"
        />
      )}
      {isInView && pictureElement}
    </div>
  );
};
