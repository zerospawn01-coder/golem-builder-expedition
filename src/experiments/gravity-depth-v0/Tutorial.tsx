import React, { useEffect, useState } from 'react';
import { GRAVITY_SAVE_PREFIX, safeGravityStorage } from './state';
import { Sigil } from './ui';

/** Tutorial progress lives under its own experiment key; the canonical save is never touched. */
export const GRAVITY_GUIDE_KEY = `${GRAVITY_SAVE_PREFIX}_guide`;

export interface GuideProgress {
  /** The intro pages were seen (or skipped). */
  introSeen: boolean;
  /** The first expedition was finished: step hints are no longer shown. */
  firstRunDone: boolean;
}

export function loadGuide(): GuideProgress {
  try {
    const saved = JSON.parse(safeGravityStorage.getItem(GRAVITY_GUIDE_KEY) ?? 'null');
    return { introSeen: !!saved?.introSeen, firstRunDone: !!saved?.firstRunDone };
  } catch {
    return { introSeen: false, firstRunDone: false };
  }
}

export function useGuide() {
  const [guide, setGuide] = useState<GuideProgress>(loadGuide);
  useEffect(() => safeGravityStorage.setItem(GRAVITY_GUIDE_KEY, JSON.stringify(guide)), [guide]);
  return [guide, setGuide] as const;
}

const PAGES: Array<{ title: string; body: React.ReactNode }> = [
  {
    title: 'ゴーレムを錬成する',
    body: <>「工廠」で<b>骨格・炉心・刻印</b>を1つずつ選び、<b>製造</b>を押します。素材と、1日3回の<b>ACTION</b>を使います。</>,
  },
  {
    title: '重力異常区域へ派遣する',
    body: <>上の「<b>派遣</b>」でゴーレムを選び、<b>派遣する</b>を押します。区域は深度1〜4。深いほど危険で、得られる素材も良くなります。</>,
  },
  {
    title: '深度ごとに判断する',
    body: <>次の深度の<b>予測損傷</b>を見て、<b>続行</b>か<b>帰還</b>かを決めます。耐久が尽きると大破し、何も持ち帰れません。破壊が予測される時、続行は2回押さないと進みません。</>,
  },
  {
    title: '持ち帰って強くする',
    body: <>帰還すると素材を回収できます（WORKが高いほど多く積めます）。新しい試験材料で次のゴーレムを錬成し、より深くを目指します。</>,
  },
];

/** Intro shown on first visit; reopened from the header "?" button. */
export function TutorialIntro({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // While the guide is open, game hotkeys stay inactive.
      event.stopImmediatePropagation();
      if (event.key === 'Escape') onClose();
      if (event.key === 'Enter' || event.key === 'ArrowRight') { event.preventDefault(); if (last) onClose(); else setPage(page + 1); }
      if (event.key === 'ArrowLeft' && page > 0) setPage(page - 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [page, last, onClose]);

  return <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3" role="dialog" aria-modal="true" aria-label="遊び方">
    <div className="gb-frame gb-frame--active w-full max-w-md p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-3">
        <Sigil size={44} opacity={0.9} />
        <div>
          <div className="gb-label">遊び方 {page + 1} / {PAGES.length}</div>
          <h2 className="text-lg font-bold text-[var(--gb-parch)]">{PAGES[page].title}</h2>
        </div>
      </div>
      <p className="mt-4 text-[15px] leading-relaxed text-[var(--gb-parch)]/90 min-h-[6.5rem]">{PAGES[page].body}</p>
      <div className="flex justify-center gap-2 my-4" aria-hidden>
        {PAGES.map((_, index) => <span key={index} className={`w-2 h-2 rotate-45 border ${index === page ? 'bg-[var(--gb-aether)] border-[var(--gb-aether)]' : 'border-[var(--gb-brass-lo)]'}`} />)}
      </div>
      <div className="flex gap-2">
        {page > 0
          ? <button type="button" className="gb-btn gb-btn--secondary min-h-12 flex-1 text-sm" onClick={() => setPage(page - 1)}>戻る</button>
          : <button type="button" className="gb-btn gb-btn--quiet min-h-12 flex-1 text-sm" onClick={onClose}>とばす</button>}
        <button type="button" autoFocus className="gb-btn gb-btn--primary min-h-12 flex-[2] text-sm font-bold" onClick={() => (last ? onClose() : setPage(page + 1))}>{last ? 'はじめる' : '次へ'}</button>
      </div>
    </div>
  </div>;
}
