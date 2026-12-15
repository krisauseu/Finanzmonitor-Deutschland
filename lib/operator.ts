// Nur explizit hinterlegte, öffentliche Betreiberseiten ausgeben.
export function operatorLinks() {
  const entries = [
    { label: 'Impressum', value: process.env.FINMON_IMPRINT_URL },
    { label: 'Datenschutz', value: process.env.FINMON_PRIVACY_URL },
  ];
  return entries.flatMap(({ label, value }) => {
    if (!value || !URL.canParse(value)) return [];
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? [{ label, href: url.href }] : [];
  });
}
