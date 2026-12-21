/**
 * Contexto de proyecto para el asesor IA, construido en el servidor a partir de los datos
 * oficiales. El cliente solo envía el id de la unidad en foco; nunca texto libre que
 * termine dentro del system prompt.
 */

import { UNITS_DATA } from '../data/brandData';
import type { UnitData } from '../types/brand';

export function findUnitById(unitId?: string): UnitData | undefined {
  if (!unitId) return undefined;
  return UNITS_DATA.find((unit) => unit.id === unitId);
}

export function buildProjectContext(unit?: UnitData): string {
  let unitDetails = '';
  if (unit) {
    unitDetails = `
      Unidad en foco actual: ${unit.name}
      Nivel: ${unit.level}
      Tipo: ${unit.typology}
      Área Total: ${unit.totalArea} m² (Interior: ${unit.interiorArea} m², Terraza: ${unit.terraceArea} m²)
      Habitaciones: ${unit.rooms} (todas en suite) | Puestos: ${unit.parkingSpots} | Maleteros: ${unit.storageUnits}
      Orientación: ${unit.orientation}
      Jardín: ${unit.gardenArea ?? 0} m²
      Distribución: ${unit.roomList.join(', ')}
      `;
  }

  return `
      Proyecto: Residencias Caroní · Altamira, Caracas
      Desarrollo y Arquitectura: Añil Arquitectura — Arq. Juan Carlos Láncara
      Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez (luismartinez.developer@gmail.com)
      Ubicación: Transversal 8, entre 2da y 3ra Avenida, Altamira, Chacao, Caracas, Venezuela
      Residencias al pie del Parque Nacional El Ávila: ${UNITS_DATA.map(home => home.name).join(', ')}.
      Acabados de autor: Piedras naturales, carpintería a medida, ventanales de suelo a techo con doble acristalamiento acústico y térmico, elevador privado directo a cada residencia, domótica integral.
      Seguridad y amenidades: Vigilancia privada 24/7, control de acceso biométrico, pozo de agua profundo de caudal continuo, planta eléctrica 100% de respaldo, estacionamiento subterráneo privado con puntos para vehículos eléctricos.
      ${unitDetails}
    `;
}
