import React from 'react';
import { generateGolemName } from '../../data/gameData';
import type { GolemStats } from '../../types';
import { getGravityRewardDisplayName, PROTOTYPE_MATERIALS } from './engine';
import type { GravityCargoItem, GravityDepth, GravityDepthEvaluation, GravityExperimentUnit, PrototypeMaterialId } from './types';

export type GravityTab = 'foundry' | 'zone' | 'storage';
export type EvaluationStatus = GravityDepthEvaluation['status'];

export const ZONE_LABEL = 'G-01 重力異常区域';

export const DEPTH_INFO: Record<GravityDepth, { ja: string; key: string }> = {
  1: { ja: '外縁区域', key: 'MOBILITY 4' },
  2: { ja: '質量歪曲域', key: '軽いFRAME · MOBILITY 8' },
  3: { ja: '断裂作業区', key: 'POWER 10 または WORK 9' },
  4: { ja: '重力井戸', key: 'MOBILITY 10 · ARMOR 8' },
};

export const MATERIAL_SHORT: Record<PrototypeMaterialId, string> = {
  low_mass_composite: '低質量複合材',
  dense_ferrous_material: '高密度鉄材',
  gravity_shift_crystal: '重力偏移結晶',
};

export const STAT_META: Array<{ key: keyof GolemStats; label: string; text: string }> = [
  { key: 'power', label: 'POW', text: 'text-rose-400' },
  { key: 'armor', label: 'ARM', text: 'text-sky-400' },
  { key: 'mobility', label: 'MOB', text: 'text-emerald-400' },
  { key: 'work', label: 'WOR', text: 'text-amber-400' },
];

export function statusText(status: EvaluationStatus) {
  return status === 'CRITICAL' ? 'text-rose-400' : status === 'WARNING' ? 'text-amber-400' : 'text-emerald-400';
}

function conditionStatus(durability: number): EvaluationStatus {
  return durability <= 0 ? 'CRITICAL' : durability <= 60 ? 'WARNING' : 'ACCEPTABLE';
}

export function unitDisplayName(unit: Pick<GravityExperimentUnit, 'body' | 'core' | 'rune'>) {
  return generateGolemName(unit.body, unit.core, unit.rune);
}

export function materialEffectText(material: PrototypeMaterialId) {
  const info = PROTOTYPE_MATERIALS[material];
  const parts = (['power', 'armor', 'mobility', 'work'] as const).flatMap((key) => {
    const value = info.stats[key];
    return value ? [`${key.toUpperCase()} ${value > 0 ? '+' : ''}${value}`] : [];
  });
  if (info.gravityControl) parts.push('重力制御');
  parts.push(info.mass);
  return parts.join(' · ');
}

export function cargoName(item: Pick<GravityCargoItem, 'name' | 'prototypeMaterialId'>, known: readonly PrototypeMaterialId[]) {
  const name = getGravityRewardDisplayName(item, known);
  return name.includes(' / ') ? name.split(' / ')[1] : name === 'UNCLASSIFIED MATERIAL' ? '未分類の物質' : name;
}

export const Card: React.FC<{ children: React.ReactNode; className?: string; tone?: 'default' | 'amber' | 'rose' }> = ({ children, className = '', tone = 'default' }) => {
  const toneClass = tone === 'amber' ? 'border-amber-500/40' : tone === 'rose' ? 'border-rose-500/50 bg-rose-950/20' : 'border-[#2D3135]';
  return <section className={`border bg-[#15181C] rounded-sm ${toneClass} ${className}`}>{children}</section>;
};

export function Label({ children }: { children: React.ReactNode }) {
  return <div className="font-mono text-[11px] tracking-widest text-[#8A8F98]">{children}</div>;
}

/** Condition bar. With `after`, the lost portion is drawn hatched. */
export function ConditionBar({ before, after }: { before: number; after?: number }) {
  const end = after ?? before;
  const status = conditionStatus(end);
  const fill = status === 'CRITICAL' ? 'bg-rose-500' : status === 'WARNING' ? 'bg-amber-500' : 'bg-emerald-500';
  return <div className="relative h-2.5 bg-[#0F1113] border border-[#2D3135] rounded-xs overflow-hidden">
    {after !== undefined && after < before && <div className="absolute inset-y-0 left-0 bg-rose-500/25 [background-image:repeating-linear-gradient(135deg,transparent_0_3px,rgba(0,0,0,0.4)_3px_6px)]" style={{ width: `${before}%` }} />}
    <div className={`absolute inset-y-0 left-0 ${fill}`} style={{ width: `${Math.max(0, end)}%` }} />
  </div>;
}

export function Stats({ stats, base }: { stats: GolemStats; base?: GolemStats }) {
  return <div className="flex gap-4 font-mono text-sm">
    {STAT_META.map(({ key, label, text }) => {
      const delta = base ? stats[key] - base[key] : 0;
      return <span key={key}><span className={`text-[10px] mr-1 ${text}`}>{label}</span><strong className="text-[#E0E2E4]">{stats[key]}</strong>{delta !== 0 && <span className={`text-[10px] ml-0.5 ${delta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{delta > 0 ? '+' : ''}{delta}</span>}</span>;
    })}
  </div>;
}

export function UnitTags({ unit }: { unit: GravityExperimentUnit }) {
  return <div className="flex gap-1.5 font-mono text-[10px] text-[#8A8F98]">
    <span className="px-1.5 py-0.5 border border-[#2D3135] rounded-xs">{unit.frameMass}</span>
    {unit.gravityControl && <span className="px-1.5 py-0.5 border border-cyan-600/60 text-cyan-300 rounded-xs">重力制御</span>}
    {unit.prototypeMaterial && <span className="px-1.5 py-0.5 border border-amber-600/50 text-amber-300 rounded-xs">{MATERIAL_SHORT[unit.prototypeMaterial]}</span>}
  </div>;
}

/** Contributing damage sources as one line; the largest is emphasised. Zero-amount sources are omitted. */
export function SourceChips({ evaluation }: { evaluation: GravityDepthEvaluation }) {
  const sources = evaluation.damageSources.filter((source) => source.amount > 0).sort((a, b) => b.amount - a.amount);
  if (sources.length === 0) return <div className="font-mono text-[11px] text-[#6B7079]">損傷源なし</div>;
  return <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
    {sources.map((source, index) => <span key={source.id} className={`px-1.5 py-0.5 rounded-xs border ${index === 0 ? 'border-rose-500/60 text-rose-200 bg-rose-500/10' : 'border-[#2D3135] text-[#B8BDC4]'}`}>{source.label} +{source.amount}</span>)}
  </div>;
}

/** Total damage, condition before → after, and the contributing sources. */
export function DamageSummary({ evaluation, size = 'lg' }: { evaluation: GravityDepthEvaluation; size?: 'lg' | 'sm' }) {
  return <div className="space-y-2">
    <div className="flex items-baseline justify-between font-mono">
      <span className={`${size === 'lg' ? 'text-3xl' : 'text-xl'} font-bold ${statusText(evaluation.status)}`}>+{evaluation.totalDamage}<span className="text-sm">%</span></span>
      <span className="text-xs text-[#8A8F98]">耐久 {evaluation.durabilityBefore}% → <strong className={statusText(evaluation.status)}>{evaluation.durabilityAfter}%</strong></span>
    </div>
    <ConditionBar before={evaluation.durabilityBefore} after={evaluation.durabilityAfter} />
    <SourceChips evaluation={evaluation} />
  </div>;
}

export function DepthPips({ current, completed, destroyedAt }: { current?: GravityDepth; completed: GravityDepthEvaluation[]; destroyedAt?: GravityDepth }) {
  return <div className="flex items-center gap-1.5" aria-label={`DEPTH ${current ?? 0} / 4`}>
    {([1, 2, 3, 4] as GravityDepth[]).map((depth) => {
      const done = completed.some((item) => item.depth === depth);
      const color = destroyedAt === depth ? 'bg-rose-500' : current === depth ? 'bg-amber-400' : done ? 'bg-amber-700' : 'bg-[#2D3135]';
      return <span key={depth} className={`h-1.5 w-6 rounded-full ${color}`} />;
    })}
    <span className="ml-1 font-mono text-[11px] text-[#8A8F98]">D{current ?? 0}/4</span>
  </div>;
}

export function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  return <details className="group border-t border-[#2D3135] pt-2">
    <summary className="cursor-pointer list-none font-mono text-[11px] text-[#8A8F98] hover:text-[#E0E2E4] select-none">
      <span className="inline-block w-3 group-open:rotate-90 transition-transform">›</span>{title}
    </summary>
    <div className="pt-2">{children}</div>
  </details>;
}
