import React from 'react';

export const SEAL_COLOR_PRESETS = [
  { label: 'Stamp Blue', value: '#1e3a8a' },
  { label: 'Highphaus Red', value: '#b91c1c' },
  { label: 'Obsidian Ink', value: '#18181b' },
  { label: 'Emerald Ink', value: '#065f46' },
  { label: 'Royal Violet', value: '#581c87' },
] as const;

export interface CompanySealProps {
  companyName?: string;
  sealUrl?: string;
  sealColor?: string;
  sealText?: string;
  sealSubtext?: string;
  size?: number;
  rotationDeg?: number;
}

/**
 * Renders circular characters around a ring using individual rotated SVG <text>
 * nodes so html2canvas / jsPDF renders identically to Chrome without <textPath> quirks.
 */
const CircularRingText: React.FC<{
  text: string;
  cx: number;
  cy: number;
  radius: number;
  startAngleDeg: number;
  endAngleDeg: number;
  color: string;
  fontSize: number;
  bottom?: boolean;
}> = ({ text, cx, cy, radius, startAngleDeg, endAngleDeg, color, fontSize, bottom = false }) => {
  const clean = text.trim().toUpperCase();
  if (!clean) return null;
  const chars = Array.from(clean);
  const count = chars.length;
  const step = count > 1 ? (endAngleDeg - startAngleDeg) / (count - 1) : 0;

  return (
    <>
      {chars.map((char, idx) => {
        const angleDeg = count === 1 ? (startAngleDeg + endAngleDeg) / 2 : startAngleDeg + idx * step;
        const rad = (angleDeg * Math.PI) / 180;
        const x = cx + radius * Math.cos(rad);
        const y = cy + radius * Math.sin(rad);
        const rotateDeg = bottom ? angleDeg - 90 : angleDeg + 90;

        return (
          <text
            key={`${char}-${idx}`}
            x={x}
            y={y}
            fill={color}
            fontSize={fontSize}
            fontWeight="800"
            fontFamily="'Plus Jakarta Sans', 'Inter', Arial, sans-serif"
            textAnchor="middle"
            dominantBaseline="central"
            transform={`rotate(${rotateDeg.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`}
          >
            {char}
          </text>
        );
      })}
    </>
  );
};

export const CompanySeal: React.FC<CompanySealProps> = ({
  companyName = 'HIGHPHAUS',
  sealUrl,
  sealColor = '#1e3a8a',
  sealText = 'OFFICIAL',
  sealSubtext = 'AUTHORISED SEAL',
  size = 96,
  rotationDeg = -8,
}) => {
  // Custom uploaded PNG/SVG seal takes precedence when provided
  if (sealUrl && sealUrl.trim()) {
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `rotate(${rotationDeg}deg)`,
          opacity: 0.9,
          pointerEvents: 'none',
          userSelect: 'none',
        }}
      >
        <img
          src={sealUrl}
          alt={`${companyName} Official Seal`}
          style={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
          }}
        />
      </div>
    );
  }

  const displayCompany = (companyName || 'HIGHPHAUS').trim().toUpperCase().slice(0, 22);
  const displayCenter = (sealText || 'OFFICIAL').trim().toUpperCase().slice(0, 12);
  const displaySub = (sealSubtext || 'AUTHORISED SEAL').trim().toUpperCase().slice(0, 22);

  // Dynamically tighten top/bottom arc span based on text length
  const topHalfSpan = Math.min(82, Math.max(40, displayCompany.length * 6.2));
  const botHalfSpan = Math.min(76, Math.max(42, displaySub.length * 5.3));

  const cx = 100;
  const cy = 100;

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `rotate(${rotationDeg}deg)`,
        opacity: 0.86,
        pointerEvents: 'none',
        userSelect: 'none',
      }}
      aria-label={`${displayCompany} Official Seal`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 200 200"
        xmlns="http://www.w3.org/2000/svg"
        style={{ display: 'block', overflow: 'visible' }}
      >
        {/* Outer double border rings */}
        <circle cx={cx} cy={cy} r="92" fill="none" stroke={sealColor} strokeWidth="5.5" />
        <circle cx={cx} cy={cy} r="84" fill="none" stroke={sealColor} strokeWidth="1.8" />
        {/* Inner dashed ring */}
        <circle
          cx={cx}
          cy={cy}
          r="56"
          fill="none"
          stroke={sealColor}
          strokeWidth="1.8"
          strokeDasharray="4 3"
        />

        {/* Upper arc: Company Name */}
        <CircularRingText
          text={displayCompany}
          cx={cx}
          cy={cy}
          radius={70}
          startAngleDeg={-90 - topHalfSpan}
          endAngleDeg={-90 + topHalfSpan}
          color={sealColor}
          fontSize={displayCompany.length > 14 ? 11.5 : 13.5}
        />

        {/* Lower arc: Seal Subtext */}
        <CircularRingText
          text={displaySub}
          cx={cx}
          cy={cy}
          radius={70}
          startAngleDeg={90 + botHalfSpan}
          endAngleDeg={90 - botHalfSpan}
          color={sealColor}
          fontSize={10.5}
          bottom
        />

        {/* Side star dividers */}
        <text
          x="29"
          y="102"
          fill={sealColor}
          fontSize="14"
          fontWeight="800"
          textAnchor="middle"
          dominantBaseline="central"
        >
          ★
        </text>
        <text
          x="171"
          y="102"
          fill={sealColor}
          fontSize="14"
          fontWeight="800"
          textAnchor="middle"
          dominantBaseline="central"
        >
          ★
        </text>

        {/* Center Stamp Banner */}
        <line x1="52" y1="84" x2="148" y2="84" stroke={sealColor} strokeWidth="1.8" />
        <line x1="52" y1="116" x2="148" y2="116" stroke={sealColor} strokeWidth="1.8" />
        <text
          x={cx}
          y="100"
          fill={sealColor}
          fontSize={displayCenter.length > 9 ? 13 : 16}
          fontWeight="900"
          fontFamily="'Plus Jakarta Sans', 'Inter', Arial, sans-serif"
          letterSpacing="1.6"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {displayCenter}
        </text>
        <text
          x={cx}
          y="132"
          fill={sealColor}
          fontSize="8.5"
          fontWeight="700"
          fontFamily="'Plus Jakarta Sans', 'Inter', Arial, sans-serif"
          letterSpacing="1.2"
          textAnchor="middle"
          dominantBaseline="central"
        >
          VERIFIED
        </text>
      </svg>
    </div>
  );
};

export default CompanySeal;
