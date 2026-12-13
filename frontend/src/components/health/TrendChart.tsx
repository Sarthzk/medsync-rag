import type { Trend } from "@/lib/rag/labs";

const W = 320;
const H = 120;
const PAD = { l: 8, r: 8, t: 10, b: 10 };

const shortDate = (d: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString([], { month: "short", day: "numeric", year: "2-digit" }) : d;
};

/** One lab over time as a small line chart; the normal range is shaded. No chart library. */
export function TrendChart({ trend }: { trend: Trend }) {
  const { points, low, high } = trend;
  const values = points.map((p) => p.value);
  const min = Math.min(...values, ...(low === null ? [] : [low]));
  const max = Math.max(...values, ...(high === null ? [] : [high]));
  const span = max - min || 1;
  const x = (i: number) => PAD.l + (i / (points.length - 1)) * (W - PAD.l - PAD.r);
  const y = (v: number) => PAD.t + (1 - (v - min) / span) * (H - PAD.t - PAD.b);
  const bandTop = y(high ?? max);
  const bandBottom = y(low ?? min);
  const last = points[points.length - 1];
  const first = points[0];
  const summary = `${trend.name}: ${points.map((p) => `${p.value} on ${shortDate(p.date)}`).join(", ")}${
    low !== null || high !== null ? `. Normal range ${low ?? "below"} to ${high ?? "above"}.` : ""
  }`;

  return (
    <figure className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-bold text-[#1B4332]">{trend.name}</span>
        <span className="text-sm text-slate-700">
          {last.value} {trend.unit}
          {last.flag ? <span className="ml-1 text-[10px] font-bold uppercase text-slate-500">{last.flag}</span> : null}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="mt-2 h-28 w-full">
        {(low !== null || high !== null) && (
          <rect x={PAD.l} y={bandTop} width={W - PAD.l - PAD.r} height={Math.max(bandBottom - bandTop, 1)} fill="#2D6A4F" opacity={0.12} />
        )}
        <polyline fill="none" stroke="#1B4332" strokeWidth={2} strokeLinejoin="round" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} />
        {points.map((p, i) => (
          <circle key={p.date} cx={x(i)} cy={y(p.value)} r={3.5} fill="#1B4332">
            <title>{`${p.value} ${trend.unit} on ${shortDate(p.date)}`}</title>
          </circle>
        ))}
      </svg>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{shortDate(first.date)}</span>
        <span>{shortDate(last.date)}</span>
      </div>
    </figure>
  );
}
