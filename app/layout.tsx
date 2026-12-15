import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import './globals.css';
import './flow.css';
import './details.css';
import './stream.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://finmon.feichti.dev'),
  title: {
    default: 'Finanzmonitor Deutschland – Wohin fließt unser Geld?',
    template: '%s · Finanzmonitor Deutschland',
  },
  description:
    'Einnahmen, Ausgaben, Sozialversicherung und Schulden Deutschlands als interaktiver Geldkreislauf. Mit amtlichen Daten und offener Berechnung.',
};
export const viewport: Viewport = { themeColor: '#090e18', colorScheme: 'dark' };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>{children}</body>
    </html>
  );
}
