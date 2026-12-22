import { Caption } from './Caption';
import { useLabels } from './language';
import { useState, useEffect, type ReactNode, type ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import { Prompt, type Ask } from './Workspace';

export function useWindows<
  T extends {
    kind: 'editor' | 'library' | 'add' | 'detail' | 'settings' | 'resources';
    key: string;
  },
>() {
  const [windows, set] = useState<(T & { target: Window })[]>([]);
  function show(panel: T, title: string) {
    const current = windows.find((w) => w.key === panel.key && !w.target.closed);
    if (current) {
      current.target.focus();
      return;
    }
    const target = window.open('about:blank', panel.kind + '-' + crypto.randomUUID(), 'popup');
    if (!target) throw new Error('无法打开' + title);
    const doc = target.document;
    doc.title = title;
    doc.documentElement.lang = 'zh-CN';
    document
      .querySelectorAll('style, link[rel="stylesheet"]')
      .forEach((el) => doc.head.append(el.cloneNode(true)));
    doc.body.className = 'auxiliary';
    target.addEventListener(
      'pagehide',
      () => set((prev) => prev.filter((w) => w.target !== target)),
      { once: true },
    );
    set((prev) => [...prev.filter((w) => !w.target.closed), { ...panel, target }]);
    target.focus();
  }
  return { windows, show };
}

export function WindowContent({
  target,
  children,
}: {
  target: Window;
  children: (ask: Ask) => ReactNode;
}) {
  const tr = useLabels();

  const [prompt, set] = useState<ComponentProps<typeof Prompt>>();
  useEffect(
    () => () => {
      if (!target.closed) target.close();
    },
    [target],
  );
  const ask: Ask = (text, choices, value, onName) =>
    set({ text, choices, value, onName, close: () => set(undefined) });
  if (target.closed) return null;
  return createPortal(
    <>
      <header className="windowTitle row">
        <strong>AgentCanvas</strong>
        <span className="clip">{tr(target.document.title)}</span>
        <Caption target={target} />
      </header>
      {children(ask)}
      {prompt && <Prompt {...prompt} />}
    </>,
    target.document.body,
  );
}
