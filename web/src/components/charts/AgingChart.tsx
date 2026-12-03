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

// Light → dark indigo gradient across 5 buckets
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
    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-6">
      {/* Header */}
      <h3 className="text-base font-semibold text-gray-900 dark:text-white mb-4">
        Aging i Portofolit
      </h3>

      {/* KPI strip */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">Total i papaguar</p>
          <p className="text-lg font-bold text-gray-900 dark:text-white">{fmtBalance(totalOutstanding)}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">Klientë</p>
          <p className="text-lg font-bold text-gray-900 dark:text-white">{totalClients.toLocaleString()}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-0.5">Balancë mbi 90 ditë</p>
          <p className="text-lg font-bold text-indigo-600 dark:text-indigo-400">{over90Pct}%</p>
        </div>
      </div>

      {/* Chart rows */}
      <div className="space-y-3 relative">
        {buckets.map((bucket, i) => {
          const barPct = totalOutstanding > 0 ? (bucket.outstanding / maxOutstanding) * 100 : 0;
          const isHovered = hoveredIdx === i;

          return (
            <div
              key={bucket.key}
              className={`relative flex items-center gap-3 rounded-lg px-2 py-1.5 cursor-default transition-colors ${
                isHovered ? 'bg-gray-50 dark:bg-gray-800' : ''
              }`}
              onMouseEnter={(e) => {
                setHoveredIdx(i);
                const rect = e.currentTarget.getBoundingClientRect();
                setTooltipPos({ x: rect.left + rect.width / 2, y: rect.top - 8 });
              }}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {/* Label */}
              <span className="w-28 shrink-0 text-xs text-gray-600 dark:text-gray-300 font-medium">
                {bucket.label}
              </span>

              {/* Bar track */}
              <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full h-3 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${barPct}%`, backgroundColor: COLORS[i] }}
                />
              </div>

              {/* Right side values */}
              <div className="flex items-center gap-4 shrink-0 text-xs text-right">
                <span className="w-16 font-semibold text-gray-800 dark:text-gray-100">
                  {fmtBalance(bucket.outstanding)}
                </span>
                <span className="w-10 text-gray-500 dark:text-gray-400">
                  {bucket.count.toLocaleString()}
                </span>
              </div>

              {/* Tooltip (positioned relative to viewport via fixed) */}
              {isHovered && (
                <div
                  className="fixed z-50 pointer-events-none"
                  style={{ left: tooltipPos.x, top: tooltipPos.y, transform: 'translate(-50%, -100%)' }}
                >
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
                    {/* Arrow */}
                    <div className="absolute left-1/2 bottom-0 -translate-x-1/2 translate-y-full w-0 h-0 border-x-4 border-x-transparent border-t-4 border-t-gray-900" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <p className="mt-4 text-xs text-gray-400 dark:text-gray-500">
        Gjatësia e shiritit tregon balancën e papaguar
      </p>
    </div>
  );
}
