import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Focus,
  RotateCcw,
  X,
} from 'lucide-react';
import { normalizeDeg360 } from '../../../hooks/useMaps3DGeodeticConfig';
import {
  COMPASS_FOOTPRINT_SVG_POINTS,
  MAX_OFFSET_METERS,
  clampOffsetMeters,
  type ParcelCalibrationState,
  type RealWorldMetrics,
} from './maps3dSiteData';

interface Maps3DCalibrationDrawerProps {
  calibration: ParcelCalibrationState;
  setCalibration: React.Dispatch<React.SetStateAction<ParcelCalibrationState>>;
  modelOrientation: { heading: number; tilt: number; roll: number };
  realWorldMetrics: RealWorldMetrics;
  isPickMode: boolean;
  flattenParcelPad: boolean;
  showParcelOutline: boolean;
  savedHereFeedback: boolean;
  lastSavedTime: string | null;
  copiedCalib: boolean;
  onClose: () => void;
  onTogglePickMode: () => void;
  onRecenterCamera: () => void;
  onNudgePosition: (deltaNorthMeters: number, deltaEastMeters: number) => void;
  onRotateHeadingBy: (deltaDeg: number) => void;
  onScaleChange: (nextScale: number) => void;
  onToggleFlattenParcelPad: () => void;
  onToggleShowParcelOutline: () => void;
  onSavePosition: () => void;
  onCopyCalibration: () => void;
  onResetOriginal: () => void;
}

export const Maps3DCalibrationDrawer: React.FC<Maps3DCalibrationDrawerProps> = ({
  calibration,
  setCalibration,
  modelOrientation,
  realWorldMetrics,
  isPickMode,
  flattenParcelPad,
  showParcelOutline,
  savedHereFeedback,
  lastSavedTime,
  copiedCalib,
  onClose,
  onTogglePickMode,
  onRecenterCamera,
  onNudgePosition,
  onRotateHeadingBy,
  onScaleChange,
  onToggleFlattenParcelPad,
  onToggleShowParcelOutline,
  onSavePosition,
  onCopyCalibration,
  onResetOriginal,
}) => {
  const [nudgeStepMeters, setNudgeStepMeters] = useState<number>(1);
  const [showAdvancedAxes, setShowAdvancedAxes] = useState<boolean>(true);
  const [isDraggingDial, setIsDraggingDial] = useState<boolean>(false);
  const dialSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mult = e.shiftKey ? 5 : 1;
      const moveStep = nudgeStepMeters * mult;

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          onNudgePosition(moveStep, 0);
          break;
        case 'ArrowDown':
          e.preventDefault();
          onNudgePosition(-moveStep, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          onNudgePosition(0, moveStep);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          onNudgePosition(0, -moveStep);
          break;
        case 'q':
        case 'Q':
          e.preventDefault();
          onRotateHeadingBy(e.shiftKey ? -15 : -1);
          break;
        case 'e':
        case 'E':
          e.preventDefault();
          onRotateHeadingBy(e.shiftKey ? 15 : 1);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nudgeStepMeters, onNudgePosition, onRotateHeadingBy]);

  const updateHeadingFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const svg = dialSvgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const angleDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const snapped = Math.round(normalizeDeg360(angleDeg) * 2) / 2;
      setCalibration((prev) => ({ ...prev, heading: normalizeDeg360(snapped) }));
    },
    [setCalibration]
  );

  return (
    <div className="absolute top-[calc(env(safe-area-inset-top)+4.25rem)] right-3 sm:top-[68px] sm:right-4 z-30 w-[min(292px,calc(100vw-1.5rem))] sm:w-[324px] bg-[#14120E]/95 backdrop-blur-xl border border-[#C9A86A]/45 rounded-2xl p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] text-[#FAF8F5] max-h-[calc(84dvh-4.5rem)] overflow-y-auto no-scrollbar">
      <div className="flex items-center justify-between border-b border-[#C9A86A]/20 pb-2 mb-3">
        <div>
          <div className="font-meta text-[10px] tracking-[0.16em] uppercase text-[#C9A86A] font-bold">
            Posición &amp; Rotación 3D en Obra
          </div>
          <div className="font-mono text-[9px] text-[#C9C4B5]/80">
            {realWorldMetrics.parcelAreaM2} m² · Azimut {modelOrientation.heading.toFixed(1)}° ·
            E {calibration.offsetEastMeters >= 0 ? '+' : ''}
            {calibration.offsetEastMeters.toFixed(1)}m / N{' '}
            {calibration.offsetNorthMeters >= 0 ? '+' : ''}
            {calibration.offsetNorthMeters.toFixed(1)}m
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Cerrar panel de calibración"
          className="p-1 rounded-full text-[#C9C4B5] hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-3.5 text-[11px]">
        {/* Escala vertical topográfica */}
        <div className="mb-3 flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="font-meta text-[10px] text-[#C9A86A] tracking-[0.12em] uppercase font-semibold">
              Escala vertical
            </span>
            <span className="font-mono text-[10px] tabular-nums text-[#FAF8F5]">
              {calibration.verticalScale.toFixed(1)}×
            </span>
          </div>
          <input
            type="range"
            aria-label="Escala vertical topográfica"
            min={1.0}
            max={3.0}
            step={0.1}
            value={calibration.verticalScale}
            onChange={(e) =>
              setCalibration((prev) => ({ ...prev, verticalScale: Number(e.target.value) }))
            }
            className="w-full accent-[#C9A86A] cursor-pointer"
          />
        </div>

        {/* Acciones rápidas: Clic cenital + Enfocar cámara */}
        <div className="grid grid-cols-[1fr_auto] gap-1.5">
          <button
            onClick={onTogglePickMode}
            className={`font-meta text-[10px] py-2 px-3 rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              isPickMode
                ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                : 'bg-[#C9A86A]/18 border border-[#C9A86A]/50 text-[#FAF8F5] hover:bg-[#C9A86A]/30'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>{isPickMode ? 'CLIC EN OBRA...' : 'ANCLAR POR CLIC (CENITAL)'}</span>
          </button>
          <button
            onClick={onRecenterCamera}
            title="Enfocar cámara en la maqueta"
            className="font-meta text-[9px] px-2.5 py-2 rounded-full bg-black/45 border border-white/15 hover:border-[#C9A86A]/55 text-[#EFEBE0] flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Focus className="w-3.5 h-3.5 text-[#C9A86A]" />
          </button>
        </div>

        {/* SECCIÓN 1: DESPLAZAMIENTO E/O · N/S */}
        <div className="bg-black/35 border border-[#C9A86A]/22 rounded-xl p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-meta text-[9px] tracking-[0.14em] uppercase text-[#C9A86A] font-bold">
              Desplazamiento E/O · N/S
            </span>
            <div className="flex items-center gap-1">
              {[0.25, 1, 5, 15].map((step) => (
                <button
                  key={step}
                  onClick={() => setNudgeStepMeters(step)}
                  className={`font-mono text-[9px] px-1.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                    nudgeStepMeters === step
                      ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                      : 'bg-black/45 text-[#C9C4B5] border border-white/10 hover:text-white'
                  }`}
                >
                  {step}m
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 items-center max-w-[206px] mx-auto">
            <div />
            <button
              onClick={() => onNudgePosition(nudgeStepMeters, 0)}
              aria-label="Mover maqueta al Norte"
              className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
            >
              <ArrowUp className="w-3.5 h-3.5 text-[#C9A86A]" />
              <span className="font-mono text-[8px] text-[#C9C4B5]">NORTE</span>
            </button>
            <div />

            <button
              onClick={() => onNudgePosition(0, -nudgeStepMeters)}
              aria-label="Mover maqueta al Oeste"
              className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#C9A86A]" />
              <span className="font-mono text-[8px] text-[#C9C4B5]">OESTE</span>
            </button>
            <button
              onClick={() =>
                setCalibration((prev) => ({
                  ...prev,
                  offsetNorthMeters: 0,
                  offsetEastMeters: 0,
                }))
              }
              title="Centrar desplazamiento en (0 m, 0 m)"
              className="py-2 rounded-xl bg-[#C9A86A]/15 border border-[#C9A86A]/45 hover:bg-[#C9A86A]/30 font-mono text-[9px] text-[#C9A86A] font-bold cursor-pointer transition-colors"
            >
              0,0
            </button>
            <button
              onClick={() => onNudgePosition(0, nudgeStepMeters)}
              aria-label="Mover maqueta al Este"
              className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <span className="font-mono text-[8px] text-[#C9C4B5]">ESTE</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#C9A86A]" />
            </button>

            <div />
            <button
              onClick={() => onNudgePosition(-nudgeStepMeters, 0)}
              aria-label="Mover maqueta al Sur"
              className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
            >
              <span className="font-mono text-[8px] text-[#C9C4B5]">SUR</span>
              <ArrowDown className="w-3.5 h-3.5 text-[#C9A86A]" />
            </button>
            <div />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <span className="text-[#C9C4B5]">Este (+) / Oeste (−)</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  aria-label="Desplazamiento Este Oeste en metros"
                  min={-MAX_OFFSET_METERS}
                  max={MAX_OFFSET_METERS}
                  step={0.25}
                  value={calibration.offsetEastMeters}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      offsetEastMeters: clampOffsetMeters(Number(e.target.value)),
                    }))
                  }
                  className="w-16 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1.5 py-0.5 text-right text-[10px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                />
                <span className="text-[#C9C4B5]/70 text-[9px]">m</span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Deslizador Este Oeste"
              min={-MAX_OFFSET_METERS}
              max={MAX_OFFSET_METERS}
              step={0.25}
              value={calibration.offsetEastMeters}
              onChange={(e) =>
                setCalibration((prev) => ({
                  ...prev,
                  offsetEastMeters: clampOffsetMeters(Number(e.target.value)),
                }))
              }
              className="w-full accent-[#C9A86A] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <span className="text-[#C9C4B5]">Norte (+) / Sur (−)</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  aria-label="Desplazamiento Norte Sur en metros"
                  min={-MAX_OFFSET_METERS}
                  max={MAX_OFFSET_METERS}
                  step={0.25}
                  value={calibration.offsetNorthMeters}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      offsetNorthMeters: clampOffsetMeters(Number(e.target.value)),
                    }))
                  }
                  className="w-16 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1.5 py-0.5 text-right text-[10px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                />
                <span className="text-[#C9C4B5]/70 text-[9px]">m</span>
              </div>
            </div>
            <input
              type="range"
              aria-label="Deslizador Norte Sur"
              min={-MAX_OFFSET_METERS}
              max={MAX_OFFSET_METERS}
              step={0.25}
              value={calibration.offsetNorthMeters}
              onChange={(e) =>
                setCalibration((prev) => ({
                  ...prev,
                  offsetNorthMeters: clampOffsetMeters(Number(e.target.value)),
                }))
              }
              className="w-full accent-[#C9A86A] cursor-pointer"
            />
          </div>
          <div className="font-mono text-[8.5px] text-[#C9C4B5]/65 text-center">
            Teclado: ↑↓←→ mover · Q/E rotar · Shift ×5
          </div>
        </div>

        {/* SECCIÓN 2: BRÚJULA INTERACTIVA DE ROTACIÓN 3D */}
        <div className="bg-black/35 border border-[#C9A86A]/22 rounded-xl p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-meta text-[9px] tracking-[0.14em] uppercase text-[#C9A86A] font-bold">
              Rotación 3D (0°–360°)
            </span>
            <div className="flex items-center gap-1 font-mono text-[10px]">
              <input
                type="number"
                aria-label="Ángulo de rotación 3D en grados"
                min={0}
                max={360}
                step={0.5}
                value={modelOrientation.heading}
                onChange={(e) =>
                  setCalibration((prev) => ({
                    ...prev,
                    heading: normalizeDeg360(Number(e.target.value)),
                  }))
                }
                className="w-16 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1.5 py-0.5 text-right text-[10px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
              />
              <span className="text-[#C9C4B5]/70 text-[9px]">°</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <svg
              ref={dialSvgRef}
              viewBox="0 0 100 100"
              role="slider"
              tabIndex={0}
              aria-label="Brújula interactiva de rotación 3D"
              aria-valuemin={0}
              aria-valuemax={360}
              aria-valuenow={modelOrientation.heading}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  onRotateHeadingBy(e.shiftKey ? 15 : 1);
                } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  onRotateHeadingBy(e.shiftKey ? -15 : -1);
                }
              }}
              onPointerDown={(e) => {
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore pointer capture errors on synthetic/canceled pointers
                }
                setIsDraggingDial(true);
                updateHeadingFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!isDraggingDial) return;
                updateHeadingFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // Ignore pointer release errors
                }
                setIsDraggingDial(false);
              }}
              onPointerCancel={() => setIsDraggingDial(false)}
              className="w-[88px] h-[88px] shrink-0 cursor-grab active:cursor-grabbing select-none touch-none focus:outline-none focus:ring-2 focus:ring-[#C9A86A] rounded-full"
            >
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="#0D0C0A"
                stroke="#C9A86A"
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
              {Array.from({ length: 12 }).map((_, i) => {
                const deg = i * 30;
                const rad = (deg * Math.PI) / 180;
                const x1 = 50 + Math.sin(rad) * 38;
                const y1 = 50 - Math.cos(rad) * 38;
                const x2 = 50 + Math.sin(rad) * 43;
                const y2 = 50 - Math.cos(rad) * 43;
                return (
                  <line
                    key={deg}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#C9A86A"
                    strokeOpacity={deg % 90 === 0 ? '0.85' : '0.35'}
                    strokeWidth={deg % 90 === 0 ? '1.6' : '1'}
                  />
                );
              })}
              <text x="50" y="15" textAnchor="middle" fill="#C9A86A" fontSize="8" fontWeight="700" fontFamily="monospace">
                N
              </text>
              <text x="86" y="53" textAnchor="middle" fill="#C9C4B5" fontSize="7" fontFamily="monospace">
                E
              </text>
              <text x="50" y="91" textAnchor="middle" fill="#C9C4B5" fontSize="7" fontFamily="monospace">
                S
              </text>
              <text x="14" y="53" textAnchor="middle" fill="#C9C4B5" fontSize="7" fontFamily="monospace">
                O
              </text>

              <g transform={`rotate(${modelOrientation.heading} 50 50)`}>
                <polygon
                  points={COMPASS_FOOTPRINT_SVG_POINTS}
                  fill="rgba(201, 168, 106, 0.28)"
                  stroke="#C9A86A"
                  strokeWidth="1.4"
                />
                <line x1="50" y1="50" x2="50" y2="14" stroke="#FAF8F5" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="50" cy="14" r="3.4" fill="#C9A86A" stroke="#0A0908" strokeWidth="1" />
              </g>
              <circle cx="50" cy="50" r="2.2" fill="#FAF8F5" />
            </svg>

            <div className="flex-1 space-y-1.5">
              <div className="grid grid-cols-2 gap-1">
                {[
                  { deg: 0, label: '0° N' },
                  { deg: 90, label: '90° E' },
                  { deg: 180, label: '180° S' },
                  { deg: 270, label: '270° O' },
                ].map((snap) => (
                  <button
                    key={snap.deg}
                    onClick={() => setCalibration((prev) => ({ ...prev, heading: snap.deg }))}
                    className={`font-mono text-[9px] py-1 rounded-lg cursor-pointer transition-colors ${
                      Math.abs(modelOrientation.heading - snap.deg) < 0.6
                        ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                        : 'bg-black/45 text-[#C9C4B5] border border-white/10 hover:border-[#C9A86A]/50 hover:text-white'
                    }`}
                  >
                    {snap.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1">
                {[-90, -15, -1, 1, 15, 90].map((delta) => (
                  <button
                    key={delta}
                    onClick={() => onRotateHeadingBy(delta)}
                    className="font-mono text-[9px] py-1 rounded-lg bg-black/50 text-[#EFEBE0] border border-white/10 hover:border-[#C9A86A]/55 cursor-pointer transition-colors"
                  >
                    {delta > 0 ? `+${delta}°` : `${delta}°`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <input
            type="range"
            aria-label="Deslizador de rotación 360 grados"
            min={0}
            max={359.5}
            step={0.5}
            value={modelOrientation.heading}
            onChange={(e) =>
              setCalibration((prev) => ({
                ...prev,
                heading: normalizeDeg360(Number(e.target.value)),
              }))
            }
            className="w-full accent-[#C9A86A] cursor-pointer"
          />

          <button
            onClick={() => setShowAdvancedAxes((prev) => !prev)}
            className="w-full flex items-center justify-between pt-1.5 border-t border-white/10 text-[9px] font-mono text-[#C9A86A] hover:text-[#FAF8F5] cursor-pointer"
          >
            <span className="font-semibold">
              Apoyo de Planta / Ejes 3D (Tilt {modelOrientation.tilt}° · Roll {modelOrientation.roll}°)
            </span>
            {showAdvancedAxes ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {showAdvancedAxes && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-2 gap-1">
                {[
                  { label: 'DE PIE (270°)', tilt: 270, roll: 0 },
                  { label: 'DE PIE +90°', tilt: 270, roll: 90 },
                  { label: 'INVERTIR (90°)', tilt: 90, roll: 0 },
                  { label: 'LATERAL (0°)', tilt: 0, roll: 0 },
                ].map((preset) => {
                  const isActive =
                    Math.abs(modelOrientation.tilt - preset.tilt) < 0.6 &&
                    Math.abs(modelOrientation.roll - preset.roll) < 0.6;
                  return (
                    <button
                      key={preset.label}
                      onClick={() =>
                        setCalibration((prev) => ({
                          ...prev,
                          tilt: preset.tilt,
                          roll: preset.roll,
                        }))
                      }
                      className={`font-mono text-[8.5px] py-1 rounded-lg cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                          : 'bg-black/45 text-[#C9C4B5] border border-white/10 hover:border-[#C9A86A]/50 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[9px]">
                  <span className="text-[#C9C4B5]">Inclinación (Tilt X)</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Inclinación Tilt X en grados"
                      min={0}
                      max={360}
                      step={1}
                      value={modelOrientation.tilt}
                      onChange={(e) =>
                        setCalibration((prev) => ({
                          ...prev,
                          tilt: normalizeDeg360(Number(e.target.value)),
                        }))
                      }
                      className="w-14 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1 py-0.5 text-right text-[9.5px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                    />
                    <span className="text-[#C9C4B5]/70">°</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Deslizador de inclinación Tilt X"
                  min={0}
                  max={359}
                  step={1}
                  value={modelOrientation.tilt}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      tilt: normalizeDeg360(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[#C9A86A] cursor-pointer"
                />
                <div className="grid grid-cols-6 gap-1">
                  {[-90, -15, -1, 1, 15, 90].map((delta) => (
                    <button
                      key={delta}
                      onClick={() =>
                        setCalibration((prev) => ({
                          ...prev,
                          tilt: normalizeDeg360(prev.tilt + delta),
                        }))
                      }
                      className="font-mono text-[8.5px] py-0.5 rounded-md bg-black/45 text-[#EFEBE0] border border-white/10 hover:border-[#C9A86A]/55 cursor-pointer"
                    >
                      {delta > 0 ? `+${delta}°` : `${delta}°`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between font-mono text-[9px]">
                  <span className="text-[#C9C4B5]">Alabeo (Roll Y)</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Alabeo Roll Y en grados"
                      min={0}
                      max={360}
                      step={1}
                      value={modelOrientation.roll}
                      onChange={(e) =>
                        setCalibration((prev) => ({
                          ...prev,
                          roll: normalizeDeg360(Number(e.target.value)),
                        }))
                      }
                      className="w-14 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1 py-0.5 text-right text-[9.5px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                    />
                    <span className="text-[#C9C4B5]/70">°</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Deslizador de alabeo Roll Y"
                  min={0}
                  max={359}
                  step={1}
                  value={modelOrientation.roll}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      roll: normalizeDeg360(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[#C9A86A] cursor-pointer"
                />
                <div className="grid grid-cols-6 gap-1">
                  {[-90, -15, -1, 1, 15, 90].map((delta) => (
                    <button
                      key={delta}
                      onClick={() =>
                        setCalibration((prev) => ({
                          ...prev,
                          roll: normalizeDeg360(prev.roll + delta),
                        }))
                      }
                      className="font-mono text-[8.5px] py-0.5 rounded-md bg-black/45 text-[#EFEBE0] border border-white/10 hover:border-[#C9A86A]/55 cursor-pointer"
                    >
                      {delta > 0 ? `+${delta}°` : `${delta}°`}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => setCalibration((prev) => ({ ...prev, tilt: 270, roll: 0 }))}
                className="w-full font-mono text-[8.5px] py-1 rounded-md bg-[#C9A86A]/15 border border-[#C9A86A]/45 hover:bg-[#C9A86A]/25 text-[#FAF8F5] cursor-pointer"
              >
                PLANTA DE PIE (TILT 270° · ROLL 0°)
              </button>
            </div>
          )}
        </div>

        {/* SECCIÓN 3: ESCALA / PROPORCIÓN Y COTA DE SÓTANO */}
        <div className="space-y-2">
          <div className="space-y-1">
            <div className="flex justify-between font-mono text-[10px]">
              <span className="text-[#C9C4B5]">Escala acorde al Área</span>
              <span className="text-[#C9A86A] font-semibold">
                {calibration.scale.toFixed(2)}× ({realWorldMetrics.parcelAreaM2} m²)
              </span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1.15}
              step={0.01}
              value={calibration.scale}
              onChange={(e) => onScaleChange(Number(e.target.value))}
              className="w-full accent-[#C9A86A] cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1">
              {[
                { val: 0.74, label: '0.74× ant.' },
                { val: 0.85, label: '0.85×' },
                { val: 0.92, label: '0.92×' },
                { val: 1.0, label: '1:1 real' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  onClick={() => onScaleChange(opt.val)}
                  className={`font-mono text-[9px] py-1 rounded-full cursor-pointer transition-colors ${
                    Math.abs(calibration.scale - opt.val) < 0.015
                      ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                      : 'bg-black/40 text-[#C9C4B5] border border-white/10 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <div className="flex justify-between font-mono text-[10px] mb-1">
              <span className="text-[#C9C4B5]">Cota Sótano / Rasante</span>
              <span className="text-[#C9A86A] font-semibold">
                {calibration.altitudeOffset >= 0 ? '+' : ''}
                {calibration.altitudeOffset.toFixed(1)} m
              </span>
            </div>
            <input
              type="range"
              min={-10}
              max={10}
              step={0.1}
              value={calibration.altitudeOffset}
              onChange={(e) =>
                setCalibration((prev) => ({
                  ...prev,
                  altitudeOffset: Number(e.target.value),
                }))
              }
              className="w-full accent-[#C9A86A] cursor-pointer"
            />
          </label>
        </div>

        {/* Toggles de Parcela */}
        <div className="grid grid-cols-1 gap-1.5">
          <div className="flex items-center justify-between gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5">
            <span className="font-mono text-[10px] text-[#C9C4B5]">
              Aplanar Malla de Obra
            </span>
            <button
              onClick={onToggleFlattenParcelPad}
              className={`font-mono text-[9px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                flattenParcelPad ? 'bg-[#C9A86A] text-[#0A0908] font-bold' : 'bg-white/10 text-[#C9C4B5]'
              }`}
            >
              {flattenParcelPad ? 'ACTIVO' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5">
            <span className="font-mono text-[10px] text-[#C9C4B5]">
              Perímetro Dorado de Parcela
            </span>
            <button
              onClick={onToggleShowParcelOutline}
              className={`font-mono text-[9px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                showParcelOutline ? 'bg-[#C9A86A] text-[#0A0908] font-bold' : 'bg-white/10 text-[#C9C4B5]'
              }`}
            >
              {showParcelOutline ? 'ACTIVO' : 'OFF'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5">
            <span className="font-mono text-[10px] text-[#C9C4B5]">
              Acoplar Escala Z al Volumen
            </span>
            <button
              onClick={() =>
                setCalibration((prev) => ({
                  ...prev,
                  coupleBuildingVerticalScale: !prev.coupleBuildingVerticalScale,
                }))
              }
              className={`font-mono text-[9px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                calibration.coupleBuildingVerticalScale
                  ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                  : 'bg-white/10 text-[#C9C4B5]'
              }`}
            >
              {calibration.coupleBuildingVerticalScale ? 'ACTIVO' : '1:1 REAL'}
            </button>
          </div>
        </div>

        {/* Acciones inferiores */}
        <div className="space-y-1.5 pt-1">
          <button
            onClick={onSavePosition}
            className={`w-full font-meta text-[9.5px] py-2 rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              savedHereFeedback
                ? 'bg-emerald-600 text-white font-bold'
                : 'bg-[#C9A86A] text-[#0A0908] font-bold hover:bg-[#d8ba80]'
            }`}
          >
            {savedHereFeedback ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>POSICIÓN Y CÁMARA GUARDADAS{lastSavedTime ? ` (${lastSavedTime})` : ''}</span>
              </>
            ) : (
              <>
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>GUARDAR POSICIÓN ACTUAL</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onCopyCalibration}
              title="Copia las coordenadas exactas en JSON para fijarlas permanentemente en producción"
              className="font-meta text-[9px] py-1.5 rounded-full border border-white/15 bg-black/40 text-[#EFEBE0] hover:border-[#C9A86A]/50 flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              {copiedCalib ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  COPIADO
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#C9A86A]" />
                  COPIAR COTAS
                </>
              )}
            </button>

            <button
              onClick={onResetOriginal}
              className="font-meta text-[9px] py-1.5 rounded-full border border-[#C9A86A]/45 bg-[#C9A86A]/15 text-[#FAF8F5] hover:bg-[#C9A86A]/25 flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3 h-3 text-[#C9A86A]" />
              POSICIÓN ORIGINAL
            </button>
          </div>

          <p className="font-mono text-[8.5px] leading-snug text-[#C9C4B5]/70 text-center px-1 pt-0.5">
            «Guardar» aplica solo a este navegador. Para fijar esta posición en producción para todos los visitantes, pulsa «Copiar cotas».
          </p>
        </div>
      </div>
    </div>
  );
};
