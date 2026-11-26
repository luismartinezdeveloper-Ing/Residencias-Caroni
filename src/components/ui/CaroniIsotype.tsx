import React from 'react';

// Official Line Isotype — Residencias Caroní
export const CaroniIsotype: React.FC<{
  color?: string;
  size?: number;
  className?: string;
}> = ({ color = '#1B1813', size = 48, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      {/* Pure clean architectural line art representing the single monolithic volume partitioned into geometric rhythm */}
      <path
        d="M20 82V24L50 14L80 24V82"
        stroke={color}
        strokeWidth="1.8"
        strokeLinecap="square"
      />
      {/* Horizontal structural lines - cotas */}
      <line x1="20" y1="42" x2="80" y2="42" stroke={color} strokeWidth="1.2" />
      <line x1="20" y1="62" x2="80" y2="62" stroke={color} strokeWidth="1.2" />
      <line x1="20" y1="82" x2="80" y2="82" stroke={color} strokeWidth="2.2" />

      {/* Vertical module division */}
      <line x1="50" y1="14" x2="50" y2="82" stroke={color} strokeWidth="1.4" />
      <line x1="35" y1="42" x2="35" y2="82" stroke={color} strokeWidth="0.8" strokeDasharray="2 2" />
      <line x1="65" y1="42" x2="65" y2="82" stroke={color} strokeWidth="0.8" strokeDasharray="2 2" />

      {/* Base contact line */}
      <line x1="12" y1="82" x2="88" y2="82" stroke={color} strokeWidth="1" />
    </svg>
  );
};
