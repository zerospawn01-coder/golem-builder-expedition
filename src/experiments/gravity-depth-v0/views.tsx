import React from 'react';
import { X } from 'lucide-react';
import { BODIES, calculateGolemStats, CORES, RUNES } from '../../data/gameData';
import { GolemVisual } from '../../components/GolemVisual';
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
  Label,
  MATERIAL_SHORT,
  materialEffectText,
  SourceChips,
  Stats,
  statusText,
  UnitTags,
  unitDisplayName,
} from './ui';

/* ---------- shared ---------- */

const Chip: React.FC<{ selected: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode; count?: number }> = ({ selected, disabled, onClick, children, count }) => (
  <button type="button" disabled={disabled} onClick={onClick}
    className={`min-h-11 px-3 rounded-sm border font-mono text-xs transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${selected ? 'border-amber-400 bg-amber-500/15 text-amber-100' : 'border-[#2D3135] text-[#B8BDC4] hover:border-[#596069]'}`}>
    {children}{count !== undefined && <span className={`ml-1.5 text-[10px] ${count > 0 ? 'text-[#8A8F98]' : 'text-rose-400'}`}>×{count}</span>}
  </button>
);

function UnitPicker({ state, onSelect }: { state: GravityExperimentState; onSelect: (unitId: string) => void }) {
  return <div className="flex flex-wrap gap-2">
    {state.units.map((unit) => {
      const selected = unit.id === state.activeUnitId;
      const condition = unit.durability <= 0 ? 'text-rose-400' : unit.durability <= 60 ? 'text-amber-300' : 'text-emerald-400';
      return <button key={unit.id} type="button" onClick={() => onSelect(unit.id)}
        className={`min-h-11 px-3 py-1.5 text-left rounded-sm border font-mono transition-colors ${selected ? 'border-amber-400 bg-amber-500/10' : 'border-[#2D3135] hover:border-[#596069]'}`}>
        <div className={`text-xs font-bold ${selected ? 'text-amber-100' : 'text-[#E0E2E4]'}`}>{unitDisplayName(unit)}</div>
        <div className={`text-[10px] ${condition}`}>{unit.durability <= 0 ? '大破' : `耐久 ${unit.durability}%`}</div>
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
  return <div className="grid md:grid-cols-[1fr_280px] gap-4 items-start">
    <Card className="p-4 space-y-4 order-2 md:order-none">
      <div className="space-y-2"><Label>FRAME 機体骨格</Label><div className="flex flex-wrap gap-2">
        {ALL_BUILD_PARTS.bodies.map((id) => <Chip key={id} selected={build.body === id} count={state.inventory.body[id]} onClick={() => setBuild({ ...build, body: id })}>{BODIES[id].name}</Chip>)}
      </div></div>
      <div className="space-y-2"><Label>REACTOR 駆動炉心</Label><div className="flex flex-wrap gap-2">
        {ALL_BUILD_PARTS.cores.map((id) => <Chip key={id} selected={build.core === id} count={state.inventory.core[id]} onClick={() => setBuild({ ...build, core: id })}>{CORES[id].name}</Chip>)}
      </div></div>
      <div className="space-y-2"><Label>CONTROL SIGIL 制御刻印</Label><div className="flex flex-wrap gap-2">
        {ALL_BUILD_PARTS.runes.map((id) => <Chip key={id} selected={build.rune === id} count={state.inventory.rune[id]} onClick={() => setBuild({ ...build, rune: id })}>{RUNES[id].name}</Chip>)}
      </div></div>
      {knownAny && <div className="space-y-2"><Label>試験材料（任意）</Label><div className="flex flex-wrap gap-2">
        <Chip selected={!build.material} onClick={() => setBuild({ ...build, material: undefined })}>なし</Chip>
        {(Object.keys(PROTOTYPE_MATERIALS) as PrototypeMaterialId[]).filter((id) => state.knownMaterials.includes(id)).map((id) =>
          <Chip key={id} selected={build.material === id} disabled={!isPrototypeMaterialAvailable(id, state.knownMaterials, state.inventory.prototype)} count={state.inventory.prototype[id]} onClick={() => setBuild({ ...build, material: id })}>{MATERIAL_SHORT[id]}</Chip>)}
      </div>{build.material && <div className="font-mono text-[10px] text-[#8A8F98]">{materialEffectText(build.material)}</div>}</div>}

      {(state.blueprints.length > 0 || state.comparisonCandidates.length > 0) && <div className="border-t border-[#2D3135] pt-3 space-y-3">
        {state.blueprints.length > 0 && <div className="space-y-2"><Label>BLUEPRINT（タップで呼び出し）</Label><div className="flex flex-wrap gap-2">
          {state.blueprints.map((blueprint) => <span key={blueprint.id} className="inline-flex items-stretch rounded-sm border border-cyan-800/60 font-mono text-xs">
            <button type="button" className="min-h-10 px-3 text-cyan-200 hover:bg-cyan-500/10" onClick={() => setBuild({ body: blueprint.body, core: blueprint.core, rune: blueprint.rune, material: blueprint.prototypeMaterial })}>{unitDisplayName(blueprint)}{blueprint.prototypeMaterial ? ` +${MATERIAL_SHORT[blueprint.prototypeMaterial]}` : ''}</button>
            <button type="button" aria-label="削除" className="px-2 border-l border-cyan-800/60 text-[#6B7079] hover:text-rose-300" onClick={() => onDeleteBlueprint(blueprint.id)}><X className="w-3.5 h-3.5" /></button>
          </span>)}
        </div></div>}
        {state.comparisonCandidates.length > 0 && <div className="space-y-2"><Label>比較中</Label>
          {state.comparisonCandidates.map((unit) => <div key={unit.id} className="flex items-center justify-between gap-2 font-mono text-xs border border-[#2D3135] rounded-sm px-3 py-2">
            <span className="text-[#E0E2E4] truncate">{unitDisplayName(unit)}</span>
            <span className="flex items-center gap-3"><Stats stats={unit.stats} /><button type="button" aria-label="比較から外す" className="text-[#6B7079] hover:text-[#E0E2E4]" onClick={() => onUnpin(unit.id)}><X className="w-3.5 h-3.5" /></button></span>
          </div>)}
        </div>}
      </div>}
    </Card>

    <Card className="p-4 space-y-3 order-1 md:order-none sticky top-14 z-30 md:top-24" tone="amber">
      <div className="font-bold text-[#E0E2E4] text-center">{unitDisplayName(preview)}</div>
      <div className="hidden md:flex justify-center"><GolemVisual body={build.body} core={build.core} rune={build.rune} size="sm" /></div>
      <Stats stats={preview.stats} base={base} />
      <UnitTags unit={preview} />
      <Collapsible title="深度別の予測損傷">
        <div className="space-y-1 font-mono text-[11px]">
          {([[1], [2], [3, 'POWER'], [3, 'WORK'], [4]] as Array<[GravityDepth, GravityRoute?]>).map(([depth, route]) => {
            const evaluation = evaluateGravityDepth(depth, snapshotUnit({ ...preview, durability: 100 }), route);
            return <div key={`${depth}${route ?? ''}`} className="flex justify-between"><span className="text-[#8A8F98]">D{depth} {route ?? DEPTH_INFO[depth].ja}</span><span className={statusText(evaluation.status)}>+{evaluation.totalDamage}</span></div>;
          })}
        </div>
      </Collapsible>
    </Card>
  </div>;
}

/* ---------- zone (before deployment) ---------- */

export function ZoneView({ state, unit, onSelect }: { state: GravityExperimentState; unit: GravityExperimentUnit; onSelect: (unitId: string) => void }) {
  const depthOne = evaluateGravityDepth(1, snapshotUnit(unit));
  return <div className="max-w-2xl mx-auto space-y-4">
    <Card className="p-4 space-y-4" tone="amber">
      <div className="space-y-2"><Label>出撃UNIT</Label><UnitPicker state={state} onSelect={onSelect} /></div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3"><Stats stats={unit.stats} /><UnitTags unit={unit} /></div>
        <ConditionBar before={unit.durability} />
      </div>
      <div className="border-t border-[#2D3135] pt-3 space-y-2">
        <Label>D1 {DEPTH_INFO[1].ja} の予測</Label>
        <DamageSummary evaluation={depthOne} size="sm" />
      </div>
    </Card>
    <Card className="p-4">
      <Label>深度</Label>
      <ol className="mt-2 divide-y divide-[#2D3135]">
        {([1, 2, 3, 4] as GravityDepth[]).map((depth) => <li key={depth} className="flex items-center justify-between py-2 font-mono text-xs">
          <span className="text-[#E0E2E4]"><span className="text-amber-400 mr-2">D{depth}</span>{DEPTH_INFO[depth].ja}</span>
          <span className="text-[#8A8F98]">{DEPTH_INFO[depth].key}</span>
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
  return <div className="max-w-2xl mx-auto space-y-2">
    {state.units.map((unit) => {
      const selected = unit.id === state.activeUnitId;
      return <Card key={unit.id} className="p-3" tone={selected ? 'amber' : 'default'}>
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => onSelect(unit.id)} className="flex-1 min-w-0 text-left space-y-1.5">
            <div className="flex items-center justify-between gap-2"><span className={`font-bold text-sm truncate ${selected ? 'text-amber-100' : 'text-[#E0E2E4]'}`}>{unitDisplayName(unit)}</span><span className="font-mono text-[11px] text-[#8A8F98] shrink-0">{unit.durability <= 0 ? '大破' : `${unit.durability}%`}</span></div>
            <ConditionBar before={unit.durability} />
            <div className="flex items-center justify-between gap-2"><Stats stats={unit.stats} /><UnitTags unit={unit} /></div>
          </button>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button type="button" className="min-h-10 px-3 rounded-sm border border-[#3B4046] font-mono text-xs text-[#E0E2E4] hover:border-[#6B7079] disabled:opacity-30" disabled={state.actionsLeft <= 0 || unit.durability >= 100 || state.inventory.body[unit.body] <= 0} onClick={() => onRepair(unit.id)}>修復 +25%</button>
            {!unit.isStarter && (confirmId === unit.id
              ? <button type="button" className="min-h-10 px-3 rounded-sm border border-rose-500 bg-rose-600 font-mono text-xs text-white" onClick={() => { onDisassemble(unit.id); setConfirmId(null); }} onBlur={() => setConfirmId(null)}>解体する</button>
              : <button type="button" className="min-h-10 px-3 rounded-sm border border-[#2D3135] font-mono text-xs text-[#8A8F98] hover:text-rose-300" onClick={() => setConfirmId(unit.id)}>解体</button>)}
          </div>
        </div>
      </Card>;
    })}
    <div className="font-mono text-[11px] text-[#6B7079] text-center pt-1">修復：1 ACTION ＋ FRAME素材1 ／ 解体：0 ACTION、FRAME・REACTOR素材を1つずつ返却</div>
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

  const memoField = <Collapsible title="判断メモ（テスト記録・任意）">
    <input className="w-full min-h-11 bg-[#0F1113] border border-[#2D3135] focus:border-amber-500/60 outline-none px-3 text-sm rounded-sm" value={memo} onChange={(event) => setMemo(event.target.value)} placeholder="理由をひとことで" />
  </Collapsible>;

  const lastLine = <div className="flex items-center justify-between font-mono text-xs text-[#8A8F98]">
    <span>D{last.depth} {DEPTH_INFO[last.depth].ja}{last.route ? ` · ${last.route}` : ''} 完了</span>
    <span className="text-rose-300">+{last.totalDamage}%</span>
  </div>;

  let body: React.ReactNode;
  if (run.phase === 'IN_PROGRESS') {
    const nextDepth = (run.currentDepth + 1) as GravityDepth;
    const next = evaluateGravityDepth(nextDepth, snapshotUnit(unit, run.durability));
    body = <Card className="p-4 space-y-4" tone={next.destroyed ? 'rose' : 'amber'}>
      {lastLine}
      <div className="space-y-2">
        <div className="flex items-baseline justify-between"><div className="font-bold text-lg text-[#E0E2E4]"><span className="text-amber-400 font-mono mr-2">D{nextDepth}</span>{DEPTH_INFO[nextDepth].ja}</div><span className="font-mono text-[11px] text-[#8A8F98]">予測</span></div>
        <DamageSummary evaluation={next} />
        <div className="font-mono text-[11px] text-[#8A8F98]">検出：<span className="text-cyan-300">{cargoName(next.rewardPreview[0], state.knownMaterials)}</span></div>
      </div>
      {next.destroyed && <div className="font-mono text-xs text-rose-200">大破の予測 — 続行して大破すると未確定貨物をすべて失う</div>}
      {memoField}
    </Card>;
  } else if (run.phase === 'ROUTE_CHOICE') {
    body = <div className="space-y-3">
      <Card className="px-4 py-3">{lastLine}</Card>
      <div className="grid sm:grid-cols-2 gap-3">
        {(['POWER', 'WORK'] as GravityRoute[]).map((route, index) => {
          const evaluation = evaluateGravityDepth(3, snapshotUnit(unit, run.durability), route);
          const needs = route === 'POWER' ? [['POWER', unit.stats.power, 10]] as const : [['WORK', unit.stats.work, 9], ['MOBILITY', unit.stats.mobility, 6]] as const;
          return <Card key={route} className="p-4 space-y-3" tone={evaluation.destroyed ? 'rose' : 'default'}>
            <div className="flex items-baseline justify-between">
              <span className="font-mono font-bold text-amber-300"><kbd className="hidden md:inline mr-2 px-1.5 rounded-xs border border-amber-500/40 text-[10px]">{index + 1}</kbd>{route} ROUTE</span>
              <span className="font-mono text-[11px] text-[#8A8F98]">{route === 'POWER' ? '崩落ゲート' : '作業坑'}</span>
            </div>
            <div className="flex gap-3 font-mono text-[11px]">{needs.map(([label, current, required]) => <span key={label} className={current >= required ? 'text-emerald-400' : 'text-amber-300'}>{label} {current}/{required}</span>)}</div>
            <DamageSummary evaluation={evaluation} size="sm" />
            <div className="font-mono text-[11px] text-[#8A8F98]">回収傾向：<span className="text-cyan-300">{cargoName(evaluation.rewardPreview[0], state.knownMaterials)}</span></div>
          </Card>;
        })}
      </div>
      <Card className="px-4 py-2">{memoField}</Card>
    </div>;
  } else if (run.phase === 'RETURNING') {
    body = <Card className="p-4 space-y-3" tone="amber">
      <div className="flex items-baseline justify-between"><span className="font-bold text-[#E0E2E4]">持ち帰る貨物</span><span className={`font-mono text-sm ${selectedWeight > 0 ? 'text-cyan-300' : 'text-[#8A8F98]'}`}>{selectedWeight} / {capacity}</span></div>
      <div className="space-y-2">
        {run.unsecuredCargo.map((item) => {
          const selected = state.selectedCargoIds.includes(item.id);
          const exceeds = !selected && selectedWeight + item.weight * item.count > capacity;
          return <button key={item.id} type="button" disabled={exceeds} onClick={() => onToggleCargo(item.id)}
            className={`w-full min-h-12 flex items-center justify-between gap-3 px-3 rounded-sm border font-mono text-sm transition-colors disabled:opacity-35 ${selected ? 'border-cyan-400 bg-cyan-500/10 text-cyan-100' : 'border-[#2D3135] text-[#B8BDC4] hover:border-[#596069]'}`}>
            <span className="flex items-center gap-2"><span className={`w-4 h-4 rounded-xs border ${selected ? 'bg-cyan-400 border-cyan-300' : 'border-[#596069]'}`} />{cargoName(item, state.knownMaterials)} ×{item.count}</span>
            <span className="text-[11px] text-[#8A8F98]">{exceeds ? '積載超過' : `重量 ${item.weight * item.count}`}</span>
          </button>;
        })}
      </div>
    </Card>;
  } else if (run.phase === 'DESTROYED') {
    body = <Card className="p-4 space-y-3" tone="rose">
      <div className="font-bold text-rose-200">大破 — D{last.depth} {DEPTH_INFO[last.depth].ja}</div>
      <div className="font-mono text-xs text-rose-200/80">未確定貨物はすべて失われた</div>
      <SourceChips evaluation={last} />
    </Card>;
  } else {
    const recovered = run.recoveredCargo ?? [];
    body = <Card className="p-4 space-y-3" tone="amber">
      <div className="flex items-baseline justify-between"><span className="font-bold text-[#E0E2E4]">帰還 — D{run.currentDepth}{run.chosenRoute ? ` · ${run.chosenRoute}` : ''}</span><span className="font-mono text-sm text-[#8A8F98]">耐久 {run.durability}%</span></div>
      {recovered.length === 0 ? <div className="font-mono text-xs text-[#6B7079]">回収資材なし</div> : <ul className="space-y-1.5">
        {recovered.map((item) => <li key={item.id} className="font-mono text-sm">
          <span className="text-cyan-200">{cargoName(item, state.knownMaterials)} ×{item.count}</span>
          {item.prototypeMaterialId && <div className="text-[11px] text-[#8A8F98]">{materialEffectText(item.prototypeMaterialId)} — 工廠で試験材料として使える</div>}
        </li>)}
      </ul>}
      <Collapsible title="深度別の損傷">
        <div className="space-y-1">{run.depthResults.map((result) => <div key={result.depth} className="flex items-center justify-between gap-2 font-mono text-[11px]"><span className="text-[#8A8F98] shrink-0">D{result.depth}{result.route ? ` ${result.route}` : ''}</span><SourceChips evaluation={result} /></div>)}</div>
      </Collapsible>
      <Collapsible title="次の仮説（テスト記録・任意）">
        <textarea className="w-full min-h-20 bg-[#0F1113] border border-[#2D3135] focus:border-amber-500/60 outline-none p-3 text-sm rounded-sm" value={state.nextHypothesis} onChange={(event) => onHypothesis(event.target.value)} placeholder="このUNITで次に改善できる点" />
      </Collapsible>
    </Card>;
  }

  return <div className="max-w-2xl mx-auto space-y-3">
    <div className="flex items-center justify-between gap-3 px-1">
      <div className="min-w-0"><div className="font-bold text-sm text-[#E0E2E4] truncate">{unitDisplayName(unit)}</div><DepthPips current={run.currentDepth} completed={run.depthResults} destroyedAt={run.phase === 'DESTROYED' ? last.depth : undefined} /></div>
      <div className="w-36 shrink-0 space-y-1 font-mono">
        <div className="flex justify-between text-[11px]"><span className="text-[#8A8F98]">耐久</span><span className="text-[#E0E2E4] font-bold">{run.durability}%</span></div>
        <ConditionBar before={run.durability} />
        <div className="flex justify-between text-[11px]"><span className="text-[#8A8F98]">貨物</span><span className={unsecured > capacity ? 'text-amber-300' : 'text-[#E0E2E4]'}>{unsecured} / {capacity}</span></div>
      </div>
    </div>
    {body}
  </div>;
}
