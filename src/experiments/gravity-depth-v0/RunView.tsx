import React from 'react';
import { AlertTriangle, ArrowDownToLine, CornerUpLeft, Package, Pickaxe, Wrench } from 'lucide-react';
import { GolemVisual } from '../../components/GolemVisual';
import { evaluateGravityDepth, PROTOTYPE_MATERIALS, snapshotUnit } from './engine';
import type { GravityDepth, GravityDepthEvaluation, GravityExperimentState, GravityExperimentUnit, GravityRoute } from './types';
import {
  btn,
  cargoName,
  ConditionGauge,
  DamageSources,
  DEPTH_INFO,
  DepthTrack,
  Eyebrow,
  materialEffectText,
  Panel,
  StatRows,
  UnitSpecChips,
  unitDisplayName,
  unitSerial,
  ZONE_CODE,
} from './ui';

interface RunViewProps {
  state: GravityExperimentState;
  unit: GravityExperimentUnit;
  decisionReason: string;
  setDecisionReason: (value: string) => void;
  onContinue: () => void;
  onRoute: (route: GravityRoute) => void;
  onReturn: () => void;
  onToggleCargo: (cargoId: string) => void;
  onConfirmRecovery: () => void;
  onHypothesis: (value: string) => void;
  onClose: () => void;
}

const ROUTE_COPY: Record<GravityRoute, { title: string; ja: string; cause: string; icon: React.ReactNode }> = {
  POWER: {
    title: 'COLLAPSED GATE',
    ja: '崩落ゲート',
    cause: '崩落したゲートを出力で押し破る。POWERが10に届かない分だけ突破が長引き、損傷が増える。',
    icon: <Pickaxe className="w-4 h-4" />,
  },
  WORK: {
    title: 'SERVICE SHAFT',
    ja: '作業坑',
    cause: '作業坑を整えながら通過する。WORK 9・MOBILITY 6に届かない分だけ作業が長引き、損傷が増える。',
    icon: <Wrench className="w-4 h-4" />,
  },
};

function cargoWeight(items: { weight: number; count: number }[]) {
  return items.reduce((sum, item) => sum + item.weight * item.count, 0);
}

function DepthHeading({ depth, label, tone = 'amber' }: { depth: GravityDepth; label: string; tone?: 'amber' | 'muted' | 'rose' }) {
  return <div>
    <Eyebrow tone={tone}>{label}</Eyebrow>
    <h2 className="mt-1 font-mono font-bold text-lg text-[#E0E2E4] tracking-wide">DEPTH {depth} — {DEPTH_INFO[depth].en}<span className="ml-2 text-sm text-[#8A8F98] font-normal">{DEPTH_INFO[depth].ja}</span></h2>
  </div>;
}

function ReasonField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <label className="block font-mono">
    <span className="text-[10px] tracking-widest text-[#6B7079]">{label} · TEST RECORD (任意)</span>
    <input className="mt-1 w-full bg-[#0F1113] border border-[#2D3135] focus:border-amber-500/60 outline-none px-3 py-2 text-xs text-[#E0E2E4] rounded-xs" value={value} onChange={(event) => onChange(event.target.value)} placeholder="判断の理由をひとことで" />
  </label>;
}

function CriticalNotice() {
  return <div className="flex gap-2 items-start border border-rose-500/50 bg-rose-950/30 px-3 py-2 rounded-xs font-mono text-[11px] text-rose-200">
    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
    <span>CRITICAL — 予測損傷が残耐久を上回る。大破した場合、この派遣の未確定貨物はすべて失われる。</span>
  </div>;
}

function NextDepthPrediction({ evaluation, known }: { evaluation: GravityDepthEvaluation; known: GravityExperimentState['knownMaterials'] }) {
  return <div className="space-y-3">
    <DepthHeading depth={evaluation.depth} label="NEXT DEPTH / 次深度予測" tone="muted" />
    <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">{DEPTH_INFO[evaluation.depth].conditions.map((condition) => <span key={condition.label} className="px-1.5 py-0.5 border border-[#3B4046] rounded-xs text-[#B8BDC4]">{condition.label} <span className="text-[#E0E2E4] font-bold">{condition.value}</span></span>)}</div>
    <DamageSources evaluation={evaluation} />
    <div className="font-mono text-[11px] text-[#8A8F98]">DETECTED MATERIAL: <span className="text-cyan-300">{cargoName(evaluation.rewardPreview[0], known)}</span></div>
  </div>;
}

const RouteCard: React.FC<{
  route: GravityRoute;
  unit: GravityExperimentUnit;
  evaluation: GravityDepthEvaluation;
  known: GravityExperimentState['knownMaterials'];
  onSelect: () => void;
}> = ({ route, unit, evaluation, known, onSelect }) => {
  const copy = ROUTE_COPY[route];
  const requirements = route === 'POWER'
    ? [{ label: 'POWER', current: unit.stats.power, required: 10 }]
    : [{ label: 'WORK', current: unit.stats.work, required: 9 }, { label: 'MOBILITY', current: unit.stats.mobility, required: 6 }];
  return <div className={`flex flex-col border rounded-xs bg-[#111316] p-4 space-y-4 ${evaluation.destroyed ? 'border-rose-500/50' : 'border-[#3B4046]'}`}>
    <div className="flex items-start justify-between gap-2">
      <div>
        <div className="flex items-center gap-2 font-mono font-bold text-amber-300 tracking-wider">{copy.icon}{route} ROUTE</div>
        <div className="font-mono text-xs text-[#B8BDC4] mt-0.5">{copy.title} / {copy.ja}</div>
      </div>
    </div>
    <div className="space-y-2">
      {requirements.map((item) => {
        const met = item.current >= item.required;
        return <div key={item.label} className="font-mono">
          <div className="flex justify-between text-[11px]"><span className="text-[#8A8F98]">{item.label}</span><span className={met ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>{item.current} / {item.required}{met ? ' ✓' : ` (−${item.required - item.current})`}</span></div>
          <div className="mt-1 h-1.5 bg-[#0F1113] rounded-xs overflow-hidden"><div className={`h-full ${met ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.min(100, (item.current / item.required) * 100)}%` }} /></div>
        </div>;
      })}
    </div>
    <p className="text-[11px] leading-relaxed text-[#B8BDC4]">{copy.cause}</p>
    <DamageSources evaluation={evaluation} />
    <div className="font-mono text-[11px] text-[#8A8F98]">REWARD TENDENCY: <span className="text-cyan-300">{cargoName(evaluation.rewardPreview[0], known)}</span></div>
    {evaluation.destroyed && <CriticalNotice />}
    <button className={`${btn.base} ${evaluation.destroyed ? btn.danger : btn.outline} mt-auto w-full py-3`} onClick={onSelect}>SELECT {route} ROUTE</button>
  </div>;
}

function DepthLog({ results }: { results: GravityDepthEvaluation[] }) {
  return <div className="divide-y divide-[#2D3135] border border-[#2D3135] rounded-xs">
    {results.map((result) => <div key={`${result.depth}-${result.route ?? ''}`} className="px-3 py-2 font-mono">
      <div className="flex justify-between text-[11px]"><span className="text-[#E0E2E4] font-bold">D{result.depth} {DEPTH_INFO[result.depth].en}{result.route ? ` · ${result.route}` : ''}</span><span className={result.destroyed ? 'text-rose-400' : 'text-rose-300'}>+{result.totalDamage}% → {result.durabilityAfter}%</span></div>
      <div className="text-[10px] text-[#8A8F98] mt-0.5">{result.damageSources.map((source) => `${source.label} +${source.amount}`).join(' · ')}</div>
    </div>)}
  </div>;
}

export function RunView(props: RunViewProps) {
  const { state, unit, decisionReason, setDecisionReason } = props;
  const run = state.run!;
  const currentResult = run.depthResults[run.depthResults.length - 1];
  const capacity = unit.stats.work * 2;
  const unsecuredWeight = cargoWeight(run.unsecuredCargo);
  const selectedWeight = cargoWeight(run.unsecuredCargo.filter((item) => state.selectedCargoIds.includes(item.id)));
  const destroyedAt = run.phase === 'DESTROYED' ? currentResult.depth : undefined;
  const totalDamage = run.depthResults.reduce((sum, result) => sum + result.totalDamage, 0);

  const renderMain = () => {
    if (run.phase === 'IN_PROGRESS') {
      const nextDepth = (run.currentDepth + 1) as GravityDepth;
      const next = evaluateGravityDepth(nextDepth, snapshotUnit(unit, run.durability));
      return <Panel className="p-5 space-y-5" tone="amber">
        <DepthHeading depth={currentResult.depth} label={`DEPTH ${currentResult.depth} COMPLETE / 深度結果`} />
        <DamageSources evaluation={currentResult} mode="result" />
        <div className="border-t border-dashed border-[#3B4046] pt-5"><NextDepthPrediction evaluation={next} known={state.knownMaterials} /></div>
        {next.destroyed && <CriticalNotice />}
        <ReasonField label="DECISION REASON" value={decisionReason} onChange={setDecisionReason} />
        <div className="grid grid-cols-2 gap-3">
          <button className={`${btn.base} ${btn.ghost} py-4 text-sm`} onClick={props.onReturn}><CornerUpLeft className="w-4 h-4" />RETURN<span className="text-[10px] font-normal text-[#8A8F98] whitespace-nowrap">帰還</span></button>
          <button className={`${btn.base} ${next.destroyed ? btn.danger : btn.primary} py-4 text-sm`} onClick={props.onContinue}><ArrowDownToLine className="w-4 h-4" />CONTINUE<span className={`text-[10px] font-normal whitespace-nowrap ${next.destroyed ? 'text-rose-100' : 'text-black/60'}`}>D{nextDepth}へ</span></button>
        </div>
      </Panel>;
    }

    if (run.phase === 'ROUTE_CHOICE') {
      return <Panel className="p-5 space-y-5" tone="amber">
        <DepthHeading depth={currentResult.depth} label="DEPTH 2 COMPLETE / 深度結果" />
        <DamageSources evaluation={currentResult} mode="result" />
        <div className="border-t border-dashed border-[#3B4046] pt-5 space-y-4">
          <DepthHeading depth={3} label="ROUTE CHOICE / 経路選択" tone="muted" />
          <p className="text-[11px] text-[#8A8F98] font-mono">経路は自動選択されない。現在の耐久と貨物を見て、どちらを通るか決める。</p>
          <ReasonField label="ROUTE REASON" value={decisionReason} onChange={setDecisionReason} />
          <div className="grid md:grid-cols-2 gap-3">
            {(['POWER', 'WORK'] as GravityRoute[]).map((route) => <RouteCard key={route} route={route} unit={unit} known={state.knownMaterials} evaluation={evaluateGravityDepth(3, snapshotUnit(unit, run.durability), route)} onSelect={() => props.onRoute(route)} />)}
          </div>
        </div>
        <button className={`${btn.base} ${btn.ghost} w-full py-3`} onClick={props.onReturn}><CornerUpLeft className="w-4 h-4" />RETURN FROM DEPTH 2 / ここで帰還</button>
      </Panel>;
    }

    if (run.phase === 'RETURNING') {
      return <Panel className="p-5 space-y-5" tone="cyan">
        <div>
          <Eyebrow tone="cyan">RETURN / 帰還 — CARGO CONFIRMATION</Eyebrow>
          <h2 className="mt-1 font-mono font-bold text-lg text-[#E0E2E4]">REACHED DEPTH {run.currentDepth}{run.chosenRoute ? ` · ${run.chosenRoute} ROUTE` : ''}</h2>
        </div>
        <div className="space-y-2"><Eyebrow tone="muted">DAMAGE BY DEPTH / 深度別損傷</Eyebrow><DepthLog results={run.depthResults} /></div>
        <div className="space-y-2">
          <div className="flex items-baseline justify-between"><Eyebrow tone="muted">UNSECURED CARGO / 未確定貨物</Eyebrow><span className="font-mono text-[11px] text-[#B8BDC4]">LOAD {selectedWeight} / {capacity} <span className="text-[#6B7079]">(WORK {unit.stats.work} × 2)</span></span></div>
          <div className="h-1.5 bg-[#0F1113] rounded-xs overflow-hidden"><div className="h-full bg-cyan-500" style={{ width: `${capacity ? Math.min(100, (selectedWeight / capacity) * 100) : 0}%` }} /></div>
          <div className="grid sm:grid-cols-2 gap-2">
            {run.unsecuredCargo.map((item) => {
              const selected = state.selectedCargoIds.includes(item.id);
              const exceeds = !selected && selectedWeight + item.weight * item.count > capacity;
              return <button key={item.id} disabled={exceeds} onClick={() => props.onToggleCargo(item.id)} className={`text-left px-3 py-2 border rounded-xs font-mono transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${selected ? 'border-cyan-400 bg-cyan-500/10' : 'border-[#3B4046] hover:border-[#596069]'}`}>
                <div className="flex justify-between gap-2 text-xs"><span className={selected ? 'text-cyan-200 font-bold' : 'text-[#E0E2E4]'}>{cargoName(item, state.knownMaterials)}</span><span className="text-[#8A8F98]">×{item.count}</span></div>
                <div className="text-[10px] text-[#8A8F98] mt-0.5">WEIGHT {item.weight * item.count}{exceeds ? ' · 積載上限超過' : selected ? ' · LOADED' : ''}</div>
              </button>;
            })}
          </div>
          <p className="text-[10px] text-[#6B7079] font-mono">選ばなかった貨物は区域に残される。</p>
        </div>
        <button className={`${btn.base} ${btn.primary} w-full py-3 text-sm`} onClick={props.onConfirmRecovery}><Package className="w-4 h-4" />CONFIRM RECOVERY / 回収確定</button>
      </Panel>;
    }

    if (run.phase === 'DESTROYED') {
      return <Panel className="p-5 space-y-5" tone="rose">
        <div>
          <Eyebrow tone="rose">UNIT DESTROYED / 大破撤退</Eyebrow>
          <h2 className="mt-1 font-mono font-bold text-lg text-rose-200">DEPTH {currentResult.depth} — {DEPTH_INFO[currentResult.depth].en}</h2>
          <p className="mt-1 text-xs text-rose-200/80 font-mono">UNSECURED CARGO LOST — この派遣の未確定貨物はすべて失われた。</p>
        </div>
        <DamageSources evaluation={currentResult} mode="result" />
        <div className="space-y-2"><Eyebrow tone="muted">DAMAGE BY DEPTH / 深度別損傷</Eyebrow><DepthLog results={run.depthResults} /></div>
        <button className={`${btn.base} ${btn.ghost} w-full py-3`} onClick={props.onClose}>RETURN TO FOUNDRY / 工廠へ戻る</button>
      </Panel>;
    }

    const recovered = run.recoveredCargo ?? [];
    return <Panel className="p-5 space-y-5" tone="amber">
      <div>
        <Eyebrow>DEPLOYMENT REPORT / 派遣報告</Eyebrow>
        <h2 className="mt-1 font-mono font-bold text-lg text-[#E0E2E4]">{ZONE_CODE} · REACHED DEPTH {run.currentDepth}{run.chosenRoute ? ` · ${run.chosenRoute} ROUTE` : ''}</h2>
      </div>
      <div className="grid sm:grid-cols-3 gap-3 font-mono">
        <div className="border border-[#2D3135] p-3 rounded-xs"><div className="text-[10px] text-[#8A8F98] tracking-widest">FINAL CONDITION</div><div className="text-lg font-bold text-[#E0E2E4]">{run.durability}%</div></div>
        <div className="border border-[#2D3135] p-3 rounded-xs"><div className="text-[10px] text-[#8A8F98] tracking-widest">TOTAL DAMAGE</div><div className="text-lg font-bold text-rose-300">{totalDamage}%</div></div>
        <div className="border border-[#2D3135] p-3 rounded-xs"><div className="text-[10px] text-[#8A8F98] tracking-widest">RECOVERED</div><div className="text-lg font-bold text-cyan-300">{recovered.reduce((sum, item) => sum + item.count, 0)} ITEMS</div></div>
      </div>
      <div className="space-y-2"><Eyebrow tone="muted">DAMAGE BY DEPTH / 深度別損傷</Eyebrow><DepthLog results={run.depthResults} /></div>
      <div className="space-y-2">
        <Eyebrow tone="muted">RECOVERED MATERIALS / 回収資材</Eyebrow>
        {recovered.length === 0 ? <div className="font-mono text-xs text-[#6B7079]">NONE — 回収資材なし</div> : <div className="space-y-2">{recovered.map((item) => <div key={item.id} className="border border-cyan-700/40 bg-cyan-950/10 px-3 py-2 rounded-xs font-mono">
          <div className="flex justify-between text-xs"><span className="text-cyan-200 font-bold">{item.name}</span><span className="text-[#8A8F98]">×{item.count}</span></div>
          {item.prototypeMaterialId && <div className="text-[10px] text-[#B8BDC4] mt-0.5">CLASSIFIED · {materialEffectText(item.prototypeMaterialId)} · FRAME置換材として製造に使用可能</div>}
          {!item.prototypeMaterialId && item.baseBodyId && <div className="text-[10px] text-[#B8BDC4] mt-0.5">FRAME素材として在庫へ追加</div>}
        </div>)}</div>}
      </div>
      <label className="block font-mono">
        <span className="text-[10px] tracking-widest text-amber-400">MY NEXT HYPOTHESIS</span>
        <textarea className="mt-1 w-full min-h-20 bg-[#0F1113] border border-[#2D3135] focus:border-amber-500/60 outline-none p-3 text-xs text-[#E0E2E4] rounded-xs" value={state.nextHypothesis} onChange={(event) => props.onHypothesis(event.target.value)} placeholder="このUNITで次に改善できる点" />
      </label>
      <button className={`${btn.base} ${btn.primary} w-full py-3 text-sm`} onClick={props.onClose}>RETURN TO FOUNDRY / 工廠へ戻る</button>
    </Panel>;
  };

  const phaseLabel = run.phase === 'DESTROYED' ? 'SIGNAL LOST' : run.phase === 'COMPLETE' ? 'RECOVERED' : run.phase === 'RETURNING' ? 'RETURNING' : 'LIVE';
  return <div className="space-y-4">
    <Panel className="px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`w-2 h-2 rounded-full ${run.phase === 'DESTROYED' ? 'bg-rose-500' : run.phase === 'COMPLETE' ? 'bg-cyan-400' : 'bg-emerald-400 animate-pulse'}`} />
          <div className="font-mono min-w-0">
            <div className="text-[10px] tracking-[0.2em] text-[#8A8F98]">DEPLOYMENT TELEMETRY · {ZONE_CODE} · {phaseLabel}</div>
            <div className="text-sm font-bold text-[#E0E2E4] truncate">{unitSerial(unit)} {unitDisplayName(unit)}</div>
          </div>
        </div>
        <DepthTrack orientation="horizontal" currentDepth={run.currentDepth} completed={run.depthResults} route={run.chosenRoute} destroyedAt={destroyedAt} />
        <div className="flex gap-6 font-mono">
          <div className="w-36"><ConditionGauge before={run.durability} compact /></div>
          <div><div className="text-[10px] tracking-widest text-[#8A8F98]">UNSECURED CARGO</div><div className={`text-sm font-bold ${unsecuredWeight > capacity ? 'text-amber-300' : 'text-[#E0E2E4]'}`}>{unsecuredWeight} / {capacity}</div></div>
        </div>
      </div>
    </Panel>

    <div className="grid lg:grid-cols-12 gap-4 items-start">
      <Panel className="hidden lg:block lg:col-span-3 p-4 space-y-4">
        <Eyebrow tone="muted">ROUTE / DEPTH</Eyebrow>
        <DepthTrack currentDepth={run.currentDepth} completed={run.depthResults} route={run.chosenRoute} destroyedAt={destroyedAt} />
      </Panel>
      <div className="lg:col-span-6">{renderMain()}</div>
      <Panel className="lg:col-span-3 p-4 space-y-4">
        <Eyebrow tone="muted">UNIT STATUS</Eyebrow>
        <div className="flex justify-center bg-[#0F1113] border border-[#2D3135] rounded-xs py-2">
          <GolemVisual body={unit.body} core={unit.core} rune={unit.rune} size="sm" animationState={run.phase === 'DESTROYED' ? 'damaged' : run.phase === 'COMPLETE' ? 'victory' : 'idle'} />
        </div>
        <StatRows stats={unit.stats} compact />
        <UnitSpecChips unit={unit} />
        <div className="border-t border-[#2D3135] pt-3 space-y-2">
          <Eyebrow tone="muted">CARGO MANIFEST</Eyebrow>
          {run.unsecuredCargo.length === 0 ? <div className="font-mono text-[11px] text-[#6B7079]">EMPTY</div> : run.unsecuredCargo.map((item) => <div key={item.id} className="flex justify-between font-mono text-[11px]"><span className="text-[#B8BDC4] truncate">{cargoName(item, state.knownMaterials)}</span><span className="text-[#8A8F98] shrink-0">×{item.count} · W{item.weight * item.count}</span></div>)}
          {unsecuredWeight > capacity && run.phase !== 'COMPLETE' && <div className="font-mono text-[10px] text-amber-300">帰還時に持ち帰れるのは {capacity} 重量まで</div>}
        </div>
        {run.phase === 'COMPLETE' && state.knownMaterials.length > 0 && <div className="border-t border-[#2D3135] pt-3 space-y-1">
          <Eyebrow tone="cyan">CLASSIFIED MATERIALS</Eyebrow>
          {state.knownMaterials.map((material) => <div key={material} className="font-mono text-[10px] text-[#B8BDC4]">{PROTOTYPE_MATERIALS[material].name}</div>)}
        </div>}
      </Panel>
    </div>
  </div>;
}
