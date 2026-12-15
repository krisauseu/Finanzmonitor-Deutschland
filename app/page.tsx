import { operatorLinks } from '@/lib/operator';
import { readData } from '@/lib/data';
import Dashboard from '@/components/Dashboard';
export const dynamic = 'force-dynamic';
export default function Home() {
  return <Dashboard page="ueberblick" initial={readData()} links={operatorLinks()} />;
}
