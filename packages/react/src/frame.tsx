// Runs in the frame: gives React and this package to the view, then draws it.
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import * as view from './index.tsx';
import { send, settled } from './channel.ts';

const openview = (globalThis as any).openview;
Object.assign(openview.modules, { react: React, 'react/jsx-runtime': jsx, '@openview/react': view });
openview.onView = (v: any, file: string) => { if (v?.openview) v.openview.file = file; };

class Guard extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: Error) { send({ is: 'failed', says: String(e?.message ?? e) }); }
  render() { return this.state.failed ? null : this.props.children; }
}
openview.start = ({ file, values }: { file: string; values: Record<string, unknown> }) => {
  try {
    const View = openview.load(file).default;
    createRoot(document.getElementById('root')!).render(<Guard><View {...values} /></Guard>);
    settled();
  } catch (e: any) { send({ is: 'failed', says: String(e?.message ?? e) }); }
};
