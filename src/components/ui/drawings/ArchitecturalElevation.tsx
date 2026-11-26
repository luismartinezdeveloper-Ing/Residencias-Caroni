import React from 'react';
import { CaroniIsotype } from '../CaroniIsotype';

// Official Sello
export const CaroniSeal: React.FC<{ size?: number; color?: string }> = ({
  size = 110,
  color = '#8C7452',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="80" cy="80" r="76" stroke={color} strokeWidth="1" strokeDasharray="3 3" />
      <circle cx="80" cy="80" r="70" stroke={color} strokeWidth="0.8" />

      {/* Text in circle */}
      <path
        id="textPathUpper"
        d="M 22 80 A 58 58 0 0 1 138 80"
        fill="none"
      />
      <path
        id="textPathLower"
        d="M 138 80 A 58 58 0 0 1 22 80"
        fill="none"
      />

      <text fill={color} fontSize="8.5" fontFamily="Calibri, Inter, sans-serif" letterSpacing="0.28em">
        <textPath href="#textPathUpper" startOffset="50%" textAnchor="middle">
          RESIDENCIAS CARONÍ
        </textPath>
      </text>

      <text fill={color} fontSize="7" fontFamily="Calibri, Inter, sans-serif" letterSpacing="0.22em">
        <textPath href="#textPathLower" startOffset="50%" textAnchor="middle">
          ALTAMIRA · CARACAS · MMXXVIII
        </textPath>
      </text>

      {/* Center symbol */}
      <g transform="translate(48, 48) scale(0.64)">
        <CaroniIsotype color={color} size={100} />
      </g>
    </svg>
  );
};

// Official Elevation Architectural Drawing with Cotas & Floor Shading
export const ArchitecturalElevation: React.FC<{
  className?: string;
  showCotas?: boolean;
  highlightLevel?: string;
  selectedUnitId?: string;
  onSelectUnitId?: (unitId: string) => void;
  theme?: 'crema' | 'papel' | 'tinta';
}> = ({
  className = '',
  showCotas = true,
  highlightLevel,
  selectedUnitId,
  onSelectUnitId,
  theme = 'crema',
}) => {
  const isDark = theme === 'tinta';
  const lineColor = isDark ? '#EFEBE0' : '#1B1813';
  const cotaColor = '#8C8678';
  const mountainColor = '#8C7452';
  const accentColor = '#8C7452';

  const isLevelActive = (lvlCode: string) => {
    const raw = (highlightLevel || '').toLowerCase().trim();
    if (lvlCode === 'superior') {
      return (
        raw.includes('superior') ||
        raw.includes('mirador') ||
        raw.includes('coronación') ||
        raw.includes('coronacion') ||
        raw.includes('25.50') ||
        raw.includes('21.25') ||
        selectedUnitId === 'mirador-norte' ||
        selectedUnitId === 'mirador-sur'
      );
    }
    if (lvlCode === 'p3') {
      return (
        raw === 'p3' ||
        raw.includes('p3') ||
        raw.includes('tipo 03') ||
        raw.includes('17.00') ||
        selectedUnitId === 'residencia-03-norte' ||
        selectedUnitId === 'residencia-03-sur'
      );
    }
    if (lvlCode === 'p2') {
      return (
        raw === 'p2' ||
        raw.includes('p2') ||
        raw.includes('tipo 02') ||
        raw.includes('12.75') ||
        selectedUnitId === 'residencia-02-norte' ||
        selectedUnitId === 'residencia-02-sur'
      );
    }
    if (lvlCode === 'pb') {
      return (
        raw.includes('pb') ||
        raw.includes('jardín') ||
        raw.includes('jardin') ||
        raw.includes('dúplex') ||
        raw.includes('duplex') ||
        raw.includes('4.25') ||
        raw.includes('8.50') ||
        raw.includes('0.00') ||
        selectedUnitId === 'jardin-norte' ||
        selectedUnitId === 'jardin-sur'
      );
    }
    if (lvlCode === 'sotano') {
      return raw.includes('sótano') || raw.includes('sotano') || raw.includes('-3.50');
    }
    return false;
  };

  const isJNActive = selectedUnitId === 'jardin-norte' || (!selectedUnitId && isLevelActive('pb'));
  const isJSActive = selectedUnitId === 'jardin-sur' || (!selectedUnitId && isLevelActive('pb'));
  const isR2NActive = selectedUnitId === 'residencia-02-norte' || (!selectedUnitId && isLevelActive('p2'));
  const isR2SActive = selectedUnitId === 'residencia-02-sur' || (!selectedUnitId && isLevelActive('p2'));
  const isR3NActive = selectedUnitId === 'residencia-03-norte' || (!selectedUnitId && isLevelActive('p3'));
  const isR3SActive = selectedUnitId === 'residencia-03-sur' || (!selectedUnitId && isLevelActive('p3'));
  const isMNActive = selectedUnitId === 'mirador-norte' || (!selectedUnitId && isLevelActive('superior'));
  const isMSActive = selectedUnitId === 'mirador-sur' || (!selectedUnitId && isLevelActive('superior'));
  const isSotanoActive = isLevelActive('sotano');

  return (
    <div className={`relative w-full ${className}`}>
      <svg
        viewBox="0 0 850 420"
        className="w-full h-auto max-h-[460px] select-none"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="archHatchActive"
            width="8"
            height="8"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="8" stroke={accentColor} strokeWidth="1.2" opacity="0.45" />
          </pattern>

          <pattern
            id="archHatchGarden"
            width="10"
            height="10"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="10" stroke={accentColor} strokeWidth="0.8" opacity="0.35" />
            <line x1="0" y1="0" x2="10" y2="0" stroke={accentColor} strokeWidth="0.8" opacity="0.35" />
          </pattern>

          <linearGradient id="bronzeFloorWash" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#8C7452" stopOpacity="0.32" />
            <stop offset="50%" stopColor="#8C7452" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#8C7452" stopOpacity="0.32" />
          </linearGradient>

          <linearGradient id="bronzeSoftWash" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8C7452" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#8C7452" stopOpacity="0.12" />
          </linearGradient>
        </defs>

        <path
          d="M 10 220 Q 140 130 260 90 T 520 70 T 720 120 T 840 180"
          stroke={mountainColor}
          strokeWidth="0.8"
          strokeDasharray="4 3"
          opacity="0.6"
        />
        <path
          d="M 60 230 Q 220 140 380 110 T 640 95 T 840 150"
          stroke={mountainColor}
          strokeWidth="0.5"
          opacity="0.4"
        />

        <text
          x="320"
          y="60"
          fill={cotaColor}
          fontSize="9"
          fontFamily="Calibri, Inter, sans-serif"
          letterSpacing="0.22em"
          textAnchor="middle"
        >
          PARQUE NACIONAL WARAIRA REPANO · LÍNEA DE CONTACTO
        </text>

        <line x1="60" y1="360" x2="720" y2="360" stroke={lineColor} strokeWidth="2.5" />
        <line x1="40" y1="360" x2="740" y2="360" stroke={lineColor} strokeWidth="0.5" />

        {/* LEVEL 01: DÚPLEX PB + 1 */}
        {isLevelActive('pb') && (
          <rect x="180" y="275" width="440" height="85" fill="url(#bronzeSoftWash)" />
        )}

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('jardin-norte')}>
          <rect
            x="180"
            y="275"
            width="220"
            height="85"
            fill={isJNActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isJNActive ? accentColor : 'transparent'}
            strokeWidth={isJNActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isJNActive && <rect x="180" y="275" width="220" height="85" fill="url(#archHatchActive)" />}
        </g>

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('jardin-sur')}>
          <rect
            x="400"
            y="275"
            width="220"
            height="85"
            fill={isJSActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isJSActive ? accentColor : 'transparent'}
            strokeWidth={isJSActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isJSActive && <rect x="400" y="275" width="220" height="85" fill="url(#archHatchActive)" />}
        </g>

        <rect
          x="180"
          y="275"
          width="440"
          height="85"
          stroke={isLevelActive('pb') ? accentColor : lineColor}
          strokeWidth={isLevelActive('pb') ? '1.8' : '1.2'}
          fill="none"
          pointerEvents="none"
        />
        <line
          x1="180"
          y1="318"
          x2="620"
          y2="318"
          stroke={isLevelActive('pb') ? accentColor : lineColor}
          strokeWidth="0.8"
          strokeDasharray="3 3"
          pointerEvents="none"
        />

        <g className={isJNActive ? 'opacity-100' : 'opacity-80'}>
          <line
            x1="80"
            y1="360"
            x2="180"
            y2="360"
            stroke={isJNActive ? accentColor : lineColor}
            strokeWidth={isJNActive ? '2.2' : '1.2'}
          />
          {isJNActive && <rect x="80" y="338" width="100" height="22" fill="url(#archHatchGarden)" />}
          <path
            d="M 90 360 L 90 348 L 170 348 L 170 360"
            stroke={accentColor}
            strokeWidth={isJNActive ? '1.2' : '0.8'}
            fill={isJNActive ? `${accentColor}25` : 'none'}
          />
          <text
            x="130"
            y="342"
            fill={isJNActive ? accentColor : cotaColor}
            fontSize="8"
            fontWeight={isJNActive ? 'bold' : 'normal'}
            fontFamily="Calibri, Inter"
            letterSpacing="0.18em"
            textAnchor="middle"
          >
            JARDÍN NORTE 350 m²
          </text>
        </g>

        <g className={isJSActive ? 'opacity-100' : 'opacity-80'}>
          <line
            x1="620"
            y1="360"
            x2="720"
            y2="360"
            stroke={isJSActive ? accentColor : lineColor}
            strokeWidth={isJSActive ? '2.2' : '1.2'}
          />
          {isJSActive && <rect x="620" y="338" width="100" height="22" fill="url(#archHatchGarden)" />}
          <path
            d="M 630 360 L 630 348 L 710 348 L 710 360"
            stroke={accentColor}
            strokeWidth={isJSActive ? '1.2' : '0.8'}
            fill={isJSActive ? `${accentColor}25` : 'none'}
          />
          <text
            x="670"
            y="342"
            fill={isJSActive ? accentColor : cotaColor}
            fontSize="8"
            fontWeight={isJSActive ? 'bold' : 'normal'}
            fontFamily="Calibri, Inter"
            letterSpacing="0.18em"
            textAnchor="middle"
          >
            JARDÍN SUR 280 m²
          </text>
        </g>

        {/* LEVEL 02: PLANTA TIPO P2 */}
        {isLevelActive('p2') && (
          <rect x="180" y="218" width="440" height="57" fill="url(#bronzeSoftWash)" />
        )}

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('residencia-02-norte')}>
          <rect
            x="180"
            y="218"
            width="220"
            height="57"
            fill={isR2NActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isR2NActive ? accentColor : 'transparent'}
            strokeWidth={isR2NActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isR2NActive && <rect x="180" y="218" width="220" height="57" fill="url(#archHatchActive)" />}
        </g>

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('residencia-02-sur')}>
          <rect
            x="400"
            y="218"
            width="220"
            height="57"
            fill={isR2SActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isR2SActive ? accentColor : 'transparent'}
            strokeWidth={isR2SActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isR2SActive && <rect x="400" y="218" width="220" height="57" fill="url(#archHatchActive)" />}
        </g>

        <rect
          x="180"
          y="218"
          width="440"
          height="57"
          stroke={isLevelActive('p2') ? accentColor : lineColor}
          strokeWidth={isLevelActive('p2') ? '1.8' : '1.2'}
          fill="none"
          pointerEvents="none"
        />
        <rect
          x="155"
          y="222"
          width="25"
          height="49"
          stroke={isLevelActive('p2') ? accentColor : lineColor}
          strokeWidth={isLevelActive('p2') ? '1.4' : '1'}
          fill={isLevelActive('p2') ? `${accentColor}25` : 'none'}
        />
        <line x1="155" y1="246" x2="180" y2="246" stroke={cotaColor} strokeWidth="0.5" />

        {/* LEVEL 03: PLANTA TIPO P3 */}
        {isLevelActive('p3') && (
          <rect x="180" y="161" width="440" height="57" fill="url(#bronzeSoftWash)" />
        )}

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('residencia-03-norte')}>
          <rect
            x="180"
            y="161"
            width="220"
            height="57"
            fill={isR3NActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isR3NActive ? accentColor : 'transparent'}
            strokeWidth={isR3NActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isR3NActive && <rect x="180" y="161" width="220" height="57" fill="url(#archHatchActive)" />}
        </g>

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('residencia-03-sur')}>
          <rect
            x="400"
            y="161"
            width="220"
            height="57"
            fill={isR3SActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isR3SActive ? accentColor : 'transparent'}
            strokeWidth={isR3SActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isR3SActive && <rect x="400" y="161" width="220" height="57" fill="url(#archHatchActive)" />}
        </g>

        <rect
          x="180"
          y="161"
          width="440"
          height="57"
          stroke={isLevelActive('p3') ? accentColor : lineColor}
          strokeWidth={isLevelActive('p3') ? '1.8' : '1.2'}
          fill="none"
          pointerEvents="none"
        />
        <rect
          x="155"
          y="165"
          width="25"
          height="49"
          stroke={isLevelActive('p3') ? accentColor : lineColor}
          strokeWidth={isLevelActive('p3') ? '1.4' : '1'}
          fill={isLevelActive('p3') ? `${accentColor}25` : 'none'}
        />

        {/* LEVEL SUPERIOR: CORONACIÓN & MIRADORES */}
        {isLevelActive('superior') && (
          <rect x="180" y="100" width="440" height="61" fill="url(#bronzeSoftWash)" />
        )}

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('mirador-norte')}>
          <rect
            x="180"
            y="100"
            width="220"
            height="61"
            fill={isMNActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isMNActive ? accentColor : 'transparent'}
            strokeWidth={isMNActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isMNActive && <rect x="180" y="100" width="220" height="61" fill="url(#archHatchActive)" />}
        </g>

        <g className="cursor-pointer group" onClick={() => onSelectUnitId && onSelectUnitId('mirador-sur')}>
          <rect
            x="400"
            y="100"
            width="220"
            height="61"
            fill={isMSActive ? 'url(#bronzeFloorWash)' : 'transparent'}
            stroke={isMSActive ? accentColor : 'transparent'}
            strokeWidth={isMSActive ? '2.4' : '0'}
            className="transition-all duration-200"
          />
          {isMSActive && <rect x="400" y="100" width="220" height="61" fill="url(#archHatchActive)" />}
        </g>

        <rect
          x="180"
          y="100"
          width="440"
          height="61"
          stroke={isLevelActive('superior') ? accentColor : lineColor}
          strokeWidth={isLevelActive('superior') ? '2' : '1.5'}
          fill="none"
          pointerEvents="none"
        />
        <line
          x1="180"
          y1="130"
          x2="620"
          y2="130"
          stroke={isLevelActive('superior') ? accentColor : lineColor}
          strokeWidth="0.8"
          strokeDasharray="3 3"
          pointerEvents="none"
        />

        <g className={isLevelActive('superior') ? 'opacity-100' : 'opacity-85'}>
          <rect
            x="220"
            y="78"
            width="360"
            height="22"
            stroke={accentColor}
            strokeWidth={isLevelActive('superior') ? '1.4' : '1'}
            fill={isLevelActive('superior') ? `${accentColor}25` : 'none'}
          />
          {[240, 280, 320, 360, 400, 440, 480, 520, 560].map((xP) => (
            <line
              key={xP}
              x1={xP}
              y1="78"
              x2={xP}
              y2="100"
              stroke={accentColor}
              strokeWidth={isLevelActive('superior') ? '0.9' : '0.6'}
            />
          ))}
          <text
            x="400"
            y="92"
            fill={isLevelActive('superior') ? '#1B1813' : accentColor}
            fontSize="8"
            fontWeight="bold"
            fontFamily="Calibri, Inter"
            letterSpacing="0.2em"
            textAnchor="middle"
          >
            PERGOLADO & MIRADOR A CIELO ABIERTO · COTA +25.50
          </text>
        </g>

        <line x1="400" y1="100" x2="400" y2="360" stroke={lineColor} strokeWidth="1.8" pointerEvents="none" />

        {[225, 270, 315, 360, 445, 490, 535, 580].map((xPos, idx) => (
          <g key={idx} opacity={0.7} pointerEvents="none">
            <line x1={xPos} y1="110" x2={xPos} y2="150" stroke={lineColor} strokeWidth="0.7" />
            <line x1={xPos} y1="170" x2={xPos} y2="210" stroke={lineColor} strokeWidth="0.7" />
            <line x1={xPos} y1="228" x2={xPos} y2="268" stroke={lineColor} strokeWidth="0.7" />
            <line x1={xPos} y1="285" x2={xPos} y2="350" stroke={lineColor} strokeWidth="0.7" />
          </g>
        ))}

        <g pointerEvents="none">
          <text
            x="290"
            y={isJNActive ? '318' : '325'}
            fill={isJNActive ? '#1B1813' : lineColor}
            fontSize={isJNActive ? '11.5' : '10'}
            fontWeight={isJNActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Jardín Norte
          </text>
          {isJNActive && (
            <text
              x="290"
              y="336"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (1.030 m²)
            </text>
          )}

          <text
            x="510"
            y={isJSActive ? '318' : '325'}
            fill={isJSActive ? '#1B1813' : lineColor}
            fontSize={isJSActive ? '11.5' : '10'}
            fontWeight={isJSActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Jardín Sur
          </text>
          {isJSActive && (
            <text
              x="510"
              y="336"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (931 m²)
            </text>
          )}

          <text
            x="290"
            y={isR2NActive ? '243' : '249'}
            fill={isR2NActive ? '#1B1813' : lineColor}
            fontSize={isR2NActive ? '11.5' : '10'}
            fontWeight={isR2NActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Residencia 02 Norte
          </text>
          {isR2NActive && (
            <text
              x="290"
              y="259"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (415 m²)
            </text>
          )}

          <text
            x="510"
            y={isR2SActive ? '243' : '249'}
            fill={isR2SActive ? '#1B1813' : lineColor}
            fontSize={isR2SActive ? '11.5' : '10'}
            fontWeight={isR2SActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Residencia 02 Sur
          </text>
          {isR2SActive && (
            <text
              x="510"
              y="259"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (415 m²)
            </text>
          )}

          <text
            x="290"
            y={isR3NActive ? '186' : '192'}
            fill={isR3NActive ? '#1B1813' : lineColor}
            fontSize={isR3NActive ? '11.5' : '10'}
            fontWeight={isR3NActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Residencia 03 Norte
          </text>
          {isR3NActive && (
            <text
              x="290"
              y="202"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (415 m²)
            </text>
          )}

          <text
            x="510"
            y={isR3SActive ? '186' : '192'}
            fill={isR3SActive ? '#1B1813' : lineColor}
            fontSize={isR3SActive ? '11.5' : '10'}
            fontWeight={isR3SActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Residencia 03 Sur
          </text>
          {isR3SActive && (
            <text
              x="510"
              y="202"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (415 m²)
            </text>
          )}

          <text
            x="290"
            y={isMNActive ? '127' : '133'}
            fill={isMNActive ? '#1B1813' : lineColor}
            fontSize={isMNActive ? '11.5' : '10'}
            fontWeight={isMNActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Mirador Norte
          </text>
          {isMNActive && (
            <text
              x="290"
              y="144"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (610 m²)
            </text>
          )}

          <text
            x="510"
            y={isMSActive ? '127' : '133'}
            fill={isMSActive ? '#1B1813' : lineColor}
            fontSize={isMSActive ? '11.5' : '10'}
            fontWeight={isMSActive ? 'bold' : 'normal'}
            fontFamily="EB Garamond, serif"
            textAnchor="middle"
          >
            Mirador Sur
          </text>
          {isMSActive && (
            <text
              x="510"
              y="144"
              fill={accentColor}
              fontSize="7.5"
              fontWeight="bold"
              fontFamily="Calibri, Inter"
              letterSpacing="0.14em"
              textAnchor="middle"
            >
              ● SELECCIONADO (610 m²)
            </text>
          )}
        </g>

        {/* SÓTANO */}
        <g className="cursor-pointer" onClick={() => onSelectUnitId && onSelectUnitId('sotano')}>
          <rect
            x="180"
            y="360"
            width="440"
            height="42"
            stroke={isSotanoActive ? accentColor : cotaColor}
            strokeWidth={isSotanoActive ? '2' : '1'}
            strokeDasharray="3 3"
            fill={isSotanoActive ? 'url(#bronzeSoftWash)' : 'none'}
          />
          <text
            x="400"
            y="384"
            fill={isSotanoActive ? accentColor : cotaColor}
            fontSize="8.5"
            fontWeight={isSotanoActive ? 'bold' : 'normal'}
            fontFamily="Calibri, Inter"
            letterSpacing="0.22em"
            textAnchor="middle"
          >
            SÓTANO PRIVADO · 36 PUESTOS DE ESTACIONAMIENTO · -3.50
          </text>
        </g>

        {/* 7 OFFICIAL COTAS DE FACHADA */}
        {showCotas && (
          <g transform="translate(635, 0)">
            <line x1="45" y1="78" x2="45" y2="360" stroke={cotaColor} strokeWidth="0.6" />

            {[
              { val: '+25.50', y: 78, label: 'Coronación', key: 'superior' },
              { val: '+21.25', y: 100, label: 'Cubierta Mirador', key: 'superior' },
              { val: '+17.00', y: 161, label: 'Planta P3', key: 'p3' },
              { val: '+12.75', y: 218, label: 'Planta P2', key: 'p2' },
              { val: '+8.50', y: 275, label: 'Planta Alta Dúplex', key: 'pb' },
              { val: '+4.25', y: 318, label: 'Planta Baja', key: 'pb' },
              { val: '±0.00', y: 360, label: 'Cero de Proyecto', key: 'pb' },
            ].map((cota, i) => {
              const isCotaActive = isLevelActive(cota.key);
              return (
                <g key={i} className="transition-all duration-200">
                  <line
                    x1="40"
                    y1={cota.y}
                    x2={isCotaActive ? '54' : '50'}
                    y2={cota.y}
                    stroke={accentColor}
                    strokeWidth={isCotaActive ? '2.4' : '1.2'}
                  />
                  <line
                    x1="-15"
                    y1={cota.y}
                    x2="40"
                    y2={cota.y}
                    stroke={isCotaActive ? accentColor : cotaColor}
                    strokeWidth={isCotaActive ? '0.9' : '0.4'}
                    strokeDasharray="2 2"
                    opacity={isCotaActive ? 1 : 0.5}
                  />
                  <text
                    x="56"
                    y={cota.y + 3.5}
                    fill={isCotaActive ? accentColor : lineColor}
                    fontSize={isCotaActive ? '10.5' : '9.5'}
                    fontFamily="Calibri, Inter, sans-serif"
                    fontWeight={isCotaActive ? 'bold' : '600'}
                    letterSpacing="0.1em"
                  >
                    {cota.val}
                  </text>
                  <text
                    x="112"
                    y={cota.y + 3.5}
                    fill={isCotaActive ? '#1B1813' : cotaColor}
                    fontSize={isCotaActive ? '8' : '7.5'}
                    fontWeight={isCotaActive ? 'bold' : 'normal'}
                    fontFamily="Calibri, Inter, sans-serif"
                    letterSpacing="0.15em"
                  >
                    {cota.label}
                  </text>
                  {isCotaActive && (
                    <text
                      x="32"
                      y={cota.y + 3.5}
                      fill={accentColor}
                      fontSize="9"
                      fontWeight="bold"
                      fontFamily="Calibri, Inter"
                      textAnchor="end"
                    >
                      ►
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
};
