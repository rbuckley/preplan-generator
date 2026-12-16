import { useEffect, useRef, useState } from 'react';
import Editor from './components/Editor';
import PrintView from './components/PrintView';
import { toMarkdown } from './markdown';
import { deletePlan, getPlan, listPlans, savePlan } from './storage';
import type { PrePlan } from './types';
import { blankPlan, download, safeName } from './util';

type View = { kind: 'list' } | { kind: 'edit'; id: string } | { kind: 'print'; id: string };

export default function App() {
  const [view, setView] = useState<View>({ kind: 'list' });
  const [plans, setPlans] = useState<PrePlan[]>([]);
  const [plan, setPlan] = useState<PrePlan | null>(null);
  const [saved, setSaved] = useState(true);
  const saveTimer = useRef<number>(undefined);

  async function refresh() {
    setPlans(await listPlans());
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (view.kind === 'list') {
      setPlan(null);
      refresh();
    } else getPlan(view.id).then((p) => setPlan(p ?? null));
  }, [view]);

  // Autosave half a second after the last edit.
  function set(patch: Partial<PrePlan>) {
    setPlan((p) => {
      const next = { ...p!, ...patch, updatedAt: Date.now() };
      setSaved(false);
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => savePlan(next).then(() => setSaved(true)), 500);
      return next;
    });
  }

  async function newPlan() {
    const p = blankPlan();
    await savePlan(p);
    setView({ kind: 'edit', id: p.id });
  }

  async function importJson(file: File | undefined) {
    if (!file) return;
    const data = JSON.parse(await file.text());
    for (const p of Array.isArray(data) ? data : [data]) await savePlan(p);
    refresh();
  }

  function exportMarkdown(p: PrePlan) {
    download(`${safeName(p.name)}.md`, toMarkdown(p), 'text/markdown');
    for (const ph of p.photos) {
      const a = document.createElement('a');
      a.href = ph.dataUrl;
      a.download = ph.name;
      a.click();
    }
  }

  if (view.kind === 'list') {
    return (
      <div className="app">
        <header className="top">
          <h1>Pre-Plans</h1>
          <button onClick={newPlan}>+ New pre-plan</button>
        </header>
        <ul className="plan-list">
          {plans.map((p) => (
            <li key={p.id}>
              <button className="link" onClick={() => setView({ kind: 'edit', id: p.id })}>
                <strong>{p.name || 'Untitled'}</strong>
                <span className="muted">{[p.wallSlot, p.district, p.address].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
          {!plans.length && <li className="muted">No pre-plans yet.</li>}
        </ul>
        <footer className="tools">
          <button onClick={() => download('preplans-backup.json', JSON.stringify(plans, null, 2), 'application/json')}>Back up all (JSON)</button>
          <label className="button">
            Restore JSON
            <input type="file" accept="application/json" hidden onChange={(e) => importJson(e.target.files?.[0])} />
          </label>
        </footer>
      </div>
    );
  }

  if (!plan) return <div className="app muted">Loading…</div>;

  if (view.kind === 'print') {
    return (
      <div className="print-wrap">
        <div className="no-print top">
          <button onClick={() => setView({ kind: 'edit', id: plan.id })}>← Back</button>
          <button onClick={() => window.print()}>Print</button>
          <span className="muted">Landscape, letter. Set margins to minimum.</span>
        </div>
        <PrintView plan={plan} />
      </div>
    );
  }

  return (
    <div className="app">
      <header className="top sticky">
        <button onClick={() => setView({ kind: 'list' })}>← All</button>
        <span className="muted">{saved ? 'Saved' : 'Saving…'}</span>
        <div className="spacer" />
        <button onClick={() => setView({ kind: 'print', id: plan.id })}>Print sheet</button>
        <button onClick={() => exportMarkdown(plan)}>Export .md</button>
        <button
          className="danger"
          onClick={async () => {
            if (confirm(`Delete "${plan.name || 'Untitled'}"? This can't be undone.`)) {
              await deletePlan(plan.id);
              setView({ kind: 'list' });
            }
          }}
        >
          Delete
        </button>
      </header>
      <Editor plan={plan} set={set} />
    </div>
  );
}
