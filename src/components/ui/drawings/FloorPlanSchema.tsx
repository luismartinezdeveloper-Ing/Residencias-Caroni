import React from 'react';
import { useIntl } from 'react-intl';

// Architectural Floor Plan Schema
export const FloorPlanSchema: React.FC<{
  typology: 'Jardín' | 'Residencia' | 'Mirador';
  orientation: 'Norte' | 'Sur';
  planType?: 'Social' | 'Privada';
}> = ({ typology, orientation, planType = 'Social' }) => {
  const intl = useIntl();
  const isEn = intl.locale === 'en';
  const orientationLabel = isEn
    ? orientation === 'Norte'
      ? 'North'
      : 'South'
    : orientation;
  const planTypeLabel = isEn
    ? planType === 'Social'
      ? 'SOCIAL'
      : 'PRIVATE'
    : planType.toUpperCase();

  const titleId =
    typology === 'Jardín'
      ? planType === 'Social'
        ? 'floorplan.title.jardinSocial'
        : 'floorplan.title.jardinPrivate'
      : typology === 'Residencia'
        ? 'floorplan.title.single'
        : planType === 'Social'
          ? 'floorplan.title.phSocial'
          : 'floorplan.title.phPrivate';

  return (
    <div className="border border-[#C9C4B5] bg-white p-6 relative">
      <div className="flex justify-between items-center border-b border-[#1B1813] pb-3 mb-4">
        <div>
          <span className="font-meta text-[10px] text-[#8C8678]">
            {typology === 'Residencia'
              ? intl.formatMessage({ id: 'floorplan.eyebrow.single' })
              : intl.formatMessage({ id: 'floorplan.eyebrow.split' }, { planType: planTypeLabel })}
          </span>
          <h4 className="font-display text-lg text-[#1B1813]">
            {intl.formatMessage({ id: titleId }, { orientation: orientationLabel })}
          </h4>
        </div>
        <div className="text-right font-meta text-[10px] text-[#8C7452]">
          {intl.formatMessage({ id: 'floorplan.scale' })}
        </div>
      </div>

      <svg viewBox="0 0 500 280" className="w-full h-auto select-none" fill="none">
        <rect x="30" y="30" width="440" height="220" stroke="#1B1813" strokeWidth="1.8" fill="#FAF9F6" />

        {planType === 'Privada' ? (
          <>
            <rect x="30" y="30" width="220" height="220" stroke="#1B1813" strokeWidth="1.2" fill="#F4F1EA" />
            <text x="140" y="130" fill="#1B1813" fontSize="13" fontFamily="EB Garamond" textAnchor="middle">
              Master Suite
            </text>
            <text x="140" y="150" fill="#8C8678" fontSize="8.5" fontFamily="Calibri, Inter" textAnchor="middle">
              {isEn ? 'WALK-IN DRESSING · DOUBLE BATH' : 'VESTIER WALKIN CLOSET · BAÑO DOBLE'}
            </text>
            {typology === 'Jardín' ? (
              <>
                <rect x="250" y="30" width="220" height="73" stroke="#1B1813" strokeWidth="1" fill="none" />
                <text x="360" y="70" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">Suite 02</text>
                <text x="360" y="85" fill="#8C8678" fontSize="7" fontFamily="Calibri, Inter" textAnchor="middle">
                  {isEn ? 'PRIVATE BATH' : 'BAÑO PRIVADO'}
                </text>

                <rect x="250" y="103" width="220" height="73" stroke="#1B1813" strokeWidth="1" fill="none" />
                <text x="360" y="143" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">Suite 03</text>
                <text x="360" y="158" fill="#8C8678" fontSize="7" fontFamily="Calibri, Inter" textAnchor="middle">
                  {isEn ? 'PRIVATE BATH' : 'BAÑO PRIVADO'}
                </text>

                <rect x="250" y="176" width="220" height="74" stroke="#1B1813" strokeWidth="1" fill="none" />
                <text x="360" y="215" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">
                  {isEn ? 'Suite 04 / Study' : 'Suite 04 / Estudio'}
                </text>
                <text x="360" y="230" fill="#8C8678" fontSize="7" fontFamily="Calibri, Inter" textAnchor="middle">
                  {isEn ? 'PRIVATE BATH' : 'BAÑO PRIVADO'}
                </text>
              </>
            ) : (
              <>
                <rect x="250" y="30" width="220" height="110" stroke="#1B1813" strokeWidth="1" fill="none" />
                <text x="360" y="85" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">Suite 02</text>
                <text x="360" y="100" fill="#8C8678" fontSize="7" fontFamily="Calibri, Inter" textAnchor="middle">
                  {isEn ? 'PRIVATE BATH' : 'BAÑO PRIVADO'}
                </text>

                <rect x="250" y="140" width="220" height="110" stroke="#1B1813" strokeWidth="1" fill="none" />
                <text x="360" y="195" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">
                  {isEn ? 'Suite 03 / Study' : 'Suite 03 / Estudio'}
                </text>
                <text x="360" y="210" fill="#8C8678" fontSize="7" fontFamily="Calibri, Inter" textAnchor="middle">
                  {isEn ? 'PRIVATE BATH' : 'BAÑO PRIVADO'}
                </text>
              </>
            )}
          </>
        ) : typology === 'Jardín' ? (
          <>
            <rect x="30" y="30" width="440" height="70" stroke="#8C7452" strokeWidth="1" fill="#F4F1EA" strokeDasharray="3 3" />
            <text x={orientation === 'Norte' ? '185' : '250'} y="68" fill="#8C7452" fontSize="9" fontFamily="Calibri, Inter" letterSpacing="0.15em" textAnchor="middle">
              {isEn
                ? `EXCLUSIVE PRIVATE GARDEN (${orientation === 'Norte' ? '350.89' : '280.40'} M²)`
                : `JARDÍN PRIVADO EXCLUSIVO (${orientation === 'Norte' ? '350,89' : '280,40'} M²)`}
            </text>
            {orientation === 'Norte' && (
              <>
                <rect x="340" y="42" width="100" height="36" stroke="#8C7452" strokeWidth="0.8" fill="none" />
                <text x="390" y="64" fill="#8C8678" fontSize="8" fontFamily="Calibri, Inter" textAnchor="middle">
                  {isEn ? 'LAP POOL' : 'LÁMINA DE AGUA'}
                </text>
              </>
            )}

            <rect x="30" y="100" width="440" height="40" stroke="#1B1813" strokeWidth="1" fill="none" />
            <text x="250" y="124" fill="#8C8678" fontSize="9" fontFamily="Calibri, Inter" letterSpacing="0.18em" textAnchor="middle">
              {isEn
                ? `COVERED TERRACE (${orientation === 'Norte' ? '120.75' : '110.50'} M²)`
                : `TERRAZA CUBIERTA (${orientation === 'Norte' ? '120,75' : '110,50'} M²)`}
            </text>

            <line x1="250" y1="140" x2="250" y2="250" stroke="#1B1813" strokeWidth="1.2" />
            <text x="140" y="180" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Main Living Salon' : 'Gran Salón Principal'}
            </text>
            <text x="140" y="196" fill="#8C8678" fontSize="8" fontFamily="Calibri, Inter" textAnchor="middle">
              {isEn ? 'DOUBLE HEIGHT' : 'DOBLE ALTURA'}
            </text>

            <text x="350" y="180" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Dining & Kitchen' : 'Comedor & Cocina'}
            </text>
            <text x="350" y="196" fill="#8C8678" fontSize="8" fontFamily="Calibri, Inter" textAnchor="middle">
              {isEn ? 'PANTRY + SERVICE QUARTERS' : 'DESPENSA + ÁREA DE FAENA'}
            </text>

            <rect x="220" y="210" width="60" height="40" stroke="#8C7452" strokeWidth="1" fill="none" />
            <text x="250" y="234" fill="#8C7452" fontSize="7.5" fontFamily="Calibri, Inter" letterSpacing="0.1em" textAnchor="middle">
              {isEn ? 'CORE / STAIRS' : 'NÚCLEO / ESCALERA'}
            </text>
          </>
        ) : typology === 'Residencia' ? (
          <>
            <rect x="30" y="30" width="440" height="45" stroke="#8C7452" strokeWidth="1" fill="#F4F1EA" />
            <text x="250" y="58" fill="#8C7452" fontSize="9.5" fontFamily="Calibri, Inter" letterSpacing="0.2em" textAnchor="middle">
              {isEn ? 'CONTINUOUS FRONT TERRACE (92.01 M²)' : 'TERRAZA FRONTAL CONTINUA (92,01 M²)'}
            </text>

            <rect x="30" y="75" width="280" height="100" stroke="#1B1813" strokeWidth="1" fill="none" />
            <text x="170" y="125" fill="#1B1813" fontSize="12" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Social Area / Living Pavilion' : 'Área Social / Gran Estar'}
            </text>
            <text x="170" y="142" fill="#8C8678" fontSize="8" fontFamily="Calibri, Inter" textAnchor="middle">
              {isEn ? 'FLOOR-TO-CEILING GLAZING' : 'VENTANALES PISO A TECHO'}
            </text>

            <rect x="310" y="75" width="160" height="100" stroke="#1B1813" strokeWidth="1" fill="none" />
            <text x="390" y="120" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Private Wing Access' : 'Acceso a Zona Íntima'}
            </text>

            <rect x="30" y="175" width="440" height="75" stroke="#1B1813" strokeWidth="0.8" fill="none" />
            <text x="250" y="215" fill="#1B1813" fontSize="10" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Dining / Kitchen / Service Area' : 'Comedor / Cocina / Área de Servicio'}
            </text>
          </>
        ) : (
          <>
            <rect x="30" y="30" width="440" height="65" stroke="#8C7452" strokeWidth="1.2" fill="#F4F1EA" />
            <text x="250" y="65" fill="#8C7452" fontSize="10" fontFamily="Calibri, Inter" letterSpacing="0.22em" textAnchor="middle">
              {isEn
                ? 'OPEN-SKY OVERLOOK (180.50 M²) · DATUM +25.50'
                : 'MIRADOR A CIELO ABIERTO (180,50 M²) · COTA +25.50'}
            </text>

            <rect x="30" y="95" width="290" height="155" stroke="#1B1813" strokeWidth="1" fill="none" />
            <text x="175" y="170" fill="#1B1813" fontSize="13" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Crown Living Salon & Dining' : 'Salón de Coronación & Comedor'}
            </text>
            <text x="175" y="188" fill="#8C8678" fontSize="8.5" fontFamily="Calibri, Inter" textAnchor="middle">
              {isEn ? '180° VIEWS OF WARAIRA REPANO & VALLEY' : 'VISTA 180° AL WARAIRA REPANO Y VALLE'}
            </text>

            <rect x="320" y="95" width="150" height="155" stroke="#1B1813" strokeWidth="1" fill="none" />
            <text x="395" y="165" fill="#1B1813" fontSize="11" fontFamily="EB Garamond" textAnchor="middle">
              {isEn ? 'Bedroom Wing Access' : 'Acceso a Habitaciones'}
            </text>
          </>
        )}
      </svg>

      <div className="mt-3 pt-2 border-t border-[#C9C4B5] flex justify-between items-center text-[10px] text-[#8C8678] font-meta">
        <span>{intl.formatMessage({ id: 'floorplan.footerLeft' })}</span>
        <span>{intl.formatMessage({ id: 'floorplan.footerRight' })}</span>
      </div>
    </div>
  );
};
