import React from 'react';
import { BookmarkPlus, Download, Hammer, Lock, Pin, Sparkles, Trash2, X } from 'lucide-react';
import { BODIES, calculateGolemStats, CORES, RUNES } from '../../data/gameData';
import { GolemVisual } from '../../components/GolemVisual';
import type { BodyType, CoreType, GolemStats, RuneType } from '../../types';
import { ALL_BUILD_PARTS, BASE_FRAME_MASS, createGravityUnit, evaluateGravityDepth, isPrototypeMaterialAvailable, PROTOTYPE_MATERIALS, snapshotUnit } from './engine';
import { getGravityFabricationBlocker, isDuplicateGravityBlueprint, type GravityBuildSelection, type GravityFabricationBlocker } from './model';
import type { GravityBlueprint, GravityDepth, GravityExperimentState, GravityExperimentUnit, PrototypeMaterialId } from './types';
import { btn, Eyebrow, MASS_LABEL, MATERIAL_SHORT, materialEffectText, Panel, STAT_META, StatRows, statusText, UnitSpecChips, unitDisplayName, unitSerial } from './ui';

interface FoundryViewProps {
  state: GravityExperimentState;
  build: GravityBuildSelection;
  setBuild: (build: GravityBuildSelection) => void;
  activeUnit: GravityExperimentUnit;
  onFabricate: () => void;
  onPin: () => void;
  onUnpin: (candidateId: string) => void;
  onSaveBlueprint: () => void;
  onDeleteBlueprint: (blueprintId: string) => void;
}

const BLOCKER_TEXT: Record<GravityFabricationBlocker, string> = {
  NO_ACTION: 'ACTIONが残っていない',
  NO_SLOT: 'UNIT保有枠が満杯（3/3）— 保管所で解体すると空く',
  NO_FRAME: 'FRAME素材が不足',
  NO_REACTOR: 'REACTOR素材が不足',
  NO_SIGIL: 'CONTROL SIGIL素材が不足',
  MATERIAL_UNAVAILABLE: '試験材料が未回収または在庫切れ',
};

function modifierText(modifier: Partial<GolemStats>) {
  return STAT_META.flatMap(({ key, label }) => modifier[key] ? [`${label} +${modifier[key]}`] : []).join(' / ');
}

function PartColumn({ step, title, ja, children }: { step: number; title: string; ja: string; children: React.ReactNode }) {
  return <Panel className="p-3 space-y-2">
    <div className="flex items-center gap-2 px-1 pb-1 border-b border-[#2D3135]">
      <span className="w-5 h-5 flex items-center justify-center border border-amber-500/50 text-amber-400 font-mono text-[10px] font-bold rounded-xs">{step}</span>
      <div className="font-mono"><div className="text-xs font-bold text-[#E0E2E4] tracking-wider">{title}</div><div className="text-[10px] text-[#8A8F98]">{ja}</div></div>
    </div>
    <div className="space-y-1.5">{children}</div>
  </Panel>;
}

const PartOption: React.FC<{
  selected: boolean;
  disabled?: boolean;
  count?: number;
  title: string;
  sub?: string;
  detail: React.ReactNode;
  onClick: () => void;
  accent?: 'amber' | 'cyan';
}> = ({ selected, disabled, count, title, sub, detail, onClick, accent = 'amber' }) => {
  const selectedClass = accent === 'cyan' ? 'border-cyan-400 bg-cyan-500/10' : 'border-amber-400 bg-amber-500/10';
  return <button disabled={disabled} onClick={onClick} className={`w-full text-left px-3 py-2 border rounded-xs font-mono transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${selected ? selectedClass : 'border-[#2D3135] hover:border-[#596069]'}`}>
    <div className="flex items-center justify-between gap-2">
      <span className={`text-xs font-bold truncate ${selected ? 'text-[#F5F5F5]' : 'text-[#D0D3D8]'}`}>{title}{sub && <span className="ml-1.5 text-[10px] font-normal text-[#8A8F98]">{sub}</span>}</span>
      {count !== undefined && <span className={`shrink-0 px-1 text-[10px] border rounded-xs ${count > 0 ? 'border-amber-500/40 text-amber-300' : 'border-rose-500/40 text-rose-400'}`}>×{count}</span>}
    </div>
    <div className="mt-0.5 text-[10px] text-[#8A8F98]">{detail}</div>
  </button>;
}

function ExposurePreview({ unit }: { unit: GravityExperimentUnit }) {
  const rows: Array<{ label: string; depth: GravityDepth; route?: 'POWER' | 'WORK' }> = [
    { label: 'D1 OUTER FIELD', depth: 1 },
    { label: 'D2 MASS DISTORTION', depth: 2 },
    { label: 'D3 POWER ROUTE', depth: 3, route: 'POWER' },
    { label: 'D3 WORK ROUTE', depth: 3, route: 'WORK' },
    { label: 'D4 GRAVITY WELL', depth: 4 },
  ];
  return <div className="space-y-1.5 font-mono">
    {rows.map((row) => {
      const evaluation = evaluateGravityDepth(row.depth, snapshotUnit({ ...unit, durability: 100 }), row.route);
      return <div key={row.label} className="grid grid-cols-[1fr_auto] gap-2 items-center text-[11px]">
        <div>
          <div className="flex justify-between"><span className="text-[#B8BDC4]">{row.label}</span><span className={`font-bold ${statusText(evaluation.status)}`}>+{evaluation.totalDamage}</span></div>
          <div className="text-[9px] text-[#6B7079] truncate">{evaluation.damageSources.filter((source) => source.amount > 0).map((source) => `${source.label} ${source.amount}`).join(' · ') || 'NO DAMAGE SOURCE'}</div>
        </div>
      </div>;
    })}
    <div className="text-[9px] text-[#6B7079] pt-1">単独深度・耐久100%からの損傷。実際の派遣では深度間で累積する。</div>
  </div>;
}

function blueprintLabel(blueprint: Pick<GravityBlueprint, 'body' | 'core' | 'rune' | 'prototypeMaterial'>) {
  return `${BODIES[blueprint.body].name} / ${CORES[blueprint.core].name} / ${RUNES[blueprint.rune].name}${blueprint.prototypeMaterial ? ` / ${MATERIAL_SHORT[blueprint.prototypeMaterial]}` : ''}`;
}

export function FoundryView({ state, build, setBuild, activeUnit, onFabricate, onPin, onUnpin, onSaveBlueprint, onDeleteBlueprint }: FoundryViewProps) {
  const preview = createGravityUnit('preview', build.body, build.core, build.rune, build.material);
  const baseStats = calculateGolemStats(build.body, build.core, build.rune);
  const blocker = getGravityFabricationBlocker(state, build);
  const duplicateBlueprint = isDuplicateGravityBlueprint(state, build);
  const materialBlocked = !!build.material && !isPrototypeMaterialAvailable(build.material, state.knownMaterials, state.inventory.prototype);

  return <div className="space-y-5">
    <Panel className="p-5">
      <Eyebrow><span className="inline-flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5" />EXPERIMENTAL FOUNDRY — G-01 FABRICATION</span></Eyebrow>
      <h1 className="mt-1 text-xl font-bold text-[#E0E2E4]">重力異常区域に合わせてUNITを設計・製造する</h1>
      <p className="mt-1 text-xs text-[#8A8F98]">機体骨格・駆動炉心・制御刻印に、回収した試験材料を1つまで組み込める。試験材料はFRAMEの質量と能力を置き換える。</p>
    </Panel>

    <div className="grid xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-8 grid sm:grid-cols-2 gap-3">
        <PartColumn step={1} title="FRAME" ja="機体骨格">
          {ALL_BUILD_PARTS.bodies.map((id: BodyType) => <PartOption key={id} selected={build.body === id} count={state.inventory.body[id]} title={BODIES[id].name} sub={BODIES[id].nameEn} onClick={() => setBuild({ ...build, body: id })}
            detail={<span>P{BODIES[id].stats.power} A{BODIES[id].stats.armor} M{BODIES[id].stats.mobility} W{BODIES[id].stats.work} · <span className="text-[#B8BDC4]">{BASE_FRAME_MASS[id]}</span></span>} />)}
        </PartColumn>
        <PartColumn step={2} title="REACTOR" ja="駆動炉心">
          {ALL_BUILD_PARTS.cores.map((id: CoreType) => <PartOption key={id} selected={build.core === id} count={state.inventory.core[id]} title={CORES[id].name} sub={CORES[id].nameEn} onClick={() => setBuild({ ...build, core: id })} detail={modifierText(CORES[id].statModifier)} />)}
        </PartColumn>
        <PartColumn step={3} title="CONTROL SIGIL" ja="制御刻印">
          {ALL_BUILD_PARTS.runes.map((id: RuneType) => <PartOption key={id} selected={build.rune === id} count={state.inventory.rune[id]} title={RUNES[id].name} onClick={() => setBuild({ ...build, rune: id })} detail={modifierText(RUNES[id].statModifier)} />)}
        </PartColumn>
        <PartColumn step={4} title="PROTOTYPE MATERIAL" ja="試験材料（FRAME置換・任意）">
          <PartOption accent="cyan" selected={!build.material} title="NONE" sub="未使用" onClick={() => setBuild({ ...build, material: undefined })} detail={`FRAME本来の質量 ${MASS_LABEL[BASE_FRAME_MASS[build.body]]}`} />
          {(Object.keys(PROTOTYPE_MATERIALS) as PrototypeMaterialId[]).map((id) => {
            const known = state.knownMaterials.includes(id);
            const available = isPrototypeMaterialAvailable(id, state.knownMaterials, state.inventory.prototype);
            return <PartOption key={id} accent="cyan" selected={build.material === id} disabled={!available} count={state.inventory.prototype[id]} onClick={() => setBuild({ ...build, material: id })}
              title={known ? PROTOTYPE_MATERIALS[id].name.split(' / ')[1] : 'UNCLASSIFIED'} sub={known ? MATERIAL_SHORT[id] : undefined}
              detail={known ? materialEffectText(id) : <span className="inline-flex items-center gap-1"><Lock className="w-3 h-3" />RECOVERY REQUIRED — 回収後に効果を開示</span>} />;
          })}
        </PartColumn>
      </div>

      <Panel className="xl:col-span-4 p-5 space-y-4 xl:sticky xl:top-32" tone="amber">
        <div className="text-center">
          <Eyebrow>[ DESIGN FORM / 設計中のUNIT ]</Eyebrow>
          <div className="mt-1 font-bold text-lg text-[#E0E2E4]">{unitDisplayName(preview)}</div>
        </div>
        <div className="flex justify-center bg-[#0F1113] border border-[#2D3135] rounded-xs"><GolemVisual body={build.body} core={build.core} rune={build.rune} size="md" /></div>
        <StatRows stats={preview.stats} base={baseStats} />
        <UnitSpecChips unit={preview} />
        <div className="border-t border-[#2D3135] pt-3 space-y-2">
          <Eyebrow tone="muted">ZONE EXPOSURE / 深度別の損傷源</Eyebrow>
          <ExposurePreview unit={preview} />
        </div>
        <div className="border-t border-[#2D3135] pt-3 space-y-2">
          <button className={`${btn.base} ${btn.primary} w-full py-3 text-sm`} disabled={!!blocker} onClick={onFabricate}><Hammer className="w-4 h-4" />FABRICATE — 1 ACTION</button>
          {blocker && <div className="font-mono text-[11px] text-amber-300 text-center">{BLOCKER_TEXT[blocker]}</div>}
          <div className="grid grid-cols-2 gap-2">
            <button className={`${btn.base} ${btn.ghost}`} disabled={materialBlocked} onClick={onPin}><Pin className="w-3.5 h-3.5" />PIN</button>
            <button className={`${btn.base} ${btn.cyan}`} disabled={state.blueprints.length >= 10 || duplicateBlueprint} onClick={onSaveBlueprint}><BookmarkPlus className="w-3.5 h-3.5" />SAVE BLUEPRINT</button>
          </div>
          <div className="font-mono text-[10px] text-[#6B7079] text-center">PIN = 製造前比較（最大2案） · BLUEPRINT = 部品IDだけを保存（コスト0）</div>
        </div>
      </Panel>
    </div>

    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <Panel className="p-5 space-y-3" tone="cyan">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Eyebrow tone="cyan">U0 BLUEPRINT LIBRARY / 設計記録</Eyebrow>
            <div className="mt-1 font-mono text-[10px] text-[#8A8F98]">PART IDS ONLY · BLUEPRINT ≠ UNIT · {state.blueprints.length}/10</div>
          </div>
        </div>
        {state.blueprints.length === 0 ? <div className="font-mono text-xs text-[#6B7079] py-4 text-center border border-dashed border-[#2D3135] rounded-xs">NO SAVED BLUEPRINTS</div> : <div className="space-y-2">
          {state.blueprints.map((blueprint) => <div key={blueprint.id} className="flex items-center justify-between gap-2 border border-[#2D3135] px-3 py-2 rounded-xs font-mono">
            <div className="min-w-0"><div className="text-xs font-bold text-[#E0E2E4]">{blueprint.name}</div><div className="text-[10px] text-[#8A8F98] truncate">{blueprintLabel(blueprint)}</div></div>
            <div className="flex gap-1.5 shrink-0">
              <button className={`${btn.base} ${btn.cyan} px-2 py-1`} onClick={() => setBuild({ body: blueprint.body, core: blueprint.core, rune: blueprint.rune, material: blueprint.prototypeMaterial })} title="製造欄へ復元"><Download className="w-3.5 h-3.5" />LOAD</button>
              <button className={`${btn.base} ${btn.ghost} px-2 py-1`} onClick={() => onDeleteBlueprint(blueprint.id)} title="削除"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          </div>)}
        </div>}
        <div className="font-mono text-[10px] text-[#6B7079]">LOADは製造欄を復元するだけ。製造には通常の素材・1 ACTION・空き枠が必要。</div>
      </Panel>

      <Panel className="p-5 space-y-3">
        <div>
          <Eyebrow tone="muted">TEMPORARY UNIT COMPARISON / 製造前比較</Eyebrow>
          <div className="mt-1 font-mono text-[10px] text-[#8A8F98]">CURRENT UNIT + UP TO 2 CANDIDATES · NO SCORE / NO WINNER</div>
        </div>
        <div className="grid sm:grid-cols-3 gap-2">
          {[activeUnit, ...state.comparisonCandidates].map((unit) => {
            const current = unit.id === activeUnit.id;
            return <div key={unit.id} className={`border rounded-xs p-2.5 space-y-2 font-mono ${current ? 'border-amber-500/40' : 'border-[#2D3135]'}`}>
              <div className="flex items-start justify-between gap-1">
                <div className="min-w-0"><div className="text-[9px] text-[#8A8F98]">{current ? `CURRENT · ${unitSerial(unit)}` : 'CANDIDATE'}</div><div className="text-[11px] font-bold text-[#E0E2E4] truncate">{unitDisplayName(unit)}</div></div>
                {!current && <button className="text-[#6B7079] hover:text-[#E0E2E4]" onClick={() => onUnpin(unit.id)} aria-label="unpin"><X className="w-3.5 h-3.5" /></button>}
              </div>
              <StatRows stats={unit.stats} compact />
              <div className="text-[9px] text-[#B8BDC4]">{unit.frameMass} · GC {unit.gravityControl ? 'YES' : 'NO'}{unit.prototypeMaterial ? ` · ${MATERIAL_SHORT[unit.prototypeMaterial]}` : ''}</div>
              <div className="space-y-1 border-t border-[#2D3135] pt-1.5">
                {([1, 2, 4] as GravityDepth[]).map((depth) => {
                  const evaluation = evaluateGravityDepth(depth, snapshotUnit({ ...unit, durability: 100 }));
                  return <div key={depth} className="text-[9px] text-[#8A8F98] leading-snug">D{depth}: {evaluation.damageSources.map((source) => `${source.label.split(' ')[0]} ${source.amount}`).join(' · ')}</div>;
                })}
              </div>
            </div>;
          })}
        </div>
      </Panel>
    </div>
  </div>;
}
