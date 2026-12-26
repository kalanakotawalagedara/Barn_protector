import React, { useEffect, useRef, useState } from 'react';
import { MarksCanvas } from './components/MarksCanvas';
import { PWAInstallButton } from './components/PWAInstallButton';
import { VeeBissaEngine } from './game/engine';
import { KNOWLEDGE_BOOK, LEVELS, MarksFrame, UISnapshot } from './game/types';
import { useOnlineStatus } from './hooks/usePWAInstall';

const INITIAL_UI: UISnapshot = {
  screen: 'title',
  playPhase: 'prep',
  levelId: 1,
  levelName: LEVELS[0].name,
  isNightThieves: false,
  grain: 100,
  grainLabel: 'Yield 100%',
  score: 0,
  scoreLabel: 'Score 0',
  stonesLeft: 10,
  maxStones: 10,
  activeTool: 'stone',
  clapWait: 0,
  fireWait: 0,
  hoiWait: 0,
  mantraWait: 0,
  mantraChargesLeft: 0,
  mantraActiveTime: 0,
  scarecrowActive: false,
  scarecrowHp: 100,
  fenceHp: 100,
  fenceRepairing: false,
  fenceRepairProgress: 0,
  barnRepairing: false,
  barnRepairProgress: 0,
  scarecrowRepairing: false,
  scarecrowRepairProgress: 0,
  unlocks: {
    clapper: false,
    scarecrow: false,
    dog: false,
    cat: false,
    firebrand: false,
    hoi: false,
    lamp: false,
    fence: false,
    mantra: false,
  },
  progress: {
    bestStars: Array(LEVELS.length).fill(0),
    bestScore: 0,
    maxUnlockedLevel: 1,
    clapperUnlocked: false,
  },
  totalStars: 0,
  enemiesRemaining: 0,
  bannerText: '',
  bannerAlpha: 0,
  hintText: '',
  card: {
    visible: false,
    title: '',
    body: '',
    primary: '',
    secondary: '',
    tertiary: '',
    primaryAction: '',
    secondaryAction: '',
    tertiaryAction: '',
  },
  muted: false,
  isTouch: false,
  gyroSupported: false,
  gyroEnabled: false,
  batterySaver: false,
  isFullscreen: false,
  showOptions: false,
  showQuitConfirm: false,
};

const EMPTY_MARKS: MarksFrame = {
  rings: [],
  arrows: [],
  floats: [],
  dots: [],
  radar: false,
  pulse: 0,
};

function renderStars(count: number): string {
  return '★'.repeat(count) + '☆'.repeat(Math.max(0, 3 - count));
}

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VeeBissaEngine | null>(null);
  const titleBoxRef = useRef<HTMLDivElement | null>(null);
  const marksRef = useRef<MarksFrame>(EMPTY_MARKS);
  const [ui, setUi] = useState<UISnapshot>(INITIAL_UI);
  const [levelsTab, setLevelsTab] = useState<'levels' | 'book'>('levels');
  const isOnline = useOnlineStatus();

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new VeeBissaEngine(
      mount,
      (snap) => setUi(snap),
      (marks) => {
        marksRef.current = marks;
      }
    );
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (titleBoxRef.current && engineRef.current) {
      engineRef.current.setTitlePanelHeight(titleBoxRef.current.offsetHeight);
    }
  }, [ui.screen]);

  const act = (what: string) => {
    engineRef.current?.choose(what);
  };

  const isUnlockedEntry = (id: string): boolean => {
    switch (id) {
      case 'stones':
        return true;
      case 'clapper':
        return ui.unlocks.clapper;
      case 'scarecrow':
        return ui.unlocks.scarecrow;
      case 'dog':
        return ui.unlocks.dog;
      case 'cat':
        return ui.unlocks.cat;
      case 'firebrand':
        return ui.unlocks.firebrand;
      case 'hoi':
        return ui.unlocks.hoi;
      case 'lamp':
        return ui.progress.maxUnlockedLevel >= 7;
      case 'fence':
        return ui.unlocks.fence;
      case 'mantra':
        return ui.unlocks.mantra;
      default:
        return false;
    }
  };

  return (
    <div className="app-root">
      <div ref={mountRef} className="webgl-mount" />

      <MarksCanvas
        marksRef={marksRef}
        active={ui.screen === 'play' && ui.playPhase === 'active' && !ui.card.visible && !ui.showOptions && !ui.showQuitConfirm}
      />

      {!isOnline && <div className="offline-banner">Offline Mode</div>}

      {/* Title Screen — exact 4 buttons only */}
      {ui.screen === 'title' && !ui.showOptions && !ui.showQuitConfirm && !ui.card.visible && (
        <div ref={titleBoxRef} className="panel title-box">
          <h1 className="heading title-main">Barn Protector</h1>
          <p className="title-quote">
            “Whoa, easy! That&apos;s not just paddy in there, that&apos;s next month&apos;s lunch, dinner, and my entire reputation.”
          </p>
          <button className="btn primary title-btn-lg" onClick={() => act('play')}>
            Guard the Harvest
          </button>
          <button className="btn" onClick={() => act('options')}>
            Options
          </button>
          <button className="btn" onClick={() => act('levels')}>
            Levels
          </button>
          <button className="btn" onClick={() => act('quit')}>
            Quit
          </button>
        </div>
      )}

      {/* Levels & Knowledge Book Screen */}
      {ui.screen === 'levels' && (
        <div className="levels-overlay">
          <div className="panel levels-panel">
            <div className="levels-header">
              <div>
                <h2 className="heading levels-title">
                  {levelsTab === 'levels' ? 'Harvest Levels' : 'Knowledge Book'}
                </h2>
                <div className="levels-sub">
                  Total Stars: <span className="gold-text">{ui.totalStars} / {LEVELS.length * 3} ★</span>
                </div>
              </div>
              <button className="btn" onClick={() => act('title')}>
                Back
              </button>
            </div>

            <div className="tab-row">
              <button
                className={`btn tab-btn ${levelsTab === 'levels' ? 'pressed' : ''}`}
                onClick={() => setLevelsTab('levels')}
              >
                Levels (1–10)
              </button>
              <button
                className={`btn tab-btn ${levelsTab === 'book' ? 'pressed' : ''}`}
                onClick={() => setLevelsTab('book')}
              >
                Knowledge Book
              </button>
            </div>

            {levelsTab === 'levels' ? (
              <div className="levels-grid">
                {LEVELS.map((lvl) => {
                  const unlocked = lvl.id <= ui.progress.maxUnlockedLevel;
                  const stars = ui.progress.bestStars[lvl.id - 1] ?? 0;
                  return (
                    <button
                      key={lvl.id}
                      className={`level-card ${unlocked ? 'unlocked' : 'locked'}`}
                      disabled={!unlocked}
                      onClick={() => act(`level:${lvl.id}`)}
                    >
                      <div className="level-card-top">
                        <span className="level-num">Level {lvl.id}</span>
                        <span className="level-stars">
                          {unlocked ? renderStars(stars) : '🔒'}
                        </span>
                      </div>
                      <div className="level-name">{lvl.name}</div>
                      <div className="level-meta">
                        {lvl.isNightThieves
                          ? 'Night · Lamp & Mantra'
                          : `${lvl.stones} stones`}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="book-grid">
                {KNOWLEDGE_BOOK.map((entry) => {
                  const has = isUnlockedEntry(entry.id);
                  return (
                    <div key={entry.id} className={`book-card ${has ? 'owned' : 'sealed'}`}>
                      <div className="book-icon">{has ? entry.icon : '🔒'}</div>
                      <div className="book-info">
                        <div className="book-head">
                          <span className="book-name">{entry.name}</span>
                          <span className="book-role">{entry.role}</span>
                        </div>
                        <div className="book-desc">
                          {has
                            ? entry.description
                            : entry.starsRequired > 0
                              ? `Unlock at ${entry.starsRequired}★ total (after Level ${entry.unlockAfterLevel})`
                              : entry.id === 'clapper'
                                ? 'Pass Level 1 to unlock'
                                : 'Available in Level 7'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Play Screen HUD */}
      {ui.screen === 'play' && (
        <>
          <div className="panel hud-top-left">
            <div className="heading hud-watch">
              L{ui.levelId}: {ui.levelName}
            </div>
            <div className="grain-track">
              <div
                className={`grain-fill ${ui.grain < 25 ? 'low' : ''}`}
                style={{ width: `${Math.max(0, Math.min(100, ui.grain))}%` }}
              />
              <span className="star-tick" style={{ left: '25%' }} title="1 Star" />
              <span className="star-tick" style={{ left: '50%' }} title="2 Stars" />
              <span className="star-tick" style={{ left: '80%' }} title="3 Stars" />
            </div>
            <div className="hud-line">{ui.grainLabel}</div>
            <div className="hud-subrow">
              {!ui.isNightThieves && (
                <span className={`ammo-text ${ui.stonesLeft <= 3 ? 'low-ammo' : ''}`}>
                  🪨 {ui.stonesLeft}/{ui.maxStones}
                </span>
              )}
              {ui.playPhase === 'active' && (
                <span className="enemy-text">Left: {ui.enemiesRemaining}</span>
              )}
              <span className="score-text">{ui.scoreLabel}</span>
            </div>
            {ui.mantraActiveTime > 0 && (
              <div className="mantra-timer">
                ✨ Spirit Ward: {ui.mantraActiveTime.toFixed(1)}s
              </div>
            )}
          </div>

          <div className="hud-top-right">
            {ui.gyroSupported && (
              <button
                className={`btn icon-btn ${ui.gyroEnabled ? 'pressed' : ''}`}
                title="Motion look-around"
                onClick={() => act('gyro')}
              >
                Gyro
              </button>
            )}
            {ui.gyroEnabled && (
              <button className="btn icon-btn" title="Recenter" onClick={() => act('recenter')}>
                ◎
              </button>
            )}
            <button className="btn icon-btn" title="Options" onClick={() => act('options')}>
              ⚙
            </button>
            <button className="btn icon-btn" aria-label="Pause" onClick={() => act('pause')}>
              II
            </button>
          </div>

          {/* Preparation Phase Dock */}
          {ui.playPhase === 'prep' && !ui.card.visible && !ui.showOptions && (
            <div className="panel prep-dock">
              <div className="heading prep-title">Prepare Before the Raid</div>
              <div className="prep-tip">{ui.hintText}</div>
              <div className="prep-actions">
                <button
                  className="btn prep-btn"
                  disabled={ui.grain >= 99.5 || ui.barnRepairing}
                  onClick={() => act('repair_barn')}
                >
                  {ui.barnRepairing
                    ? `Repairing Barn… ${Math.round(ui.barnRepairProgress * 100)}%`
                    : ui.grain >= 99.5
                      ? 'Barn: 100%'
                      : `Repair Barn (${Math.round(ui.grain)}%) · 2s`}
                </button>

                {ui.unlocks.scarecrow && (
                  <button
                    className="btn prep-btn"
                    disabled={ui.scarecrowHp >= 100 || ui.scarecrowRepairing}
                    onClick={() => act('repair_scarecrow')}
                  >
                    {ui.scarecrowRepairing
                      ? `Fixing Scarecrow… ${Math.round(ui.scarecrowRepairProgress * 100)}%`
                      : ui.scarecrowHp >= 100
                        ? 'Scarecrow: Ready'
                        : 'Repair Scarecrow · 2s'}
                  </button>
                )}

                {ui.unlocks.fence && (
                  <button
                    className="btn prep-btn"
                    disabled={ui.fenceHp >= 100 || ui.fenceRepairing}
                    onClick={() => act('repair_fence')}
                  >
                    {ui.fenceRepairing
                      ? `Fixing Fence… ${Math.round(ui.fenceRepairProgress * 100)}%`
                      : ui.fenceHp >= 100
                        ? 'Fence: 100%'
                        : `Repair Fence (${Math.round(ui.fenceHp)}%) · 2s`}
                  </button>
                )}
              </div>
              <button className="btn primary start-watch-btn" onClick={() => act('start_watch')}>
                Start Watch!
              </button>
            </div>
          )}

          {/* Active Wave Bottom Action & Tool Dock */}
          {ui.playPhase === 'active' && !ui.card.visible && (
            <div className="action-dock">
              {!ui.isNightThieves ? (
                <button
                  className={`dock-btn ${ui.activeTool === 'stone' ? 'active' : ''}`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('tool:stone');
                  }}
                >
                  <span className="dock-icon">🪨</span>
                  <span>{ui.stonesLeft}</span>
                </button>
              ) : (
                <button
                  className={`dock-btn active`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('tool:lamp');
                  }}
                >
                  <span className="dock-icon">🔦</span>
                  <span>Lamp</span>
                </button>
              )}

              {ui.unlocks.firebrand && !ui.isNightThieves && (
                <button
                  className={`dock-btn ${ui.activeTool === 'firebrand' ? 'active fire' : ''}`}
                  disabled={ui.fireWait > 0}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('tool:firebrand');
                  }}
                >
                  <span className="dock-icon">🔥</span>
                  <span>{ui.fireWait > 0 ? `${Math.ceil(ui.fireWait)}s` : 'Fire'}</span>
                </button>
              )}

              {ui.unlocks.clapper && !ui.isNightThieves && (
                <button
                  className="dock-btn skill"
                  disabled={ui.clapWait > 0}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('clap');
                  }}
                >
                  <span className="dock-icon">👏</span>
                  <span>{ui.clapWait > 0 ? `${Math.ceil(ui.clapWait)}s` : 'Clap'}</span>
                </button>
              )}

              {ui.unlocks.hoi && (
                <button
                  className="dock-btn skill hoi"
                  disabled={ui.hoiWait > 0}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('hoi');
                  }}
                >
                  <span className="dock-icon">📣</span>
                  <span>{ui.hoiWait > 0 ? `${Math.ceil(ui.hoiWait)}s` : 'Hoi!'}</span>
                </button>
              )}

              {(ui.unlocks.mantra || ui.isNightThieves) && (
                <button
                  className="dock-btn skill mantra"
                  disabled={
                    ui.isNightThieves
                      ? ui.mantraChargesLeft <= 0 || ui.mantraActiveTime > 0
                      : ui.mantraWait > 0
                  }
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('mantra');
                  }}
                >
                  <span className="dock-icon">✨</span>
                  <span>
                    {ui.isNightThieves
                      ? `x${ui.mantraChargesLeft}`
                      : ui.mantraWait > 0
                        ? `${Math.ceil(ui.mantraWait)}s`
                        : 'Mantra'}
                  </span>
                </button>
              )}

              {ui.unlocks.fence && ui.fenceHp < 100 && (
                <button
                  className="dock-btn repair"
                  disabled={ui.fenceRepairing}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    act('repair_fence');
                  }}
                >
                  <span className="dock-icon">🪵</span>
                  <span>
                    {ui.fenceRepairing
                      ? `${Math.round(ui.fenceRepairProgress * 100)}%`
                      : `Fix ${Math.round(ui.fenceHp)}%`}
                  </span>
                </button>
              )}
            </div>
          )}

          {ui.bannerAlpha > 0.01 && (
            <div className="hud-banner" style={{ opacity: ui.bannerAlpha }}>
              {ui.bannerText}
            </div>
          )}

          {ui.playPhase === 'active' && ui.hintText && (
            <div className="hud-hint">{ui.hintText}</div>
          )}
        </>
      )}

      {/* Options Modal */}
      {ui.showOptions && (
        <div className="card-overlay">
          <div className="panel card-panel">
            <div className="heading card-title">Options</div>
            <div className="options-list">
              <button className={`btn ${!ui.muted ? 'pressed' : ''}`} onClick={() => act('mute')}>
                Sound: {ui.muted ? 'Off' : 'On'}
              </button>
              {ui.gyroSupported && (
                <button className={`btn ${ui.gyroEnabled ? 'pressed' : ''}`} onClick={() => act('gyro')}>
                  Gyroscope Look: {ui.gyroEnabled ? 'On' : 'Off'}
                </button>
              )}
              <button className={`btn ${ui.batterySaver ? 'pressed' : ''}`} onClick={() => act('battery')}>
                Graphics: {ui.batterySaver ? 'Battery Saver' : 'Full'}
              </button>
              <button className="btn" onClick={() => act('fullscreen')}>
                {ui.isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              </button>
              <PWAInstallButton />
              <button className="btn danger-btn" onClick={() => act('reset_progress')}>
                Reset Saved Progress
              </button>
            </div>
            <button className="btn primary" onClick={() => act('close_options')}>
              Done
            </button>
          </div>
        </div>
      )}

      {/* Quit Confirmation Modal */}
      {ui.showQuitConfirm && (
        <div className="card-overlay">
          <div className="panel card-panel">
            <div className="heading card-title">Leave the Barn?</div>
            <div className="card-body">Your stars and Knowledge Book progress are saved automatically.</div>
            <button className="btn primary" onClick={() => act('quit_cancel')}>
              Stay &amp; Guard
            </button>
            <button className="btn danger-btn" onClick={() => act('quit_confirm')}>
              Quit Game
            </button>
          </div>
        </div>
      )}

      {/* Pause / Result / Farewell Modal Card */}
      {ui.card.visible && (
        <div className="card-overlay">
          <div className="panel card-panel">
            <div className="heading card-title">{ui.card.title}</div>
            {ui.card.starsEarned !== undefined && (
              <div className="result-stars" aria-label={`${ui.card.starsEarned} out of 3 stars`}>
                {renderStars(ui.card.starsEarned)}
              </div>
            )}
            <div className="card-body">{ui.card.body}</div>
            <button className="btn primary" style={{ fontSize: 19 }} onClick={() => act('card_a')}>
              {ui.card.primary}
            </button>
            <button className="btn" onClick={() => act('card_b')}>
              {ui.card.secondary}
            </button>
            <button className="btn" onClick={() => act('card_c')}>
              {ui.card.tertiary}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
