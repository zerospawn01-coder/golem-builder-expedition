import React, { useEffect, useState } from 'react';
import { RotateCcw, Shield } from 'lucide-react';
import { evaluateGravityDepth, snapshotUnit } from './engine';
import { createInitialGravityState, GRAVITY_STATE_KEY, loadGravityState, saveGravityState } from './state';
import {
  advanceGravityDay,
  advanceGravityRun,
  autoSelectGravityCargo,
  beginGravityReturn,
  closeGravityRun,
  deleteGravityBlueprint,
  disassembleGravityUnit,
  fabricateGravityUnit,
  getGravityFabricationBlocker,
  isDuplicateGravityBlueprint,
  pinGravityCandidate,
  recordGravityDecision,
  recoverGravityCargo,
  repairGravityUnit,
  saveGravityBlueprint,
  startGravityRun,
  toggleGravityCargo,
  unpinGravityCandidate,
  type GravityBuildSelection,
  type GravityFabricationBlocker,
} from './model';
import type { GravityDepth, GravityExperimentState, GravityRoute } from './types';
import { ActionBar, type BarAction } from './ActionBar';
import { FoundryView, RunView, StorageView, ZoneView } from './views';
import { type GravityTab, ZONE_LABEL } from './ui';

const TABS: Array<{ id: GravityTab; label: string; hotkey: string }> = [
  { id: 'foundry', label: '工廠', hotkey: 'q' },
  { id: 'zone', label: '派遣', hotkey: 'w' },
  { id: 'storage', label: '保管', hotkey: 'e' },
];

const BLOCKER_TEXT: Record<GravityFabricationBlocker, string> = {
  NO_ACTION: 'ACTIONがない',
  NO_SLOT: '保有枠が満杯（保管で解体すると空く）',
  NO_FRAME: 'FRAME素材が不足',
  NO_REACTOR: 'REACTOR素材が不足',
  NO_SIGIL: 'CONTROL SIGIL素材が不足',
  MATERIAL_UNAVAILABLE: '試験材料が不足',
};

function Header({ state, tab, setTab, onReset }: { state: GravityExperimentState; tab: GravityTab; setTab: (tab: GravityTab) => void; onReset: () => void }) {
  const [confirmReset, setConfirmReset] = useState(false);
  const runActive = !!state.run;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (runActive || event.metaKey || event.ctrlKey || event.altKey || (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      const next = TABS.find((item) => item.hotkey === event.key.toLowerCase());
      if (next) setTab(next.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [runActive, setTab]);

  return <header className="sticky top-0 z-40 bg-[#15181C]/95 backdrop-blur border-b border-[#2D3135]">
    <div className="h-0.5 bg-rose-600/70" title="EXPERIMENT: GRAVITY_DEPTH_V0 · NON-CANONICAL / SAVE ISOLATED" />
    <div className="max-w-5xl mx-auto px-3 h-14 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-6 h-6 rounded-xs bg-amber-500 rotate-45 flex items-center justify-center shrink-0"><Shield className="w-3 h-3 text-black -rotate-45 stroke-[2.5]" /></div>
        <div className="font-mono leading-tight min-w-0">
          <div className="text-xs font-bold text-[#E0E2E4] whitespace-nowrap">G-01<span className="hidden sm:inline">{ZONE_LABEL.slice(4)}</span></div>
          <div className="text-[9px] text-rose-400 tracking-widest whitespace-nowrap">EXPERIMENT<span className="hidden sm:inline"> · SAVE ISOLATED</span></div>
        </div>
      </div>
      <nav className="flex bg-[#0F1113] p-0.5 rounded-sm border border-[#2D3135]">
        {TABS.map((item) => <button key={item.id} type="button" disabled={runActive && item.id !== 'zone'} onClick={() => setTab(item.id)}
          className={`min-h-10 px-3 sm:px-4 rounded-xs font-mono text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-25 ${tab === item.id ? 'bg-amber-500 text-black' : 'text-[#8A8F98] hover:text-[#E0E2E4]'}`}>
          {item.label}<kbd className="hidden lg:inline ml-1.5 text-[9px] font-normal opacity-50">{item.hotkey.toUpperCase()}</kbd>
        </button>)}
      </nav>
      <div className="flex items-center gap-3 font-mono">
        <div className="text-right leading-tight">
          <div className="text-[10px] text-[#8A8F98] whitespace-nowrap">DAY {state.day}</div>
          <div className="flex gap-1 justify-end mt-0.5" aria-label={`ACTION ${state.actionsLeft}/3`}>{[0, 1, 2].map((index) => <span key={index} className={`w-2 h-2 rotate-45 ${index < state.actionsLeft ? 'bg-amber-400' : 'bg-[#2D3135]'}`} />)}</div>
        </div>
        {confirmReset
          ? <button type="button" className="min-h-10 px-2 rounded-xs bg-rose-600 text-white text-[10px]" onClick={() => { onReset(); setConfirmReset(false); }} onBlur={() => setConfirmReset(false)}>初期化</button>
          : <button type="button" aria-label="実験データを初期化" className="min-h-10 px-2 text-[#4B5058] hover:text-[#B8BDC4]" onClick={() => setConfirmReset(true)}><RotateCcw className="w-3.5 h-3.5" /></button>}
      </div>
    </div>
  </header>;
}

export default function GravityDepthExperiment() {
  const [state, setState] = useState<GravityExperimentState>(() => loadGravityState(localStorage));
  const [tab, setTab] = useState<GravityTab>(() => (state.run ? 'zone' : 'foundry'));
  const [build, setBuild] = useState<GravityBuildSelection>({ body: 'wood', core: 'wind', rune: 'speed' });
  const [memo, setMemo] = useState('');

  useEffect(() => saveGravityState(localStorage, state), [state]);
  useEffect(() => { if (state.run) setTab('zone'); }, [state.run]);

  const activeUnit = state.units.find((unit) => unit.id === state.activeUnitId) ?? state.units[0];
  const run = state.run;
  const runUnit = run ? state.units.find((unit) => unit.id === run.golemId) : undefined;
  if (!activeUnit) return null;

  const decide = (choice: 'RETURN' | 'CONTINUE' | GravityRoute, next: (previous: GravityExperimentState) => GravityExperimentState) => {
    const reason = memo;
    setState((previous) => {
      const advanced = next(recordGravityDecision(previous, choice, reason));
      return advanced.run?.phase === 'RETURNING' && advanced.run.phase !== previous.run?.phase ? autoSelectGravityCargo(advanced) : advanced;
    });
    setMemo('');
    window.scrollTo({ top: 0 });
  };

  const nextDay: BarAction = { id: 'next-day', label: '次の日へ', hotkey: 'n', tone: 'primary', onClick: () => setState(advanceGravityDay) };

  let actions: BarAction[] = [];
  let note: React.ReactNode;
  if (run && runUnit) {
    const returnAction: BarAction = { id: 'return', label: '帰還', hotkey: 'r', tone: 'secondary', onClick: () => decide('RETURN', beginGravityReturn) };
    if (run.phase === 'IN_PROGRESS') {
      const nextDepth = (run.currentDepth + 1) as GravityDepth;
      const critical = evaluateGravityDepth(nextDepth, snapshotUnit(runUnit, run.durability)).destroyed;
      actions = [returnAction, {
        id: 'continue', label: `D${nextDepth}へ続行`, hotkey: 'c', tone: critical ? 'danger' : 'primary',
        confirm: critical ? 'もう一度押して続行' : undefined,
        onClick: () => decide('CONTINUE', (previous) => advanceGravityRun(previous, nextDepth)),
      }];
    } else if (run.phase === 'ROUTE_CHOICE') {
      actions = [returnAction, ...(['POWER', 'WORK'] as GravityRoute[]).map((route, index): BarAction => {
        const critical = evaluateGravityDepth(3, snapshotUnit(runUnit, run.durability), route).destroyed;
        return { id: route, label: route, hotkey: String(index + 1), tone: critical ? 'danger' : 'primary', confirm: critical ? 'もう一度押す' : undefined, onClick: () => decide(route, (previous) => advanceGravityRun(previous, 3, route)) };
      })];
    } else if (run.phase === 'RETURNING') {
      actions = [{ id: 'recover', label: '回収して帰還', hotkey: 'Enter', tone: 'primary', onClick: () => setState(recoverGravityCargo) }];
    } else {
      actions = [{ id: 'close', label: '工廠へ戻る', hotkey: 'Enter', tone: 'primary', onClick: () => { setState(closeGravityRun); setTab('foundry'); window.scrollTo({ top: 0 }); } }];
    }
  } else if (tab === 'foundry') {
    const blocker = getGravityFabricationBlocker(state, build);
    actions = [
      { id: 'blueprint', label: '保存', hotkey: 's', tone: 'quiet', disabled: state.blueprints.length >= 10 || isDuplicateGravityBlueprint(state, build), onClick: () => setState((previous) => saveGravityBlueprint(previous, build)) },
      { id: 'pin', label: '比較', hotkey: 'p', tone: 'quiet', onClick: () => setState((previous) => pinGravityCandidate(previous, build)) },
      blocker === 'NO_ACTION' ? nextDay : { id: 'fabricate', label: '製造', hotkey: 'f', tone: 'primary', disabled: !!blocker, onClick: () => setState((previous) => fabricateGravityUnit(previous, build)) },
    ];
    if (blocker && blocker !== 'NO_ACTION') note = BLOCKER_TEXT[blocker];
  } else if (tab === 'zone') {
    if (state.actionsLeft <= 0) actions = [nextDay];
    else {
      actions = [{ id: 'deploy', label: '派遣する', hotkey: 'd', tone: 'primary', disabled: activeUnit.durability <= 0, onClick: () => setState((previous) => startGravityRun(previous)) }];
      if (activeUnit.durability <= 0) note = 'このUNITは大破している — 保管で修復';
    }
  } else {
    actions = state.actionsLeft <= 0 ? [nextDay] : [{ id: 'to-zone', label: '派遣へ', hotkey: 'd', tone: 'primary', onClick: () => setTab('zone') }];
  }

  const resetExperiment = () => {
    localStorage.removeItem(GRAVITY_STATE_KEY);
    setState(createInitialGravityState());
    setTab('foundry');
  };

  return <div className="min-h-screen bg-[#0F1113] text-[#E0E2E4]">
    <Header state={state} tab={tab} setTab={setTab} onReset={resetExperiment} />
    <main className="max-w-5xl mx-auto px-3 pt-4 pb-40">
      {run && runUnit
        ? <RunView state={state} unit={runUnit} memo={memo} setMemo={setMemo}
            onToggleCargo={(cargoId) => setState((previous) => toggleGravityCargo(previous, cargoId))}
            onHypothesis={(value) => setState((previous) => ({ ...previous, nextHypothesis: value }))} />
        : tab === 'foundry'
          ? <FoundryView state={state} build={build} setBuild={setBuild}
              onUnpin={(candidateId) => setState((previous) => unpinGravityCandidate(previous, candidateId))}
              onDeleteBlueprint={(blueprintId) => setState((previous) => deleteGravityBlueprint(previous, blueprintId))} />
          : tab === 'zone'
            ? <ZoneView state={state} unit={activeUnit} onSelect={(unitId) => setState((previous) => ({ ...previous, activeUnitId: unitId }))} />
            : <StorageView state={state}
                onSelect={(unitId) => setState((previous) => ({ ...previous, activeUnitId: unitId }))}
                onRepair={(unitId) => setState((previous) => repairGravityUnit(previous, unitId))}
                onDisassemble={(unitId) => setState((previous) => {
                  const unit = previous.units.find((candidate) => candidate.id === unitId);
                  return unit ? disassembleGravityUnit(previous, unit) : previous;
                })} />}
    </main>
    <ActionBar actions={actions} note={note} />
  </div>;
}
