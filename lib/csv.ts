// UTF-8-BOM und Semikolon für deutschsprachige Tabellenkalkulationen.
function cell(value: string | number) {
  let text = String(value).replaceAll('−', '-');
  // Zahlen mit echtem Vorzeichen bleiben für Berechnungen nutzbar.
  if (/^\s*[=+\-@]/.test(text) && !/^[+\-]?\d[\d.]*(,\d+)?$/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function asCsv(headers: string[], rows: (string | number)[][], source: string) {
  return (
    '\ufeff' + [headers, ...rows, [], ['Quelle', source]].map((row) => row.map(cell).join(';')).join('\r\n')
  );
}
