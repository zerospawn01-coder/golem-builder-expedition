import React from 'react';
import { X } from 'lucide-react';
import { BODIES, calculateGolemStats, CORES, RUNES } from '../../data/gameData';
import { GolemVisual } from '../../components/GolemVisual';
import type { BodyType, CoreType, RuneType } from '../../types';
import { ALL_BUILD_PARTS, createGravityUnit, evaluateGravityDepth, isPrototypeMaterialAvailable, PROTOTYPE_MATERIALS, snapshotUnit } from './engine';
import type { GravityBuildSelection } from './model';
import type { GravityDepth, GravityExperimentState, GravityExperimentUnit, GravityRoute, PrototypeMaterialId } from './types';
import {
  Card,
  cargoName,
  Collapsible,
  ConditionBar,
  DamageSummary,
  DEPTH_INFO,
  DepthPips,
  Divider,
  Label,
  MATERIAL_SHORT,
  materialEffectText,
  Sigil,
  SourceChips,
  Stats,
  statusClass,
  UnitTags,
  unitDisplayName,
} from './ui';

/* ---------- shared ---------- */

const Chip: React.FC<{ selected: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode; count?: number }> = ({ selected, disabled, onClick, children, count }) => (
  <button type="button" aria-pressed={selected} disabled={disabled} onClick={onClick} className="gb-chip min-h-11 px-3 text-sm">
    {children}{count !== undefined && <span className={`ml-1.5 text-[10px] gb-display ${count > 0 ? 'gb-dim' : 'gb-crit'}`}>×{count}</span>}
  </button>
);

/** Golem inside its transmutation circle. */
function GolemSeal({ unit, size = 'sm', state = 'idle' }: { unit: Pick<GravityExperimentUnit, 'body' | 'core' | 'rune'>; size?: 'sm' | 'md'; state?: 'idle' | 'damaged' | 'victory' }) {
  const px = size === 'md' ? 230 : 170;
  return <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
    <Sigil size={px} className="absolute inset-0" opacity={0.55} />
    <GolemVisual body={unit.body} core={unit.core} rune={unit.rune} size="sm" animationState={state} className="relative" />
  </div>;
}

function UnitPicker({ state, onSelect }: { state: GravityExperimentState; onSelect: (unitId: string) => void }) {
  return <div className="flex flex-wrap gap-2">
    {state.units.map((unit) => {
      const selected = unit.id === state.activeUnitId;
      const condition = unit.durability <= 0 ? 'gb-crit' : unit.durability <= 60 ? 'gb-warn' : 'gb-ok';
      return <button key={unit.id} type="button" aria-pressed={selected} onClick={() => onSelect(unit.id)} className="gb-chip min-h-12 px-3 py-1.5 text-left">
        <div className="text-sm font-bold">{unitDisplayName(unit)}</div>
        <div className={`text-[11px] ${condition}`}>{unit.durability <= 0 ? '大破' : `耐久 ${unit.durability}%`}</div>
      </button>;
    })}
  </div>;
}

/* ---------- foundry ---------- */

export function FoundryView({ state, build, setBuild, onUnpin, onDeleteBlueprint }: {
  state: GravityExperimentState;
  build: GravityBuildSelection;
  setBuild: (build: GravityBuildSelection) => void;
  onUnpin: (candidateId: string) => void;
  onDeleteBlueprint: (blueprintId: string) => void;
}) {
  const preview = createGravityUnit('preview', build.body, build.core, build.rune, build.material);
  const base = calculateGolemStats(build.body, build.core, build.rune);
  const knownAny = state.knownMaterials.length > 0;
  return <div className="flex flex-col md:grid md:grid-cols-[1fr_300px] gap-4 md:items-start">
    <Card className="p-5 space-y-5 order-2 md:order-none">
      <div className="space-y-2" data-tut="frame"><Label>FRAME · 機体骨格</Label><div className="flex flex-wrap gap-2">
        {ALL_BUILD_PARTS.bodies.map((id: BodyType) => <Chip key={id} selected={build.body === id} count={state.inventory.body[id]} onClick={() => setBuild({ ...build, body: id })}>{BODIES[id].name}</Chip>)}
      </div></div>
      <div className="space-y-2" data-tut="core"><Label>REACTOR · 駆動炉心</Label><div className="flex flex-wrap gap-2">
        {ALL_BUILD_PARTS.cores.map((id: CoreType) => <Chip key={id} selected={build.core === id} count={state.inventory.core[id]} onClick={() => setBuild({ ...build, core: id })}>{CORES[id].name}</Chip>)}
      </div></div>
      <div className="space-y-2" data-tut="sigil"><Label>CONTROL SIGIL · 制御刻印</Label><div className="flex flex-wrap gap-2">
        {ALL_BUILD_PARTS.runes.map((id: RuneType) => <Chip key={id} selected={build.rune === id} count={state.inventory.rune[id]} onClick={() => setBuild({ ...build, rune: id })}>{RUNES[id].name}</Chip>)}
      </div></div>
      {knownAny && <div className="space-y-2"><Label>PROTOTYPE MATERIAL · 試験材料</Label><div className="flex flex-wrap gap-2">
        <Chip selected={!build.material} onClick={() => setBuild({ ...build, material: undefined })}>なし</Chip>
        {(Object.keys(PROTOTYPE_MATERIALS) as PrototypeMaterialId[]).filter((id) => state.knownMaterials.includes(id)).map((id) =>
          <Chip key={id} selected={build.material === id} disabled={!isPrototypeMaterialAvailable(id, state.knownMaterials, state.inventory.prototype)} count={state.inventory.prototype[id]} onClick={() => setBuild({ ...build, material: id })}>{MATERIAL_SHORT[id]}</Chip>)}
      </div>{build.material && <div className="text-[11px] gb-muted">{materialEffectText(build.material)}</div>}</div>}

      {(state.blueprints.length > 0 || state.comparisonCandidates.length > 0) && <div className="space-y-4 pt-1">
        <Divider />
        {state.blueprints.length > 0 && <div className="space-y-2"><Label>BLUEPRINT · 設計記録</Label><div className="flex flex-wrap gap-2">
          {state.blueprints.map((blueprint) => <span key={blueprint.id} className="inline-flex items-stretch gb-chip">
            <button type="button" className="min-h-10 px-3 text-sm hover:text-[var(--gb-parch)]" onClick={() => setBuild({ body: blueprint.body, core: blueprint.core, rune: blueprint.rune, material: blueprint.prototypeMaterial })}>{unitDisplayName(blueprint)}{blueprint.prototypeMaterial ? ` +${MATERIAL_SHORT[blueprint.prototypeMaterial]}` : ''}</button>
            <button type="button" aria-label="削除" className="px-2 border-l border-[var(--gb-brass-lo)] gb-dim hover:text-[var(--gb-ember)]" onClick={() => onDeleteBlueprint(blueprint.id)}><X className="w-3.5 h-3.5" /></button>
          </span>)}
        </div></div>}
        {state.comparisonCandidates.length > 0 && <div className="space-y-2"><Label>COMPARISON · 比較</Label>
          {state.comparisonCandidates.map((unit) => <div key={unit.id} className="flex items-center justify-between gap-2 border border-[var(--gb-brass-lo)] rounded-[2px] px-3 py-2">
            <span className="text-sm truncate">{unitDisplayName(unit)}</span>
            <span className="flex items-center gap-3"><Stats stats={unit.stats} /><button type="button" aria-label="比較から外す" className="gb-dim hover:text-[var(--gb-parch)]" onClick={() => onUnpin(unit.id)}><X className="w-3.5 h-3.5" /></button></span>
          </div>)}
        </div>}
      </div>}
    </Card>

    <Card tut="preview" className="p-3 md:p-5 space-y-2 md:space-y-3 order-1 md:order-none sticky top-[65px] z-30 md:top-20" tone="active">
      <div className="text-center space-y-1">
        <Label className="hidden md:block">DESIGN FORM · 設計中</Label>
        <div className="md:text-lg font-bold gb-engraved">{unitDisplayName(preview)}</div>
      </div>
      <div className="hidden md:flex justify-center"><GolemSeal unit={build} /></div>
      <div className="flex justify-center"><Stats stats={preview.stats} base={base} /></div>
      <div className="flex justify-center"><UnitTags unit={preview} /></div>
      <div className="hidden md:block"><Collapsible title="深度別の予測損傷">
        <div className="space-y-1 text-[12px]">
          {([[1], [2], [3, 'POWER'], [3, 'WORK'], [4]] as Array<[GravityDepth, GravityRoute?]>).map(([depth, route]) => {
            const evaluation = evaluateGravityDepth(depth, snapshotUnit({ ...preview, durability: 100 }), route);
            return <div key={`${depth}${route ?? ''}`} className="flex justify-between"><span className="gb-muted">D{depth} {route ?? DEPTH_INFO[depth].ja}</span><span className={`gb-display ${statusClass(evaluation.status)}`}>+{evaluation.totalDamage}</span></div>;
          })}
        </div>
      </Collapsible></div>
    </Card>
  </div>;
}

/* ---------- zone (before deployment) ---------- */

export function ZoneView({ state, unit, onSelect }: { state: GravityExperimentState; unit: GravityExperimentUnit; onSelect: (unitId: string) => void }) {
  const depthOne = evaluateGravityDepth(1, snapshotUnit(unit));
  return <div className="max-w-2xl mx-auto space-y-4">
    <Card className="p-5 space-y-4" tone="active">
      <div className="space-y-2" data-tut="units"><Label>DEPLOYMENT UNIT · 出撃機</Label><UnitPicker state={state} onSelect={onSelect} /></div>
      <div className="flex items-center gap-4">
        <div className="hidden sm:block shrink-0"><GolemSeal unit={unit} state={unit.durability <= 0 ? 'damaged' : 'idle'} /></div>
        <div className="flex-1 space-y-2">
          <Stats stats={unit.stats} />
          <UnitTags unit={unit} />
          <ConditionBar before={unit.durability} />
        </div>
      </div>
      <Divider />
      <div className="space-y-2">
        <Label>D1 {DEPTH_INFO[1].ja} · 観測予測</Label>
        <DamageSummary evaluation={depthOne} size="sm" />
      </div>
    </Card>
    <Card className="p-5">
      <Label>DESCENT · 深度</Label>
      <ol className="mt-3 relative">
        <div className="absolute left-[5px] top-2 bottom-2 w-px bg-gradient-to-b from-[var(--gb-aether-lo)] to-[var(--gb-ember)]/60" aria-hidden />
        {([1, 2, 3, 4] as GravityDepth[]).map((depth) => <li key={depth} className="relative flex items-center justify-between gap-3 py-2 pl-6">
          <span className="absolute left-0 w-2.5 h-2.5 rotate-45 border border-[var(--gb-brass)] bg-[var(--gb-panel)]" />
          <span><span className="gb-display gb-engraved mr-2">D{depth}</span>{DEPTH_INFO[depth].ja}</span>
          <span className="text-[12px] gb-muted text-right">{DEPTH_INFO[depth].key}</span>
        </li>)}
      </ol>
    </Card>
  </div>;
}

/* ---------- storage ---------- */

export function StorageView({ state, onSelect, onRepair, onDisassemble }: {
  state: GravityExperimentState;
  onSelect: (unitId: string) => void;
  onRepair: (unitId: string) => void;
  onDisassemble: (unitId: string) => void;
}) {
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  return <div className="max-w-2xl mx-auto space-y-3">
    {state.units.map((unit) => {
      const selected = unit.id === state.activeUnitId;
      return <Card key={unit.id} className="p-4" tone={selected ? 'active' : 'default'}>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => onSelect(unit.id)} className="flex-1 min-w-0 text-left space-y-2">
            <div className="flex items-center justify-between gap-2"><span className={`font-bold truncate ${selected ? 'gb-engraved' : ''}`}>{unitDisplayName(unit)}</span><span className="gb-display text-[12px] gb-muted shrink-0">{unit.durability <= 0 ? '大破' : `${unit.durability}%`}</span></div>
            <ConditionBar before={unit.durability} />
            <div className="flex items-center justify-between gap-2"><Stats stats={unit.stats} /><UnitTags unit={unit} /></div>
          </button>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button type="button" className="gb-btn gb-btn--secondary min-h-10 px-3 text-xs" disabled={state.actionsLeft <= 0 || unit.durability >= 100 || state.inventory.body[unit.body] <= 0} onClick={() => onRepair(unit.id)}>修復 +25%</button>
            {!unit.isStarter && (confirmId === unit.id
              ? <button type="button" className="gb-btn gb-btn--danger min-h-10 px-3 text-xs" onClick={() => { onDisassemble(unit.id); setConfirmId(null); }} onBlur={() => setConfirmId(null)}>解体する</button>
              : <button type="button" className="gb-btn gb-btn--quiet min-h-10 px-3 text-xs" onClick={() => setConfirmId(unit.id)}>解体</button>)}
          </div>
        </div>
      </Card>;
    })}
    <div className="text-[12px] gb-dim text-center pt-1">修復：1 ACTION ＋ FRAME素材1 ／ 解体：0 ACTION、FRAME・REACTOR素材を1つずつ返却</div>
  </div>;
}

/* ---------- deployment run ---------- */

export function RunView({ state, unit, memo, setMemo, onToggleCargo, onHypothesis }: {
  state: GravityExperimentState;
  unit: GravityExperimentUnit;
  memo: string;
  setMemo: (value: string) => void;
  onToggleCargo: (cargoId: string) => void;
  onHypothesis: (value: string) => void;
}) {
  const run = state.run!;
  const last = run.depthResults[run.depthResults.length - 1];
  const capacity = unit.stats.work * 2;
  const unsecured = run.unsecuredCargo.reduce((sum, item) => sum + item.weight * item.count, 0);
  const selectedWeight = run.unsecuredCargo.filter((item) => state.selectedCargoIds.includes(item.id)).reduce((sum, item) => sum + item.weight * item.count, 0);
  const destroyed = run.phase === 'DESTROYED';

  const memoField = <Collapsible title="判断メモ（試験記録・任意）">
    <input className="gb-input min-h-11 px-3 text-sm" value={memo} onChange={(event) => setMemo(event.target.value)} placeholder="理由をひとことで" />
  </Collapsible>;

  const lastLine = <div className="flex items-center justify-between text-[13px] gb-muted">
    <span><span className="gb-display mr-1">D{last.depth}</span>{DEPTH_INFO[last.depth].ja}{last.route ? ` · ${last.route}` : ''} 通過</span>
    <span className="gb-display gb-crit">+{last.totalDamage}%</span>
  </div>;

  let body: React.ReactNode;
  if (run.phase === 'IN_PROGRESS') {
    const nextDepth = (run.currentDepth + 1) as GravityDepth;
    const next = evaluateGravityDepth(nextDepth, snapshotUnit(unit, run.durability));
    body = <Card tut="forecast" className="p-5 space-y-4" tone={next.destroyed ? 'ember' : 'active'}>
      {lastLine}
      <Divider />
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><div className="text-xl font-bold"><span className="gb-display gb-aether-text mr-2">D{nextDepth}</span>{DEPTH_INFO[nextDepth].ja}</div><Label>FORECAST · 予測</Label></div>
        <DamageSummary evaluation={next} />
        <div className="text-[12px] gb-muted">感知：<span className="gb-aether-text">{cargoName(next.rewardPreview[0], state.knownMaterials)}</span></div>
      </div>
      {next.destroyed && <div className="text-[13px] text-[#ffc9b8]">大破の予兆 — 続行して大破すると未確定貨物をすべて失う</div>}
      {memoField}
    </Card>;
  } else if (run.phase === 'ROUTE_CHOICE') {
    body = <div className="space-y-3">
      <Card className="px-5 py-3">{lastLine}</Card>
      <div className="grid sm:grid-cols-2 gap-3" data-tut="routes">
        {(['POWER', 'WORK'] as GravityRoute[]).map((route, index) => {
          const evaluation = evaluateGravityDepth(3, snapshotUnit(unit, run.durability), route);
          const needs = route === 'POWER' ? [['POWER', unit.stats.power, 10]] as const : [['WORK', unit.stats.work, 9], ['MOBILITY', unit.stats.mobility, 6]] as const;
          return <Card key={route} className="p-5 space-y-3" tone={evaluation.destroyed ? 'ember' : 'default'}>
            <div className="flex items-baseline justify-between">
              <span className="gb-display font-bold gb-engraved"><kbd className="hidden md:inline mr-2 gb-kbd">{index + 1}</kbd>{route} ROUTE</span>
              <span className="text-[12px] gb-muted">{route === 'POWER' ? '崩落ゲート' : '作業坑'}</span>
            </div>
            <div className="flex gap-3 gb-display text-[11px]">{needs.map(([label, current, required]) => <span key={label} className={current >= required ? 'gb-ok' : 'gb-warn'}>{label} {current}/{required}</span>)}</div>
            <DamageSummary evaluation={evaluation} size="sm" />
            <div className="text-[12px] gb-muted">回収傾向：<span className="gb-aether-text">{cargoName(evaluation.rewardPreview[0], state.knownMaterials)}</span></div>
          </Card>;
        })}
      </div>
      <Card className="px-5 py-2">{memoField}</Card>
    </div>;
  } else if (run.phase === 'RETURNING') {
    body = <Card tut="cargo" className="p-5 space-y-3" tone="active">
      <div className="flex items-baseline justify-between"><Label>RECOVERY · 持ち帰る貨物</Label><span className={`gb-display text-sm ${selectedWeight > 0 ? 'gb-aether-text' : 'gb-muted'}`}>{selectedWeight} / {capacity}</span></div>
      <div className="space-y-2">
        {run.unsecuredCargo.map((item) => {
          const selected = state.selectedCargoIds.includes(item.id);
          const exceeds = !selected && selectedWeight + item.weight * item.count > capacity;
          return <button key={item.id} type="button" aria-pressed={selected} disabled={exceeds} onClick={() => onToggleCargo(item.id)}
            className="gb-chip w-full min-h-12 flex items-center justify-between gap-3 px-3 text-sm">
            <span className="flex items-center gap-2"><span className={`w-3 h-3 rotate-45 border ${selected ? 'bg-[var(--gb-aether)] border-[var(--gb-aether)]' : 'border-[var(--gb-brass)]'}`} />{cargoName(item, state.knownMaterials)} ×{item.count}</span>
            <span className="text-[11px] gb-dim">{exceeds ? '積載超過' : `重量 ${item.weight * item.count}`}</span>
          </button>;
        })}
      </div>
    </Card>;
  } else if (destroyed) {
    body = <Card tut="report" className="p-5 space-y-3" tone="ember">
      <div className="text-xl font-bold text-[#ffc9b8]">大破 <span className="gb-display text-sm ml-2">D{last.depth} {DEPTH_INFO[last.depth].ja}</span></div>
      <div className="text-[13px] text-[#ffc9b8]/80">刻印の反応途絶。未確定貨物はすべて失われた。</div>
      <SourceChips evaluation={last} />
    </Card>;
  } else {
    const recovered = run.recoveredCargo ?? [];
    body = <Card tut="report" className="p-5 space-y-3" tone="active">
      <div className="flex items-baseline justify-between"><span className="text-lg font-bold gb-engraved">帰還報告 <span className="gb-display text-sm ml-1">D{run.currentDepth}{run.chosenRoute ? ` · ${run.chosenRoute}` : ''}</span></span><span className="text-sm gb-muted">耐久 {run.durability}%</span></div>
      <Divider />
      {recovered.length === 0 ? <div className="text-sm gb-dim">回収資材なし</div> : <ul className="space-y-2">
        {recovered.map((item) => <li key={item.id}>
          <span className="gb-aether-text">{cargoName(item, state.knownMaterials)} ×{item.count}</span>
          {item.prototypeMaterialId && <div className="text-[12px] gb-muted">{materialEffectText(item.prototypeMaterialId)} — 工廠で試験材料として使える</div>}
        </li>)}
      </ul>}
      <Collapsible title="深度別の損傷">
        <div className="space-y-1">{run.depthResults.map((result) => <div key={result.depth} className="flex items-center justify-between gap-2 text-[11px]"><span className="gb-display gb-muted shrink-0">D{result.depth}{result.route ? ` ${result.route}` : ''}</span><SourceChips evaluation={result} /></div>)}</div>
      </Collapsible>
      <Collapsible title="次の仮説（試験記録・任意）">
        <textarea className="gb-input min-h-20 p-3 text-sm" value={state.nextHypothesis} onChange={(event) => onHypothesis(event.target.value)} placeholder="このUNITで次に改善できる点" />
      </Collapsible>
    </Card>;
  }

  return <div className="max-w-2xl mx-auto space-y-3">
    <Card className="px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="relative w-14 h-14 shrink-0 hidden sm:flex items-center justify-center">
          <Sigil size={56} className="absolute inset-0" opacity={destroyed ? 0.2 : 0.8} spin={!destroyed} />
          <span className={`w-2 h-2 rounded-full ${destroyed ? 'bg-[var(--gb-ember)]' : 'bg-[var(--gb-aether)] gb-pulse shadow-[0_0_8px_rgba(98,227,209,0.9)]'}`} />
        </div>
        <div className="flex-1 min-w-0 space-y-1">
          <div className="font-bold truncate">{unitDisplayName(unit)}</div>
          <DepthPips current={run.currentDepth} completed={run.depthResults} destroyedAt={destroyed ? last.depth : undefined} />
        </div>
        <div className="w-28 sm:w-32 shrink-0 space-y-1">
          <div className="flex justify-between text-[11px]"><span className="gb-label !text-[10px]">HULL</span><span className="gb-display font-bold">{run.durability}%</span></div>
          <ConditionBar before={run.durability} />
          <div className="flex justify-between text-[11px]"><span className="gb-label !text-[10px]">CARGO</span><span className={`gb-display ${unsecured > capacity ? 'gb-warn' : ''}`}>{unsecured} / {capacity}</span></div>
        </div>
      </div>
    </Card>
    {body}
  </div>;
}
