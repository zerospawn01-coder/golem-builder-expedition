import React from 'react';
import { Recycle, Target, Wrench } from 'lucide-react';
import { BODIES } from '../../data/gameData';
import { GolemVisual } from '../../components/GolemVisual';
import { canRepairGravityUnit } from './model';
import type { GravityExperimentState } from './types';
import { btn, ConditionGauge, Eyebrow, Panel, StatRows, UnitSpecChips, unitDisplayName, unitSerial } from './ui';

interface StorageViewProps {
  state: GravityExperimentState;
  onSelectUnit: (unitId: string) => void;
  onRepair: (unitId: string) => void;
  onDisassemble: (unitId: string) => void;
}

export function StorageView({ state, onSelectUnit, onRepair, onDisassemble }: StorageViewProps) {
  const [confirmId, setConfirmId] = React.useState<string | null>(null);
  const emptySlots = Math.max(0, 3 - state.units.length);
  return <div className="space-y-5">
    <Panel className="p-5">
      <Eyebrow>UNIT STORAGE / 保管所</Eyebrow>
      <h1 className="mt-1 text-xl font-bold text-[#E0E2E4]">保有UNIT {state.units.length} / 3</h1>
      <p className="mt-1 text-xs text-[#8A8F98]">修復は1 ACTIONとFRAME素材1個で耐久+25%。解体は0 ACTIONで、FRAME素材1個とREACTOR素材1個を返却する（試験材料は返却されない）。</p>
    </Panel>
    <div className="grid md:grid-cols-3 gap-4">
      {state.units.map((unit) => {
        const selected = unit.id === state.activeUnitId;
        const repairable = canRepairGravityUnit(state, unit);
        return <Panel key={unit.id} className="p-4 space-y-3" tone={selected ? 'amber' : 'default'}>
          <div className="flex items-start justify-between gap-2 font-mono">
            <div className="min-w-0"><div className="text-[10px] text-[#8A8F98]">{unitSerial(unit)}{unit.isStarter ? ' · STARTER' : ''}</div><div className="text-sm font-bold text-[#E0E2E4] truncate">{unitDisplayName(unit)}</div></div>
            {selected && <span className="shrink-0 px-1.5 py-0.5 border border-amber-500/50 text-amber-300 text-[10px] rounded-xs">DEPLOYMENT UNIT</span>}
          </div>
          <div className="flex justify-center bg-[#0F1113] border border-[#2D3135] rounded-xs"><GolemVisual body={unit.body} core={unit.core} rune={unit.rune} size="sm" animationState={unit.durability <= 0 ? 'damaged' : 'idle'} /></div>
          <ConditionGauge before={unit.durability} compact />
          <StatRows stats={unit.stats} compact />
          <UnitSpecChips unit={unit} />
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button className={`${btn.base} ${btn.outline} px-2`} disabled={selected} onClick={() => onSelectUnit(unit.id)} title="出撃機体に指定"><Target className="w-3.5 h-3.5" />SELECT</button>
            <button className={`${btn.base} ${btn.ghost} px-2`} disabled={!repairable} onClick={() => onRepair(unit.id)} title={`1 ACTION · ${BODIES[unit.body].name} ×1 (在庫 ${state.inventory.body[unit.body]})`}><Wrench className="w-3.5 h-3.5" />REPAIR</button>
            {confirmId === unit.id
              ? <button className={`${btn.base} ${btn.danger} px-2`} onClick={() => { onDisassemble(unit.id); setConfirmId(null); }}>CONFIRM</button>
              : <button className={`${btn.base} ${btn.ghost} px-2`} disabled={unit.isStarter} onClick={() => setConfirmId(unit.id)}><Recycle className="w-3.5 h-3.5" />解体</button>}
          </div>
          <div className="font-mono text-[10px] text-[#6B7079]">REPAIR: 1 ACTION · {BODIES[unit.body].name} ×1（在庫 {state.inventory.body[unit.body]}）</div>
        </Panel>;
      })}
      {Array.from({ length: emptySlots }, (_, index) => <div key={index} className="min-h-48 border border-dashed border-[#2D3135] rounded-xs flex items-center justify-center font-mono text-[11px] text-[#4B5058]">EMPTY SLOT</div>)}
    </div>
  </div>;
}
