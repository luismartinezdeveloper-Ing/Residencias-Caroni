import React from 'react';

interface LoupeControlProps {
  label: string;
  active: boolean;
  point: { x: number; y: number };
  onToggle: (clientX: number, clientY: number) => void;
  onMove: (clientX: number, clientY: number) => void;
  onClose: () => void;
}

export function LoupeControl({ label, active, point, onToggle, onMove, onClose }: LoupeControlProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      className="absolute inset-0 w-full h-full cursor-inherit focus-visible:-outline-offset-4!"
      onBlur={onClose}
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.detail === 0) onToggle(rect.left + rect.width / 2, rect.top + rect.height / 2);
        else onToggle(event.clientX, event.clientY);
      }}
      onKeyDown={(event) => {
        if (!active || !event.key.startsWith('Arrow')) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = event.currentTarget.getBoundingClientRect();
        const dx = event.key === 'ArrowLeft' ? -32 : event.key === 'ArrowRight' ? 32 : 0;
        const dy = event.key === 'ArrowUp' ? -32 : event.key === 'ArrowDown' ? 32 : 0;
        onMove(rect.left + point.x + dx, rect.top + point.y + dy);
      }}
    />
  );
}
