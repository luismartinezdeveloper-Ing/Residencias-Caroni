import { expect, it, vi } from 'vitest';
import handler from '../../../api/analytics';
import type { VercelRequest, VercelResponse } from '../../../api/_vercelTypes';
import { RESIDENCE_STEPS } from '../../../src/types/analytics';

it('Vercel solo registra el nombre de cada etapa y rechaza eventos desconocidos', () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  const status = vi.fn().mockReturnThis();
  const res = { status, json: vi.fn(), setHeader: vi.fn() } as unknown as VercelResponse;
  try {
    for (const event of [...RESIDENCE_STEPS, 'unit_selected', 'unknown']) {
      const req = { method: 'POST', headers: {}, body: { event, props: { email: 'ana@visit.test' } } };
      handler(req as VercelRequest, res);
      expect(status).toHaveBeenLastCalledWith(event === 'unknown' ? 400 : 202);
    }
    expect(log.mock.calls).toEqual(RESIDENCE_STEPS.map(event => ['residence_funnel', { event }]));
  } finally {
    log.mockRestore();
  }
});
