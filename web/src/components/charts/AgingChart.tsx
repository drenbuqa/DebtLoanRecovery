'use client';

import { useState } from 'react';

interface AgingBucket {
  bucket: string;
  count: number;
  outstanding: number;
}

interface Props {
  data: AgingBucket[];
}

const BUCKET_LABELS: Record<string, string> = {
  '0-30':   '0 – 30 ditë',
  '31-60':  '31 – 60 ditë',
  '61-90':  '61 – 90 ditë',
  '91-120': '91 – 120 ditë',
  '120+':   '120+ ditë',
};

const COLORS = ['#c7d2fe', '#818cf8', '#6366f1', '#4338ca', '#312e81'];

function fmtBalance(n: number): string {
  if (n >= 1_000_000) return `€${(n / 1_000_000).toFixed(2)}m`;
  if (n >= 1_000) return `€${(n / 1_000).toFixed(1)}k`;
  return `€${n.toFixed(0)}`;
}

function fmtPct(part: number, total: number): string {
  if (total === 0) return '0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

export default function AgingChart({ data }: Props) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const buckets = ['0-30', '31-60', '61-90', '91-120', '120+'].map((key) => {
    const found = data.find((d) => d.bucket === key);
    return { key, label: BUCKET_LABELS[key], count: found?.count ?? 0, outstanding: found?.outstanding ?? 0 };
  });

  const totalOutstanding = buckets.reduce((s, b) => s + b.outstanding, 0);
  const totalClients = buckets.reduce((s, b) => s + b.count, 0);
  const over90 = buckets.filter((b) => ['91-120', '120+'].includes(b.key)).reduce((s, b) => s + b.outstanding, 0);
  const over90Pct = totalOutstanding > 0 ? ((over90 / totalOutstanding) * 100).toFixed(1) : '0.0';
  const maxOutstanding = Math.max(...buckets.map((b) => b.outstanding), 1);

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
      {/* Header — matches ChartCard style */}
      <div className="px-5 pt-4 pb-3 border-b border-gray-100 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[13px] font-semibold text-gray-900">Aging i Portofolit</h3>
          <p className="text-[11.5px] text-gray-400 mt-0.5">Shpërndarja sipas ditëve të vonuar</p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[17px] font-bold text-gray-900 leading-tight">{fmtBalance(totalOutstanding)}</div>
          <div className="text-[11px] text-gray-400 mt-0.5">total i papaguar</div>
        </div>
      </div>

      {/* KPI strip */}
      <div className="px-5 py-3 border-b border-gray-100 grid grid-cols-3 gap-4">
        <div>
          <p className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide mb-0.5">Klientë</p>
          <p className="text-[15px] font-bold text-gray-900">{totalClients.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide mb-0.5">Mbi 90 ditë</p>
          <p className="text-[15px] font-bold text-indigo-600">{over90Pct}%</p>
        </div>
        <div>
          <p className="text-[10.5px] font-semibold text-gray-400 uppercase tracking-wide mb-0.5">Balancë &gt;90d</p>
          <p className="text-[15px] font-bold text-gray-900">{fmtBalance(over90)}</p>
        </div>
      </div>

      {/* Chart rows */}
      <div className="px-5 py-4 space-y-2.5 relative">
        {buckets.map((bucket, i) => {
          const barPct = totalOutstanding > 0 ? (bucket.outstanding / maxOutstanding) * 100 : 0;
          const isHovered = hoveredIdx === i;

          return (
            <div
              key={bucket.key}
              className={`flex items-center gap-3 rounded-lg px-2 py-1 cursor-default transition-colors ${isHovered ? 'bg-gray-50' : ''}`}
              onMouseEnter={(e) => {
                setHoveredIdx(i);
                const rect = e.currentTarget.getBoundingClientRect();
                setTooltipPos({ x: rect.left + rect.width / 2, y: rect.top - 8 });
              }}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <span className="text-[11.5px] text-gray-600 shrink-0 truncate text-right" style={{ width: 90, fontWeight: isHovered ? 500 : 400, color: isHovered ? '#374151' : '#6b7280', transition: 'color 0.1s' }}>
                {bucket.label}
              </span>

              <div className="flex-1 relative h-5 overflow-hidden rounded-sm bg-gray-100">
                <div
                  className="h-full rounded-sm transition-all duration-500"
                  style={{ width: `${barPct}%`, backgroundColor: COLORS[i], opacity: isHovered ? 1 : 0.85 }}
                />
              </div>

              <div className="shrink-0 flex items-center gap-2 tabular">
                <span className="text-[12.5px] font-semibold text-gray-900" style={{ minWidth: 52, textAlign: 'right' }}>{fmtBalance(bucket.outstanding)}</span>
                <span className="text-[11px] text-gray-400" style={{ minWidth: 36, textAlign: 'right' }}>{bucket.count.toLocaleString()}</span>
              </div>

              {isHovered && (
                <div className="fixed z-50 pointer-events-none" style={{ left: tooltipPos.x, top: tooltipPos.y, transform: 'translate(-50%, -100%)' }}>
                  <div className="bg-gray-900 text-white rounded-lg shadow-xl px-4 py-3 text-xs min-w-[180px]">
                    <p className="font-semibold mb-2 text-gray-100">{bucket.label}</p>
                    <div className="space-y-1">
                      <div className="flex justify-between gap-6">
                        <span className="text-gray-400">Balancë e papaguar</span>
                        <span className="font-medium">{fmtBalance(bucket.outstanding)}</span>
                      </div>
                      <div className="flex justify-between gap-6">
                        <span className="text-gray-400">Klientë</span>
                        <span className="font-medium">{bucket.count.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between gap-6">
                        <span className="text-gray-400">Pjesa e portofolit</span>
                        <span className="font-medium">{fmtPct(bucket.outstanding, totalOutstanding)}</span>
                      </div>
                    </div>
                    <div className="absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-full w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-gray-900" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="px-5 pb-4 text-[11px] text-gray-400">Gjatësia e shiritit tregon balancën e papaguar</p>
    </div>
  );
}
