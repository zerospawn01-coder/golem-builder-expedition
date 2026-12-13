import React, { useEffect, useState } from 'react';
import { CircleHelp, RotateCcw } from 'lucide-react';
import './theme.css';
import { evaluateGravityDepth, snapshotUnit } from './engine';
import { createInitialGravityState, GRAVITY_STATE_KEY, loadGravityState, safeGravityStorage, saveGravityState } from './state';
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
import { type GravityTab, Sigil } from './ui';
import { TutorialIntro, useGuide } from './Tutorial';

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

function Header({ state, tab, setTab, onReset, onHelp }: { state: GravityExperimentState; tab: GravityTab; setTab: (tab: GravityTab) => void; onReset: () => void; onHelp: () => void }) {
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

  return <header className="sticky top-0 z-40 bg-[#0e0b08]/95 backdrop-blur border-b border-[var(--gb-brass-lo)] shadow-[0_6px_20px_rgba(0,0,0,0.6)]">
    <div className="max-w-5xl mx-auto px-3 h-16 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative w-10 h-10 shrink-0 hidden sm:flex rounded-full border border-[var(--gb-brass)] bg-[radial-gradient(circle,#221a10,#0e0b08)] shadow-[inset_0_0_0_2px_rgba(0,0,0,0.6),0_0_10px_rgba(227,197,141,0.15)] items-center justify-center">
          <Sigil size={34} opacity={0.9} />
        </div>
        <div className="leading-tight min-w-0">
          <div className="hidden sm:block gb-display text-base font-bold gb-engraved whitespace-nowrap">GOLEM BUILDER</div>
          <div className="text-[10px] whitespace-nowrap flex flex-col sm:block"><span className="gb-aether-text">G-01</span><span className="hidden sm:inline gb-muted"> 重力異常区域</span><span className="gb-crit gb-display ml-1.5 text-[9px] tracking-widest sm:ml-1.5 !ml-0 sm:!ml-1.5" title="EXPERIMENT: GRAVITY_DEPTH_V0 · NON-CANONICAL / SAVE ISOLATED">EXP<span className="hidden sm:inline">ERIMENT</span></span></div>
        </div>
      </div>
      <nav className="flex gap-1 p-1 rounded-[3px] border border-[var(--gb-brass-lo)] bg-[#0b0907]">
        {TABS.map((item) => <button key={item.id} type="button" aria-pressed={tab === item.id} disabled={runActive && item.id !== 'zone'} onClick={() => setTab(item.id)}
          className={`gb-btn min-h-10 px-3 sm:px-4 text-xs font-bold whitespace-nowrap ${tab === item.id ? 'gb-btn--primary' : 'gb-btn--quiet border-transparent'}`}>
          {item.label}<kbd className="hidden lg:inline ml-1.5 gb-kbd">{item.hotkey.toUpperCase()}</kbd>
        </button>)}
      </nav>
      <div className="flex items-center gap-2">
        <div className="hidden sm:flex items-stretch border border-[var(--gb-brass-lo)] rounded-[3px] divide-x divide-[var(--gb-brass-lo)] bg-[#0b0907]">
          <div className="px-2.5 py-1 text-center"><div className="gb-label !text-[9px]">DAY</div><div className="gb-display text-sm font-bold gb-engraved">{String(state.day).padStart(2, '0')}</div></div>
          <div className="px-2.5 py-1 text-center"><div className="gb-label !text-[9px]">ACTION</div><div className="flex gap-1 justify-center mt-1" aria-label={`ACTION ${state.actionsLeft}/3`}>{[0, 1, 2].map((index) => <span key={index} className={`w-2 h-2 rotate-45 border ${index < state.actionsLeft ? 'bg-[var(--gb-aether)] border-[var(--gb-aether)] shadow-[0_0_5px_rgba(98,227,209,0.8)]' : 'border-[var(--gb-brass-lo)]'}`} />)}</div></div>
        </div>
        <div className="sm:hidden flex gap-1" aria-label={`DAY ${state.day} ACTION ${state.actionsLeft}/3`}>{[0, 1, 2].map((index) => <span key={index} className={`w-2 h-2 rotate-45 border ${index < state.actionsLeft ? 'bg-[var(--gb-aether)] border-[var(--gb-aether)]' : 'border-[var(--gb-brass-lo)]'}`} />)}</div>
        <button type="button" aria-label="遊び方" className="min-h-10 min-w-10 flex items-center justify-center gb-muted hover:text-[var(--gb-parch)]" onClick={onHelp}><CircleHelp className="w-5 h-5" /></button>
        {confirmReset
          ? <button type="button" className="gb-btn gb-btn--danger min-h-10 px-2 text-[10px]" onClick={() => { onReset(); setConfirmReset(false); }} onBlur={() => setConfirmReset(false)}>初期化</button>
          : <button type="button" aria-label="実験データを初期化" className="min-h-10 px-1.5 gb-dim hover:text-[var(--gb-parch)]" onClick={() => setConfirmReset(true)}><RotateCcw className="w-3.5 h-3.5" /></button>}
      </div>
    </div>
  </header>;
}

export default function GravityDepthExperiment() {
  const [state, setState] = useState<GravityExperimentState>(() => loadGravityState(safeGravityStorage));
  const [tab, setTab] = useState<GravityTab>(() => (state.run ? 'zone' : 'foundry'));
  const [build, setBuild] = useState<GravityBuildSelection>({ body: 'wood', core: 'wind', rune: 'speed' });
  const [memo, setMemo] = useState('');
  const [guide, setGuide] = useGuide();
  const [showIntro, setShowIntro] = useState(() => !guide.introSeen);

  useEffect(() => saveGravityState(safeGravityStorage, state), [state]);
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
  let hint: string | undefined;
  if (run && runUnit) {
    const returnAction: BarAction = { id: 'return', label: '帰還', hotkey: 'r', tone: 'secondary', onClick: () => decide('RETURN', beginGravityReturn) };
    if (run.phase === 'IN_PROGRESS') {
      const nextDepth = (run.currentDepth + 1) as GravityDepth;
      const critical = evaluateGravityDepth(nextDepth, snapshotUnit(runUnit, run.durability)).destroyed;
      hint = '予測損傷を見て判断 — 続行で深く／帰還で素材を持ち帰る';
      actions = [returnAction, {
        id: 'continue', label: `D${nextDepth}へ続行`, hotkey: 'c', tone: critical ? 'danger' : 'primary',
        confirm: critical ? 'もう一度押して続行' : undefined,
        onClick: () => decide('CONTINUE', (previous) => advanceGravityRun(previous, nextDepth)),
      }];
    } else if (run.phase === 'ROUTE_CHOICE') {
      hint = '深度3の経路を選ぶ — カードの予測損傷を比べる';
      actions = [returnAction, ...(['POWER', 'WORK'] as GravityRoute[]).map((route, index): BarAction => {
        const critical = evaluateGravityDepth(3, snapshotUnit(runUnit, run.durability), route).destroyed;
        return { id: route, label: route, hotkey: String(index + 1), tone: critical ? 'danger' : 'primary', confirm: critical ? 'もう一度押す' : undefined, onClick: () => decide(route, (previous) => advanceGravityRun(previous, 3, route)) };
      })];
    } else if (run.phase === 'RETURNING') {
      hint = '持ち帰る素材を選び「回収して帰還」';
      actions = [{ id: 'recover', label: '回収して帰還', hotkey: 'Enter', tone: 'primary', onClick: () => setState(recoverGravityCargo) }];
    } else {
      hint = '結果を確かめて「工廠へ戻る」';
      actions = [{ id: 'close', label: '工廠へ戻る', hotkey: 'Enter', tone: 'primary', onClick: () => { setState(closeGravityRun); setGuide((previous) => ({ ...previous, firstRunDone: true })); setTab('foundry'); window.scrollTo({ top: 0 }); } }];
    }
  } else if (tab === 'foundry') {
    const blocker = getGravityFabricationBlocker(state, build);
    actions = [
      { id: 'blueprint', label: '保存', hotkey: 's', tone: 'quiet', disabled: state.blueprints.length >= 10 || isDuplicateGravityBlueprint(state, build), onClick: () => setState((previous) => saveGravityBlueprint(previous, build)) },
      { id: 'pin', label: '比較', hotkey: 'p', tone: 'quiet', onClick: () => setState((previous) => pinGravityCandidate(previous, build)) },
      blocker === 'NO_ACTION' ? nextDay : { id: 'fabricate', label: '製造', hotkey: 'f', tone: 'primary', disabled: !!blocker, onClick: () => setState((previous) => fabricateGravityUnit(previous, build)) },
    ];
    if (blocker && blocker !== 'NO_ACTION') note = BLOCKER_TEXT[blocker];
    hint = blocker === 'NO_ACTION' ? 'ACTIONを使い切った —「次の日へ」で回復' : '骨格・炉心・刻印を選んで「製造」→ 上の「派遣」へ';
  } else if (tab === 'zone') {
    hint = state.actionsLeft <= 0 ? 'ACTIONを使い切った —「次の日へ」で回復' : 'ゴーレムを選んで「派遣する」';
    if (state.actionsLeft <= 0) actions = [nextDay];
    else {
      actions = [{ id: 'deploy', label: '派遣する', hotkey: 'd', tone: 'primary', disabled: activeUnit.durability <= 0, onClick: () => setState((previous) => startGravityRun(previous)) }];
      if (activeUnit.durability <= 0) note = 'このUNITは大破している — 保管で修復';
    }
  } else {
    hint = '大破したゴーレムは修復できる。準備ができたら「派遣へ」';
    actions = state.actionsLeft <= 0 ? [nextDay] : [{ id: 'to-zone', label: '派遣へ', hotkey: 'd', tone: 'primary', onClick: () => setTab('zone') }];
  }

  const resetExperiment = () => {
    safeGravityStorage.removeItem(GRAVITY_STATE_KEY);
    setState(createInitialGravityState());
    setGuide((previous) => ({ ...previous, firstRunDone: false }));
    setTab('foundry');
  };

  return <div className="gb-root">
    <Header state={state} tab={tab} setTab={setTab} onReset={resetExperiment} onHelp={() => setShowIntro(true)} />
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
    <ActionBar actions={actions} note={note} hint={guide.firstRunDone ? undefined : hint} />
    {showIntro && <TutorialIntro onClose={() => { setShowIntro(false); setGuide((previous) => ({ ...previous, introSeen: true })); }} />}
  </div>;
}
