export const RESIDENCE_STEPS = [
  'catalog_view',
  'residence_engaged',
  'residence_visit_open',
  'residence_visit_requested',
] as const;

export type ResidenceStep = typeof RESIDENCE_STEPS[number];

const EVENTS = [
  ...RESIDENCE_STEPS,
  'page_view',
  'section_view',
  'lead_gate_open',
  'lead_gate_submit',
  'vip_code_verified',
  'model_3d_open',
  'model_3d_view_mode',
  'unit_selected',
  'advisor_open',
  'advisor_message_sent',
  'cta_schedule_click',
  'cta_whatsapp_click',
  'locale_change',
  'video_adaptive_stream',
] as const;

export type ConversionEventName = typeof EVENTS[number];
export const ALLOWED_EVENTS: ReadonlySet<string> = new Set(EVENTS);
