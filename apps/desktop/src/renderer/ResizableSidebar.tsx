import { useRef, useState, useEffect, type ReactNode } from 'react';
export const minimum = 180;
export function limits() {
  return {
    maximum: Math.min(480, window.innerWidth - 680),
    standard: window.innerWidth <= 1100 ? 202 : 244,
  };
}
export function ResizableSidebar({
  children,
  width,
  commit,
}: {
  children: ReactNode;
  width?: number;
  commit: (width?: number) => void;
}) {
  const [bounds, setBounds] = useState(limits);
  const [preview, setPreview] = useState<number>();
  const origin = useRef<{ x: number; width: number } | undefined>(undefined);
  useEffect(() => {
    const resize = () => setBounds(limits());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  const clamp = (n: number) => Math.max(minimum, Math.min(bounds.maximum, n));
  const size = clamp(preview ?? width ?? bounds.standard);
  return (
    <div className="sidebar" style={{ width: size }}>
      {children}
      <div
        role="separator"
        aria-label="调整侧栏宽度"
        aria-orientation="vertical"
        aria-valuemin={minimum}
        aria-valuemax={bounds.maximum}
        aria-valuenow={size}
        tabIndex={0}
        className="divider"
        title="拖动调整侧栏宽度，双击恢复默认"
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          origin.current = { x: e.clientX, width: size };
        }}
        onPointerMove={(e) => {
          const start = origin.current;
          if (start && e.currentTarget.hasPointerCapture(e.pointerId))
            setPreview(clamp(start.width + e.clientX - start.x));
        }}
        onPointerUp={(e) => {
          const start = origin.current;
          if (start && e.currentTarget.hasPointerCapture(e.pointerId) && start.x !== e.clientX)
            commit(clamp(start.width + e.clientX - start.x));
        }}
        onLostPointerCapture={() => {
          origin.current = undefined;
          setPreview(undefined);
        }}
        onDoubleClick={() => commit(undefined)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(undefined);
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            commit(clamp(size + (e.key === 'ArrowRight' ? 10 : -10)));
          }
        }}
      />
    </div>
  );
}
