import { useEffect, useState } from 'react';
import { useText } from './language';

export function Caption({ target = window }: { target?: Window }) {
  const text = useText();
  const [maximized, setMaximized] = useState(false);
  const name = target === window ? 'main' : target.name;
  const { caption, customCaption, onCancelModal } = window.studio;
  useEffect(() => {
    if (target.closed) return;
    const doc = target.document;
    const current = () => doc.querySelector<HTMLDialogElement>('dialog:modal');
    let blocked = false;
    const sync = () => {
      const open = !!current();
      if (open === blocked) return;
      blocked = open;
      void caption(name, open ? 'block' : 'release');
    };
    // React can unmount an open dialog without firing a native close event.
    const observer = new MutationObserver(sync);
    observer.observe(doc.body, { childList: true, subtree: true, attributeFilter: ['open'] });
    sync();
    const unsubscribe = onCancelModal((id) => {
      if (id === name) current()?.requestClose();
    });
    const resize = () => {
      void caption(name, 'state').then(setMaximized);
    };
    if (customCaption) {
      resize();
      target.addEventListener('resize', resize);
    }
    return () => {
      observer.disconnect();
      unsubscribe();
      if (blocked) void caption(name, 'release');
      target.removeEventListener('resize', resize);
    };
  }, [name, target, customCaption, caption, onCancelModal]);
  if (!customCaption) return null;
  const button = (action: 'minimize' | 'toggle' | 'close', label: string, path: string) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => void caption(name, action)}
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path d={path} />
      </svg>
    </button>
  );
  return (
    <div className="captionButtons">
      {button('minimize', text('最小化', 'Minimize'), 'M1 6.5h10')}
      {button(
        'toggle',
        maximized ? text('还原', 'Restore') : text('最大化', 'Maximize'),
        maximized ? 'M1.5 3.5h7v7h-7z M3.5 3.5v-2h7v7h-2' : 'M1.5 1.5h9v9h-9z',
      )}
      {button('close', text('关闭窗口', 'Close window'), 'M1 1l10 10M11 1L1 11')}
    </div>
  );
}
