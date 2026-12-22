import type { Interaction } from '@agentcanvas/engine';
const drawings = {
  original: (
    <>
      <path d="M13 18H9l-5 3 .9-4.6A4 4 0 0 1 2.5 13V7.5a4 4 0 0 1 4-4H16a4 4 0 0 1 4 4V10M7 8h8m-8 4h4" />
      <path d="M17.8 12c.6 3.6 1.2 4.4 4.4 5-3.2.6-3.8 1.4-4.4 5-.6-3.6-1.2-4.4-4.4-5 3.2-.6 3.8-1.4 4.4-5Z" />
    </>
  ),
  data: (
    <>
      <path d="m3 7 9-4.5L21 7l-9 4.5zM3 11.5l9 4.5m-9 0 9 4.5M14 15h8m-3-3 3 3-3 3" />
    </>
  ),
  sequence: (
    <>
      <rect x="2" y="3" width="7" height="7" rx="2" />
      <rect x="15" y="14" width="7" height="7" rx="2" />
      <path d="M12 6.5h4a2.5 2.5 0 0 1 2.5 2.5v2M5.5 13v2a2.5 2.5 0 0 0 2.5 2.5h4m-2.5-2.6 2.6 2.6-2.6 2.6" />
    </>
  ),
  review: (
    <>
      <path d="M10 21H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v1M7 7h6m-6 4h2" />
      <circle cx="16" cy="15" r="5.5" />
      <path d="m13.6 15 1.6 1.6 3.2-3.3m1.6 5.5 2 2.2" />
    </>
  ),
};
export function InteractionIcon({ kind }: { kind: Interaction | 'original' }) {
  return (
    <svg
      aria-hidden="true"
      className="interactionIcon"
      width="23"
      height="23"
      viewBox="0 0 24 24"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {drawings[kind]}
    </svg>
  );
}
