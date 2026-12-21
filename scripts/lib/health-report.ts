/**
 * Turns the merchants `GET /health` body into lines for `pnpm demo`. Pure, so the wording is tested.
 * The body is validated: it comes over HTTP (even from our own server).
 *
 * Roadmap: R4.10 · Req: M7
 */
import { z } from 'zod';

const check = z.object({
  status: z.enum(['ok', 'fail', 'skipped']),
  reason: z.string().optional(),
  detail: z.record(z.string(), z.string()).optional(),
});
const healthSchema = z.object({ ok: z.boolean(), checks: z.record(z.string(), check) });

export interface HealthReport {
  ok: boolean;
  lines: string[];
}

const ICON = { ok: '✓', fail: '✗', skipped: '–' } as const;

export function healthReport(body: unknown): HealthReport {
  const parsed = healthSchema.safeParse(body);
  if (!parsed.success) return { ok: false, lines: ['✗ /health answered in an unexpected shape'] };
  const lines = Object.entries(parsed.data.checks).map(([name, c]) => {
    const why = c.reason === undefined ? '' : `: ${c.reason}`;
    const detail =
      c.detail === undefined
        ? ''
        : ` (${Object.entries(c.detail)
            .map(([k, v]) => `${k} ${v}`)
            .join(', ')})`;
    return `${ICON[c.status]} ${name}${why}${detail}`;
  });
  return { ok: parsed.data.ok, lines };
}
