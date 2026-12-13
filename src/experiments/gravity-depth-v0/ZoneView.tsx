import React from 'react';
import { Compass, Hammer, Orbit } from 'lucide-react';
import { GolemVisual } from '../../components/GolemVisual';
import { evaluateGravityDepth, PROTOTYPE_MATERIALS, snapshotUnit } from './engine';
import type { GravityDepth, GravityExperimentState, GravityExperimentUnit } from './types';
import { btn, ConditionGauge, DamageSources, DEPTH_INFO, Eyebrow, Panel, StatRows, UnitSpecChips, unitDisplayName, unitSerial, ZONE_CODE, ZONE_NAME } from './ui';

interface ZoneViewProps {
  state: GravityExperimentState;
  activeUnit: GravityExperimentUnit;
  onSelectUnit: (unitId: string) => void;
  onDeploy: () => void;
  onOpenFoundry: () => void;
}

export function ZoneView({ state, activeUnit, onSelectUnit, onDeploy, onOpenFoundry }: ZoneViewProps) {
  const depthOne = evaluateGravityDepth(1, snapshotUnit(activeUnit));
  const deployBlocker = state.actionsLeft <= 0 ? 'ACTIONが残っていない — 次の日へ進む' : activeUnit.durability <= 0 ? 'このUNITは大破している — 保管所で修復が必要' : null;

  return <div className="space-y-5">
    <Panel className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <Eyebrow><span className="inline-flex items-center gap-1.5"><Compass className="w-3.5 h-3.5" />{ZONE_CODE} — DEPLOYMENT</span></Eyebrow>
        <h1 className="mt-1 text-xl font-bold text-[#E0E2E4]">{ZONE_NAME}へUNITを派遣し、深度ごとに帰還を判断する</h1>
        <p className="mt-1 text-xs text-[#8A8F98]">派遣開始時に1 ACTION。CONTINUEは追加ACTIONなし。損傷は深度間で累積し、大破すると未確定貨物を失う。</p>
      </div>
      <button className={`${btn.base} ${btn.outline} shrink-0`} onClick={onOpenFoundry}><Hammer className="w-3.5 h-3.5" />工廠で新UNITを設計</button>
    </Panel>

    <div className="grid lg:grid-cols-12 gap-5 items-start">
      <Panel className="lg:col-span-5 p-5 space-y-4 order-2 lg:order-1">
        <div className="flex items-center justify-between">
          <Eyebrow tone="muted">DEPTH PROFILE / 深度構成</Eyebrow>
          <span className="font-mono text-[10px] text-[#6B7079]">4 DEPTHS</span>
        </div>
        <ol className="relative space-y-3">
          <div className="absolute left-[13px] top-4 bottom-4 w-px bg-gradient-to-b from-amber-500/50 via-cyan-700/40 to-rose-600/50" aria-hidden />
          {([1, 2, 3, 4] as GravityDepth[]).map((depth) => {
            const info = DEPTH_INFO[depth];
            const rewards = depth === 3 ? (['dense_ferrous_material', 'low_mass_composite'] as const) : info.rewardMaterial ? [info.rewardMaterial] : [];
            return <li key={depth} className="relative flex gap-3">
              <div className="relative z-10 mt-1 w-7 h-7 shrink-0 rotate-45 flex items-center justify-center border border-[#3B4046] bg-[#15181C] font-mono text-[10px] font-bold text-amber-300"><span className="-rotate-45">{depth}</span></div>
              <div className="flex-1 border border-[#2D3135] bg-[#111316] rounded-xs p-3 font-mono">
                <div className="flex items-baseline justify-between gap-2"><span className="text-xs font-bold text-[#E0E2E4] tracking-wider">{info.en}</span><span className="text-[10px] text-[#8A8F98]">{info.ja}</span></div>
                <p className="mt-1 text-[11px] text-[#8A8F98] font-sans">{info.summary}</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">{info.conditions.map((condition) => <span key={condition.label} className="px-1.5 py-0.5 border border-[#3B4046] rounded-xs text-[#B8BDC4]">{condition.label} <span className="text-[#E0E2E4] font-bold">{condition.value}</span></span>)}</div>
                <div className="mt-2 text-[10px] text-[#6B7079]">RECOVERY: {depth === 1 ? <span className="text-[#B8BDC4]">STONE SCRAP ×2</span> : rewards.map((material) => <span key={material} className="text-cyan-300 mr-2">{state.knownMaterials.includes(material) ? PROTOTYPE_MATERIALS[material].name : 'UNCLASSIFIED MATERIAL'}</span>)}</div>
              </div>
            </li>;
          })}
        </ol>
      </Panel>

      <Panel className="lg:col-span-7 p-5 space-y-5 order-1 lg:order-2" tone="amber">
        <div className="space-y-2">
          <Eyebrow tone="muted">1. DEPLOYMENT UNIT / 出撃機体</Eyebrow>
          <div className="grid sm:grid-cols-3 gap-2">
            {state.units.map((unit) => {
              const selected = unit.id === activeUnit.id;
              return <button key={unit.id} onClick={() => onSelectUnit(unit.id)} className={`text-left p-3 border rounded-xs font-mono transition-colors ${selected ? 'border-amber-400 bg-amber-500/10' : 'border-[#3B4046] hover:border-[#596069]'}`}>
                <div className="text-[10px] text-[#8A8F98]">{unitSerial(unit)}</div>
                <div className={`text-xs font-bold truncate ${selected ? 'text-amber-200' : 'text-[#E0E2E4]'}`}>{unitDisplayName(unit)}</div>
                <div className={`text-[10px] mt-1 ${unit.durability <= 0 ? 'text-rose-400' : unit.durability <= 60 ? 'text-amber-300' : 'text-emerald-400'}`}>{unit.durability <= 0 ? 'DESTROYED' : `CONDITION ${unit.durability}%`}</div>
              </button>;
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-[auto_1fr] gap-4 items-center">
          <div className="flex justify-center bg-[#0F1113] border border-[#2D3135] rounded-xs px-2"><GolemVisual body={activeUnit.body} core={activeUnit.core} rune={activeUnit.rune} size="sm" /></div>
          <div className="space-y-3">
            <Eyebrow tone="muted">2. SPECIFICATION / 能力・質量</Eyebrow>
            <ConditionGauge before={activeUnit.durability} compact />
            <StatRows stats={activeUnit.stats} compact />
            <UnitSpecChips unit={activeUnit} />
          </div>
        </div>

        <div className="border-t border-[#2D3135] pt-4 space-y-3">
          <Eyebrow tone="muted">3. DEPTH 1 PREDICTION / 外縁区域の予測</Eyebrow>
          <DamageSources evaluation={depthOne} />
        </div>

        <div className="border-t border-[#2D3135] pt-4 space-y-2">
          <button className={`${btn.base} ${btn.primary} w-full py-4 text-sm`} disabled={!!deployBlocker} onClick={onDeploy}><Orbit className="w-4 h-4" />DEPLOY — 1 ACTION / 派遣開始</button>
          {deployBlocker && <div className="font-mono text-[11px] text-amber-300 text-center">{deployBlocker}</div>}
        </div>
      </Panel>
    </div>
  </div>;
}
