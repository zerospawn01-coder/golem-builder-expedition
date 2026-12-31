import type { BodyType, CoreType, RuneType } from '../../types';
import { createGravityUnit, evaluateGravityDepth, isPrototypeMaterialAvailable, snapshotUnit } from './engine';
import type { GravityBlueprint, GravityDepth, GravityExperimentState, GravityExperimentUnit, GravityRoute, PrototypeMaterialId } from './types';

export function disassembleGravityUnit(state: GravityExperimentState, unit: GravityExperimentUnit): GravityExperimentState {
  if (unit.isStarter || !state.units.some((candidate) => candidate.id === unit.id)) return state;
  const inventory = structuredClone(state.inventory);
  inventory.body[unit.body] += 1;
  inventory.core[unit.core] += 1;
  const units = state.units.filter((candidate) => candidate.id !== unit.id);
  return { ...state, inventory, units, activeUnitId: units[0]?.id ?? '' };
}

export function startGravityRun(state: GravityExperimentState, now = Date.now()): GravityExperimentState {
  const unit = state.units.find((candidate) => candidate.id === state.activeUnitId);
  if (!unit || state.actionsLeft <= 0 || state.run || unit.durability <= 0) return state;
  const evaluation = evaluateGravityDepth(1, snapshotUnit(unit));
  return {
    ...state,
    actionsLeft: state.actionsLeft - 1,
    run: {
      runId: `gravity-${now}`,
      golemId: unit.id,
      currentDepth: 1,
      durability: evaluation.durabilityAfter,
      unsecuredCargo: evaluation.destroyed ? [] : evaluation.rewardPreview.map((item) => ({ ...item, id: `1-${item.id}` })),
      depthResults: [evaluation],
      phase: evaluation.destroyed ? 'DESTROYED' : 'IN_PROGRESS',
    },
  };
}

export function advanceGravityRun(state: GravityExperimentState, depth: GravityDepth, route?: GravityRoute): GravityExperimentState {
  const unit = state.units.find((candidate) => candidate.id === state.run?.golemId);
  if (!unit || !state.run) return state;
  const evaluation = evaluateGravityDepth(depth, snapshotUnit(unit, state.run.durability), route);
  return {
    ...state,
    selectedCargoIds: evaluation.destroyed ? [] : state.selectedCargoIds,
    run: {
      ...state.run,
      currentDepth: depth,
      durability: evaluation.durabilityAfter,
      unsecuredCargo: evaluation.destroyed ? [] : [
        ...state.run.unsecuredCargo,
        ...evaluation.rewardPreview.map((item) => ({ ...item, id: `${depth}-${item.id}` })),
      ],
      depthResults: [...state.run.depthResults, evaluation],
      chosenRoute: route ?? state.run.chosenRoute,
      phase: evaluation.destroyed ? 'DESTROYED' : depth === 2 ? 'ROUTE_CHOICE' : depth === 4 ? 'RETURNING' : 'IN_PROGRESS',
    },
  };
}

export function recoverGravityCargo(state: GravityExperimentState): GravityExperimentState {
  if (!state.run || state.run.phase !== 'RETURNING') return state;
  const unit = state.units.find((candidate) => candidate.id === state.run?.golemId);
  if (!unit) return state;
  const selected = state.run.unsecuredCargo.filter((item) => state.selectedCargoIds.includes(item.id));
  const selectedWeight = selected.reduce((sum, item) => sum + item.weight * item.count, 0);
  if (selectedWeight > unit.stats.work * 2) return state;
  const inventory = structuredClone(state.inventory);
  const known = new Set(state.knownMaterials);
  selected.forEach((item) => {
    if (item.prototypeMaterialId) {
      inventory.prototype[item.prototypeMaterialId] += item.count;
      known.add(item.prototypeMaterialId as PrototypeMaterialId);
    }
    if (item.baseBodyId) inventory.body[item.baseBodyId] += item.count;
  });
  return {
    ...state,
    inventory,
    knownMaterials: [...known],
    units: state.units.map((candidate) => candidate.id === unit.id ? { ...candidate, durability: state.run!.durability } : candidate),
    run: { ...state.run, phase: 'COMPLETE', recoveredCargo: selected },
    selectedCargoIds: [],
  };
}

export interface GravityBuildSelection {
  body: BodyType;
  core: CoreType;
  rune: RuneType;
  material?: PrototypeMaterialId;
}

export type GravityFabricationBlocker = 'NO_ACTION' | 'NO_SLOT' | 'NO_FRAME' | 'NO_REACTOR' | 'NO_SIGIL' | 'MATERIAL_UNAVAILABLE';

export function getGravityFabricationBlocker(state: GravityExperimentState, build: GravityBuildSelection): GravityFabricationBlocker | null {
  if (state.actionsLeft <= 0) return 'NO_ACTION';
  if (state.units.length >= 3) return 'NO_SLOT';
  if (state.inventory.body[build.body] <= 0) return 'NO_FRAME';
  if (state.inventory.core[build.core] <= 0) return 'NO_REACTOR';
  if (state.inventory.rune[build.rune] <= 0) return 'NO_SIGIL';
  if (build.material && !isPrototypeMaterialAvailable(build.material, state.knownMaterials, state.inventory.prototype)) return 'MATERIAL_UNAVAILABLE';
  return null;
}

export function fabricateGravityUnit(state: GravityExperimentState, build: GravityBuildSelection, now = Date.now()): GravityExperimentState {
  if (state.run || getGravityFabricationBlocker(state, build)) return state;
  const inventory = structuredClone(state.inventory);
  inventory.body[build.body] -= 1;
  inventory.core[build.core] -= 1;
  inventory.rune[build.rune] -= 1;
  if (build.material) inventory.prototype[build.material] -= 1;
  const unit = createGravityUnit(`g-${now}`, build.body, build.core, build.rune, build.material);
  return { ...state, inventory, units: [unit, ...state.units], activeUnitId: unit.id, actionsLeft: state.actionsLeft - 1 };
}

export function canRepairGravityUnit(state: GravityExperimentState, unit: GravityExperimentUnit): boolean {
  return !state.run && state.actionsLeft > 0 && state.inventory.body[unit.body] > 0 && unit.durability < 100;
}

export function repairGravityUnit(state: GravityExperimentState, unitId: string): GravityExperimentState {
  const unit = state.units.find((candidate) => candidate.id === unitId);
  if (!unit || !canRepairGravityUnit(state, unit)) return state;
  const inventory = structuredClone(state.inventory);
  inventory.body[unit.body] -= 1;
  return {
    ...state,
    inventory,
    actionsLeft: state.actionsLeft - 1,
    units: state.units.map((candidate) => candidate.id === unit.id ? { ...candidate, durability: Math.min(100, candidate.durability + 25) } : candidate),
  };
}

export function isDuplicateGravityBlueprint(state: GravityExperimentState, build: GravityBuildSelection): boolean {
  return state.blueprints.some((blueprint) => blueprint.body === build.body && blueprint.core === build.core && blueprint.rune === build.rune && blueprint.prototypeMaterial === build.material);
}

export function saveGravityBlueprint(state: GravityExperimentState, build: GravityBuildSelection, now = Date.now()): GravityExperimentState {
  if (state.blueprints.length >= 10 || isDuplicateGravityBlueprint(state, build)) return state;
  const blueprint: GravityBlueprint = {
    id: `blueprint-${now}`,
    name: `BLUEPRINT ${String(state.blueprints.length + 1).padStart(2, '0')}`,
    body: build.body,
    core: build.core,
    rune: build.rune,
    prototypeMaterial: build.material,
    savedAt: now,
  };
  return { ...state, blueprints: [...state.blueprints, blueprint] };
}

export function deleteGravityBlueprint(state: GravityExperimentState, blueprintId: string): GravityExperimentState {
  return { ...state, blueprints: state.blueprints.filter((blueprint) => blueprint.id !== blueprintId) };
}

export function pinGravityCandidate(state: GravityExperimentState, build: GravityBuildSelection, now = Date.now()): GravityExperimentState {
  if (build.material && !isPrototypeMaterialAvailable(build.material, state.knownMaterials, state.inventory.prototype)) return state;
  const candidate = createGravityUnit(`candidate-${now}`, build.body, build.core, build.rune, build.material);
  return { ...state, comparisonCandidates: [...state.comparisonCandidates.slice(-1), candidate] };
}

export function unpinGravityCandidate(state: GravityExperimentState, candidateId: string): GravityExperimentState {
  return { ...state, comparisonCandidates: state.comparisonCandidates.filter((candidate) => candidate.id !== candidateId) };
}

export function advanceGravityDay(state: GravityExperimentState): GravityExperimentState {
  if (state.actionsLeft > 0 || state.run) return state;
  return { ...state, day: state.day + 1, actionsLeft: 3 };
}

export function recordGravityDecision(state: GravityExperimentState, choice: 'RETURN' | 'CONTINUE' | GravityRoute, reason: string, now = Date.now()): GravityExperimentState {
  if (!state.run) return state;
  return { ...state, playtestRecords: [...state.playtestRecords, { depth: state.run.currentDepth, choice, reason, recordedAt: now }] };
}

export function beginGravityReturn(state: GravityExperimentState): GravityExperimentState {
  if (!state.run || (state.run.phase !== 'IN_PROGRESS' && state.run.phase !== 'ROUTE_CHOICE')) return state;
  return { ...state, run: { ...state.run, phase: 'RETURNING' } };
}

export function toggleGravityCargo(state: GravityExperimentState, cargoId: string): GravityExperimentState {
  const run = state.run;
  const unit = state.units.find((candidate) => candidate.id === run?.golemId);
  if (!run || run.phase !== 'RETURNING' || !unit) return state;
  if (state.selectedCargoIds.includes(cargoId)) return { ...state, selectedCargoIds: state.selectedCargoIds.filter((id) => id !== cargoId) };
  const item = run.unsecuredCargo.find((candidate) => candidate.id === cargoId);
  if (!item) return state;
  const selectedWeight = run.unsecuredCargo.filter((candidate) => state.selectedCargoIds.includes(candidate.id)).reduce((sum, candidate) => sum + candidate.weight * candidate.count, 0);
  if (selectedWeight + item.weight * item.count > unit.stats.work * 2) return state;
  return { ...state, selectedCargoIds: [...state.selectedCargoIds, cargoId] };
}

export function closeGravityRun(state: GravityExperimentState): GravityExperimentState {
  if (!state.run) return state;
  if (state.run.phase === 'DESTROYED') {
    const destroyedId = state.run.golemId;
    return { ...state, units: state.units.map((unit) => unit.id === destroyedId ? { ...unit, durability: 0 } : unit), run: null, selectedCargoIds: [] };
  }
  if (state.run.phase === 'COMPLETE') return { ...state, run: null, selectedCargoIds: [] };
  return state;
}

/** Default cargo selection on return: prototype materials first, then the rest, greedily within WORK × 2. The player can still toggle every item. */
export function autoSelectGravityCargo(state: GravityExperimentState): GravityExperimentState {
  const run = state.run;
  const unit = state.units.find((candidate) => candidate.id === run?.golemId);
  if (!run || run.phase !== 'RETURNING' || !unit) return state;
  const capacity = unit.stats.work * 2;
  const ordered = [...run.unsecuredCargo].sort((a, b) => Number(!!b.prototypeMaterialId) - Number(!!a.prototypeMaterialId));
  let load = 0;
  const selectedCargoIds: string[] = [];
  for (const item of ordered) {
    const weight = item.weight * item.count;
    if (load + weight <= capacity) {
      selectedCargoIds.push(item.id);
      load += weight;
    }
  }
  return { ...state, selectedCargoIds };
}
