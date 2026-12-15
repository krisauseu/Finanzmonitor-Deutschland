import type { Region } from '@/lib/types';
import { eur, latest, mrd } from '@/lib/finance';
import map from '@/lib/map.json';

const smallLabels = ['BE', 'HB', 'HH', 'SL'];
const shapes = map.regions.toSorted(
  (a, b) => Number(smallLabels.includes(a.label)) - Number(smallLabels.includes(b.label)),
);
export function mapData(states: Region[], mode: 'perHead' | 'amount') {
  const ordered = states.toSorted((a, b) => b[mode] - a[mode]);
  const highest = ordered[0][mode];
  const lowest = latest(ordered)[mode];
  const amount = (x: number) => (mode === 'perHead' ? eur(x) : mrd(x));
  function color(x: number) {
    const t = (x - lowest) / (highest - lowest || 1);
    return 'rgb(' + [32 + t * 42, 63 + t * 157, 100 + t * 99].map(Math.round).join(',') + ')';
  }
  return { ordered, highest, lowest, amount, color, mode };
}

export function LandMap({
  model,
  selected,
  onSelect,
}: {
  model: ReturnType<typeof mapData>;
  selected?: string;
  onSelect?: (id: string) => void;
}) {
  const { ordered, highest, lowest, amount, color, mode } = model;
  return (
    <>
      <svg
        className="map"
        viewBox={'0 0 ' + map.width + ' ' + map.height}
        aria-label="Deutschland, Schulden nach Ländern"
        role={onSelect ? 'group' : 'img'}
      >
        {shapes.map((shape) => {
          const item = ordered.find((r) => r.id === shape.id)!;
          const label = shape.label + ' · ' + item.name + ' · ' + amount(item[mode]);
          const active = shape.id === selected;
          const small = smallLabels.includes(shape.label);
          return (
            <g
              role={onSelect ? 'button' : undefined}
              aria-label={onSelect ? label : undefined}
              key={shape.id}
              aria-pressed={onSelect ? active : undefined}
              onMouseEnter={onSelect ? () => onSelect(shape.id) : undefined}
              onClick={onSelect ? () => onSelect(shape.id) : undefined}
              tabIndex={onSelect ? 0 : undefined}
              onKeyDown={
                onSelect
                  ? (e) => {
                      if (['Enter', ' '].includes(e.key)) {
                        e.preventDefault();
                        onSelect(shape.id);
                      }
                    }
                  : undefined
              }
            >
              <path
                d={shape.path}
                fill={color(item[mode])}
                fillRule="evenodd"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
              {small && (
                <circle
                  cx={shape.center[0]}
                  cy={shape.center[1]}
                  r={onSelect ? 14 : 18}
                  fill="#121e30"
                  stroke={active ? 'white' : color(item[mode])}
                  strokeWidth="2"
                />
              )}
              <text
                x={shape.center[0]}
                y={shape.center[1]}
                dominantBaseline="central"
                textAnchor="middle"
                fill={small || item[mode] < (highest - lowest) * 0.46 + lowest ? '#f6fbff' : '#061c28'}
              >
                {shape.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="map-scale">
        <span>{amount(lowest)}</span>
        <i />
        <span>{amount(highest)}</span>
      </div>
    </>
  );
}
