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

export const STAT_META: Array<{ key: keyof GolemStats; label: string; color: string }> = [
  { key: 'power', label: 'POW', color: '#e8826a' },
  { key: 'armor', label: 'ARM', color: '#8fb6d8' },
  { key: 'mobility', label: 'MOB', color: '#62e3d1' },
  { key: 'work', label: 'WOR', color: '#e3c58d' },
];

export function statusClass(status: EvaluationStatus) {
  return status === 'CRITICAL' ? 'gb-crit' : status === 'WARNING' ? 'gb-warn' : 'gb-ok';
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
  return name.includes(' / ') ? name.split(' / ')[1] : name === 'UNCLASSIFIED MATERIAL' ? '未分類の析出物' : name;
}

/** Transmutation circle: double ring with rune ticks, hexagram, inner seal. Decorative only. */
export function Sigil({ size = 120, className = '', spin = true, opacity = 1 }: { size?: number; className?: string; spin?: boolean; opacity?: number }) {
  const ticks = Array.from({ length: 24 }, (_, index) => index);
  const glyphs = Array.from({ length: 8 }, (_, index) => index);
  return <svg width={size} height={size} viewBox="-50 -50 100 100" className={className} style={{ opacity }} aria-hidden>
    <defs>
      <filter id="gb-glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.1" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
    <g stroke="#62e3d1" fill="none" filter="url(#gb-glow)" strokeWidth="0.6">
      <g className={spin ? 'gb-spin-slow' : ''}>
        <circle r="47" /><circle r="43.5" strokeWidth="0.35" />
        {ticks.map((index) => <line key={index} x1="0" y1="-47" x2="0" y2={index % 3 === 0 ? -41.5 : -44} transform={`rotate(${index * 15})`} strokeWidth="0.4" />)}
        {glyphs.map((index) => <g key={index} transform={`rotate(${index * 45 + 7.5}) translate(0 -38)`} strokeWidth="0.5">
          <path d={['M-2 2 L0 -3 L2 2', 'M-2 -3 L-2 3 M-2 0 L2 -3', 'M0 -3 L0 3 M-2 -1 L2 1', 'M-2 3 L2 -3 M-2 -3 L2 3', 'M-2 -3 L2 -3 L0 3 Z', 'M0 -3 L0 3 M-2 -3 L2 -1', 'M-2 0 L0 -3 L2 0 L0 3 Z', 'M-2 -3 L0 0 L2 -3 M0 0 L0 3'][index]} />
        </g>)}
      </g>
      <g className={spin ? 'gb-spin-rev' : ''}>
        <circle r="32" strokeWidth="0.45" />
        <path d="M0 -32 L27.7 16 L-27.7 16 Z" /><path d="M0 32 L27.7 -16 L-27.7 -16 Z" />
        <circle r="16" strokeWidth="0.4" />
      </g>
      <path d="M0 -8 L6 0 L0 8 L-6 0 Z" strokeWidth="0.7" /><circle r="2" fill="#62e3d1" />
    </g>
  </svg>;
}

export const Card: React.FC<{ children: React.ReactNode; className?: string; tone?: 'default' | 'active' | 'ember'; tut?: string }> = ({ children, className = '', tone = 'default', tut }) => (
  <section data-tut={tut} className={`gb-frame ${tone === 'active' ? 'gb-frame--active' : tone === 'ember' ? 'gb-frame--ember' : ''} ${className}`}>{children}</section>
);

export function Label({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`gb-label ${className}`}>{children}</div>;
}

export function Divider({ children }: { children?: React.ReactNode }) {
  return <div className="gb-divider text-[10px]">{children ?? '◆'}</div>;
}

/** Segmented condition gauge. With `after`, the lost portion glows ember. */
export function ConditionBar({ before, after }: { before: number; after?: number }) {
  const end = after ?? before;
  const status = conditionStatus(end);
  const fill = status === 'CRITICAL' ? 'gb-fill-crit' : status === 'WARNING' ? 'gb-fill-warn' : 'gb-fill-ok';
  return <div className="gb-gauge">
    {after !== undefined && after < before && <span className="gb-fill-loss" style={{ width: `calc(${before}% - 2px)` }} />}
    <span className={fill} style={{ width: `calc(${Math.max(0, end)}% - 2px)` }} />
  </div>;
}

export function Stats({ stats, base }: { stats: GolemStats; base?: GolemStats }) {
  return <div className="flex gap-4 gb-display text-sm">
    {STAT_META.map(({ key, label, color }) => {
      const delta = base ? stats[key] - base[key] : 0;
      return <span key={key} className="whitespace-nowrap"><span className="text-[10px] mr-1" style={{ color }}>{label}</span><strong className="text-[var(--gb-parch)]">{stats[key]}</strong>{delta !== 0 && <span className={`text-[10px] ml-0.5 ${delta > 0 ? 'gb-ok' : 'gb-crit'}`}>{delta > 0 ? '+' : ''}{delta}</span>}</span>;
    })}
  </div>;
}

export function UnitTags({ unit }: { unit: GravityExperimentUnit }) {
  return <div className="flex gap-1.5 text-[10px] gb-display">
    <span className="px-1.5 py-0.5 border border-[var(--gb-brass-lo)] rounded-[2px] gb-muted">{unit.frameMass}</span>
    {unit.gravityControl && <span className="px-1.5 py-0.5 border border-[var(--gb-aether-lo)] rounded-[2px] gb-aether-text">重力制御</span>}
    {unit.prototypeMaterial && <span className="px-1.5 py-0.5 border border-[var(--gb-brass)] rounded-[2px] gb-engraved">{MATERIAL_SHORT[unit.prototypeMaterial]}</span>}
  </div>;
}

/** Contributing damage sources on one line; the largest is emphasised. Zero-amount sources are omitted. */
export function SourceChips({ evaluation }: { evaluation: GravityDepthEvaluation }) {
  const sources = evaluation.damageSources.filter((source) => source.amount > 0).sort((a, b) => b.amount - a.amount);
  if (sources.length === 0) return <div className="text-[11px] gb-dim">損傷源なし</div>;
  return <div className="flex flex-wrap gap-1.5 text-[11px] gb-display">
    {sources.map((source, index) => <span key={source.id} className={`px-1.5 py-0.5 rounded-[2px] border ${index === 0 ? 'border-[var(--gb-ember)] text-[#ffd6c8] bg-[rgba(224,83,58,0.12)]' : 'border-[var(--gb-brass-lo)] gb-muted'}`}>{source.label} +{source.amount}</span>)}
  </div>;
}

/** Total damage, condition before → after, and the contributing sources. */
export function DamageSummary({ evaluation, size = 'lg' }: { evaluation: GravityDepthEvaluation; size?: 'lg' | 'sm' }) {
  return <div className="space-y-2">
    <div className="flex items-baseline justify-between">
      <span className={`gb-display ${size === 'lg' ? 'text-4xl' : 'text-2xl'} font-bold ${statusClass(evaluation.status)}`}>+{evaluation.totalDamage}<span className="text-sm">%</span></span>
      <span className="text-xs gb-muted">耐久 {evaluation.durabilityBefore}% → <strong className={statusClass(evaluation.status)}>{evaluation.durabilityAfter}%</strong></span>
    </div>
    <ConditionBar before={evaluation.durabilityBefore} after={evaluation.durabilityAfter} />
    <SourceChips evaluation={evaluation} />
  </div>;
}

export function DepthPips({ current, completed, destroyedAt }: { current?: GravityDepth; completed: GravityDepthEvaluation[]; destroyedAt?: GravityDepth }) {
  return <div className="flex items-center gap-2" aria-label={`DEPTH ${current ?? 0} / 4`}>
    {([1, 2, 3, 4] as GravityDepth[]).map((depth) => {
      const done = completed.some((item) => item.depth === depth);
      const style = destroyedAt === depth ? 'bg-[var(--gb-ember)] border-[var(--gb-ember)]' : current === depth ? 'bg-[var(--gb-aether)] border-[var(--gb-aether)] shadow-[0_0_8px_rgba(98,227,209,0.7)]' : done ? 'bg-[var(--gb-brass)] border-[var(--gb-brass)]' : 'bg-transparent border-[var(--gb-brass-lo)]';
      return <span key={depth} className={`w-2.5 h-2.5 rotate-45 border ${style}`} />;
    })}
    <span className="ml-1 gb-display text-[11px] gb-muted whitespace-nowrap">D{current ?? 0}/4</span>
  </div>;
}

export function Collapsible({ title, children }: { title: string; children: React.ReactNode }) {
  return <details className="group border-t border-[var(--gb-brass-lo)]/60 pt-2">
    <summary className="cursor-pointer list-none text-[12px] gb-muted hover:text-[var(--gb-parch)] select-none">
      <span className="inline-block w-3 group-open:rotate-90 transition-transform">›</span>{title}
    </summary>
    <div className="pt-2">{children}</div>
  </details>;
}
