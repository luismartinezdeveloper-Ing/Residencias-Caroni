import React, { useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { Calendar, ChevronDown, ChevronUp, FileText, Layers } from 'lucide-react';
import { UnitData } from '../../../types/brand';
import { UNITS_DATA } from '../../../data/brandData';
import { getUnitFloorFilter, type StudioFloorFilter } from './studioWorkspace';
import {
  LIQUID_GLASS_BTN_ACTIVE_BRONZE,
  LIQUID_GLASS_BTN_ACTIVE_INK,
  LIQUID_GLASS_BTN_SUBTLE_SURFACE,
  LIQUID_GLASS_DIVIDER_H,
  LIQUID_GLASS_DOCK_SURFACE,
} from './liquidGlassTokens';

interface StudioUnitInspectorCardProps {
  selectedUnit: UnitData;
  activeFloorFilter: StudioFloorFilter;
  onSelectUnitAndFocus: (unit: UnitData) => void;
  onToggleIsolateLevel: (unit: UnitData) => void;
  onSwitchToFloorPlan: () => void;
  onRequestVisit?: (unit: UnitData) => void;
}

const RESIDENCE_MATRIX: ReadonlyArray<{
  rowKey: 'pb' | 'p2' | 'p3' | 'mirador';
  northId: string;
  southId: string;
}> = [
  { rowKey: 'mirador', northId: 'mirador-norte', southId: 'mirador-sur' },
  { rowKey: 'p3', northId: 'residencia-03-norte', southId: 'residencia-03-sur' },
  { rowKey: 'p2', northId: 'residencia-02-norte', southId: 'residencia-02-sur' },
  { rowKey: 'pb', northId: 'jardin-norte', southId: 'jardin-sur' },
];

export const StudioUnitInspectorCard: React.FC<StudioUnitInspectorCardProps> = ({
  selectedUnit,
  activeFloorFilter,
  onSelectUnitAndFocus,
  onToggleIsolateLevel,
  onSwitchToFloorPlan,
  onRequestVisit,
}) => {
  const intl = useIntl();
  const [isExpanded, setIsExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const unitsById = useMemo(
    () => new Map(UNITS_DATA.map((unit) => [unit.id, unit])),
    []
  );

  const localeTag = intl.locale === 'en' ? 'en-US' : 'es-VE';
  const formatArea = (value: number) =>
    value.toLocaleString(localeTag, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const isSelectedIsolated = activeFloorFilter === getUnitFloorFilter(selectedUnit);

  return (
    <section
      aria-label={intl.formatMessage({ id: 'studio3d.unitCard.activeLabel' })}
      className={`w-[244px] sm:w-[274px] rounded-2xl sm:rounded-3xl overflow-hidden ${LIQUID_GLASS_DOCK_SURFACE}`}
    >
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        aria-expanded={isExpanded}
        aria-label={intl.formatMessage({
          id: isExpanded ? 'studio3d.unitCard.collapse' : 'studio3d.unitCard.expand',
        })}
        className="w-full min-h-[42px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-white/45 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
      >
        <div className="min-w-0">
          <div className="font-mono text-[10px] tracking-[0.14em] uppercase text-[#75603F] font-semibold">
            {selectedUnit.level} · {selectedUnit.orientation}
          </div>
          <div className="font-display text-[16px] leading-snug text-[#1B1813] font-semibold truncate">
            {selectedUnit.name}
          </div>
          {!isExpanded && (
            <div className="font-mono text-[11px] tabular-nums text-[#5A554A] mt-0.5">
              {intl.formatMessage(
                { id: 'studio3d.unitCard.totalShort' },
                { area: formatArea(selectedUnit.totalArea) }
              )}
            </div>
          )}
        </div>
        <span className="w-7 h-7 rounded-full bg-white/70 border border-white/85 shadow-[0_2px_6px_rgba(0,0,0,0.06),inset_0_1px_1px_rgba(255,255,255,0.9)] grid place-items-center text-[#1B1813] shrink-0">
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-0.5 space-y-2.5">
          <div className={LIQUID_GLASS_DIVIDER_H} aria-hidden="true" />

          {/* Métricas sin píldoras apiladas, cifras tabulares */}
          <div className="pt-0.5 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] tabular-nums text-[#1B1813]">
              <span className="font-semibold text-[#75603F]">
                {intl.formatMessage(
                  { id: 'studio3d.unitCard.totalShort' },
                  { area: formatArea(selectedUnit.totalArea) }
                )}
              </span>
              <span className="text-[#1B1813]/25" aria-hidden="true">·</span>
              <span>
                {intl.formatMessage(
                  { id: 'studio3d.unitCard.rooms' },
                  { count: selectedUnit.rooms }
                )}
              </span>
              <span className="text-[#1B1813]/25" aria-hidden="true">·</span>
              <span>
                {intl.formatMessage(
                  { id: 'studio3d.unitCard.parking' },
                  { count: selectedUnit.parkingSpots }
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10.5px] tabular-nums text-[#5A554A]">
              <span>
                {intl.formatMessage(
                  { id: 'studio3d.unitCard.interiorShort' },
                  { area: formatArea(selectedUnit.interiorArea) }
                )}
              </span>
              <span className="text-[#1B1813]/25" aria-hidden="true">·</span>
              <span>
                {intl.formatMessage(
                  { id: 'studio3d.unitCard.terraceShort' },
                  { area: formatArea(selectedUnit.terraceArea) }
                )}
              </span>
              {selectedUnit.gardenArea ? (
                <>
                  <span className="text-[#1B1813]/25" aria-hidden="true">·</span>
                  <span>
                    {intl.formatMessage(
                      { id: 'studio3d.unitCard.gardenShort' },
                      { area: formatArea(selectedUnit.gardenArea) }
                    )}
                  </span>
                </>
              ) : null}
            </div>
          </div>

          <div className={LIQUID_GLASS_DIVIDER_H} aria-hidden="true" />

          {/* Selector directo de las 8 residencias (4 niveles × Norte/Sur) */}
          <div>
            <div className="font-mono text-[10px] tracking-[0.12em] uppercase text-[#5A554A] font-medium mb-1.5">
              {intl.formatMessage({ id: 'studio3d.unitCard.selectorTitle' })}
            </div>
            <div className="space-y-1">
              {RESIDENCE_MATRIX.map(({ rowKey, northId, southId }) => {
                const northUnit = unitsById.get(northId);
                const southUnit = unitsById.get(southId);
                return (
                  <div key={rowKey} className="grid grid-cols-[1fr_auto_auto] items-center gap-1.5">
                    <span className="text-[11.5px] text-[#1B1813] font-medium truncate">
                      {intl.formatMessage({ id: `studio3d.unitCard.row.${rowKey}` })}
                    </span>
                    {northUnit && (
                      <button
                        type="button"
                        onClick={() => onSelectUnitAndFocus(northUnit)}
                        aria-pressed={selectedUnit.id === northUnit.id}
                        className={`min-h-[28px] px-2.5 rounded-full text-[10px] font-mono uppercase tracking-wider cursor-pointer transition-all duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                          selectedUnit.id === northUnit.id
                            ? LIQUID_GLASS_BTN_ACTIVE_BRONZE
                            : LIQUID_GLASS_BTN_SUBTLE_SURFACE
                        }`}
                      >
                        {intl.formatMessage({ id: 'studio3d.unitCard.northShort' })}
                      </button>
                    )}
                    {southUnit && (
                      <button
                        type="button"
                        onClick={() => onSelectUnitAndFocus(southUnit)}
                        aria-pressed={selectedUnit.id === southUnit.id}
                        className={`min-h-[28px] px-2.5 rounded-full text-[10px] font-mono uppercase tracking-wider cursor-pointer transition-all duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                          selectedUnit.id === southUnit.id
                            ? LIQUID_GLASS_BTN_ACTIVE_BRONZE
                            : LIQUID_GLASS_BTN_SUBTLE_SURFACE
                        }`}
                      >
                        {intl.formatMessage({ id: 'studio3d.unitCard.southShort' })}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className={LIQUID_GLASS_DIVIDER_H} aria-hidden="true" />

          {/* Acciones contextuales: Aislar nivel · Plano 2D · Agendar visita */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onToggleIsolateLevel(selectedUnit)}
              aria-pressed={isSelectedIsolated}
              className={`min-h-[34px] px-3 rounded-full text-[11px] flex items-center gap-1.5 cursor-pointer transition-all duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                isSelectedIsolated ? LIQUID_GLASS_BTN_ACTIVE_INK : LIQUID_GLASS_BTN_SUBTLE_SURFACE
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {intl.formatMessage({
                  id: isSelectedIsolated
                    ? 'studio3d.unitCard.showBuilding'
                    : 'studio3d.unitCard.isolateLevel',
                })}
              </span>
            </button>

            <button
              type="button"
              onClick={onSwitchToFloorPlan}
              className={`min-h-[34px] px-3 rounded-full text-[11px] flex items-center gap-1.5 cursor-pointer transition-all duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_SUBTLE_SURFACE}`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0 text-[#75603F]" aria-hidden="true" />
              <span>{intl.formatMessage({ id: 'studio3d.unitCard.viewPlan' })}</span>
            </button>

            {onRequestVisit && (
              <button
                type="button"
                onClick={() => onRequestVisit(selectedUnit)}
                className={`flex-1 min-h-[34px] px-3.5 rounded-full text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-all duration-200 whitespace-nowrap hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1813] ${LIQUID_GLASS_BTN_ACTIVE_BRONZE}`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{intl.formatMessage({ id: 'studio3d.unitCard.bookVisit' })}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
