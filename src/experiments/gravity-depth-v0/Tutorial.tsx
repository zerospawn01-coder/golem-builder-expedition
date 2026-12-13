import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { evaluateGravityDepth, snapshotUnit } from './engine';
import { getGravityFabricationBlocker, type GravityBuildSelection } from './model';
import { GRAVITY_SAVE_PREFIX, safeGravityStorage } from './state';
import type { GravityDepth, GravityExperimentState } from './types';
import type { GravityTab } from './ui';

/**
 * Hands-on tutorial: the player learns by doing the first expedition.
 * Each step spotlights the element to use and waits for the real action;
 * taps elsewhere are held back so the player cannot get lost.
 * Progress is stored under an experiment-only key; the canonical save is never touched.
 */
export const GRAVITY_TUTORIAL_KEY = `${GRAVITY_SAVE_PREFIX}_tutorial`;

export interface TutorialState {
  active: boolean;
  /** Parts tapped so far in the foundry (frame, reactor, sigil). */
  picks: number;
  /** Unit count when the tutorial began, to notice the first fabrication. */
  startUnits: number;
  /** An expedition was started during the tutorial. */
  sawRun: boolean;
}

export function useTutorial(unitCount: number) {
  const [tutorial, setTutorial] = useState<TutorialState>(() => {
    let done = false;
    try { done = JSON.parse(safeGravityStorage.getItem(GRAVITY_TUTORIAL_KEY) ?? 'null')?.done === true; } catch { /* treat as new player */ }
    return { active: !done, picks: 0, startUnits: unitCount, sawRun: false };
  });
  const start = () => setTutorial({ active: true, picks: 0, startUnits: unitCount, sawRun: false });
  const finish = () => {
    safeGravityStorage.setItem(GRAVITY_TUTORIAL_KEY, JSON.stringify({ done: true }));
    setTutorial((previous) => ({ ...previous, active: false }));
  };
  return { tutorial, setTutorial, start, finish };
}

interface Step {
  /** Elements (data-tut ids) that are lit and tappable. */
  targets: string[];
  text: React.ReactNode;
  /** Tapping inside this target counts as completing a pick. */
  pick?: string;
  /** Show a button in the bubble instead of waiting for a game action. */
  button?: string;
}

interface Context {
  state: GravityExperimentState;
  tab: GravityTab;
  build: GravityBuildSelection;
}

function deriveStep(tutorial: TutorialState, { state, tab, build }: Context): Step {
  const run = state.run;
  if (run) {
    const unit = state.units.find((candidate) => candidate.id === run.golemId);
    if (run.phase === 'IN_PROGRESS' && unit) {
      const next = (run.currentDepth + 1) as GravityDepth;
      const danger = evaluateGravityDepth(next, snapshotUnit(unit, run.durability)).destroyed;
      return danger
        ? { targets: ['forecast', 'actionbar'], text: <>この先は<b>大破の予測</b>。耐久が尽きると集めた素材を全て失う。<b>「帰還」</b>を押そう</> }
        : run.currentDepth === 1
          ? { targets: ['forecast', 'actionbar'], text: <>上が<b>次の深度の予測損傷</b>。耐久が残るなら進める。<b>「D2へ続行」</b>を押そう</> }
          : { targets: ['forecast', 'actionbar'], text: <>予測損傷を見て判断。深く進むほど良い素材、だが危険も増す。<b>続行</b>か<b>帰還</b>を選ぶ</> };
    }
    if (run.phase === 'ROUTE_CHOICE') return { targets: ['routes', 'actionbar'], text: <>深度3は<b>経路を選ぶ</b>。2枚の予測を比べ、損傷の少ない方を下のボタンで選ぶ</> };
    if (run.phase === 'RETURNING') return { targets: ['cargo', 'actionbar'], text: <>持ち帰る素材をタップで選べる（積載量まで）。決まったら<b>「回収して帰還」</b></> };
    if (run.phase === 'DESTROYED') return { targets: ['report', 'actionbar'], text: <>大破 — 素材は失われた。次は早めの帰還も作戦。<b>「工廠へ戻る」</b></> };
    return { targets: ['report', 'actionbar'], text: <>帰還成功。持ち帰った素材は<b>次の製造</b>に使える。<b>「工廠へ戻る」</b></> };
  }

  if (tutorial.sawRun) {
    return { targets: [], button: 'はじめる', text: <>これで一巡。<b>錬成 → 派遣 → 判断 → 回収</b>を繰り返し、より深くを目指そう。遊び方は右上の <b>?</b> でいつでも見直せる</> };
  }

  const blocker = getGravityFabricationBlocker(state, build);
  const fabricated = state.units.length > tutorial.startUnits || blocker === 'NO_SLOT';
  if (state.actionsLeft <= 0) return { targets: ['act-next-day'], text: <>今日の<b>ACTION</b>（右上の◆）を使い切った。<b>「次の日へ」</b>で回復する</> };

  if (!fabricated) {
    if (tab !== 'foundry') return { targets: ['tab-foundry'], text: <><b>「工廠」</b>をタップ</> };
    if (tutorial.picks === 0) return { targets: ['frame'], pick: 'frame', text: <>ゴーレムを錬成しよう。まず<b>骨格</b>を1つタップ。軽いほど速く、重いほど頑丈</> };
    if (tutorial.picks === 1) return { targets: ['core', 'preview'], pick: 'core', text: <>次は<b>炉心</b>。上の<b>完成予想</b>の数値が変わるのを見よう</> };
    if (tutorial.picks === 2) return { targets: ['sigil', 'preview'], pick: 'sigil', text: <>最後に<b>制御刻印</b>を選ぶ</> };
    if (blocker) return { targets: ['frame', 'core', 'sigil', 'preview'], text: <>素材が足りない部品がある。<b>×0</b> 以外の部品に変えよう</> };
    return { targets: ['preview', 'act-fabricate'], text: <>完成予想を確かめて<b>「製造」</b>。素材とACTIONを1つ使う</> };
  }

  if (tab !== 'zone') return { targets: ['tab-zone'], text: <>ゴーレムが完成。上の<b>「派遣」</b>をタップ</> };
  return { targets: ['units', 'act-deploy'], text: <>出撃させるゴーレムを選び<b>「派遣する」</b>。いま作った機体が選ばれている</> };
}

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 6;

function measure(ids: string[]): Rect[] {
  return ids.flatMap((id) => {
    const element = document.querySelector(`[data-tut="${id}"]`);
    if (!element) return [];
    const box = element.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return [];
    return [{ x: box.left - PAD, y: box.top - PAD, w: box.width + PAD * 2, h: box.height + PAD * 2 }];
  });
}

export function TutorialCoach({ tutorial, setTutorial, finish, context }: {
  tutorial: TutorialState;
  setTutorial: React.Dispatch<React.SetStateAction<TutorialState>>;
  finish: () => void;
  context: Context;
}) {
  const step = deriveStep(tutorial, context);
  const stepKey = `${step.targets.join(',')}|${step.pick ?? ''}|${step.button ?? ''}`;
  const [rects, setRects] = useState<Rect[]>([]);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubbleHeight, setBubbleHeight] = useState(0);

  // Remember that the expedition was entered.
  useEffect(() => {
    if (context.state.run && !tutorial.sawRun) setTutorial((previous) => ({ ...previous, sawRun: true }));
  }, [context.state.run, tutorial.sawRun, setTutorial]);

  // Bring the first in-page target into view when the step changes.
  useEffect(() => {
    const id = step.targets.find((target) => target !== 'actionbar' && !target.startsWith('act-') && !target.startsWith('tab-'));
    const element = id ? document.querySelector(`[data-tut="${id}"]`) : null;
    if (!element) return;
    const box = element.getBoundingClientRect();
    if (box.top < 80 || box.bottom > window.innerHeight - 200) element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [stepKey]);

  // Follow targets as the page scrolls, resizes or re-renders.
  useEffect(() => {
    let frame = 0;
    let last = '';
    const tick = () => {
      const next = measure(step.targets);
      const signature = JSON.stringify(next) + window.innerWidth + 'x' + window.innerHeight;
      if (signature !== last) {
        last = signature;
        setRects(next);
        setViewport({ w: window.innerWidth, h: window.innerHeight });
      }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [stepKey]);

  useLayoutEffect(() => { setBubbleHeight(bubbleRef.current?.offsetHeight ?? 0); });

  // Hold back taps outside the lit elements; count picks inside the current group.
  useEffect(() => {
    const allowed = (target: EventTarget | null) => {
      const element = target as Element | null;
      if (!element || !element.closest) return false;
      if (bubbleRef.current?.contains(element)) return true;
      return step.targets.some((id) => element.closest(`[data-tut="${id}"]`));
    };
    const guard = (event: Event) => {
      if (!allowed(event.target)) { event.preventDefault(); event.stopPropagation(); }
    };
    const onClick = (event: Event) => {
      guard(event);
      const element = event.target as Element | null;
      if (step.pick && element?.closest?.(`[data-tut="${step.pick}"] button:not(:disabled)`)) {
        setTutorial((previous) => ({ ...previous, picks: previous.picks + 1 }));
      }
    };
    document.addEventListener('click', onClick, true);
    document.addEventListener('pointerdown', guard, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('pointerdown', guard, true);
    };
  }, [stepKey, setTutorial]);

  // Place the bubble above the command bar, or under the header when a target sits low on screen.
  const bar = document.querySelector('[data-tut="actionbar"]')?.getBoundingClientRect();
  const barTop = bar ? bar.top : viewport.h;
  // Two docking spots: above the command bar (preferred) or under the header. Pick the one hiding less of the lit area.
  const inPage = rects.filter((rect) => rect.y < barTop - 8);
  const hidden = (top: number) => inPage.reduce((sum, rect) => sum + Math.max(0, Math.min(rect.y + rect.h, top + bubbleHeight) - Math.max(rect.y, top)) * rect.w, 0);
  const bottomTop = barTop - 10 - bubbleHeight;
  const useTop = hidden(76) < hidden(bottomTop);
  const centered = step.targets.length === 0;
  const bubbleStyle: React.CSSProperties = centered
    ? { top: '50%', transform: 'translateY(-50%)' }
    : useTop ? { top: 76 } : { bottom: viewport.h - barTop + 10 };

  return <div className="gb-tutorial" aria-live="polite">
    <svg className="fixed inset-0 z-[60] pointer-events-none" width={viewport.w} height={viewport.h} aria-hidden>
      <defs>
        <mask id="gb-tutorial-mask">
          <rect width="100%" height="100%" fill="white" />
          {rects.map((rect, index) => <rect key={index} x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={6} fill="black" />)}
        </mask>
      </defs>
      <rect width="100%" height="100%" fill="rgba(4,3,2,0.72)" mask="url(#gb-tutorial-mask)" />
      {rects.map((rect, index) => <rect key={index} x={rect.x} y={rect.y} width={rect.w} height={rect.h} rx={6} fill="none" stroke="var(--gb-aether)" strokeWidth={2} className="gb-pulse" />)}
    </svg>
    <div ref={bubbleRef} role="dialog" aria-label="チュートリアル" style={bubbleStyle}
      className="fixed inset-x-3 z-[61] mx-auto max-w-md gb-frame gb-frame--active pl-4 pr-12 py-3 shadow-[0_8px_30px_rgba(0,0,0,0.7)]">
      <p className="text-[15px] leading-relaxed text-[var(--gb-parch)]">{step.text}</p>
      <button type="button" aria-label="チュートリアルを終える" title="チュートリアルを終える" onClick={finish}
        className="absolute top-1 right-1 w-11 h-11 flex items-center justify-center text-lg gb-dim hover:text-[var(--gb-parch)]">×</button>
      {step.button && <div className="mt-3 flex justify-end"><button type="button" autoFocus className="gb-btn gb-btn--primary min-h-11 px-6 text-sm font-bold" onClick={finish}>{step.button}</button></div>}
    </div>
  </div>;
}
