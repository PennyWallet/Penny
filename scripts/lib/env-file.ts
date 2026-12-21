/**
 * Reads and writes simple KEY=VALUE env files. Pure, so setup's merge rules are unit-tested.
 * Values here may be secrets: callers must never print them.
 *
 * Roadmap: R4.01 · Design: ARCHITECTURE.md §5.5
 */

export type EnvMap = Record<string, string>;

/** Parses KEY=VALUE lines; ignores blanks and comments. Values are taken literally (no quotes). */
export function parseEnv(text: string): EnvMap {
  const out: EnvMap = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z][A-Z0-9_]*)=(.*)$/.exec(line);
    if (m?.[1] !== undefined) out[m[1]] = (m[2] ?? '').trim();
  }
  return out;
}

/**
 * Renders the env using the template's layout (comments and key order from .env.example), so the
 * written .env stays readable. Keys missing from the template are appended at the end.
 */
export function renderEnv(template: string, values: EnvMap): string {
  const seen = new Set<string>();
  const lines = template.split(/\r?\n/).map((line) => {
    const m = /^\s*([A-Z][A-Z0-9_]*)=/.exec(line);
    if (m?.[1] === undefined) return line;
    seen.add(m[1]);
    return `${m[1]}=${values[m[1]] ?? ''}`;
  });
  const extra = Object.keys(values).filter((k) => !seen.has(k));
  while (lines.length > 0 && lines.at(-1)?.trim() === '') lines.pop();
  if (extra.length > 0) {
    lines.push('', '# --- Added by setup ---', ...extra.map((k) => `${k}=${values[k] ?? ''}`));
  }
  return `${lines.join('\n').trimEnd()}\n`;
}

/**
 * The values setup writes: template defaults, then what the existing .env already has (so reruns keep
 * the same keys and hand-entered values such as RELAYER_API_KEY), then this run's generated values for
 * keys still empty. `fresh` drops the existing secrets so new keys are generated.
 */
export function mergeEnv(opts: {
  template: EnvMap;
  existing: EnvMap;
  generated: EnvMap;
  secretKeys: readonly string[];
  fresh: boolean;
}): EnvMap {
  const dropped = new Set(opts.fresh ? opts.secretKeys : []);
  const existing = Object.fromEntries(
    Object.entries(opts.existing).filter(([k]) => !dropped.has(k)),
  );
  const out: EnvMap = { ...opts.template };
  for (const [k, v] of Object.entries(existing)) if (v !== '') out[k] = v;
  for (const [k, v] of Object.entries(opts.generated)) if ((out[k] ?? '') === '') out[k] = v;
  return out;
}
