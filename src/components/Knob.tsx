import React, { useRef } from 'react';

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  size?: number;
  color?: string;
  formatValue?: (val: number) => string;
  onChange: (value: number) => void;
}

export const Knob: React.FC<KnobProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  defaultValue,
  size = 34,
  color = '#72E07E',
  formatValue,
  onChange,
}) => {
  const dragStartRef = useRef<{ y: number; value: number } | null>(null);

  const clamped = Math.max(min, Math.min(max, value));
  const ratio = (clamped - min) / (max - min || 1);
  const startAngle = -135;
  const endAngle = 135;
  const angle = startAngle + ratio * (endAngle - startAngle);

  const r = size / 2 - 4;
  const cx = size / 2;
  const cy = size / 2;

  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const arcStart = polar(startAngle);
  const arcCurrent = polar(angle);
  const arcEnd = polar(endAngle);
  const largeBg = endAngle - startAngle > 180 ? 1 : 0;
  const largeVal = angle - startAngle > 180 ? 1 : 0;

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, value: clamped };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const dy = dragStartRef.current.y - e.clientY;
    const range = max - min;
    const next = dragStartRef.current.value + (dy / 110) * range;
    const snapped = Math.round(next / step) * step;
    onChange(Math.max(min, Math.min(max, Number(snapped.toFixed(4)))));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    dragStartRef.current = null;
    if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    }
  };

  const handleDoubleClick = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
    }
  };

  const displayVal = formatValue ? formatValue(clamped) : clamped.toFixed(2);

  return (
    <div className="flex flex-col items-center select-none gap-0.5">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(clamped.toFixed(3))}
        aria-valuetext={displayVal}
        title={`${label}: ${displayVal} (doppio clic per reset)`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onKeyDown={(e) => {
          const delta = (e.shiftKey ? 5 : 1) * step;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.max(min, Math.min(max, clamped + delta)));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(min, Math.min(max, clamped - delta)));
          }
        }}
        className="relative cursor-ns-resize rounded-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FF9C38]"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <path
            d={`M ${arcStart.x} ${arcStart.y} A ${r} ${r} 0 ${largeBg} 1 ${arcEnd.x} ${arcEnd.y}`}
            fill="none"
            stroke="#1C2227"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {ratio > 0.01 && (
            <path
              d={`M ${arcStart.x} ${arcStart.y} A ${r} ${r} 0 ${largeVal} 1 ${arcCurrent.x} ${arcCurrent.y}`}
              fill="none"
              stroke={color}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}
          <circle
            cx={cx}
            cy={cy}
            r={r - 3.5}
            fill="#2B333A"
            stroke="#56626C"
            strokeWidth="1"
          />
          <line
            x1={cx}
            y1={cy}
            x2={cx + (r - 5) * Math.cos(((angle - 90) * Math.PI) / 180)}
            y2={cy + (r - 5) * Math.sin(((angle - 90) * Math.PI) / 180)}
            stroke="#E8EEF2"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
      <span className="text-[10px] leading-tight text-[#A5B1BA] whitespace-nowrap truncate max-w-[60px]">
        {label}
      </span>
      <span className="text-[9px] font-mono tabular-nums text-[#7C8994] leading-none">
        {displayVal}
      </span>
    </div>
  );
};
