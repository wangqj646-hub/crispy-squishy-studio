import { asmrAudio } from './audio/asmrAudio';
import { danmakuDirector } from './config/danmaku';
import { SQUISHY_CATALOG } from './config/squishyCatalog';
import { SquishyGameEngine } from './engine/gameState';
import { CanvasRenderer } from './render/canvasRenderer';
import { preloadSquishySprites } from './render/spriteCache';
import { StudioUI } from './ui/studioUi';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

function bootstrapStudio(): () => void {
  const root = document.getElementById('app') ?? document.body;

  // Warm browser image cache & silhouette masks for all 24 studio macro renders
  preloadSquishySprites(SQUISHY_CATALOG.map((item) => item.spriteUrl));

  let engine!: SquishyGameEngine;
  let ui!: StudioUI;

  const syncHud = (): void => {
    ui.updateHud(engine.getHudSnapshot());
  };

  ui = new StudioUI(root, {
    onSelectBlindBox: (index) => {
      engine.selectTraySlot(index);
      syncHud();
    },
    onNextSquishy: () => {
      engine.nextBlindBox();
      syncHud();
    },
    onSqueegee: () => {
      engine.triggerSqueegee();
      syncHud();
    },
    onStampRating: (grade) => {
      engine.stampRating(grade);
      syncHud();
    },
    onChangeMode: (mode) => {
      engine.setMode(mode);
      syncHud();
    },
    onPickFromCollection: (id) => {
      engine.pickFromCollection(id);
      syncHud();
    },
    onToggleMute: () => {
      engine.toggleMute();
      syncHud();
    },
    onToggleDanmaku: () => {
      engine.toggleDanmaku();
      syncHud();
    },
    onToggleZen: () => {
      engine.toggleZen();
      syncHud();
    },
    onToggleTheme: () => {
      engine.toggleTheme();
      syncHud();
    },
    onTriggerFever: () => {
      engine.triggerFever();
      syncHud();
    },
    onDiySmash: (recipe) => {
      engine.smashCustomRecipe(recipe);
      syncHud();
    },
    onDiyDipPreviewSound: () => {
      engine.playDiyDipPreviewSound();
    },
  });

  const canvas = ui.getCanvas();
  canvas.style.touchAction = 'none';

  const initialWidth = Math.max(320, window.innerWidth || 1024);
  const initialHeight = Math.max(320, window.innerHeight || 768);

  engine = new SquishyGameEngine({
    width: initialWidth,
    height: initialHeight,
    audio: asmrAudio,
    danmaku: danmakuDirector,
    callbacks: {
      onDanmaku: (item) => {
        ui.pushDanmaku(item);
      },
      onToast: (text, tone) => {
        ui.showToast(text, tone);
      },
      onCollectionChange: (records, unlockedCount) => {
        ui.syncCollection(records, unlockedCount);
      },
    },
  });

  const renderer = new CanvasRenderer(canvas);

  const handleResize = (): void => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width || window.innerWidth || 1024));
    const height = Math.max(240, Math.round(rect.height || window.innerHeight || 768));
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

    renderer.resize(width, height, dpr);
    engine.resize(width, height);
    renderer.render(engine.getRenderSnapshot());
  };

  // Initial sync for collection, viewport sizing & HUD
  ui.syncCollection(engine.getCollectionRecords(), engine.getUnlockedCount());
  handleResize();
  syncHud();

  // Gentle welcome danmaku shortly after load
  const welcomeTimer = window.setTimeout(() => {
    engine.emitWelcomeDanmaku();
  }, 360);

  // ResizeObserver + window resize & orientationchange fallback
  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(canvas);
  }
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', handleResize);

  // Unlock Web Audio & iOS 'playback' AudioSession across all reliable mobile/desktop gestures.
  // iOS Safari, Chrome iOS (WKWebView) & WeChat WebView often require touchend / click / touchstart;
  // pointerdown alone is frequently ignored or left suspended.
  const unlockOnGesture = (): void => {
    asmrAudio.unlock();
  };
  const unlockEvents = [
    'touchstart',
    'touchend',
    'pointerdown',
    'pointerup',
    'click',
    'keydown',
  ] as const;
  for (const evt of unlockEvents) {
    window.addEventListener(evt, unlockOnGesture, { capture: true, passive: true });
  }
  document.addEventListener('WeixinJSBridgeReady', unlockOnGesture);

  const handleVisibilityChange = (): void => {
    asmrAudio.handleVisibilityChange(document.hidden);
  };
  const handlePageShow = (): void => {
    asmrAudio.handleVisibilityChange(false);
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pageshow', handlePageShow);

  // Tactile Pointer & Touch Wiring (with pointer capture for smooth drag/knead)
  let activePointerId: number | null = null;

  const getLocalPoint = (e: PointerEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (activePointerId !== null && activePointerId !== e.pointerId) return;

    asmrAudio.unlock();
    activePointerId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active browser pointer capture.
    }

    const pt = getLocalPoint(e);
    engine.onPointerDown(pt.x, pt.y);
    syncHud();
  };

  const onPointerMove = (e: PointerEvent): void => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    const pt = getLocalPoint(e);
    engine.onPointerMove(pt.x, pt.y);
  };

  const finishPointer = (e: PointerEvent, cancelled: boolean): void => {
    if (activePointerId !== null && e.pointerId !== activePointerId) return;
    activePointerId = null;

    asmrAudio.unlock();
    try {
      if (canvas.hasPointerCapture?.(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors.
    }

    if (cancelled) {
      engine.onPointerCancel();
    } else {
      const pt = getLocalPoint(e);
      engine.onPointerUp(pt.x, pt.y);
    }
    syncHud();
  };

  const onPointerUp = (e: PointerEvent): void => finishPointer(e, false);
  const onPointerCancel = (e: PointerEvent): void => finishPointer(e, true);
  const onLostPointerCapture = (): void => {
    if (activePointerId !== null) {
      activePointerId = null;
      engine.onPointerCancel();
      syncHud();
    }
  };
  const onWindowBlur = (): void => {
    activePointerId = null;
    keyboardPressActive = false;
    engine.onPointerCancel();
    syncHud();
  };

  const onWindowPointerUp = (e: PointerEvent): void => {
    if (activePointerId !== null && e.pointerId === activePointerId) {
      finishPointer(e, false);
    }
  };
  const onWindowPointerCancel = (e: PointerEvent): void => {
    if (activePointerId !== null && e.pointerId === activePointerId) {
      finishPointer(e, true);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('lostpointercapture', onLostPointerCapture);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerCancel);
  window.addEventListener('blur', onWindowBlur);

  // Keyboard Accessibility & Quick Studio Shortcuts
  // Space / Enter: tap to knock, hold to squeeze & shatter
  // C: Candy Squeegee | N: Next Blind Box | F: Trigger Fever | M: Mute | Z: Zen Mode
  let keyboardPressActive = false;

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (isEditableElement(e.target)) return;

    const hud = engine.getHudSnapshot();

    if (e.key === 'Escape' && hud.mode === 'blindbox' && hud.zenMode) {
      engine.toggleZen();
      syncHud();
      return;
    }

    if (hud.mode !== 'blindbox') return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (e.repeat || keyboardPressActive) return;
      keyboardPressActive = true;
      engine.pressCenterDown();
      syncHud();
      return;
    }

    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (e.repeat || keyboardPressActive) return;
      keyboardPressActive = true;
      engine.pressCenterDown();
      syncHud();
      return;
    }

    if (e.repeat) return;

    switch (e.code) {
      case 'KeyC':
        engine.triggerSqueegee();
        syncHud();
        break;
      case 'KeyN':
        engine.nextBlindBox();
        syncHud();
        break;
      case 'KeyF':
        if (!engine.triggerFever()) {
          ui.showToast('⚡ 继续捏爆或揉捏攒满狂欢条，解锁 10 秒糖豆扫荡！', 'info');
        }
        syncHud();
        break;
      case 'KeyM':
        engine.toggleMute();
        syncHud();
        break;
      case 'KeyZ':
        engine.toggleZen();
        syncHud();
        break;
      case 'KeyT':
        engine.toggleTheme();
        syncHud();
        break;
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if ((e.code === 'Space' || e.code === 'Enter') && keyboardPressActive) {
      keyboardPressActive = false;
      engine.pressCenterUp();
      syncHud();
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // 60fps Studio Animation Loop
  let rafId = 0;
  let lastFrameMs = performance.now();

  const tick = (nowMs: number): void => {
    const dt = Math.min(0.05, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    engine.update(dt);
    renderer.render(engine.getRenderSnapshot());
    ui.updateHud(engine.getHudSnapshot());

    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);

  return () => {
    window.clearTimeout(welcomeTimer);
    window.cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize);
    for (const evt of unlockEvents) {
      window.removeEventListener(evt, unlockOnGesture, { capture: true });
    }
    document.removeEventListener('WeixinJSBridgeReady', unlockOnGesture);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pageshow', handlePageShow);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('lostpointercapture', onLostPointerCapture);
    window.removeEventListener('pointerup', onWindowPointerUp);
    window.removeEventListener('pointercancel', onWindowPointerCancel);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    ui.destroy();
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    bootstrapStudio();
  });
} else {
  bootstrapStudio();
}
