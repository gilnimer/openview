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
    const View = openview.load(file).default, root = createRoot(document.getElementById('root')!);
    // with other values the view begins again, so nothing of the first thing stays on the second
    let time = 0;
    const draw = (given: Record<string, unknown>) => { root.render(<Guard key={time++}><View {...given} /></Guard>); settled(); };
    addEventListener('message', e => { if (e.source === parent && e.data?.openview === 1 && e.data.is === 'given') { draw(e.data.values); scrollTo(0, 0); } });
    draw(values);
  } catch (e: any) { send({ is: 'failed', says: String(e?.message ?? e) }); }
};
