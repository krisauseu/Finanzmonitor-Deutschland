import type { Dataset, PageId } from '@/lib/types';
import { Taxes, Spending, Federal } from './PublicFinances';
import { DebtView, History } from './History';
import { SocialView } from './Social';
import { Regions } from './Regions';
import { Sources } from './Sources';
import Studio from './Studio';

export default function Details({ page, data }: { page: PageId; data: Dataset }) {
  switch (page) {
    case 'steuern':
      return <Taxes data={data} />;
    case 'ausgaben':
      return <Spending data={data} />;
    case 'bundeshaushalt':
      return <Federal data={data} />;
    case 'soziales':
      return <SocialView data={data} />;
    case 'schulden':
      return <DebtView data={data} />;
    case 'laender':
      return <Regions data={data} />;
    case 'zeitreise':
      return <History data={data} />;
    case 'quellen':
      return <Sources data={data} />;
    case 'studio':
      return <Studio />;
  }
}
