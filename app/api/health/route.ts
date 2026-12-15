import { readData } from '@/lib/data';
import { ids } from '@/lib/types';
export const dynamic = 'force-dynamic';
export function GET() {
  const data = readData();
  const warnings = ids.filter((k) => data[k].error).map((k) => ({ source: k, reason: data[k].error }));
  return Response.json(
    {
      status: warnings.length ? 'degraded' : 'ok',
      sources: ids.length,
      warnings,
      lastSuccess: Object.fromEntries(ids.map((k) => [k, data[k].success])),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
