import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { SandboxType } from '../types';

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs(a * b) / gcd(a, b);
}

function factorize(n: number): { prime: number; exp: number }[] {
  if (n < 2) return [];
  let rem = n;
  const factors: { prime: number; exp: number }[] = [];
  for (let d = 2; d * d <= rem; d++) {
    if (rem % d === 0) {
      let exp = 0;
      while (rem % d === 0) {
        exp++;
        rem = Math.floor(rem / d);
      }
      factors.push({ prime: d, exp });
    }
  }
  if (rem > 1) {
    factors.push({ prime: rem, exp: 1 });
  }
  return factors;
}

const PrimeFactorSandbox: React.FC = () => {
  const [numA, setNumA] = useState(24);
  const [numB, setNumB] = useState(36);

  const factorsA = useMemo(() => factorize(numA), [numA]);
  const factorsB = useMemo(() => factorize(numB), [numB]);
  const ucln = useMemo(() => gcd(numA, numB), [numA, numB]);
  const bcnn = useMemo(() => lcm(numA, numB), [numA, numB]);

  const formatFactors = (list: { prime: number; exp: number }[]) =>
    list.length === 0
      ? 'Không phân tích được (< 2)'
      : list.map((f) => (f.exp > 1 ? `${f.prime}^${f.exp}` : `${f.prime}`)).join(' · ');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Phân tích thừa số nguyên tố & ƯCLN / BCNN</h4>
            <p className="text-xs text-slate-500 mt-0.5">Quan sát cấu tạo thừa số nguyên tố của hai số tự nhiên</p>
          </div>
          <button
            onClick={() => {
              setNumA(24);
              setNumB(36);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Số thứ nhất (a)</span>
              <span className="font-mono font-bold text-slate-900 text-sm">{numA}</span>
            </div>
            <div className="mt-2 font-mono text-base font-bold text-[#0F2942]">
              {numA} = {formatFactors(factorsA)}
            </div>
            <div className="mt-2 text-xs text-slate-600">
              Trạng thái: <span className="font-semibold text-slate-900">{factorsA.length === 1 && factorsA[0].exp === 1 ? 'Số nguyên tố' : 'Hợp số'}</span>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4 border border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Số thứ hai (b)</span>
              <span className="font-mono font-bold text-slate-900 text-sm">{numB}</span>
            </div>
            <div className="mt-2 font-mono text-base font-bold text-orange-600">
              {numB} = {formatFactors(factorsB)}
            </div>
            <div className="mt-2 text-xs text-slate-600">
              Trạng thái: <span className="font-semibold text-slate-900">{factorsB.length === 1 && factorsB[0].exp === 1 ? 'Số nguyên tố' : 'Hợp số'}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Ước chung lớn nhất</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#0F2942]">{ucln}</div>
              <div className="mt-1 font-mono text-xs text-slate-500">ƯCLN({numA}, {numB})</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Bội chung nhỏ nhất</div>
              <div className="mt-1 font-mono text-2xl font-bold text-orange-600">{bcnn}</div>
              <div className="mt-1 font-mono text-xs text-slate-500">BCNN({numA}, {numB})</div>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <h4 className="text-sm font-bold text-slate-900">Bảng điều khiển tham số</h4>
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
            <label htmlFor="slider-a">Giá trị số a (đơn vị)</label>
            <span className="font-mono font-bold text-[#0F2942]">{numA}</span>
          </div>
          <input
            id="slider-a"
            type="range"
            min={2}
            max={120}
            value={numA}
            onChange={(e) => setNumA(Number(e.target.value))}
            className="w-full accent-[#0F2942]"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
            <label htmlFor="slider-b">Giá trị số b (đơn vị)</label>
            <span className="font-mono font-bold text-orange-600">{numB}</span>
          </div>
          <input
            id="slider-b"
            type="range"
            min={2}
            max={120}
            value={numB}
            onChange={(e) => setNumB(Number(e.target.value))}
            className="w-full accent-orange-500"
          />
        </div>
        <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
          Kiểm tra tính chất: <span className="font-mono font-semibold text-slate-900">{numA} · {numB} = {numA * numB}</span> và <span className="font-mono font-semibold text-slate-900">ƯCLN · BCNN = {ucln * bcnn}</span>.
        </div>
      </div>
    </div>
  );
};

const NumberLineSandbox: React.FC = () => {
  const [startA, setStartA] = useState(-2);
  const [stepB, setStepB] = useState(7);
  const [operation, setOperation] = useState<'add' | 'sub'>('add');

  const result = operation === 'add' ? startA + stepB : startA - stepB;
  const effectiveMove = operation === 'add' ? stepB : -stepB;

  const minTick = -12;
  const maxTick = 12;
  const toX = (val: number) => {
    const clamped = Math.max(minTick, Math.min(maxTick, val));
    return 40 + ((clamped - minTick) / (maxTick - minTick)) * 520;
  };

  const xA = toX(startA);
  const xRes = toX(result);
  const midX = (xA + xRes) / 2;
  const arcHeight = Math.min(70, Math.max(25, Math.abs(xRes - xA) * 0.35));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Trục số nguyên tương tác</h4>
            <p className="text-xs text-slate-500 mt-0.5">Quan sát vị trí số ban đầu và hướng bước nhảy trên trục số</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setOperation('add')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${operation === 'add' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Phép cộng (+)
            </button>
            <button
              onClick={() => setOperation('sub')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${operation === 'sub' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              Phép trừ (-)
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <svg viewBox="0 0 600 180" className="w-full min-w-[480px] h-44">
            <line x1="20" y1="125" x2="580" y2="125" stroke="#94A3B8" strokeWidth="2" />
            <polygon points="584,125 574,120 574,130" fill="#64748B" />
            <polygon points="16,125 26,120 26,130" fill="#64748B" />

            {Array.from({ length: maxTick - minTick + 1 }, (_, i) => minTick + i).map((tick) => {
              const x = toX(tick);
              const isZero = tick === 0;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1={isZero ? 113 : 119}
                    x2={x}
                    y2={isZero ? 137 : 131}
                    stroke={isZero ? '#0F2942' : '#94A3B8'}
                    strokeWidth={isZero ? 2.5 : 1.2}
                  />
                  {tick % 2 === 0 && (
                    <text
                      x={x}
                      y={154}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="JetBrains Mono, monospace"
                      fontWeight={isZero ? '700' : '500'}
                      fill={isZero ? '#0F2942' : '#475569'}
                    >
                      {tick}
                    </text>
                  )}
                </g>
              );
            })}

            {effectiveMove !== 0 && (
              <path
                d={`M ${xA} 118 Q ${midX} ${118 - arcHeight} ${xRes} 118`}
                fill="none"
                stroke="#F97316"
                strokeWidth="2.5"
                strokeDasharray="5 3"
              />
            )}

            <circle cx={xA} cy={125} r="6" fill="#0F2942" />
            <text x={xA} y={102} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F2942">
              a = {startA}
            </text>

            <circle cx={xRes} cy={125} r="7" fill="#EA580C" stroke="#FFFFFF" strokeWidth="2" />
            <text x={xRes} y={40} textAnchor="middle" fontSize="12" fontWeight="700" fill="#EA580C">
              Kết quả: {result}
            </text>
          </svg>
        </div>

        <div className="mt-2 rounded-lg bg-slate-50 px-4 py-3 border border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-600">Biểu thức hiện tại:</span>
          <span className="font-mono text-base font-bold text-slate-900">
            ({startA}) {operation === 'add' ? '+' : '-'} ({stepB}) = {result}
          </span>
        </div>
      </div>

      <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <h4 className="text-sm font-bold text-slate-900">Điều chỉnh số nguyên</h4>
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
            <label htmlFor="nl-a">Số ban đầu a (đơn vị)</label>
            <span className="font-mono font-bold text-[#0F2942]">{startA}</span>
          </div>
          <input
            id="nl-a"
            type="range"
            min={-8}
            max={8}
            value={startA}
            onChange={(e) => setStartA(Number(e.target.value))}
            className="w-full accent-[#0F2942]"
          />
        </div>
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
            <label htmlFor="nl-b">Giá trị b (đơn vị)</label>
            <span className="font-mono font-bold text-orange-600">{stepB}</span>
          </div>
          <input
            id="nl-b"
            type="range"
            min={-8}
            max={8}
            value={stepB}
            onChange={(e) => setStepB(Number(e.target.value))}
            className="w-full accent-orange-500"
          />
        </div>
        <p className="text-xs text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
          {effectiveMove > 0
            ? `Di chuyển sang phải ${effectiveMove} đơn vị từ ${startA} đến ${result}.`
            : effectiveMove < 0
            ? `Di chuyển sang trái ${Math.abs(effectiveMove)} đơn vị từ ${startA} đến ${result}.`
            : `Không dịch chuyển, giữ nguyên tại ${startA}.`}
        </p>
      </div>
    </div>
  );
};

const GeometrySandbox: React.FC = () => {
  const [shape, setShape] = useState<'parallelogram' | 'rhombus' | 'trapezoid'>('trapezoid');
  const [baseA, setBaseA] = useState(12);
  const [baseB, setBaseB] = useState(8);
  const [heightH, setHeightH] = useState(5);

  const area = useMemo(() => {
    if (shape === 'parallelogram') return baseA * heightH;
    if (shape === 'rhombus') return (baseA * baseB) / 2;
    return ((baseA + baseB) * heightH) / 2;
  }, [shape, baseA, baseB, heightH]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-bold text-slate-900">Phòng thí nghiệm Hình học trực quan</h4>
            <p className="text-xs text-slate-500 mt-0.5">Thay đổi kích thước để kiểm chứng công thức diện tích</p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setShape('trapezoid')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${shape === 'trapezoid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Hình thang
            </button>
            <button
              onClick={() => setShape('parallelogram')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${shape === 'parallelogram' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Bình hành
            </button>
            <button
              onClick={() => setShape('rhombus')}
              className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${shape === 'rhombus' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Hình thoi
            </button>
          </div>
        </div>

        <div className="mt-4 flex justify-center bg-slate-50 rounded-lg border border-slate-100 p-4">
          <svg viewBox="0 0 360 200" className="w-full max-w-sm h-48">
            <defs>
              <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#E2E8F0" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="360" height="200" fill="url(#grid)" rx="8" />

            {shape === 'trapezoid' && (() => {
              const wA = Math.min(260, baseA * 14);
              const wB = Math.min(240, baseB * 14);
              const hPx = Math.min(130, heightH * 14);
              const yBottom = 165;
              const yTop = yBottom - hPx;
              const cx = 180;
              return (
                <g>
                  <polygon
                    points={`${cx - wB / 2},${yTop} ${cx + wB / 2},${yTop} ${cx + wA / 2},${yBottom} ${cx - wA / 2},${yBottom}`}
                    fill="#0F2942"
                    fillOpacity="0.12"
                    stroke="#0F2942"
                    strokeWidth="2.5"
                  />
                  <line x1={cx - wB / 2} y1={yTop} x2={cx - wB / 2} y2={yBottom} stroke="#EA580C" strokeWidth="2" strokeDasharray="4 3" />
                  <text x={cx} y={yTop - 8} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F2942">đáy b = {baseB} cm</text>
                  <text x={cx} y={yBottom + 18} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F2942">đáy a = {baseA} cm</text>
                  <text x={cx - wB / 2 - 8} y={(yTop + yBottom) / 2} textAnchor="end" fontSize="11" fontWeight="700" fill="#EA580C">h = {heightH}</text>
                </g>
              );
            })()}

            {shape === 'parallelogram' && (() => {
              const w = Math.min(220, baseA * 13);
              const hPx = Math.min(130, heightH * 14);
              const skew = 40;
              const yBottom = 165;
              const yTop = yBottom - hPx;
              const xStart = 70;
              return (
                <g>
                  <polygon
                    points={`${xStart + skew},${yTop} ${xStart + skew + w},${yTop} ${xStart + w},${yBottom} ${xStart},${yBottom}`}
                    fill="#0F2942"
                    fillOpacity="0.12"
                    stroke="#0F2942"
                    strokeWidth="2.5"
                  />
                  <line x1={xStart + skew} y1={yTop} x2={xStart + skew} y2={yBottom} stroke="#EA580C" strokeWidth="2" strokeDasharray="4 3" />
                  <text x={xStart + w / 2} y={yBottom + 18} textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F2942">đáy a = {baseA} cm</text>
                  <text x={xStart + skew + 8} y={(yTop + yBottom) / 2} textAnchor="start" fontSize="11" fontWeight="700" fill="#EA580C">h = {heightH} cm</text>
                </g>
              );
            })()}

            {shape === 'rhombus' && (() => {
              const m = Math.min(260, baseA * 14);
              const n = Math.min(150, baseB * 11);
              const cx = 180;
              const cy = 100;
              return (
                <g>
                  <polygon
                    points={`${cx},${cy - n / 2} ${cx + m / 2},${cy} ${cx},${cy + n / 2} ${cx - m / 2},${cy}`}
                    fill="#0F2942"
                    fillOpacity="0.12"
                    stroke="#0F2942"
                    strokeWidth="2.5"
                  />
                  <line x1={cx - m / 2} y1={cy} x2={cx + m / 2} y2={cy} stroke="#EA580C" strokeWidth="2" strokeDasharray="4 3" />
                  <line x1={cx} y1={cy - n / 2} x2={cx} y2={cy + n / 2} stroke="#0F2942" strokeWidth="2" strokeDasharray="4 3" />
                  <text x={cx + 38} y={cy - 6} fontSize="11" fontWeight="700" fill="#EA580C">m = {baseA} cm</text>
                  <text x={cx + 8} y={cy - n / 4} fontSize="11" fontWeight="700" fill="#0F2942">n = {baseB} cm</text>
                </g>
              );
            })()}
          </svg>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-4 py-3 border border-slate-100">
          <span className="text-xs text-slate-600">Diện tích tính được:</span>
          <span className="font-mono text-lg font-bold text-orange-600">S = {area} cm²</span>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <h4 className="text-sm font-bold text-slate-900">Thông số hình học</h4>
        <div>
          <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
            <label htmlFor="geo-a">{shape === 'rhombus' ? 'Đường chéo thứ nhất m (cm)' : 'Độ dài đáy a (cm)'}</label>
            <span className="font-mono font-bold text-[#0F2942]">{baseA} cm</span>
          </div>
          <input
            id="geo-a"
            type="range"
            min={4}
            max={18}
            value={baseA}
            onChange={(e) => setBaseA(Number(e.target.value))}
            className="w-full accent-[#0F2942]"
          />
        </div>

        {shape !== 'parallelogram' && (
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
              <label htmlFor="geo-b">{shape === 'rhombus' ? 'Đường chéo thứ hai n (cm)' : 'Độ dài đáy nhỏ b (cm)'}</label>
              <span className="font-mono font-bold text-orange-600">{baseB} cm</span>
            </div>
            <input
              id="geo-b"
              type="range"
              min={3}
              max={14}
              value={baseB}
              onChange={(e) => setBaseB(Number(e.target.value))}
              className="w-full accent-orange-500"
            />
          </div>
        )}

        {shape !== 'rhombus' && (
          <div>
            <div className="flex justify-between text-xs font-medium text-slate-700 mb-2">
              <label htmlFor="geo-h">Chiều cao h (cm)</label>
              <span className="font-mono font-bold text-slate-900">{heightH} cm</span>
            </div>
            <input
              id="geo-h"
              type="range"
              min={2}
              max={10}
              value={heightH}
              onChange={(e) => setHeightH(Number(e.target.value))}
              className="w-full accent-slate-700"
            />
          </div>
        )}

        <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 font-mono">
          {shape === 'trapezoid' && `S = ((${baseA} + ${baseB}) · ${heightH}) / 2 = ${area} cm²`}
          {shape === 'parallelogram' && `S = ${baseA} · ${heightH} = ${area} cm²`}
          {shape === 'rhombus' && `S = (${baseA} · ${baseB}) / 2 = ${area} cm²`}
        </div>
      </div>
    </div>
  );
};

const FractionSandbox: React.FC = () => {
  const [num1, setNum1] = useState(2);
  const [den1, setDen1] = useState(3);
  const [num2, setNum2] = useState(3);
  const [den2, setDen2] = useState(4);

  const val1 = num1 / den1;
  const val2 = num2 / den2;
  const sumNum = num1 * den2 + num2 * den1;
  const sumDen = den1 * den2;
  const common = gcd(sumNum, sumDen);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
        <div className="pb-4 border-b border-slate-100">
          <h4 className="text-sm font-bold text-slate-900">Trực quan hóa Phân số & Tỉ số phần trăm</h4>
          <p className="text-xs text-slate-500 mt-0.5">So sánh hai phân số bằng thanh tỉ lệ đồng nhất</p>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#0F2942]">Phân số 1: <span className="font-mono">{num1}/{den1}</span></span>
              <span className="font-mono text-slate-600">{(val1 * 100).toFixed(1)}% · {val1.toFixed(3)}</span>
            </div>
            <div className="grid gap-1 h-8 rounded-lg bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${den1}, minmax(0, 1fr))` }}>
              {Array.from({ length: den1 }, (_, idx) => (
                <div
                  key={idx}
                  className={`rounded ${idx < num1 ? 'bg-[#0F2942]' : 'bg-white border border-slate-200'}`}
                />
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-orange-600">Phân số 2: <span className="font-mono">{num2}/{den2}</span></span>
              <span className="font-mono text-slate-600">{(val2 * 100).toFixed(1)}% · {val2.toFixed(3)}</span>
            </div>
            <div className="grid gap-1 h-8 rounded-lg bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${den2}, minmax(0, 1fr))` }}>
              {Array.from({ length: den2 }, (_, idx) => (
                <div
                  key={idx}
                  className={`rounded ${idx < num2 ? 'bg-orange-500' : 'bg-white border border-slate-200'}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
            <div className="text-xs text-slate-500">So sánh nhanh</div>
            <div className="mt-1 font-mono text-base font-bold text-slate-900">
              {num1}/{den1} {val1 > val2 ? '>' : val1 < val2 ? '<' : '='} {num2}/{den2}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3.5 border border-slate-100">
            <div className="text-xs text-slate-500">Tổng tối giản</div>
            <div className="mt-1 font-mono text-base font-bold text-orange-600">
              {sumNum / common}/{sumDen / common}
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h4 className="text-sm font-bold text-slate-900">Điều chỉnh tử số & mẫu số</h4>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="f-n1">Tử số 1</label>
              <span className="font-mono font-bold">{num1}</span>
            </div>
            <input id="f-n1" type="range" min={1} max={den1} value={num1} onChange={(e) => setNum1(Number(e.target.value))} className="w-full accent-[#0F2942]" />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="f-d1">Mẫu số 1</label>
              <span className="font-mono font-bold">{den1}</span>
            </div>
            <input
              id="f-d1"
              type="range"
              min={2}
              max={12}
              value={den1}
              onChange={(e) => {
                const d = Number(e.target.value);
                setDen1(d);
                if (num1 > d) setNum1(d);
              }}
              className="w-full accent-[#0F2942]"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="f-n2">Tử số 2</label>
              <span className="font-mono font-bold">{num2}</span>
            </div>
            <input id="f-n2" type="range" min={1} max={den2} value={num2} onChange={(e) => setNum2(Number(e.target.value))} className="w-full accent-orange-500" />
          </div>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <label htmlFor="f-d2">Mẫu số 2</label>
              <span className="font-mono font-bold">{den2}</span>
            </div>
            <input
              id="f-d2"
              type="range"
              min={2}
              max={12}
              value={den2}
              onChange={(e) => {
                const d = Number(e.target.value);
                setDen2(d);
                if (num2 > d) setNum2(d);
              }}
              className="w-full accent-orange-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const MathSandbox: React.FC<{ type: SandboxType }> = ({ type }) => {
  switch (type) {
    case 'prime-factor':
      return <PrimeFactorSandbox />;
    case 'number-line':
      return <NumberLineSandbox />;
    case 'geometry':
      return <GeometrySandbox />;
    case 'fractions':
      return <FractionSandbox />;
  }
};
