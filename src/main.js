import { GameEngine } from './game/GameEngine.js';

const canvas = document.getElementById('game-canvas');
const possessFlash = document.getElementById('possess-flash');
const fpReticle = document.getElementById('fp-reticle');
const reticlePrompt = document.getElementById('reticle-prompt');
const worldOverlay = document.getElementById('world-overlay');
const toastBar = document.getElementById('toast-bar');
const dialogueBox = document.getElementById('dialogue-box');
const dialogueSpeaker = document.getElementById('dialogue-speaker');
const dialogueText = document.getElementById('dialogue-text');

const titleScreen = document.getElementById('title-screen');
const playHud = document.getElementById('play-hud');

const selfMindName = document.getElementById('self-mind-name');
const selfMindBadge = document.getElementById('self-mind-badge');
const selfMindThought = document.getElementById('self-mind-thought');
const controlTip = document.getElementById('control-tip');
const domSlider = document.getElementById('dom-slider');
const domVal = document.getElementById('dom-val');
const btnPointerLock = document.getElementById('btn-pointer-lock');
const btnTriggerAction = document.getElementById('btn-trigger-action');
const btnDaughterParasite = document.getElementById('btn-daughter-parasite');
const mobileCastBtn = document.getElementById('mobile-cast-btn');
const mobileCastLabel = document.getElementById('mobile-cast-label');
const mobileDaughterBtn = document.getElementById('mobile-daughter-btn');
const mobileAltBtns = document.getElementById('mobile-alt-btns');
const mobileSheetBackdrop = document.getElementById('mobile-sheet-backdrop');
const btnMobilePanel = document.getElementById('btn-mobile-panel');
const btnCloseSheet = document.getElementById('btn-close-sheet');
const btnMobileMute = document.getElementById('btn-mobile-mute');
const wardrobeTargetTag = document.getElementById('wardrobe-target-tag');
const wardrobeHint = document.getElementById('wardrobe-hint');
const vrmLoadPill = document.getElementById('vrm-load-pill');
const fpsBadge = document.getElementById('fps-badge');

const isMobileViewport = () => window.matchMedia('(max-width: 960px), (pointer: coarse)').matches;

let selectedStarter = 'maid';
let dialogueTimeout = null;
const bubbleNodes = new Map();

const ACTION_SHORT = {
  soul: '👁️ 附身',
  hypnotist: '🌀 催眠',
  tendril: '🦑 缠绕',
  zombie: '🧟 感染',
  parasite: '🧬 寄生'
};

const engine = new GameEngine(canvas, {
  showToast(msg, color = '#e040fb') {
    if (isMobileViewport()) toastBar.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = msg;
    el.style.borderColor = color;
    toastBar.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  },

  showDialogue(speaker, text, color = '#e040fb') {
    dialogueSpeaker.textContent = speaker;
    dialogueSpeaker.style.color = color;
    dialogueText.textContent = text;
    dialogueBox.classList.remove('hidden');
    if (dialogueTimeout) clearTimeout(dialogueTimeout);
    dialogueTimeout = setTimeout(() => {
      dialogueBox.classList.add('hidden');
    }, 4400);
  },

  triggerPossessFlash(color = '#e040fb') {
    possessFlash.style.background = `radial-gradient(circle at center, rgba(255,240,255,0.24) 0%, ${color}77 56%, rgba(18,8,34,0.65) 100%)`;
    possessFlash.classList.add('active');
    setTimeout(() => possessFlash.classList.remove('active'), 140);
  },

  updatePerf({ fps, loaded, total, qualityPreset }) {
    if (fpsBadge) {
      fpsBadge.textContent = `${fps} FPS`;
      fpsBadge.style.color = fps >= 50 ? '#82ffcf' : fps >= 35 ? '#ffd978' : '#ff7b9c';
    }
    if (vrmLoadPill) {
      if (loaded >= total) {
        vrmLoadPill.classList.add('hidden');
      } else {
        vrmLoadPill.classList.remove('hidden');
        vrmLoadPill.textContent = `⏳ 正在流式加载真实 VRM 模型 (${loaded}/${total})...`;
      }
    }
    if (qualityPreset) {
      document.querySelectorAll('.perf-btn[data-quality]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.quality === qualityPreset);
      });
    }
  },

  updateMindBubbles(bubbles) {
    const visible = bubbles.filter((b) => b.showThought || b.isLookedAt);
    const mobile = isMobileViewport();
    const leftMargin = mobile ? 78 : 92;
    const rightMargin = mobile ? 78 : 340;
    const minY = mobile ? 132 : 176;
    const maxY = mobile ? window.innerHeight - 208 : window.innerHeight - 135;
    const minSep = mobile ? 152 : 240;

    const placed = visible.map((b) => ({
      ...b,
      px: Math.max(leftMargin, Math.min(window.innerWidth - rightMargin, b.x)),
      py: Math.max(minY, Math.min(maxY, b.y))
    }));
    placed.sort((a, b) => a.px - b.px);
    for (let i = 1; i < placed.length; i++) {
      const prev = placed[i - 1];
      const cur = placed[i];
      if (Math.abs(cur.py - prev.py) < 88 && cur.px - prev.px < minSep) {
        const shift = (minSep - (cur.px - prev.px)) * 0.5;
        prev.px = Math.max(88, prev.px - shift);
        cur.px = Math.min(window.innerWidth - rightMargin, cur.px + shift);
      }
    }

    const activeKeys = new Set();
    for (const b of placed) {
      activeKeys.add(b.id);
      let node = bubbleNodes.get(b.id);
      if (!node) {
        node = document.createElement('div');
        node.className = 'mind-bubble';
        node.innerHTML = `
          <div class="mb-head">
            <span class="mb-name"></span>
            <div class="mb-actions">
              <button class="mb-btn alt mb-cast"></button>
              <button class="mb-btn mb-possess">👁️ 附身</button>
            </div>
          </div>
          <div class="mb-mind"></div>
          <div class="mb-thought"></div>
        `;
        node.querySelector('.mb-possess').addEventListener('click', (ev) => {
          ev.stopPropagation();
          engine.possessVessel(b.index);
        });
        node.querySelector('.mb-cast').addEventListener('click', (ev) => {
          ev.stopPropagation();
          engine.triggerControllerAction(b.index);
        });
        worldOverlay.appendChild(node);
        bubbleNodes.set(b.id, node);
      }

      const castBtn = node.querySelector('.mb-cast');
      const showCast = b.controllerForm !== 'soul';
      castBtn.classList.toggle('hidden', !showCast);
      if (showCast) {
        castBtn.textContent = ACTION_SHORT[b.controllerForm] || '支配';
      }

      node.classList.toggle('focused', b.isLookedAt);
      node.style.left = `${b.px}px`;
      node.style.top = `${b.py}px`;
      node.querySelector('.mb-name').textContent = b.name;
      node.querySelector('.mb-name').style.color = b.color;
      const progSuffix = b.controllerForm === 'hypnotist' && b.progress > 0 && b.progress < 100 ? ` (${b.progress}%)` : '';
      node.querySelector('.mb-mind').textContent = `${b.mindsetLabel}${progSuffix}`;
      node.querySelector('.mb-thought').textContent = `💭 ${b.thought}`;
    }

    for (const [k, node] of bubbleNodes.entries()) {
      if (!activeKeys.has(k)) {
        node.remove();
        bubbleNodes.delete(k);
      }
    }
  },

  updateHud(state) {
    titleScreen.classList.toggle('hidden', state.mode !== 'title');
    playHud.classList.toggle('hidden', state.mode !== 'play');

    // Sync Dynamic Screen Atmosphere, Bliss Radiance & Capture Heartbeat Pulse!
    document.body.dataset.atmo = state.mode === 'play' ? state.atmosphereMode : 'soul';
    document.body.classList.toggle('channeling', Boolean(state.isChanneling));
    document.body.classList.toggle('bliss-atmo', state.mode === 'play' && Boolean(state.isBlissAtmo));
    document.body.classList.toggle('capture-atmo', state.mode === 'play' && Boolean(state.isCaptureAtmo));

    const showReticle = state.mode === 'play' && (state.cameraMode === 'fp' || state.cameraMode === 'entity' || state.cameraMode === 'spirit');
    fpReticle.classList.toggle('hidden', !showReticle);
    fpReticle.classList.toggle('locked', Boolean(state.lookedAtVessel));

    if (state.lookedAtVessel) {
      const targetName = state.lookedAtVessel.rig.config.shortLabel;
      const actLabel = state.formMeta ? state.formMeta.actionLabel : '附身夺舍';
      const shortAct = ACTION_SHORT[state.controllerForm] || '⚡ 附身';
      reticlePrompt.textContent = isMobileViewport()
        ? `${shortAct} → ${targetName}`
        : `[E / 右键] ${actLabel} → ${targetName}`;
      reticlePrompt.classList.remove('hidden');
    } else {
      reticlePrompt.classList.add('hidden');
    }

    if (state.mode !== 'play') return;

    // Update top-left vessel cards, live outfit icons & mobile state dots
    document.querySelectorAll('.vessel-card').forEach((btn, idx) => {
      const info = state.vesselsSummary[idx];
      btn.classList.toggle('active', idx === state.activeIndex && state.cameraMode !== 'entity' && state.cameraMode !== 'spirit');
      const icoEl = document.getElementById(`vico-${idx}`);
      if (icoEl && info) icoEl.textContent = info.outfitIcon || '✨';
      const mindEl = document.getElementById(`vmind-${idx}`);
      if (mindEl && info) mindEl.textContent = `${info.outfitLabel} · ${info.mindsetLabel}`;
      const dotEl = document.getElementById(`vdot-${idx}`);
      if (dotEl && info) {
        dotEl.className = `v-dot ${info.controlState !== 'normal' ? info.controlState : ''}`;
      }
    });

    // Update camera bar
    document.querySelectorAll('.cam-btn[data-cam]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cam === state.cameraMode);
    });
    btnPointerLock.textContent = state.isPointerLocked ? '🔓 退出沉浸 [ESC]' : '🖱️ 沉浸鼠标 [Tab]';

    if (state.formMeta) {
      controlTip.textContent = state.formMeta.tip;
      btnTriggerAction.textContent = `⚡ ${state.formMeta.actionLabel} [E]`;
      if (mobileCastLabel) {
        const shortText = (ACTION_SHORT[state.controllerForm] || '附身').replace(/^[^\s]+\s*/, '');
        mobileCastLabel.textContent = shortText;
      }
    }

    // Show mobile vertical float ▲/▼ controls when hovering in Parasite / Entity / Spirit mode!
    if (mobileAltBtns) {
      mobileAltBtns.classList.toggle('hidden', !(state.cameraMode === 'entity' || state.cameraMode === 'spirit'));
    }

    // Show Daughter Parasite Hive-Mind launcher when in Parasite mode or possessing a parasitized host!
    const showDaughter = state.controllerForm === 'parasite' || state.atmosphereMode === 'parasite';
    btnDaughterParasite.classList.toggle('hidden', !showDaughter);
    if (mobileDaughterBtn) {
      mobileDaughterBtn.classList.toggle('hidden', !showDaughter);
    }

    // Update Look-At-Body quick toggle button state (keeps compact mobile label + desktop shortcut!)
    const btnLookBody = document.getElementById('btn-look-body');
    if (btnLookBody) {
      btnLookBody.classList.toggle('active', Boolean(state.isLookingDown));
      btnLookBody.innerHTML = state.isLookingDown
        ? '👀 <span class="d-only">抬头平视 [L]</span><span class="m-only">平视</span>'
        : '👗 <span class="d-only">看身材腿部 [L]</span><span class="m-only">看腿</span>';
    }

    // Update Controller Transformation Dock active state
    document.querySelectorAll('.form-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.form === state.controllerForm);
    });

    // Update Bottom-Left Mind/Status Card
    const activeInfo = state.vesselsSummary[state.activeIndex];
    if (state.cameraMode === 'entity' && state.formMeta) {
      selfMindName.textContent = `当前形态：${state.formMeta.name}`;
      selfMindBadge.textContent = '亲自支配中';
      selfMindThought.textContent = '走近任意女生，按 [E] 或 [右键] 亲自施展你的支配能力，或按 [1-8] 附身接管！';
    } else if (activeInfo) {
      selfMindName.textContent = `👁️ 第一视角附身：${activeInfo.name} · ${activeInfo.outfitIcon}${activeInfo.outfitLabel}`;
      selfMindBadge.textContent = activeInfo.mindsetLabel;
      selfMindThought.textContent = `「${activeInfo.thought}」`;
    }

    // Update right-side console & live wardrobe buttons
    document.querySelectorAll('.tgt-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.target === state.commandTarget);
    });
    const allowedOutfits = state.targetAllowedOutfits || ['maid', 'nurse', 'jk_black', 'jk_white', 'original'];
    document.querySelectorAll('.outfit-btn[data-outfit]').forEach((btn) => {
      const oId = btn.dataset.outfit;
      btn.classList.toggle('hidden', !allowedOutfits.includes(oId));
      btn.classList.toggle('active', state.commandTarget !== 'all' && oId === state.targetOutfit);
    });
    if (wardrobeTargetTag) {
      wardrobeTargetTag.textContent = state.targetDisplayName || '当前目标';
    }
    if (wardrobeHint) {
      if (state.commandTarget === 'all') {
        wardrobeHint.textContent = '全员模式：点击服装会自动为所有支持该服装的少女同步换装';
      } else {
        wardrobeHint.textContent = '点击即刻实时换装（连衣裙、丝袜、头饰与镜中倒影同步变化）';
      }
    }
    document.querySelectorAll('.mind-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mind === state.targetMindset);
    });
    domSlider.value = state.targetDomination;
    domVal.textContent = `${state.targetDomination}%`;
  }
});

window.__SOVEREIGN_GAME__ = engine;

// ==================== TITLE SCREEN EVENTS ====================
document.querySelectorAll('.pick-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedStarter = btn.dataset.start;
    engine.prioritizeVessel(selectedStarter);
    document.querySelectorAll('.pick-chip').forEach((b) => b.classList.toggle('active', b === btn));
  });
});

document.getElementById('btn-start-fp').addEventListener('click', () => {
  if (isMobileViewport()) setPanelOpen(false);
  engine.startGame(selectedStarter, 'soul');
});

document.querySelectorAll('[data-start-form]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (isMobileViewport()) setPanelOpen(false);
    engine.startGame(selectedStarter, btn.dataset.startForm);
  });
});

// ==================== MOBILE DUAL-THUMB VIRTUAL JOYSTICK & ACTION BUTTONS ====================
const joyBase = document.getElementById('mobile-joystick');
const joyKnob = document.getElementById('mobile-joystick-knob');
if (joyBase && joyKnob) {
  let joyPointerId = null;
  const maxR = 30;

  const updateJoy = (clientX, clientY) => {
    const rect = joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    joyKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    engine.virtualMove.x = dx / maxR;
    engine.virtualMove.y = -dy / maxR;
  };

  joyBase.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    engine.sound.unlock();
    joyPointerId = e.pointerId;
    joyBase.setPointerCapture(e.pointerId);
    updateJoy(e.clientX, e.clientY);
  });

  joyBase.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoy(e.clientX, e.clientY);
  });

  const endJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null;
    joyKnob.style.transform = 'translate(-50%, -50%)';
    engine.virtualMove.x = 0;
    engine.virtualMove.y = 0;
  };
  joyBase.addEventListener('pointerup', endJoy);
  joyBase.addEventListener('pointercancel', endJoy);
}

// Mobile Big Right-Thumb Cast / Channel Button (supports hold for continuous hypnosis!)
if (mobileCastBtn) {
  mobileCastBtn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    engine.sound.unlock();
    if (engine.controllerForm === 'hypnotist' && engine.cameraMode === 'entity') {
      engine.isChanneling = true;
    }
    engine.triggerControllerAction();
  });
  const stopCast = () => {
    engine.isChanneling = false;
  };
  mobileCastBtn.addEventListener('pointerup', stopCast);
  mobileCastBtn.addEventListener('pointercancel', stopCast);
}

const mobileBowBtn = document.getElementById('mobile-bow-btn');
if (mobileBowBtn) {
  mobileBowBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.issueBehavior('bow_idle');
  });
}

const mobileTemptBtn = document.getElementById('mobile-tempt-btn');
if (mobileTemptBtn) {
  const allureCycle = ['pillar_sit', 'seduce_wave', 'arch_present', 'kneel_plead', 'tempt_sway'];
  let allureIdx = 0;
  mobileTemptBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.issueBehavior(allureCycle[allureIdx]);
    allureIdx = (allureIdx + 1) % allureCycle.length;
  });
}

if (mobileDaughterBtn) {
  mobileDaughterBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    engine.launchDaughterParasite();
  });
}

const btnFloatUp = document.getElementById('btn-float-up');
const btnFloatDown = document.getElementById('btn-float-down');
if (btnFloatUp && btnFloatDown) {
  const bindHold = (el, val) => {
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      engine.virtualFloat = val;
    });
    const end = () => {
      engine.virtualFloat = 0;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('pointerleave', end);
  };
  bindHold(btnFloatUp, 1);
  bindHold(btnFloatDown, -1);
}

// ==================== TOP BAR & TRANSFORM DOCK EVENTS ====================
document.querySelectorAll('.vessel-card').forEach((btn) => {
  btn.addEventListener('click', () => engine.possessVessel(Number(btn.dataset.possess)));
});

document.querySelectorAll('.cam-btn[data-cam]').forEach((btn) => {
  btn.addEventListener('click', () => engine.setCameraMode(btn.dataset.cam));
});

btnPointerLock.addEventListener('click', () => engine.togglePointerLock());
const btnLookBodyEl = document.getElementById('btn-look-body');
if (btnLookBodyEl) {
  btnLookBodyEl.addEventListener('click', () => engine.toggleLookAtBody());
}
document.getElementById('btn-reset-states').addEventListener('click', () => engine.resetAllStates());

const btnMuteDesktop = document.getElementById('btn-mute');
function handleMuteToggle() {
  const muted = engine.sound.toggleMute();
  const icon = muted ? '🔇' : '🔊';
  if (btnMuteDesktop) btnMuteDesktop.textContent = icon;
  if (btnMobileMute) btnMobileMute.textContent = icon;
}
if (btnMuteDesktop) btnMuteDesktop.addEventListener('click', handleMuteToggle);
if (btnMobileMute) btnMobileMute.addEventListener('click', handleMuteToggle);

document.querySelectorAll('.form-btn').forEach((btn) => {
  btn.addEventListener('click', () => engine.transformControllerForm(btn.dataset.form));
});

btnTriggerAction.addEventListener('click', () => engine.triggerControllerAction());
btnDaughterParasite.addEventListener('click', () => engine.launchDaughterParasite());

// ==================== DOMINION CONSOLE (DESKTOP SIDEBAR / MOBILE BOTTOM SHEET) ====================
const dominionPanel = document.getElementById('dominion-panel');
const btnTogglePanel = document.getElementById('btn-toggle-panel');

function setPanelOpen(open) {
  dominionPanel.classList.toggle('hidden', !open);
  if (btnTogglePanel) {
    btnTogglePanel.textContent = open ? '👑 收起支配台' : '👑 展开行为与心思支配台';
  }
  if (mobileSheetBackdrop) {
    mobileSheetBackdrop.classList.toggle('hidden', !(open && isMobileViewport()));
  }
}

if (btnTogglePanel) {
  btnTogglePanel.addEventListener('click', () => {
    setPanelOpen(dominionPanel.classList.contains('hidden'));
  });
}
if (btnMobilePanel) {
  btnMobilePanel.addEventListener('click', (e) => {
    e.stopPropagation();
    setPanelOpen(dominionPanel.classList.contains('hidden'));
  });
}
if (btnCloseSheet) {
  btnCloseSheet.addEventListener('click', (e) => {
    e.stopPropagation();
    setPanelOpen(false);
  });
}
if (mobileSheetBackdrop) {
  mobileSheetBackdrop.addEventListener('click', () => setPanelOpen(false));
}

document.querySelectorAll('.tgt-btn').forEach((btn) => {
  btn.addEventListener('click', () => engine.setCommandTarget(btn.dataset.target));
});

document.querySelectorAll('.outfit-btn[data-outfit]').forEach((btn) => {
  btn.addEventListener('click', () => engine.setVesselOutfit(btn.dataset.outfit));
});

document.querySelectorAll('.mind-btn').forEach((btn) => {
  btn.addEventListener('click', () => engine.imprintMindset(btn.dataset.mind));
});

domSlider.addEventListener('input', () => {
  const v = Number(domSlider.value);
  domVal.textContent = `${v}%`;
  engine.setDominationDepth(v / 100);
});

const thoughtInput = document.getElementById('thought-input');
function submitThought() {
  const txt = thoughtInput.value.trim();
  if (!txt) return;
  engine.injectCustomThought(txt);
  thoughtInput.value = '';
  if (isMobileViewport()) setPanelOpen(false);
}
document.getElementById('btn-inject').addEventListener('click', submitThought);
thoughtInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') submitThought();
});

document.querySelectorAll('.qt-chip').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.injectCustomThought(btn.dataset.qt);
    if (isMobileViewport()) setPanelOpen(false);
  });
});

document.querySelectorAll('.act-btn[data-act]').forEach((btn) => {
  btn.addEventListener('click', () => {
    engine.issueBehavior(btn.dataset.act);
    if (isMobileViewport()) setPanelOpen(false);
  });
});

document.querySelectorAll('.light-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.light-btn').forEach((b) => b.classList.toggle('active', b === btn));
    engine.setLightingPreset(btn.dataset.light);
  });
});

document.querySelectorAll('.perf-btn[data-quality]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.perf-btn[data-quality]').forEach((b) => b.classList.toggle('active', b === btn));
    engine.setQualityPreset(btn.dataset.quality);
  });
});

document.getElementById('chk-thoughts').addEventListener('change', (e) => {
  engine.setThoughtsVisible(e.target.checked);
});

document.getElementById('chk-strings').addEventListener('change', (e) => {
  engine.setStringsVisible(e.target.checked);
});

const btnImportVrm = document.getElementById('btn-import-vrm');
const vrmFileInput = document.getElementById('vrm-file-input');
if (btnImportVrm && vrmFileInput) {
  btnImportVrm.addEventListener('click', () => vrmFileInput.click());
  vrmFileInput.addEventListener('change', () => {
    if (vrmFileInput.files && vrmFileInput.files[0]) {
      engine.loadCustomVrmFile(vrmFileInput.files[0]);
      vrmFileInput.value = '';
    }
  });
}
