# Catálogo de Componentes UI & Design System — Residencias Caroní

**Proyecto:** Residencias Caroní · Altamira, Caracas  
**Arquitectura:** Añil Arquitectura — Arq. Juan Carlos Láncara  
**Ingeniería de Software & Experiencia Digital:** Ing. Luis Martinez (`luismartinez.developer@gmail.com`)

---

## Acceso Interactivo

La guía visual interactiva de tokens y componentes vive en la ruta lazy-loaded:

```text
/?docs=ui
```

No incrementa el peso del bundle inicial de la landing principal (`src/App.tsx` la carga con `React.lazy`).

---

## 1. Tokens de Diseño

- **Superficies:** `#FAF9F6` (Papel Institucional), `#EFEBE0` (Crema Bone), `#1B1813` (Tinta Oscura).
- **Acento Estructural:** `#8C7452` (Bronce) y `#C9A86A` (Oro cálido en acentos oscuros).
- **Tipografías:** `EB Garamond` (`font-serif`), `Inter` (`font-sans`), Monoespaciada técnica (`font-mono`).

---

## 2. Inventario de Componentes Principales

| Componente | Ubicación | Responsabilidad |
| :--- | :--- | :--- |
| `ExperienceHeader` | `src/components/layout/ExperienceHeader.tsx` | Barra superior fija Apple-Glass, ScrollSpy y selector bilingüe `ES/EN`. |
| `CinematicScrollNarrative` | `src/components/sections/CinematicScrollNarrative.tsx` | Hero en video adaptable (`7.5 MB` stream móvil/lento vs `22 MB` master + selector 4K SR). |
| `HorizontalGallery` | `src/components/sections/HorizontalGallery.tsx` | Galería horizontal por categoría con `OptimizedPicture` (AVIF/WebP + `IntersectionObserver`). |
| `OptimizedPicture` | `src/components/ui/OptimizedPicture.tsx` | Elemento `<picture>` progresivo con prioridades `eager/lazy` y respaldo automático. |
| `InteractiveElevationViewer` | `src/components/sections/InteractiveElevationViewer.tsx` | Visor interactivo de alzados y selección de las 8 residencias. |
| `Architectural3DModal` | `src/components/modals/Architectural3DModal.tsx` | Maqueta 3D con barrel tree-shaken (`src/components/modals/3d/three.ts`), DRACO/KTX2, vistas solares y modo explosivo. |
| `AIChatbot` | `src/components/modals/AIChatbot.tsx` | Asesor conversacional + voz Gemini Live API con detección online/offline y catálogo local `aiDomainFallback.ts`. |
| `LeadGateModal` | `src/components/modals/LeadGateModal.tsx` | Registro y validación VIP para desbloquear maqueta 3D, planos e inversión. |
| `MaintenanceBanner` | `src/components/ui/MaintenanceBanner.tsx` | Banner condicional de recuperación conectado a `useServiceRecoveryMonitor`. |
| `ComponentCatalog` | `src/components/docs/ComponentCatalog.tsx` | Estilo visual vivo, paleta copiable, tipografía y contador de eventos locales del embudo. |

---

## 3. Accesibilidad, Analítica y Calidad

- **WCAG 2.2 AA:** Validado automáticamente mediante `axe-core` en `src/__tests__/app.a11y.test.tsx`.
- **Analítica sin PII:** `src/services/analyticsService.ts` elimina campos sensibles (`email`, `phone`, `token`, etc.), respeta `Do Not Track` y despacha a GA4, Plausible o `/api/analytics`.
- **Tests E2E:** Suite Playwright en `e2e/residencias-caroni.spec.ts` (`npm run test:e2e`).

### Del catálogo a la solicitud de visita

| Evento | Primera acción que lo activa por carga de página |
| --- | --- |
| `catalog_view` | El 10 % del catálogo queda visible 750 ms con la pestaña activa, o se interactúa con el catálogo. |
| `residence_engaged` | Se selecciona una residencia o se usa un control de la ficha. La ficha predeterminada por sí sola no cuenta. |
| `residence_visit_open` | Se abre el formulario desde la ficha. Portada y Contacto quedan fuera. |
| `residence_visit_requested` | La API acepta la solicitud de la ficha. No significa que la visita esté agendada. |

Cada paso incluye los anteriores, incluso si se interactúa antes de los 750 ms. Cambiar de idioma, comparar residencias o reintentar un envío no duplica un paso. La primera unidad de cada paso puede ser distinta. Solo se añaden idioma e identificador público de unidad cuando corresponde, nunca campos del formulario.

Para verificar la instrumentación, `/?docs=ui` muestra los últimos 40 eventos del navegador, no el tráfico global. En Express, `/api/analytics/summary` cuenta eventos desde el arranque del proceso. En Vercel, filtrar los registros de producción por `residence_funnel` y contar cada nombre de evento en el mismo intervalo. La retención depende del proveedor.

Para estimar la continuidad, dividir el conteo de cada paso entre el anterior si este es mayor que cero. No son visitantes únicos ni registros comerciales: los bloqueadores, Do Not Track, los límites del intervalo y la pérdida de eventos pueden alterar los conteos. No mezclar pruebas ni previsualizaciones con producción.
