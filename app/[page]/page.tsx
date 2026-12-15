import { notFound } from 'next/navigation';
import { operatorLinks } from '@/lib/operator';
import { readData } from '@/lib/data';
import { pages, type PageId } from '@/lib/types';
import Dashboard from '@/components/Dashboard';

type Props = { params: Promise<{ page: string }> };
export const dynamic = 'force-dynamic';
async function getPage(props: Props) {
  const { page } = await props.params;
  if (!Object.hasOwn(pages, page) || page === 'ueberblick') notFound();
  return page as PageId;
}
export async function generateMetadata(props: Props) {
  const key = await getPage(props);
  return { title: key === 'bundeshaushalt' ? 'Bundeshaushalt' : pages[key] };
}
export default async function Page(props: Props) {
  return <Dashboard page={await getPage(props)} initial={readData()} links={operatorLinks()} />;
}
