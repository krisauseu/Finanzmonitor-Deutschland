import { readData } from '@/lib/data';
import { parseProgramme } from '@/lib/broadcast';
import Broadcast from '@/components/Broadcast';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Broadcast', robots: { index: false, follow: false } };
export default async function Stream({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams))
    if (typeof value === 'string') params.set(key, value);
  return <Broadcast initial={readData()} programme={parseProgramme(params)} />;
}
