import { defaultDurations, sceneList, type Scene } from './types';
export type Cue = { scene: Scene; seconds: number };
export type Programme = { cues: Cue[]; reduced: boolean; paused: boolean };
export const defaultCues: Cue[] = sceneList.map((scene) => ({ scene, seconds: defaultDurations[scene] }));
export const duration = (cues: Cue[]) => cues.reduce((n, c) => n + c.seconds, 0);
export const validSeconds = (n: number) => Number.isInteger(n) && n >= 2 && n <= 3600;
const isScene = (s: string): s is Scene => Object.hasOwn(defaultDurations, s);
export function parseProgramme(query: URLSearchParams): Programme {
  const cues: Cue[] = [];
  const names = (query.get('scene') || query.get('scenes') || '')
    .split(',')
    .slice(0, Object.keys(defaultDurations).length);
  const lengths = (query.get('seconds') || '').split(',');
  for (const [i, name] of names.entries()) {
    if (!isScene(name) || cues.some((q) => q.scene === name)) continue;
    const value = Number(lengths[i]);
    cues.push({ scene: name, seconds: validSeconds(value) ? value : defaultDurations[name] });
  }
  const result = cues.length ? cues : defaultCues;
  return { cues: result, paused: query.get('pause') === '1', reduced: query.get('reduced') === '1' };
}
export function programmeUrl(config: Programme) {
  const params = new URLSearchParams();
  if (JSON.stringify(config.cues) !== JSON.stringify(defaultCues)) {
    params.set('scenes', config.cues.map((c) => c.scene).join(','));
    params.set('seconds', config.cues.map((c) => c.seconds).join(','));
  }
  if (config.paused) params.set('pause', '1');
  if (config.reduced) params.set('reduced', '1');
  return '/stream' + (params.size ? '?' + params.toString() : '');
}
// Der aktuelle Zeitpunkt bestimmt die Szene. Verpasste Timer addieren keine Drift.
export function cueAt(config: Programme, elapsed: number) {
  const total = duration(config.cues);
  const position = config.paused ? 0 : Math.max(0, elapsed) % total;
  let start = 0;
  for (const [index, cue] of config.cues.entries()) {
    if (position < start + cue.seconds) {
      const progress = (position - start) / cue.seconds;
      return { index, scene: cue.scene, progress };
    }
    start += cue.seconds;
  }
  return { index: 0, scene: config.cues[0].scene, progress: 0 };
}
