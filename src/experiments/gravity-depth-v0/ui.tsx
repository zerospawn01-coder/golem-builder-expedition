import React from 'react';
import { generateGolemName } from '../../data/gameData';
import type { GolemStats } from '../../types';
import { getGravityRewardDisplayName, PROTOTYPE_MATERIALS } from './engine';
import type {
  FrameMass,
  GravityCargoItem,
  GravityDamageSource,
  GravityDepth,
  GravityDepthEvaluation,
  GravityExperimentUnit,
  PrototypeMaterialId,
} from './types';

export type GravityTab = 'foundry' | 'zone' | 'storage';
export type EvaluationStatus = GravityDepthEvaluation['status'];

export const ZONE_CODE = 'ANOMALOUS ZONE G-01';
export const ZONE_NAME = '重力異常区域';

export interface DepthInfo {
  en: string;
  ja: string;
  summary: string;
  conditions: Array<{ label: string; value: string }>;
  rewardMaterial?: PrototypeMaterialId;
}

export const DEPTH_INFO: Record<GravityDepth, DepthInfo> = {
  1: {
    en: 'OUTER FIELD',
    ja: '外縁区域',
    summary: '区域外縁。環境損傷はなく、移動要求だけが課される。',
    conditions: [{ label: 'MOBILITY', value: '4' }],
  },
  2: {
    en: 'MASS DISTORTION',
    ja: '質量歪曲域',
    summary: '質量に比例して重力負荷が増す。ARMORでは軽減できない。',
    conditions: [
      { label: 'FRAME MASS', value: 'LIGHT < MEDIUM < HEAVY' },
      { label: 'MOBILITY', value: '8' },
      { label: 'GRAVITY CONTROL', value: '重力損傷 -50%' },
    ],
    rewardMaterial: 'low_mass_composite',
  },
  3: {
    en: 'FRACTURED WORKSITE',
    ja: '断裂作業区',
    summary: '到達時に経路を選ぶ。崩落ゲートの強行突破か、作業坑の通過か。',
    conditions: [
      { label: 'POWER ROUTE', value: 'POWER 10' },
      { label: 'WORK ROUTE', value: 'WORK 9 · MOBILITY 6' },
    ],
  },
  4: {
    en: 'GRAVITY WELL',
    ja: '重力井戸',
    summary: '最深部。強い重力と構造負荷が同時にかかる。',
    conditions: [
      { label: 'MOBILITY', value: '10' },
      { label: 'ARMOR', value: '8' },
      { label: 'GRAVITY CONTROL', value: '重力損傷 -60%' },
    ],
    rewardMaterial: 'gravity_shift_crystal',
  },
};

const SOURCE_JA: Record<string, string> = {
  mobility_deficit: '機動不足',
  gravity_base: '重力場',
  mass_load: '重量負荷',
  forced_breach: '強行突破',
  power_deficit: '出力不足',
  service_shaft: '作業坑通過',
  work_deficit: '作業力不足',
  gravity_well: '重力井戸',
  structural_deficit: '構造強度不足',
};

export const MATERIAL_SHORT: Record<PrototypeMaterialId, string> = {
  low_mass_composite: 'LMC',
  dense_ferrous_material: 'DFM',
  gravity_shift_crystal: 'GSC',
};

export const STAT_META: Array<{ key: keyof GolemStats; label: string; text: string; bar: string }> = [
  { key: 'power', label: 'POWER', text: 'text-rose-400', bar: 'bg-rose-500' },
  { key: 'armor', label: 'ARMOR', text: 'text-sky-400', bar: 'bg-sky-500' },
  { key: 'mobility', label: 'MOBILITY', text: 'text-emerald-400', bar: 'bg-emerald-500' },
  { key: 'work', label: 'WORK', text: 'text-amber-400', bar: 'bg-amber-500' },
];

export const MASS_LABEL: Record<FrameMass, string> = { LIGHT: 'LIGHT / 軽量', MEDIUM: 'MEDIUM / 中量', HEAVY: 'HEAVY / 重量' };

export function statusText(status: EvaluationStatus) {
  return status === 'CRITICAL' ? 'text-rose-400' : status === 'WARNING' ? 'text-amber-400' : 'text-emerald-400';
}

export function statusBorder(status: EvaluationStatus) {
  return status === 'CRITICAL' ? 'border-rose-500/60' : status === 'WARNING' ? 'border-amber-500/50' : 'border-emerald-500/40';
}

function conditionStatus(durability: number): EvaluationStatus {
  return durability <= 0 ? 'CRITICAL' : durability <= 60 ? 'WARNING' : 'ACCEPTABLE';
}

function conditionBar(status: EvaluationStatus) {
  return status === 'CRITICAL' ? 'bg-rose-500' : status === 'WARNING' ? 'bg-amber-500' : 'bg-emerald-500';
}

export function unitSerial(unit: Pick<GravityExperimentUnit, 'id' | 'isStarter'>) {
  if (unit.isStarter) return 'G01-000';
  const digits = unit.id.replace(/\D/g, '');
  return `G01-${digits.slice(-3).padStart(3, '0')}`;
}

export function unitDisplayName(unit: Pick<GravityExperimentUnit, 'body' | 'core' | 'rune'>) {
  return generateGolemName(unit.body, unit.core, unit.rune);
}

export function materialEffectText(material: PrototypeMaterialId) {
  const info = PROTOTYPE_MATERIALS[material];
  const parts = STAT_META.flatMap(({ key, label }) => {
    const value = info.stats[key];
    return value ? [`${label} ${value > 0 ? '+' : ''}${value}`] : [];
  });
  if (info.gravityControl) parts.push('GRAVITY CONTROL 付与');
  parts.push(`MASS ${info.mass}`);
  return parts.join(' · ');
}

export function cargoName(item: Pick<GravityCargoItem, 'name' | 'prototypeMaterialId'>, known: readonly PrototypeMaterialId[]) {
  return getGravityRewardDisplayName(item, known);
}

export const btn = {
  base: 'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xs border font-mono text-xs font-bold tracking-wider transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
  primary: 'border-amber-400 bg-amber-500 text-black hover:bg-amber-400',
  outline: 'border-amber-500/40 bg-amber-500/5 text-amber-400 hover:bg-amber-500/15',
  ghost: 'border-[#3B4046] text-[#B8BDC4] hover:border-[#596069] hover:text-[#E0E2E4]',
  danger: 'border-rose-500/70 bg-rose-600/90 text-white hover:bg-rose-500',
  cyan: 'border-cyan-500/60 text-cyan-300 hover:bg-cyan-500/10',
};

export const Panel: React.FC<{ children: React.ReactNode; className?: string; tone?: 'default' | 'amber' | 'rose' | 'cyan' }> = ({ children, className = '', tone = 'default' }) => {
  const toneClass = tone === 'amber' ? 'border-amber-500/40' : tone === 'rose' ? 'border-rose-500/50 bg-rose-950/10' : tone === 'cyan' ? 'border-cyan-700/50' : 'border-[#2D3135]';
  return <section className={`border bg-[#15181C] rounded-xs ${toneClass} ${className}`}>{children}</section>;
}

export function Eyebrow({ children, tone = 'amber' }: { children: React.ReactNode; tone?: 'amber' | 'cyan' | 'rose' | 'muted' }) {
  const color = tone === 'cyan' ? 'text-cyan-400' : tone === 'rose' ? 'text-rose-400' : tone === 'muted' ? 'text-[#8A8F98]' : 'text-amber-400';
  return <div className={`font-mono text-[10px] font-bold tracking-[0.2em] uppercase ${color}`}>{children}</div>;
}

export function StatusChip({ status }: { status: EvaluationStatus }) {
  return <span className={`px-1.5 py-0.5 border rounded-xs font-mono text-[10px] font-bold tracking-widest ${statusText(status)} ${statusBorder(status)}`}>{status}</span>;
}

export function ConditionGauge({ before, after, label = 'UNIT CONDITION', compact = false }: { before: number; after?: number; label?: string; compact?: boolean }) {
  const end = after ?? before;
  const status = conditionStatus(end);
  return <div className="space-y-1">
    <div className="flex items-baseline justify-between font-mono">
      <span className="text-[10px] tracking-widest text-[#8A8F98]">{label}</span>
      <span className={`${compact ? 'text-sm' : 'text-lg'} font-bold ${statusText(status)}`}>
        {after !== undefined && after !== before ? <><span className="text-[#8A8F98] text-xs">{before}% → </span>{after}%</> : `${end}%`}
      </span>
    </div>
    <div className="relative h-2 bg-[#0F1113] border border-[#2D3135] rounded-xs overflow-hidden">
      {after !== undefined && after < before && <div className="absolute inset-y-0 left-0 bg-rose-500/30 [background-image:repeating-linear-gradient(135deg,transparent_0_3px,rgba(0,0,0,0.35)_3px_6px)]" style={{ width: `${Math.max(0, before)}%` }} />}
      <div className={`absolute inset-y-0 left-0 ${conditionBar(status)}`} style={{ width: `${Math.max(0, end)}%` }} />
    </div>
  </div>;
}

export function StatRows({ stats, base, compact = false }: { stats: GolemStats; base?: GolemStats; compact?: boolean }) {
  return <div className={compact ? 'grid grid-cols-4 gap-2' : 'space-y-2'}>
    {STAT_META.map(({ key, label, text, bar }) => {
      const delta = base ? stats[key] - base[key] : 0;
      if (compact) {
        return <div key={key} className="font-mono">
          <div className={`text-[9px] tracking-widest ${text}`}>{label.slice(0, 3)}</div>
          <div className="text-sm font-bold text-[#E0E2E4]">{stats[key]}{delta !== 0 && <span className={`ml-1 text-[10px] ${delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{delta > 0 ? '+' : ''}{delta}</span>}</div>
        </div>;
      }
      return <div key={key} className="font-mono">
        <div className="flex justify-between text-[11px]">
          <span className={`font-bold tracking-wider ${text}`}>{label}</span>
          <span className="text-[#E0E2E4] font-bold">{stats[key]}{delta !== 0 && <span className={`ml-1 text-[10px] ${delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>({delta > 0 ? '+' : ''}{delta})</span>}</span>
        </div>
        <div className="mt-1 h-1.5 bg-[#0F1113] rounded-xs overflow-hidden"><div className={`h-full ${bar}`} style={{ width: `${Math.min(100, (stats[key] / 20) * 100)}%` }} /></div>
      </div>;
    })}
  </div>;
}

export function UnitSpecChips({ unit }: { unit: GravityExperimentUnit }) {
  return <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
    <span className="px-1.5 py-0.5 border border-[#3B4046] rounded-xs text-[#B8BDC4]">MASS {unit.frameMass}</span>
    <span className={`px-1.5 py-0.5 border rounded-xs ${unit.gravityControl ? 'border-cyan-500/60 text-cyan-300' : 'border-[#3B4046] text-[#6B7079]'}`}>GRAVITY CONTROL {unit.gravityControl ? 'YES' : 'NO'}</span>
    {unit.prototypeMaterial && <span className="px-1.5 py-0.5 border border-amber-500/40 rounded-xs text-amber-300">{MATERIAL_SHORT[unit.prototypeMaterial]} 試験材料</span>}
  </div>;
}

const SourceRow: React.FC<{ source: GravityDamageSource; share: number }> = ({ source, share }) => {
  const zero = source.amount === 0;
  return <div className={`grid grid-cols-[1fr_auto] gap-x-3 items-center font-mono ${zero ? 'opacity-45' : ''}`}>
    <div className="min-w-0">
      <div className="flex items-baseline gap-2 text-[11px]"><span className="text-[#E0E2E4] font-bold tracking-wider">{source.label}</span><span className="text-[10px] text-[#8A8F98] truncate">{SOURCE_JA[source.id] ?? ''}</span></div>
      <div className="mt-1 h-1 bg-[#0F1113] rounded-xs overflow-hidden"><div className="h-full bg-rose-500/80" style={{ width: `${share}%` }} /></div>
    </div>
    <span className={`text-xs font-bold ${zero ? 'text-[#8A8F98]' : 'text-rose-300'}`}>+{source.amount}</span>
  </div>;
}

export function DamageSources({ evaluation, mode = 'prediction', showGauge = true }: { evaluation: GravityDepthEvaluation; mode?: 'prediction' | 'result'; showGauge?: boolean }) {
  const scale = Math.max(1, ...evaluation.damageSources.map((source) => source.amount));
  const major = [...evaluation.damageSources].filter((source) => source.amount > 0).sort((a, b) => b.amount - a.amount)[0];
  return <div className="space-y-3">
    <div className="flex items-center justify-between font-mono">
      <span className="text-[10px] tracking-widest text-[#8A8F98]">{mode === 'prediction' ? 'PREDICTED STRUCTURAL DAMAGE' : 'STRUCTURAL DAMAGE'}</span>
      <span className="flex items-center gap-2"><strong className={`text-base ${statusText(evaluation.status)}`}>{evaluation.totalDamage}%</strong><StatusChip status={evaluation.status} /></span>
    </div>
    <div className="space-y-2">
      {evaluation.damageSources.map((source) => <SourceRow key={source.id} source={source} share={(source.amount / scale) * 100} />)}
    </div>
    {major && <div className="font-mono text-[10px] text-[#8A8F98]">MAJOR CONTRIBUTOR: <span className="text-[#B8BDC4]">{major.label} +{major.amount}</span></div>}
    {showGauge && <ConditionGauge before={evaluation.durabilityBefore} after={evaluation.durabilityAfter} label={mode === 'prediction' ? 'CONDITION AFTER' : 'CONDITION'} compact />}
  </div>;
}

export function DepthTrack({ currentDepth, completed, route, destroyedAt, orientation = 'vertical' }: {
  currentDepth?: GravityDepth;
  completed: GravityDepthEvaluation[];
  route?: 'POWER' | 'WORK';
  destroyedAt?: GravityDepth;
  orientation?: 'vertical' | 'horizontal';
}) {
  const depths: GravityDepth[] = [1, 2, 3, 4];
  if (orientation === 'horizontal') {
    return <div className="flex items-center gap-1 font-mono">
      {depths.map((depth, index) => {
        const result = completed.find((item) => item.depth === depth);
        const destroyed = destroyedAt === depth;
        const current = currentDepth === depth && !destroyed;
        return <React.Fragment key={depth}>
          {index > 0 && <div className={`h-px w-4 sm:w-8 ${result ? 'bg-amber-500/70' : 'bg-[#3B4046]'}`} />}
          <div className={`w-7 h-7 rotate-45 flex items-center justify-center border text-[10px] font-bold ${destroyed ? 'border-rose-500 bg-rose-600/30 text-rose-200' : current ? 'border-amber-400 bg-amber-500 text-black' : result ? 'border-amber-500/60 bg-amber-500/10 text-amber-300' : 'border-[#3B4046] text-[#6B7079]'}`}>
            <span className="-rotate-45">D{depth}</span>
          </div>
        </React.Fragment>;
      })}
    </div>;
  }
  return <ol className="relative space-y-3">
    <div className="absolute left-[13px] top-3 bottom-3 w-px bg-[#2D3135]" aria-hidden />
    {depths.map((depth) => {
      const result = completed.find((item) => item.depth === depth);
      const destroyed = destroyedAt === depth;
      const current = currentDepth === depth && !destroyed;
      const info = DEPTH_INFO[depth];
      return <li key={depth} className="relative flex gap-3">
        <div className={`relative z-10 mt-0.5 w-7 h-7 shrink-0 rotate-45 flex items-center justify-center border text-[10px] font-bold font-mono ${destroyed ? 'border-rose-500 bg-rose-600/40 text-rose-100' : current ? 'border-amber-400 bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.5)]' : result ? 'border-amber-500/60 bg-[#1A1C1E] text-amber-300' : 'border-[#3B4046] bg-[#15181C] text-[#6B7079]'}`}>
          <span className="-rotate-45">{depth}</span>
        </div>
        <div className="min-w-0 font-mono">
          <div className={`text-[11px] font-bold tracking-wider ${current ? 'text-amber-300' : result ? 'text-[#E0E2E4]' : 'text-[#8A8F98]'}`}>{info.en}</div>
          <div className="text-[10px] text-[#8A8F98]">{info.ja}{depth === 3 && route ? ` · ${route} ROUTE` : ''}</div>
          {result && <div className={`text-[10px] mt-0.5 ${destroyed ? 'text-rose-400' : 'text-[#B8BDC4]'}`}>{destroyed ? 'DESTROYED' : 'DAMAGE'} +{result.totalDamage}% → {result.durabilityAfter}%</div>}
        </div>
      </li>;
    })}
  </ol>;
}
