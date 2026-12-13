import React, { useEffect, useState } from 'react';
import { Compass, FlaskConical, Hammer, RotateCcw, Shield, SunMedium } from 'lucide-react';
import { createInitialGravityState, GRAVITY_STATE_KEY, loadGravityState, saveGravityState } from './state';
import {
  advanceGravityDay,
  advanceGravityRun,
  beginGravityReturn,
  closeGravityRun,
  deleteGravityBlueprint,
  disassembleGravityUnit,
  fabricateGravityUnit,
  pinGravityCandidate,
  recordGravityDecision,
  recoverGravityCargo,
  repairGravityUnit,
  saveGravityBlueprint,
  startGravityRun,
  toggleGravityCargo,
  unpinGravityCandidate,
  type GravityBuildSelection,
} from './model';
import type { GravityExperimentState, GravityRoute, PrototypeMaterialId } from './types';
import { FoundryView } from './FoundryView';
import { RunView } from './RunView';
import { StorageView } from './StorageView';
import { ZoneView } from './ZoneView';
import { btn, MATERIAL_SHORT, type GravityTab, ZONE_CODE, ZONE_NAME } from './ui';

const TABS: Array<{ id: GravityTab; label: string; en: string; icon: React.ReactNode }> = [
  { id: 'foundry', label: '実験工廠', en: 'FOUNDRY', icon: <Hammer className="w-3.5 h-3.5" /> },
  { id: 'zone', label: '異常区域', en: 'DEPLOYMENT', icon: <Compass className="w-3.5 h-3.5" /> },
  { id: 'storage', label: '保管所', en: 'UNITS', icon: <Shield className="w-3.5 h-3.5" /> },
];

function ExperimentHeader({ state, tab, setTab, onNextDay, onReset }: {
  state: GravityExperimentState;
  tab: GravityTab;
  setTab: (tab: GravityTab) => void;
  onNextDay: () => void;
  onReset: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const runActive = !!state.run;
  const sum = (record: Record<string, number>) => Object.values(record).reduce((total, value) => total + value, 0);
  return <header className="bg-[#15181C] border-b border-[#2D3135] lg:sticky top-0 z-40 shadow-md">
    <div className="bg-rose-950/40 border-b border-rose-800/50 px-4 py-1 flex flex-wrap items-center justify-center gap-x-3 font-mono text-[10px] tracking-widest">
      <span className="inline-flex items-center gap-1.5 text-rose-300 font-bold"><FlaskConical className="w-3 h-3" />EXPERIMENT: GRAVITY_DEPTH_V0</span>
      <span className="text-rose-400/80">NON-CANONICAL / SAVE ISOLATED</span>
    </div>
    <div className="max-w-7xl mx-auto px-4 py-2.5 flex flex-col lg:flex-row items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xs bg-amber-500 rotate-45 flex items-center justify-center shadow-md shadow-amber-950/40 border border-amber-300/40 shrink-0"><Shield className="w-4 h-4 text-black -rotate-45 stroke-[2.5]" /></div>
        <div className="font-mono">
          <div className="text-base font-bold tracking-wider text-[#E0E2E4] flex items-center gap-2 whitespace-nowrap">ゴーレムビルダー<span className="text-[10px] px-1.5 py-0.5 rounded-xs bg-amber-500/10 text-amber-400 border border-amber-500/30 tracking-widest">GOLEM BUILDER</span></div>
          <div className="text-[11px] text-[#8A8F98] whitespace-nowrap">{ZONE_CODE} / {ZONE_NAME}</div>
        </div>
      </div>

      <nav className="flex items-center gap-1 bg-[#0F1113] p-1 rounded-sm border border-[#2D3135]">
        {TABS.map((item) => {
          const locked = runActive && item.id !== 'zone';
          return <button key={item.id} disabled={locked} onClick={() => setTab(item.id)} title={locked ? '派遣中は工廠・保管所を操作できない' : undefined}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs font-bold font-mono tracking-wider whitespace-nowrap transition-all disabled:opacity-30 disabled:cursor-not-allowed ${tab === item.id ? 'bg-amber-500 text-black shadow-sm' : 'text-[#8A8F98] hover:text-[#E0E2E4] hover:bg-[#1A1C1E]'}`}>
            {item.icon}{item.label}<span className="hidden 2xl:inline">({item.en})</span>
            {item.id === 'zone' && runActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
          </button>;
        })}
      </nav>

      <div className="flex items-center gap-2 font-mono">
        <div className="flex items-center gap-3 px-3 py-1.5 border border-amber-500/30 rounded-xs">
          <div><div className="text-[9px] text-[#8A8F98] tracking-widest">DAY</div><div className="text-sm font-bold text-[#E0E2E4] leading-none">{state.day}</div></div>
          <div><div className="text-[9px] text-amber-400 tracking-widest">ACTION</div><div className={`text-sm font-bold leading-none ${state.actionsLeft > 0 ? 'text-amber-300' : 'text-rose-400'}`}>{state.actionsLeft}/3</div></div>
          <div><div className="text-[9px] text-[#8A8F98] tracking-widest">UNITS</div><div className="text-sm font-bold text-[#E0E2E4] leading-none">{state.units.length}/3</div></div>
        </div>
        <div className="hidden xl:flex items-center gap-2.5 px-3 py-1.5 border border-[#2D3135] rounded-xs text-[10px] whitespace-nowrap">
          <span><span className="text-amber-400">FRAME</span> {sum(state.inventory.body)}</span>
          <span><span className="text-cyan-400">REACTOR</span> {sum(state.inventory.core)}</span>
          <span><span className="text-purple-400">SIGIL</span> {sum(state.inventory.rune)}</span>
          <span className="w-px h-3 bg-[#3B4046]" />
          {(Object.keys(MATERIAL_SHORT) as PrototypeMaterialId[]).map((id) => <span key={id} className={state.knownMaterials.includes(id) ? 'text-cyan-300' : 'text-[#4B5058]'} title={state.knownMaterials.includes(id) ? id : 'UNCLASSIFIED'}>{state.knownMaterials.includes(id) ? MATERIAL_SHORT[id] : '???'} {state.inventory.prototype[id]}</span>)}
        </div>
        <button className={`${btn.base} ${btn.ghost} px-2.5`} disabled={state.actionsLeft > 0 || runActive} onClick={onNextDay} title="ACTIONを使い切ると次の日へ進める"><SunMedium className="w-3.5 h-3.5" /><span className="hidden 2xl:inline">NEXT DAY</span></button>
        {confirmReset
          ? <button className={`${btn.base} ${btn.danger} px-2.5`} onClick={() => { onReset(); setConfirmReset(false); }} onBlur={() => setConfirmReset(false)}>RESET?</button>
          : <button className={`${btn.base} ${btn.ghost} px-2.5`} onClick={() => setConfirmReset(true)} title="実験データを初期化"><RotateCcw className="w-3.5 h-3.5" /></button>}
      </div>
    </div>
  </header>;
}

export default function GravityDepthExperiment() {
  const [state, setState] = useState<GravityExperimentState>(() => loadGravityState(localStorage));
  const [tab, setTab] = useState<GravityTab>(() => (state.run ? 'zone' : 'foundry'));
  const [build, setBuild] = useState<GravityBuildSelection>({ body: 'wood', core: 'wind', rune: 'speed' });
  const [decisionReason, setDecisionReason] = useState('');

  useEffect(() => saveGravityState(localStorage, state), [state]);
  useEffect(() => { if (state.run) setTab('zone'); }, [state.run]);

  const activeUnit = state.units.find((unit) => unit.id === state.activeUnitId) ?? state.units[0];
  const runUnit = state.run ? state.units.find((unit) => unit.id === state.run!.golemId) : undefined;

  const decide = (choice: 'RETURN' | 'CONTINUE' | GravityRoute, next: (previous: GravityExperimentState) => GravityExperimentState) => {
    const reason = decisionReason;
    setState((previous) => next(recordGravityDecision(previous, choice, reason)));
    setDecisionReason('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const continueRun = () => decide('CONTINUE', (previous) => {
    if (!previous.run) return previous;
    if (previous.run.currentDepth === 1) return advanceGravityRun(previous, 2);
    if (previous.run.currentDepth === 3) return advanceGravityRun(previous, 4);
    return previous;
  });

  const resetExperiment = () => {
    localStorage.removeItem(GRAVITY_STATE_KEY);
    setState(createInitialGravityState());
    setTab('foundry');
  };

  if (!activeUnit) return null;

  return <div className="min-h-screen bg-[#0F1113] text-[#E0E2E4] bg-[radial-gradient(#1f2328_1px,transparent_1px)] [background-size:24px_24px]">
    <ExperimentHeader state={state} tab={tab} setTab={setTab} onNextDay={() => setState(advanceGravityDay)} onReset={resetExperiment} />
    <main className="max-w-7xl mx-auto px-4 py-6">
      {state.run && runUnit ? <RunView
        state={state}
        unit={runUnit}
        decisionReason={decisionReason}
        setDecisionReason={setDecisionReason}
        onContinue={continueRun}
        onRoute={(route) => decide(route, (previous) => advanceGravityRun(previous, 3, route))}
        onReturn={() => decide('RETURN', beginGravityReturn)}
        onToggleCargo={(cargoId) => setState((previous) => toggleGravityCargo(previous, cargoId))}
        onConfirmRecovery={() => setState(recoverGravityCargo)}
        onHypothesis={(value) => setState((previous) => ({ ...previous, nextHypothesis: value }))}
        onClose={() => { setState(closeGravityRun); setTab('foundry'); window.scrollTo({ top: 0 }); }}
      /> : <>
        {tab === 'foundry' && <FoundryView
          state={state}
          build={build}
          setBuild={setBuild}
          activeUnit={activeUnit}
          onFabricate={() => setState((previous) => fabricateGravityUnit(previous, build))}
          onPin={() => setState((previous) => pinGravityCandidate(previous, build))}
          onUnpin={(candidateId) => setState((previous) => unpinGravityCandidate(previous, candidateId))}
          onSaveBlueprint={() => setState((previous) => saveGravityBlueprint(previous, build))}
          onDeleteBlueprint={(blueprintId) => setState((previous) => deleteGravityBlueprint(previous, blueprintId))}
        />}
        {tab === 'zone' && <ZoneView
          state={state}
          activeUnit={activeUnit}
          onSelectUnit={(unitId) => setState((previous) => ({ ...previous, activeUnitId: unitId }))}
          onDeploy={() => setState((previous) => startGravityRun(previous))}
          onOpenFoundry={() => setTab('foundry')}
        />}
        {tab === 'storage' && <StorageView
          state={state}
          onSelectUnit={(unitId) => setState((previous) => ({ ...previous, activeUnitId: unitId }))}
          onRepair={(unitId) => setState((previous) => repairGravityUnit(previous, unitId))}
          onDisassemble={(unitId) => setState((previous) => {
            const unit = previous.units.find((candidate) => candidate.id === unitId);
            return unit ? disassembleGravityUnit(previous, unit) : previous;
          })}
        />}
      </>}
    </main>
    <footer className="border-t border-[#2D3135] px-4 py-3 font-mono text-[10px] text-[#6B7079] flex justify-between">
      <span>GOLEM BUILDER — EXPERIMENTAL FOUNDRY · {ZONE_CODE}</span>
      <span className="hidden sm:inline">DESIGN → FABRICATION → DEPLOYMENT → RECOVERY → REDESIGN</span>
    </footer>
  </div>;
}
