'use client';
import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ReceiptText,
  ShieldCheck,
  Coins,
  CircleMinus,
  HandCoins,
  HeartPulse,
  UsersRound,
  Package,
  Construction,
  Layers3,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { National } from '@/lib/types';
import { amountParts, flows, type Unit, type FlowEntry, unitNames } from '@/lib/finance';

const icons: Record<string, LucideIcon> = {
  tax: ReceiptText,
  social: ShieldCheck,
  otherIn: Coins,
  gap: CircleMinus,
  cash: HandCoins,
  services: HeartPulse,
  wages: UsersRound,
  goods: Package,
  invest: Construction,
  otherOut: Layers3,
  surplus: TrendingUp,
};
type Branch = Pick<FlowEntry, 'key' | 'color' | 'value'>;
type PipeProps = { left: Branch[]; right: Branch[]; volume: number; active?: string };
const theme = (color: string) => ({ '--accent': color }) as CSSProperties;

// Centerlines end behind the common hub. Thickness uses the same scale on both sides.
export function Conduits({ left, right, volume, active }: PipeProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  function stack(nodes: Branch[], inward: boolean) {
    const sum = nodes.reduce((n, x) => n + x.value, 0);
    let middle = 208 - ((sum / volume) * 148 + (nodes.length - 1) * 3) / 2;
    return nodes.map((node, i) => {
      const w = (node.value / volume) * 148;
      const cy = middle + w / 2;
      middle += w + 3;
      const y = ((i + 0.5) * 416) / nodes.length;
      const id = uid + (inward ? 'in' : 'out') + i;
      const x0 = inward ? 5 : 715;
      const d = inward
        ? 'M5 ' + y + ' C145 ' + y + ' 145 ' + cy + ' 310 ' + cy + ' H363'
        : 'M357 ' + cy + ' H410 C575 ' + cy + ' 575 ' + y + ' 715 ' + y;
      const match = active === node.key;
      const pipeColor = node.color;
      const count = Math.ceil(w / 6);
      return (
        <g
          key={node.key}
          data-value={node.value}
          className={'pipe ' + (active && !match ? 'faded' : '') + (match ? ' lit' : '')}
        >
          <defs>
            <linearGradient id={id} x1={inward ? '0%' : '100%'} x2={inward ? '100%' : '0%'} y1="0%" y2="0%">
              <stop stopColor={pipeColor} stopOpacity=".78" />
              <stop offset=".25" stopColor={pipeColor} stopOpacity=".38" />
              <stop offset=".68" stopColor={pipeColor} stopOpacity=".52" />
              <stop offset="1" stopColor={pipeColor} stopOpacity=".9" />
            </linearGradient>
          </defs>
          <path d={d} stroke={'url(#' + id + ')'} strokeWidth={w} />
          {[-1, 1].map((n) => (
            <path
              key={'edge' + n}
              d={d}
              transform={'translate(0 ' + (n * w) / 2 + ')'}
              stroke={pipeColor}
              strokeOpacity=".8"
              strokeWidth={Math.min(w / 12, 1)}
            />
          ))}
          {Array.from({ length: count }, (_, j) => {
            const offset = w * ((j + 0.5) / count - 0.5);
            const seed = i * 17 + j * 31 + (inward ? 6 : 9);
            return (
              <g key={j} transform={'translate(0 ' + offset + ')'}>
                <path d={d} stroke={pipeColor} strokeWidth={Math.min(w / 3, 0.8)} strokeOpacity=".44" />
                <path
                  d={d}
                  pathLength={400}
                  className="current"
                  strokeWidth={Math.min(w, j % 3 === 0 ? 2 : 1.55)}
                  strokeLinecap="round"
                  stroke={j % 2 ? '#f7ffff' : pipeColor}
                  strokeOpacity={j % 3 === 1 ? 0.96 : 0.81}
                  strokeDasharray={2 + (seed % 9) + ' ' + (198 - (seed % 9))}
                  style={{
                    animationDelay: '-' + ((seed * 1.713) % 4.5) + 's',
                    animationDuration: 3.9 + (seed % 4) * 0.37 + 's',
                  }}
                />
              </g>
            );
          })}
          <rect
            x={x0 - 3.1}
            y={y - w / 2}
            width="6.2"
            height={w}
            rx="2.8"
            fill={pipeColor}
            style={{ filter: 'drop-shadow(0 0 7px ' + pipeColor + '88)' }}
          />
        </g>
      );
    });
  }
  return (
    <svg className="conduits" viewBox="0 0 720 416" preserveAspectRatio="none" fill="none" aria-hidden="true">
      {stack(left, true)}
      {stack(right, false)}
    </svg>
  );
}

export function Reichstag() {
  return (
    <svg
      className="reichstag"
      viewBox="0 0 166 90"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <g strokeWidth="1">
        <path d="M56 45Q57 17 83 16Q109 17 110 45Z" fill="#15293c" />
        <path d="M60 43Q62 18 83 16Q104 18 106 43M67 43Q68 18 83 16Q98 18 99 43M75 41Q75 18 83 16Q91 18 91 41M83 16V35" />
        <path d="M57 37H109M59 32H107M62 27H104M67 22H99M74 18H92" opacity=".8" />
        <path d="M83 15V1" />
        <g stroke="none">
          <path fill="#d4e4ed" d="M84 1h14v8H84z" />
          <path fill="#273048" d="M84 1h14v2.6H84z" />
          <path fill="#ff675e" d="M84 3.6h14v2.7H84z" />
          <path fill="#ffce55" d="M84 6.3h14V9H84z" />
        </g>
      </g>
      {[false, true].map((flip) => (
        <g key={String(flip)} transform={flip ? 'translate(166) scale(-1 1)' : ''}>
          <path d="M10 80V43H32V80M8 43H34V40H8ZM11 40L14 33H28L31 40M14 33V30H28V33M18 30L21 26L24 30M21 26V19" />
          <path d="M12 47H30M12 51H30M12 71H30M12 75H30M16 40L18 33M26 40L24 33M33 51H50V80M32 55H49M32 72H50M32 76H50" />
          {[14, 20, 26, 36, 42].map((x) => (
            <path key={x} strokeWidth="1.1" d={'M' + x + ' 68v-9q1.35-2.6 2.7 0v9Z'} />
          ))}
        </g>
      ))}
      <path d="M46 81V51L83 34L120 51V81Z" fill="#0f1b2c" />
      <path d="M42 52L83 33L124 52ZM52 49L83 37L114 49ZM43 53H123V57H43ZM47 60H119M47 76H119" />
      {[49, 59, 69, 79, 89, 99, 109].map((x) => (
        <path key={x} d={'M' + x + ' 61h5m-4 0v15h3V61m-4 16h5'} strokeWidth="1.25" />
      ))}
      <path d="M7 80H159M5 83H161M1 86H165M44 78H122" strokeWidth="1.6" />
    </svg>
  );
}

export function Hub({
  children,
  left = '#45dfbd',
  right = '#82a3ff',
}: {
  children: ReactNode;
  left?: string;
  right?: string;
}) {
  return (
    <div className="hub" style={{ '--left': left, '--right': right } as CSSProperties}>
      <svg className="dial" viewBox="0 0 260 260" fill="none" aria-hidden="true">
        <circle cx="130" cy="130" r="127" stroke="#68859f" strokeOpacity=".24" />
        <circle
          cx="130"
          cy="130"
          r="122"
          stroke="#b3c9e6"
          strokeOpacity=".52"
          strokeWidth="4"
          strokeDasharray="1 5.388"
        />
        <circle cx="130" cy="130" r="115" stroke="#617391" strokeOpacity=".5" strokeWidth=".9" />
        <path d="M109 17a115 115 0 0 0 0 226" stroke={left} strokeWidth="2" className="dial-glow" />
        <path d="M151 17a115 115 0 0 1 0 226" stroke={right} strokeWidth="2" className="dial-glow" />
        <circle cx="130" cy="130" r="106" fill="var(--hub-bg)" stroke="#82a2c2" strokeOpacity=".31" />
        {[-90, 90, 0, 180].map((deg) => (
          <g key={deg} transform={'rotate(' + deg + ' 130 130)'}>
            <circle cx="130" cy="15" r="3" fill={deg === -90 ? left : deg === 90 ? right : '#9db6d2'} />
          </g>
        ))}
      </svg>
      <div className="hub-content">{children}</div>
    </div>
  );
}
export function Amount({ value, year, unit }: { value: number; year: number; unit: Unit }) {
  const [num, suffix] = amountParts(value, year, unit);
  return (
    <>
      {num}
      <span className="suffix"> {suffix}</span>
    </>
  );
}
export function Flow({
  row,
  unit,
  onSelect,
  broadcast = false,
}: {
  row: National;
  unit: Unit;
  onSelect?: (n: FlowEntry) => void;
  broadcast?: boolean;
}) {
  const { left, right, volume } = flows(row);
  const [active, highlight] = useState('');
  function nodes(items: FlowEntry[], side: string) {
    return (
      <div className={'flow-nodes ' + side} style={{ '--rows': items.length } as CSSProperties}>
        {items.map((item) => {
          const Icon = icons[item.key];
          const label = (
            <>
              <span className="node-icon">
                <Icon size={20} strokeWidth={1.75} />
              </span>
              <span className="node-label">
                <span>{item.name}</span>
                <b>
                  <Amount value={item.value} year={row.year} unit={unit} />
                </b>
              </span>
            </>
          );
          return broadcast ? (
            <div className="flow-item" key={item.key} style={theme(item.color)}>
              {label}
            </div>
          ) : (
            <button
              type="button"
              className="flow-item"
              key={item.key}
              style={theme(item.color)}
              onFocus={() => highlight(item.key)}
              onBlur={() => highlight('')}
              onMouseEnter={() => highlight(item.key)}
              onMouseLeave={() => highlight('')}
              onClick={() => onSelect?.(item)}
            >
              {label}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className={'flow-visual' + (broadcast ? ' on-air' : '')}>
      <div className="flow-totals">
        <div className="amount-block in">
          <div>
            <ArrowDownLeft /> Einnahmen
          </div>
          <strong>
            <Amount value={row.TR} year={row.year} unit={unit} />
          </strong>
        </div>
        <div className="flow-unit">
          {unit !== 'year' ? 'Ø ' : ''}
          {unitNames[unit]}
        </div>
        <div className="amount-block out">
          <div>
            <ArrowUpRight /> Ausgaben
          </div>
          <strong>
            <Amount value={row.TE} year={row.year} unit={unit} />
          </strong>
        </div>
      </div>
      <div className="flow-diagram">
        {nodes(left, 'left')}
        <div className="pipe-space">
          <Conduits left={left} right={right} volume={volume} active={active} />
          <Hub>
            <Reichstag />
            <b>Gesamtstaat</b>
            <span>Deutschland · {row.year}</span>
          </Hub>
        </div>
        {nodes(right, 'right')}
      </div>
    </div>
  );
}
