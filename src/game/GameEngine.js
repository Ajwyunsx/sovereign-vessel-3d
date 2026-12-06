import * as THREE from 'three';
import { CHARACTER_ROSTER } from './character/AnimeCharacterRig.js';
import { VrmCharacterRig } from './character/VrmCharacterRig.js';
import { OUTFIT_META } from './character/VrmOutfitStyler.js';
import { SalonBuilder } from './world/SalonBuilder.js';
import { VfxManager } from './vfx/VfxManager.js';
import { FirstPersonControllerRig } from './vfx/FirstPersonControllerRig.js';
import { SoundEngine } from './audio/SoundEngine.js';

const VESSEL_ORDER = ['maid', 'nurse', 'jk', 'a2', 'a4', 'a7', 'a8', 'a9'];

const DEFAULT_VRM_URLS = {
  maid: './assets/models/maid.vrm?v=3',
  nurse: './assets/models/nurse.vrm?v=3',
  jk: './assets/models/jk.vrm?v=3',
  a2: './assets/models/a2.vrm?v=1',
  a4: './assets/models/a4.vrm?v=1',
  a7: './assets/models/a7.vrm?v=1',
  a8: './assets/models/a8.vrm?v=1',
  a9: './assets/models/a9.vrm?v=1'
};

const MINDSET_LABELS = {
  devoted: '🎀 绝对顺从',
  shy: '😳 羞怯动摇',
  tsundere: '✨ 傲娇沦陷',
  trance: '🌀 恍惚人偶',
  eager: '👑 主动侍奉'
};

const STATE_LABELS = {
  normal: '',
  hypno: '🌀 已深度催眠',
  tendril: '🦑 暗影触手支配',
  zombie: '🧟 幽冥僵尸感染',
  parasite: '🧬 星界寄生控制'
};

const FORM_INFO = {
  soul: {
    name: '👻 灵枢附身本体',
    actionLabel: '灵魂附身夺舍',
    color: '#e040fb',
    tip: '第一视角附身中：WASD 行走 · 拖动环视 · 低头看自己身体 · 抬头照全身镜 · 按 E 灵魂跃迁附身他人'
  },
  hypnotist: {
    name: '🌀 催眠师本体',
    actionLabel: '释放催眠螺旋光波',
    color: '#ff66e0',
    tip: '你已化身【催眠师】：走近女生面向她，按住 [E] 或 [右键] 投射旋转催眠光波，使其进入弯腰服从！'
  },
  tendril: {
    name: '🦑 暗影触手本体',
    actionLabel: '暗影触手缠绕支配',
    color: '#a84dff',
    tip: '你已化身【暗影触手】：走近女生按 [E] 或 [右键] 伸出暗影触手缠绕操控她，再按 [1-8] 可融身第一视角！'
  },
  zombie: {
    name: '🧟 幽冥感染源本体',
    actionLabel: '扩散幽冥僵尸感染',
    color: '#34f5b8',
    tip: '你已化身【幽冥感染源】：靠近女生按 [E] 或 [右键] 释放感染雾将其转化，已感染者还会自动去感染其他人！'
  },
  parasite: {
    name: '🧬 星界寄生体本体',
    actionLabel: '寄生侵入神经接管',
    color: '#22eeff',
    tip: '你已缩小化身为【星界寄生体】：低空游走（空格上升/Shift下降），贴近女生按 [E] 直接寄生接管她的第一视角！'
  }
};

/**
 * Pure First-Person Possession, Controller Transformation & Mind/Behavior Dominion Engine.
 * Supports becoming 5 distinct First-Person Controller Forms:
 * - soul (灵枢附身)
 * - hypnotist (催眠师 — First-Person spinning hypno pendulum projecting spiral waves!)
 * - tendril (暗影触手本体 — 4 living 3D FPS shadow tendrils coiling & puppeteering girls!)
 * - zombie (幽冥感染源 — Spectral emerald infection mist & chain-spreading undead girls!)
 * - parasite (星界寄生体 — Shrunken low-gliding bioluminescent parasite latching into her body + Hive Mind!)
 */
export class GameEngine {
  constructor(canvas, uiHooks = {}) {
    this.canvas = canvas;
    this.ui = uiHooks;

    this.mode = 'title'; // 'title' | 'play'
    this.cameraMode = 'fp'; // 'fp' (inside girl's eyes) | 'entity' (transformed into controller!) | 'tp' (3rd-person orbit) | 'spirit'
    this.controllerForm = 'soul'; // 'soul' | 'hypnotist' | 'tendril' | 'zombie' | 'parasite'
    this.elapsed = 0;

    // Active Vessel & Targeting
    this.activeVesselIndex = 0;
    this.commandTarget = 'self'; // 'self' | 'maid' | 'nurse' | 'jk' | 'a2' | 'a4' | 'a7' | 'a8' | 'a9' | 'all'
    this.lookedAtVesselIdx = -1;

    // First-Person Inside-Girl Angles
    this.fpYaw = Math.PI;
    this.fpPitch = -0.04;
    this._targetFpPitch = null; // Smooth one-tap look-down-at-body/legs glide target

    // Controller Entity Free-Roam Position & Angles (when transformed into Hypnotist/Tendril/Zombie/Parasite!)
    this.entityPos = new THREE.Vector3(0, 1.56, 0.25);
    this.entityYaw = Math.PI;
    this.entityPitch = -0.06;

    // 3rd-Person Close-Up Orbit
    this.tpYaw = 0.15;
    this.tpPitch = 0.08;
    this.tpDist = 2.45;
    this.tpTargetY = 1.04;

    // Cinematic Soul-Leap / Parasite-Latch Flight & Distinct Per-Control Process Sequences
    this.soulFlight = null;
    this.captureSeqs = [];

    // Interactive Channeling (Holding E or Right-Click while in Controller Form!)
    this.isChanneling = false;
    this._channelVfxTimer = 0;
    this._zombieSpreadTimer = 0;

    // Drag / Pointer-Lock / Multi-Touch Look & Virtual Joystick State
    this.isDragging = false;
    this.lookPointerId = null;
    this.activePointers = new Map();
    this.prevPinchDist = null;
    this.isPointerLocked = false;
    this.lastMouse = { x: 0, y: 0 };
    this.keys = new Set();
    this.virtualMove = { x: 0, y: 0 }; // x: strafe (-1..1), y: forward (-1..1)
    this.virtualFloat = 0; // -1 | 0 | 1 for mobile Parasite/Spirit vertical glide

    this.showStrings = true;
    this.showThoughts = true;
    this.autoSpreadZombie = true;

    // Performance & Staged VRM Streaming State
    this.isMobile = window.innerWidth <= 960 || navigator.maxTouchPoints > 0;
    this.qualityPreset = 'balanced'; // 'turbo' | 'balanced' | 'high'
    this._autoPixelCap = this.isMobile ? 1.25 : 1.5;
    this._fpsFrames = 0;
    this._fpsWindow = 0;
    this._currentFps = 60;
    this._lowFpsStreak = 0;
    this._bubbleUpdateAccum = 0;
    this._vrmQueue = [];
    this._vrmActiveLoads = 0;
    this._vrmLoadedCount = 0;
    this._vrmTotalCount = VESSEL_ORDER.length;
    this._tmpCamDir = new THREE.Vector3();
    this._tmpChestPos = new THREE.Vector3();
    this._tmpToV = new THREE.Vector3();
    this._tmpHeadTop = new THREE.Vector3();
    this._tmpTitleCam = new THREE.Vector3();

    this._initRenderer();
    this._initSalonAndGirls();
    this._bindInputs();
    this._setupTitleShowcase();
    this._startVrmLoadingQueue();

    this._lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _initRenderer() {
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.02, 85);
    this.camera.position.set(0, 1.45, 2.9);
    // Enable default + VRM per-vessel head layers (10..17) + firstPersonOnly (9)
    this.camera.layers.enable(0);
    this.camera.layers.enable(9);
    for (let layer = 10; layer <= 17; layer++) {
      this.camera.layers.enable(layer);
    }
    this.scene.add(this.camera);

    // First-Person 3D Controller Viewmodels attached directly to camera!
    this.fpRig = new FirstPersonControllerRig(this.camera);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isMobile,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this._autoPixelCap));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;

    window.addEventListener('resize', () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
  }

  _initSalonAndGirls() {
    this.salon = new SalonBuilder(this.scene);
    this.salon.setPerformancePreset(this.qualityPreset);
    this.vfx = new VfxManager(this.scene);
    this.sound = new SoundEngine();

    this.vessels = VESSEL_ORDER.map((id, idx) => {
      // Construct immediately with null URL; staged priority queue streams real VRMs smoothly (concurrency = 2)!
      const rig = new VrmCharacterRig(id, idx, null);
      this.scene.add(rig.root);
      const thoughts = CHARACTER_ROSTER[id].mindsets.devoted;
      return {
        id,
        index: idx,
        rig,
        pos: rig.root.position,
        yaw: 0,
        isPossessed: idx === 0,
        waypoint: null,
        targetFaceYaw: null,
        zombieAttack: null,
        zombieHuntCooldown: 0,
        catwalkAngle: idx * 2.1,
        catwalking: false,
        following: false,
        seatedPillarIdx: -1,
        blissHeartTimer: 1.2 + idx * 0.7,
        currentThought: thoughts[0],
        thoughtTimer: 3.5 + idx * 1.8
      };
    });
  }

  _startVrmLoadingQueue() {
    this._vrmQueue = [...VESSEL_ORDER];
    this._notifyPerf();
    this._pumpVrmQueue();
  }

  prioritizeVessel(charId) {
    const idx = this._vrmQueue.indexOf(charId);
    if (idx > 0) {
      this._vrmQueue.splice(idx, 1);
      this._vrmQueue.unshift(charId);
    }
  }

  _pumpVrmQueue() {
    const MAX_CONCURRENT = 2;
    while (this._vrmActiveLoads < MAX_CONCURRENT && this._vrmQueue.length > 0) {
      const id = this._vrmQueue.shift();
      const v = this.vessels.find((x) => x.id === id);
      if (!v || v.rig.loaded) continue;
      this._vrmActiveLoads++;
      v.rig
        .loadVrmFromUrl(DEFAULT_VRM_URLS[id])
        .then(() => {
          this._vrmLoadedCount++;
          this._notifyPerf();
        })
        .finally(() => {
          this._vrmActiveLoads--;
          // Yield one animation frame so CPU parsing/styling never causes multi-frame hitches!
          requestAnimationFrame(() => this._pumpVrmQueue());
        });
    }
  }

  setQualityPreset(preset = 'balanced') {
    this.qualityPreset = preset;
    if (preset === 'high') {
      this._autoPixelCap = this.isMobile ? 1.75 : 2.0;
    } else if (preset === 'turbo') {
      this._autoPixelCap = 1.0;
    } else {
      this._autoPixelCap = this.isMobile ? 1.25 : 1.5;
    }
    this._lowFpsStreak = 0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this._autoPixelCap));
    this.salon.setPerformancePreset(preset);
    this._notifyPerf();
    const label = preset === 'high' ? '💎 高清画质' : preset === 'turbo' ? '⚡ 极速流畅' : '✨ 智能均衡';
    this._toast(`⚡ 已切换画质模式：${label}`, '#ffd978');
  }

  _notifyPerf() {
    if (this.ui.updatePerf) {
      this.ui.updatePerf({
        fps: this._currentFps,
        loaded: this._vrmLoadedCount,
        total: this._vrmTotalCount,
        qualityPreset: this.qualityPreset
      });
    }
  }

  async loadCustomVrmFile(file) {
    if (!file) return;
    const targets = this._resolveCommandTargets();
    const target = targets[0];
    const url = URL.createObjectURL(file);
    this._toast(`⏳ 正在加载本地 VRM 模型替换【${target.rig.config.shortLabel}】...`, '#ffd978');
    const ok = await target.rig.loadVrmFromUrl(url, { isCustomUpload: true });
    URL.revokeObjectURL(url);
    if (ok) {
      this.sound.playPossess();
      this.vfx.spawnShockwave(target.pos, target.rig.config.dominationColor, 3.2, 0.45);
      this._toast(`✨ 成功替换为自定义 VRM 模型 → 【${target.rig.config.shortLabel}】！`, target.rig.config.accentColor);
    } else {
      this._toast('未能解析该 .vrm 文件，请确认是有效的 VRM 0.x / 1.0 模型', '#ff5296');
    }
  }

  _setupTitleShowcase() {
    // 2 staggered royal rows so all 8 real VRM heroines fit gracefully in the title frame!
    const spots = [
      { x: -1.55, z: -1.55, yaw: 0.22 },
      { x: -0.52, z: -1.42, yaw: 0.08 },
      { x: 0.52, z: -1.42, yaw: -0.08 },
      { x: 1.55, z: -1.55, yaw: -0.22 },
      { x: -2.25, z: -2.35, yaw: 0.30 },
      { x: -0.88, z: -2.30, yaw: 0.12 },
      { x: 0.88, z: -2.30, yaw: -0.12 },
      { x: 2.25, z: -2.35, yaw: -0.30 }
    ];
    this.vessels.forEach((v, i) => {
      const sp = spots[i] || spots[0];
      v.pos.set(sp.x, 0, sp.z);
      v.yaw = sp.yaw;
      v.rig.root.rotation.y = v.yaw;
      v.rig.setHeadVisible(true);
      v.rig.setDominationTarget(0.72);
      v.rig.setPose('idle');
    });
    this.salon.applyLightingPreset('salon');
  }

  startGame(initialCharId = 'maid', initialForm = 'soul') {
    this.sound.unlock();
    this.mode = 'play';
    this.captureSeqs = [];
    this.soulFlight = null;
    const startIdx = Math.max(0, VESSEL_ORDER.indexOf(initialCharId));
    const others = VESSEL_ORDER.map((_, idx) => idx).filter((i) => i !== startIdx);

    if (initialForm === 'soul') {
      // Drop straight into First-Person Eyes facing the Full-Length Mirror!
      const mainV = this.vessels[startIdx];
      mainV.pos.set(0.0, 0, -3.15);
      mainV.yaw = Math.PI;
      mainV.rig.root.rotation.y = mainV.yaw;
      mainV.waypoint = null;
      mainV.catwalking = false;

      const companionSpots = [
        { x: -1.18, z: -2.45, yaw: Math.PI * 0.82 },
        { x: 1.18, z: -2.45, yaw: -Math.PI * 0.82 },
        { x: -2.28, z: -1.95, yaw: Math.PI * 0.70 },
        { x: 2.28, z: -1.95, yaw: -Math.PI * 0.70 },
        { x: -3.22, z: -1.25, yaw: Math.PI * 0.56 },
        { x: 3.22, z: -1.25, yaw: -Math.PI * 0.56 },
        { x: 0.0, z: -1.55, yaw: Math.PI }
      ];
      others.forEach((vIdx, oi) => {
        const c = this.vessels[vIdx];
        const sp = companionSpots[oi] || companionSpots[0];
        c.pos.set(sp.x, 0, sp.z);
        c.yaw = sp.yaw;
        c.rig.root.rotation.y = c.yaw;
      });

      this.vessels.forEach((v, idx) => {
        v.isPossessed = idx === startIdx;
        v.waypoint = null;
        v.catwalking = false;
        v.following = false;
        v.seatedPillarIdx = -1;
        v.targetFaceYaw = null;
        v.rig.setControlState('normal');
        v.rig.setPose('idle');
        v.rig.setDominationTarget(idx === startIdx ? 0.88 : 0.65);
      });

      this.activeVesselIndex = startIdx;
      this.controllerForm = 'soul';
      this.cameraMode = 'fp';
      this.fpYaw = Math.PI;
      this.fpPitch = -0.03;
      this.commandTarget = 'self';

      this.sound.playPossess();
      this.vfx.spawnShockwave(mainV.pos, mainV.rig.config.dominationColor, 3.6, 0.48);
      this._showDialogue(mainV.rig.config.shortLabel, mainV.rig.config.possessLine, mainV.rig.config.accentColor);
      this._toast(`👁️ 已第一视角附身【${mainV.rig.config.shortLabel}】！抬头照全身镜，右侧衣柜可实时换装`, mainV.rig.config.accentColor);
      this._pushHud();
    } else {
      // Arrange all 8 heroines in a graceful 2-tier crescent facing you with all 8 White Marble Pillar Seats nearby!
      const spots = [
        { x: -1.55, z: -2.25, yaw: 0.22 },
        { x: -0.52, z: -2.42, yaw: 0.08 },
        { x: 0.52, z: -2.42, yaw: -0.08 },
        { x: 1.55, z: -2.25, yaw: -0.22 },
        { x: -2.65, z: -1.80, yaw: 0.36 },
        { x: 2.65, z: -1.80, yaw: -0.36 },
        { x: -1.15, z: -1.30, yaw: 0.16 },
        { x: 1.15, z: -1.30, yaw: -0.16 }
      ];
      this.vessels.forEach((v, i) => {
        const sp = spots[i] || spots[0];
        v.pos.set(sp.x, 0, sp.z);
        v.yaw = sp.yaw;
        v.rig.root.rotation.y = v.yaw;
        v.isPossessed = false;
        v.rig.setControlState('normal');
        v.rig.setPose('idle');
        v.waypoint = null;
        v.catwalking = false;
        v.following = false;
        v.seatedPillarIdx = -1;
        v.targetFaceYaw = null;
      });
      this.entityPos.set(0, 1.56, 1.88);
      this.entityYaw = Math.PI;
      this.entityPitch = -0.06;
      this.transformControllerForm(initialForm);
    }
  }

  /**
   * CORE NEW MECHANIC: Transform YOURSELF into one of the 5 Controller Entities!
   * ('soul' | 'hypnotist' | 'tendril' | 'zombie' | 'parasite')
   */
  transformControllerForm(form) {
    if (this.mode !== 'play') return;
    this.sound.unlock();
    this.controllerForm = form;
    this.isChanneling = false;

    const info = FORM_INFO[form] || FORM_INFO.soul;

    if (form === 'soul') {
      // Re-enter First-Person Possession of active girl!
      this.possessVessel(this.activeVesselIndex);
      return;
    }

    // Step out into First-Person Controller Entity View so YOU physically become the controller!
    const active = this.vessels[this.activeVesselIndex];
    if (this.cameraMode !== 'entity') {
      const fwd = new THREE.Vector3(Math.sin(active.yaw), 0, Math.cos(active.yaw));
      this.entityPos.copy(active.pos).addScaledVector(fwd, 2.0);
      this._clampSalon(this.entityPos);
      // Face straight back at the girl so you can immediately hypnotize / tendril / infect / parasitize her!
      const dx = active.pos.x - this.entityPos.x;
      const dz = active.pos.z - this.entityPos.z;
      this.entityYaw = Math.atan2(dx, dz);
      this.entityPitch = form === 'parasite' ? 0.16 : -0.06;
    }

    // Parasite shrinks down to dramatic low hovering height (0.72m)! Others stand at commanding eye height (1.56m)!
    this.entityPos.y = form === 'parasite' ? 0.72 : 1.58;
    this.cameraMode = 'entity';
    this.vessels.forEach((v) => (v.isPossessed = false));

    // Tailor lighting atmosphere slightly for immersive mood
    if (form === 'zombie') this.salon.applyLightingPreset('moonlight');
    else if (form === 'tendril') this.salon.applyLightingPreset('moonlight');
    else if (this.salon.currentPreset === 'moonlight') this.salon.applyLightingPreset('salon');

    if (form === 'hypnotist') this.sound.playHypnoPulse();
    else if (form === 'tendril') this.sound.playTendrilCoil();
    else if (form === 'zombie') this.sound.playZombieInfect();
    else if (form === 'parasite') this.sound.playParasiteLatch();

    if (this.ui.triggerPossessFlash) {
      this.ui.triggerPossessFlash(info.color);
    }
    this._toast(`⚡ 已变身为【${info.name}】— 走近女生按 [E] 或 [右键] 亲自支配她！`, info.color);
    this._pushHud();
  }

  /**
   * Executes the active Controller Form's signature action on the looked-at (or closest) girl!
   */
  triggerControllerAction(explicitIdx = -1) {
    if (this.mode !== 'play') return;
    this.sound.unlock();

    // Find target girl: looked-at first, otherwise closest other girl within 5.5m
    let targetIdx = explicitIdx !== -1 ? explicitIdx : this.lookedAtVesselIdx;
    if (targetIdx === -1) {
      let bestD = 5.5;
      for (const v of this.vessels) {
        if (v.isPossessed && this.cameraMode === 'fp') continue;
        const d = v.pos.distanceTo(this.camera.position);
        if (d < bestD) {
          bestD = d;
          targetIdx = v.index;
        }
      }
    }

    // If the player is directly possessing an infected Zombie girl in FP/TP, pressing [E] / Right-Click
    // unleashes her fierce Zombie Lunge & Claw-Infection Attack directly!
    const active = this.vessels[this.activeVesselIndex];
    if (
      active &&
      active.rig.controlState === 'zombie' &&
      (this.cameraMode === 'fp' || this.cameraMode === 'tp') &&
      (this.controllerForm === 'soul' || this.controllerForm === 'zombie')
    ) {
      let biteTarget = null;
      if (targetIdx !== -1 && targetIdx !== this.activeVesselIndex && this.vessels[targetIdx].rig.controlState !== 'zombie') {
        biteTarget = this.vessels[targetIdx];
      } else {
        // Auto-target nearest uninfected girl within lunge reach in front!
        let bestD = 2.6;
        for (const o of this.vessels) {
          if (o === active || o.rig.controlState === 'zombie') continue;
          const d = active.pos.distanceTo(o.pos);
          if (d < bestD) {
            bestD = d;
            biteTarget = o;
          }
        }
      }
      this._startZombieAttack(active, biteTarget);
      return;
    }

    if (this.controllerForm === 'soul') {
      if (targetIdx !== -1) this.possessVessel(targetIdx);
      else this.possessVessel((this.activeVesselIndex + 1) % this.vessels.length);
      return;
    }

    if (targetIdx === -1) {
      this._toast('请走近并看向任意一位女生，再按 [E] 或 [右键] 施加支配！', '#ffd978');
      return;
    }

    const v = this.vessels[targetIdx];
    const fromPos = this.camera.position.clone().add(new THREE.Vector3(0, -0.15, 0));
    const eyePos = v.rig.getEyeWorldPosition();
    this.fpRig.triggerLunge();

    if (this.controllerForm === 'hypnotist') {
      this._applyHypnosisToVessel(v, 48, fromPos, eyePos);
    } else if (this.controllerForm === 'tendril') {
      this._applyTendrilToVessel(v, fromPos, eyePos);
    } else if (this.controllerForm === 'zombie') {
      this._applyZombieToVessel(v, fromPos, eyePos, true, true);
    } else if (this.controllerForm === 'parasite') {
      this._applyParasiteToVessel(v, fromPos, eyePos, true, false);
    }
  }

  _cancelCaptureFor(v, types = null) {
    this.captureSeqs = this.captureSeqs.filter((seq) => {
      if (seq.vessel !== v) return true;
      if (types && !types.includes(seq.type)) return true;
      return false;
    });
  }

  _startCaptureSequence(vessel, type, duration, cues = [], onComplete = null) {
    this._cancelCaptureFor(vessel);
    this.captureSeqs.push({
      vessel,
      type,
      timer: 0,
      duration,
      cues: cues.map((c) => ({ ...c, fired: false })),
      onComplete
    });
  }

  _applyHypnosisToVessel(v, amount, fromPos, eyePos) {
    this.sound.playHypnoPulse();
    this.fpRig.triggerProcessChannel(1.05);
    this.vfx.spawnHypnoWave(fromPos, eyePos, '#ff66e0', 0.48);
    this.vfx.spawnHypnoWave(fromPos, eyePos, '#ffd978', 0.62);

    // Girl stops in her tracks, shivers in trance, and smoothly turns to stare right into your pendulum!
    v.waypoint = null;
    v.catwalking = false;
    v.following = false;
    v.rig.triggerObeyJolt(1.15);
    const dx = this.camera.position.x - v.pos.x;
    const dz = this.camera.position.z - v.pos.z;
    v.targetFaceYaw = Math.atan2(dx, dz);

    const launchHypnoFallProcess = () => {
      this.fpRig.triggerProcessChannel(2.20);
      v.rig.setControlState('hypno', true);
      v.rig.mindset = 'trance';
      v.rig.customThought = null;
      v.rig.setPose('hypno_capture');
      const pool = v.rig.config.stateThoughts.hypno;
      v.currentThought = pool[Math.floor(Math.random() * pool.length)];
      v.thoughtTimer = 10.5;

      this.vfx.spawnSpiralRingBurst(eyePos, '#ff66e0', 3);
      this.vfx.spawnAscendAuraRing(v.pos, '#ffd978', 0.90, 0.14, 1.56, 0.56);

      this._startCaptureSequence(v, 'hypno', 2.20, [
        {
          at: 0.40,
          fn: () => {
            const origin = this.camera.position.clone().add(new THREE.Vector3(0, -0.14, 0));
            this.vfx.spawnHypnoWave(origin, v.rig.getEyeWorldPosition(), '#ff66e0', 0.50);
            this.vfx.spawnAscendAuraRing(v.pos, '#ff66e0', 0.85, 1.48, 0.18, 0.52);
          }
        },
        {
          at: 0.85,
          fn: () => {
            // Melting resistance phase!
            const origin = this.camera.position.clone().add(new THREE.Vector3(0, -0.14, 0));
            this.sound.playHypnoPulse();
            this.vfx.spawnHypnoWave(origin, v.rig.getEyeWorldPosition(), '#ffd978', 0.52);
            this.vfx.spawnSpiralRingBurst(v.rig.getEyeWorldPosition(), '#ffd978', 3);
            this.vfx.spawnShockwave(v.pos, '#ff66e0', 3.4, 0.52);
            this._showDialogue(v.rig.config.shortLabel, '「哈啊……反抗的念头全融化了……身体好软好热……」', '#ff9ae8');
          }
        },
        {
          at: 1.52,
          fn: () => {
            // PAIN -> RADIANT HAPPY SMILE COMPLETION MOMENT!
            this.sound.playPossess();
            this.vfx.spawnDesireHearts(v.pos, 14);
            this.vfx.spawnSovereignPillar(v.pos, '#ffd978', 1.0, 0.58);
            this.vfx.spawnAscendAuraRing(v.pos, '#ff66e0', 0.78, 0.14, 1.48, 0.62);
            this._toast(`💖 催眠控制完成！${v.rig.config.shortLabel} 展露开心微笑，正前往白玉光柱享受坐姿！`, '#ff66e0');
            this._showDialogue(v.rig.config.shortLabel, '「嘻……不痛了……满脑子都是主人，好开心想去坐上白玉光柱为您侍奉♥」', '#ff88e6');
          }
        }
      ], () => {
        if (!v.isPossessed) this._sendVesselToWhitePillar(v, true);
      });

      this._toast(`🌀 催眠侵入中 → 【${v.rig.config.shortLabel}】正在痛苦挣扎抵抗摆锤……`, '#ff66e0');
      this._showDialogue(v.rig.config.shortLabel, '「呜啊……头好晕好痛……不要再晃那个摆锤了……别钻进我脑海里……」', '#ff88e6');
    };

    if (v.rig.controlState !== 'hypno') {
      v.rig.controlProgress = Math.min(100, v.rig.controlProgress + amount);
      v.rig.setDominationTarget(Math.max(v.rig.targetDomination, v.rig.controlProgress / 100));
      if (v.rig.controlProgress >= 100) {
        launchHypnoFallProcess();
      } else {
        v.rig.setPose('hypno_sinking');
        this.vfx.spawnAscendAuraRing(v.pos, '#ff66e0', 0.75, 0.25, 1.45, 0.50);
        this._toast(`🌀 摆锤催眠加深中 → ${v.rig.config.name} (${Math.round(v.rig.controlProgress)}%) · 正在痛苦挣扎`, '#ffd978');
        this._showDialogue(v.rig.config.shortLabel, '「唔……头好晕、眼睛移不开了……不要控制我……」', '#ff99ec');
      }
    } else {
      launchHypnoFallProcess();
    }
    this._pushHud();
  }

  _applyTendrilToVessel(v, fromPos, eyePos) {
    this.sound.playTendrilCoil();
    this.fpRig.triggerProcessChannel(2.05);

    v.waypoint = null;
    v.catwalking = false;
    v.following = false;
    v.rig.triggerObeyJolt(1.35);
    const dx = this.camera.position.x - v.pos.x;
    const dz = this.camera.position.z - v.pos.z;
    v.targetFaceYaw = Math.atan2(dx, dz);

    // Phase 1 VFX: Multiple writhing shadow-tendril lashes shooting out around her legs, waist & ribs!
    const waistPos = v.pos.clone().add(new THREE.Vector3(0, 0.95, 0));
    const chestPos = v.pos.clone().add(new THREE.Vector3(0, 1.24, 0));
    const anklePos = v.pos.clone().add(new THREE.Vector3(0, 0.35, 0));
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.vfx.spawnTendrilLash(fromPos.clone().addScaledVector(camRight, -0.35), waistPos, '#9d2eff', 1.15);
    this.vfx.spawnTendrilLash(fromPos.clone().addScaledVector(camRight, 0.35), chestPos, '#ff3ce0', 1.15);
    this.vfx.spawnTendrilLash(fromPos.clone().add(new THREE.Vector3(0, -0.22, 0)), anklePos, '#7b1fe8', 1.05);
    this.vfx.spawnShockwave(v.pos, '#a84dff', 3.4, 0.52);

    // Launch the 2.15s Shadow Tendril Coil -> 25cm Levitation Arch En Pointe -> Velvet Touchdown animation!
    v.rig.setDominationTarget(0.95);
    v.rig.setPose('tendril_bind');
    v.rig.customThought = null;
    const pool = v.rig.config.stateThoughts.tendril;
    v.currentThought = pool[Math.floor(Math.random() * pool.length)];
    v.thoughtTimer = 10.5;

    this._startCaptureSequence(
      v,
      'tendril',
      2.35,
      [
        {
          at: 0.62,
          fn: () => {
            // Levitation surge! Painful struggle melts into suspended mid-air yearning!
            const curFrom = this.camera.position.clone().add(new THREE.Vector3(0, -0.15, 0));
            this.sound.playTendrilCoil();
            this.vfx.spawnTendrilLash(curFrom, v.pos.clone().add(new THREE.Vector3(0, 1.22, 0)), '#c24dff', 0.95);
            this.vfx.spawnAscendAuraRing(v.pos, '#a84dff', 0.95, 0.15, 1.68, 0.54);
            this.vfx.spawnShockwave(v.pos, '#ff48e2', 3.6, 0.52);
            this._showDialogue(
              v.rig.config.shortLabel,
              '「唔哈……触手把我托到半空了……痛感全变成滚烫的酥麻了……」',
              '#d488ff'
            );
          }
        },
        {
          at: 1.18,
          fn: () => {
            this.vfx.spawnAscendAuraRing(v.pos, '#ff48e2', 0.80, 0.35, 1.72, 0.50);
            this.vfx.spawnHitSparks(v.pos.clone().add(new THREE.Vector3(0, 1.32, 0)), '#d870ff', 14);
          }
        },
        {
          at: 1.66,
          fn: () => {
            // PAIN -> RADIANT HAPPY SMILE COMPLETION MOMENT ON TOUCHDOWN!
            this.sound.playPossess();
            v.rig.setControlState('tendril', true);
            this.vfx.spawnDesireHearts(v.pos, 14);
            this.vfx.spawnShockwave(v.pos, '#ff52b8', 3.0, 0.45);
            this._toast(`💖 触手束缚完成！${v.rig.config.shortLabel} 转为迷醉开心微笑，彻底臣服！`, '#d488ff');
            this._showDialogue(
              v.rig.config.shortLabel,
              '「嗯哼♥ 原来被暗影触手紧紧抱住这么舒服……好开心，请尽情支配我吧~」',
              '#e08cff'
            );
            this._pushHud();
          }
        }
      ],
      () => {
        if (v.rig.controlState !== 'tendril') {
          v.rig.setControlState('tendril', true);
          this._pushHud();
        }
        if (!v.isPossessed) this._sendVesselToWhitePillar(v, true);
      }
    );

    this._toast(`🦑 暗影触手缠绕中 → 【${v.rig.config.shortLabel}】正在痛苦挣扎，即将悬空沦陷……`, '#c07aff');
    this._showDialogue(v.rig.config.shortLabel, '「呀啊！好紧、好痛……触手缠住脚踝和腰了……快放开我！」', '#c07aff');
    this._pushHud();
  }

  /**
   * Launches a fierce 3-phase Zombie Pounce / Double Claw-Grab & Bite Infection Attack!
   * Actual infection strikes cleanly at peak lunge impact (0.42s) with X-claw slash VFX + victim stagger!
   */
  _startZombieAttack(attacker, targetVessel = null) {
    if (!attacker || attacker.zombieAttack) return;
    attacker.waypoint = null;
    attacker.catwalking = false;
    attacker.following = false;
    attacker.rig.moveSpeed = 0;

    if (targetVessel) {
      const dx = targetVessel.pos.x - attacker.pos.x;
      const dz = targetVessel.pos.z - attacker.pos.z;
      attacker.yaw = Math.atan2(dx, dz);
      attacker.rig.root.rotation.y = attacker.yaw;
    }

    attacker.rig.setPose('zombie_attack');
    attacker.zombieAttack = {
      target: targetVessel,
      timer: 0,
      duration: 1.15,
      hitApplied: false
    };

    if (targetVessel) {
      this._toast(`🧟 【${attacker.rig.config.name}】正扑向【${targetVessel.rig.config.name}】发动感染扑咬！`, '#ff486c');
    }
  }

  _applyZombieToVessel(v, fromPos, eyePos, playBittenAnim = true, fromPlayerZombie = false) {
    this.sound.playZombieInfect();
    if (fromPlayerZombie) {
      this.fpRig.triggerProcessChannel(1.85);
      // Player-cast Zombie Infection unleashes visceral X-shaped crimson/emerald viral slashes across target!
      const slashYaw = Math.atan2(v.pos.x - fromPos.x, v.pos.z - fromPos.z);
      this.vfx.spawnSlashArc(v.pos, slashYaw, { color: '#ff2850', radius: 1.05, thickness: 0.22, tiltZ: 0.45, duration: 0.34, sweepAngle: Math.PI * 0.9 });
      this.vfx.spawnSlashArc(v.pos, slashYaw, { color: '#34f5b8', radius: 0.96, thickness: 0.18, tiltZ: -0.45, duration: 0.36, sweepAngle: Math.PI * 0.85 });
    }
    this.vfx.spawnPossessionBeam(fromPos, eyePos, '#34f5b8', 0.48);
    this.vfx.spawnShockwave(v.pos, '#ff3258', 3.4, 0.45);
    this.vfx.spawnShockwave(v.pos, '#34f5b8', 4.4, 0.58);
    this.vfx.spawnSovereignPillar(v.pos, '#34f5b8', 1.15, 0.58);
    this.vfx.spawnHitSparks(eyePos, '#ff3258', 18);
    this.vfx.spawnAscendAuraRing(v.pos, '#ff3258', 0.85, 0.14, 1.56, 0.56);

    v.waypoint = null;
    v.catwalking = false;
    v.following = false;
    v.zombieAttack = null;
    v.zombieHuntCooldown = 2.45; // Let her finish full 2.25s pain -> happy viral awakening before hunting!
    const dx = fromPos.x - v.pos.x;
    const dz = fromPos.z - v.pos.z;
    v.targetFaceYaw = Math.atan2(dx, dz);

    v.rig.setControlState('zombie', true);
    if (playBittenAnim) {
      v.rig.setPose('zombie_bitten');
    }
    v.rig.customThought = null;
    const pool = v.rig.config.stateThoughts.zombie;
    v.currentThought = pool[Math.floor(Math.random() * pool.length)];
    v.thoughtTimer = 10.5;

    this._startCaptureSequence(v, 'zombie', 2.25, [
      {
        at: 0.90,
        fn: () => {
          this.vfx.spawnAscendAuraRing(v.pos, '#34f5b8', 0.90, 0.12, 1.58, 0.54);
          this._showDialogue(v.rig.config.shortLabel, '「哈啊……身体冰冷褪灰，心底却燃起滚烫的渴望……」', '#ff6685');
        }
      },
      {
        at: 1.62,
        fn: () => {
          // PAIN -> RADIANT CRIMSON HAPPY SMILE COMPLETION MOMENT!
          this.sound.playZombieInfect();
          this.vfx.spawnDesireHearts(v.pos, 12);
          this.vfx.spawnAscendAuraRing(v.pos, '#ff3258', 0.78, 0.20, 1.58, 0.50);
          this.vfx.spawnHitSparks(v.rig.getEyeWorldPosition(), '#ff3258', 14);
          this._toast(`💖 僵尸感染控制完成！${v.rig.config.shortLabel} 痛苦消散，红眼展露沉醉甜笑！`, '#34f5b8');
          this._showDialogue(v.rig.config.shortLabel, '「嘻嘻♥ 不痛了呢……红瞳里只映着主人，好开心成为您的专属僵尸娘~」', '#ff6685');
        }
      }
    ]);

    this._toast(`🧟 病毒感染侵入中 → 【${v.rig.config.shortLabel}】剧痛挣扎、肤色渐灰……`, '#34f5b8');
    this._showDialogue(v.rig.config.shortLabel, '「唔啊！好痛……颈侧像被火烧一样……皮肤正在变灰变冷……！」', '#ff6685');
    this._pushHud();
  }

  _applyParasiteToVessel(v, fromPos, eyePos, enterFirstPerson = true, alreadyLatched = false) {
    this.sound.playParasiteLatch();
    this.fpRig.triggerProcessChannel(2.25);

    v.waypoint = null;
    v.catwalking = false;
    v.following = false;
    const dx = this.camera.position.x - v.pos.x;
    const dz = this.camera.position.z - v.pos.z;
    v.targetFaceYaw = Math.atan2(dx, dz);

    const napePos = eyePos.clone().add(new THREE.Vector3(0, -0.14, 0));
    if (!alreadyLatched) {
      this.vfx.spawnParasiteDart(fromPos, napePos, null, 0.40);
    }

    v.rig.setPose('parasite_merge');
    if (alreadyLatched) {
      v.rig.poseTimer = 0.40;
    }
    v.rig.setDominationTarget(1.0);
    v.rig.customThought = null;
    const pool = v.rig.config.stateThoughts.parasite;
    v.currentThought = pool[Math.floor(Math.random() * pool.length)];
    v.thoughtTimer = 11.0;

    const latchAt = alreadyLatched ? 0.01 : 0.40;
    const totalDur = alreadyLatched ? 1.85 : 2.25;

    this._startCaptureSequence(
      v,
      'parasite',
      totalDur,
      [
        {
          at: latchAt,
          fn: () => {
            // NAPE LATCH PAIN IMPACT!
            this.sound.playParasiteLatch();
            v.rig.triggerObeyJolt(1.4);
            const curEye = v.rig.getEyeWorldPosition();
            this.vfx.spawnPossessionBeam(this.camera.position.clone().add(new THREE.Vector3(0, -0.12, 0)), curEye, '#22eeff', 0.48);
            this.vfx.spawnShockwave(v.pos, '#22eeff', 3.6, 0.50);
            this.vfx.spawnHitSparks(curEye.clone().add(new THREE.Vector3(0, -0.12, 0)), '#22eeff', 18);
            this.vfx.spawnAscendAuraRing(v.pos, '#22eeff', 0.78, 1.54, 0.14, 0.52);
            this._showDialogue(
              v.rig.config.shortLabel,
              '「啊——！后颈好痛！冰凉的电流冲进脊椎了……停下来……！」',
              '#56f2ff'
            );
          }
        },
        {
          at: latchAt + 0.68,
          fn: () => {
            // Pain converts into overwhelming sensual electric wave!
            this.vfx.spawnAscendAuraRing(v.pos, '#ff3ce0', 0.76, 1.52, 0.14, 0.50);
            this.vfx.spawnShockwave(v.pos, '#ff3ce0', 2.8, 0.44);
            this._showDialogue(
              v.rig.config.shortLabel,
              '「哈啊……痛感变成滚烫的酥麻了……整条脊背都在发软……」',
              '#ff88ec'
            );
          }
        },
        {
          at: latchAt + 1.24,
          fn: () => {
            // PAIN -> RADIANT HAPPY SMILE COMPLETION MOMENT!
            this.sound.playPossess();
            v.rig.setControlState('parasite', true);
            this.vfx.spawnDesireHearts(v.pos, 14);
            this.vfx.spawnAscendAuraRing(v.pos, '#22eeff', 0.72, 1.50, 0.14, 0.56);
            this.vfx.spawnSovereignPillar(v.pos, '#22eeff', 0.95, 0.52);
            this._toast(`💖 寄生神经融合完成！${v.rig.config.shortLabel} 展露甜蜜开心微笑！`, '#22eeff');
            this._showDialogue(
              v.rig.config.shortLabel,
              '「呵呵♥ 不痛了……融合得好舒服好开心，身心全部交给您操控~」',
              '#56f2ff'
            );
            this._pushHud();
          }
        }
      ],
      () => {
        if (v.rig.controlState !== 'parasite') {
          v.rig.setControlState('parasite', true);
        }
        if (enterFirstPerson) {
          this._completePossession(v.index, true);
          this._toast(`🧬 神经融合完成 → 已彻底接管【${v.rig.config.shortLabel}】第一视角！（按 [P] 可坐上白玉光柱！）`, '#22eeff');
        } else {
          this._toast(`🧬 子代寄生完成 → 【${v.rig.config.shortLabel}】已开心地坐向白玉光柱享受！`, '#22eeff');
          if (!v.isPossessed) this._sendVesselToWhitePillar(v, true);
          this._pushHud();
        }
      }
    );

    this._toast(
      enterFirstPerson
        ? `🧬 星界寄生体飞扑侵入【${v.rig.config.shortLabel}】后颈，剧痛融合中……`
        : `🧬 子代寄生体正侵入【${v.rig.config.shortLabel}】后颈神经……`,
      '#22eeff'
    );
    this._pushHud();
  }

  /**
   * Hive-Mind Action [X]: Launch a Daughter Parasite from inside your current host onto the next girl!
   */
  launchDaughterParasite() {
    if (this.mode !== 'play') return;
    const target = this.vessels.find((v) => !v.isPossessed && v.rig.controlState !== 'parasite') || this.vessels.find((v) => !v.isPossessed);
    if (!target) return;

    this.sound.unlock();
    this.sound.playParasiteLatch();
    const start = this.camera.position.clone().add(new THREE.Vector3(0, -0.1, 0));
    const dest = target.rig.getEyeWorldPosition();
    this.vfx.spawnParasiteDart(start, dest, () => {
      this._applyParasiteToVessel(target, start, dest, false, true);
    });
    this._toast(`🧬 子代寄生体已飞向【${target.rig.config.shortLabel}】！`, '#22eeff');
  }

  /**
   * Purifies/resets control states back to normal so the player can experiment endlessly!
   */
  resetAllStates() {
    if (this.mode !== 'play') return;
    this.sound.unlock();
    this.sound.playDecree();
    this.captureSeqs = [];
    for (const v of this.vessels) {
      v.rig.setControlState('normal');
      v.rig.setPose('idle');
      v.rig.setMindset('devoted');
      v.currentThought = v.rig.config.mindsets.devoted[0];
      v.waypoint = null;
      v.catwalking = false;
      v.following = false;
      v.seatedPillarIdx = -1;
      v.targetFaceYaw = null;
      v.zombieAttack = null;
      v.zombieHuntCooldown = 0;
      this.vfx.spawnShockwave(v.pos, '#ffffff', 2.4, 0.35);
    }
    this.salon.applyLightingPreset('salon');
    this._toast('✨ 已净化全员异常状态，恢复初始清纯状态！', '#ffd978');
    this._pushHud();
  }

  setCameraMode(mode) {
    if (this.mode !== 'play') return;
    this.sound.unlock();
    const prev = this.cameraMode;
    this.cameraMode = mode;

    if (mode !== 'fp' && mode !== 'entity' && document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }

    const active = this.vessels[this.activeVesselIndex];
    if (mode === 'fp') {
      this.fpYaw = active.yaw;
      this.fpPitch = -0.04;
      this.vessels.forEach((v, idx) => (v.isPossessed = idx === this.activeVesselIndex));
      this.sound.playPossess();
      this._toast(`👁️ 第一视角附身中：透过【${active.rig.config.name}】的双眼看世界`, active.rig.config.accentColor);
    } else if (mode === 'tp') {
      this.tpYaw = active.yaw + 0.15;
      this.tpPitch = 0.06;
      this.tpDist = 2.4;
      this._toast('🎥 第三人称近景环绕：拖动 360° 欣赏模型细节，滚轮放大特写', '#ffd978');
    } else if (mode === 'spirit' || mode === 'entity') {
      if (prev !== 'spirit' && prev !== 'entity') {
        const fwd = new THREE.Vector3(Math.sin(active.yaw), 0, Math.cos(active.yaw));
        this.entityPos.copy(active.pos).addScaledVector(fwd, -2.0);
        this.entityPos.y = this.controllerForm === 'parasite' && mode === 'entity' ? 0.72 : 1.75;
        this._clampSalon(this.entityPos);
        this.entityYaw = active.yaw;
        this.entityPitch = -0.10;
      }
      this.vessels.forEach((v) => (v.isPossessed = false));
      this.sound.playSlowMo(true);
    }
    this._pushHud();
  }

  possessVessel(newIndex, keepCurrentForm = false, skipCapture = false) {
    if (this.mode !== 'play' || newIndex < 0 || newIndex >= this.vessels.length) return;
    this.sound.unlock();

    const targetV = this.vessels[newIndex];
    if (!targetV.rig.loaded) this.prioritizeVessel(targetV.id);
    const alreadyInFpSelf = this.cameraMode === 'fp' && newIndex === this.activeVesselIndex;
    const alreadySoulCapturing = this.captureSeqs.some((s) => s.vessel === targetV && s.type === 'soul');

    // If user double-taps the same girl mid-capture or is already inside her FP eyes, complete instantaneously!
    if (skipCapture || alreadyInFpSelf || alreadySoulCapturing) {
      this._cancelCaptureFor(targetV, ['soul']);
      this._completePossession(newIndex, keepCurrentForm);
      return;
    }

    // Launch the distinct 0.88s Soul Possession Takeover Animation (Heart-Clutch -> Open-Arm Yearning Surrender -> Soul Dive!)
    const fromPos = this.camera.position.clone().add(new THREE.Vector3(0, -0.14, 0));
    const eyePos = targetV.rig.getEyeWorldPosition();
    targetV.waypoint = null;
    targetV.catwalking = false;
    targetV.following = false;
    const dx = this.camera.position.x - targetV.pos.x;
    const dz = this.camera.position.z - targetV.pos.z;
    targetV.targetFaceYaw = Math.atan2(dx, dz);

    targetV.rig.triggerObeyJolt(1.3);
    targetV.rig.setDominationTarget(Math.max(0.88, targetV.rig.targetDomination));
    targetV.rig.setPose('soul_capture');

    this.sound.playPossess();
    this.vfx.spawnPossessionBeam(fromPos, eyePos, targetV.rig.config.dominationColor, 0.56);
    this.vfx.spawnShockwave(targetV.pos, targetV.rig.config.dominationColor, 3.2, 0.45);
    this.vfx.spawnAscendAuraRing(targetV.pos, '#ffd978', 0.72, 0.14, 1.56, 0.56);
    this.vfx.spawnSovereignPillar(targetV.pos, targetV.rig.config.dominationColor, 0.95, 0.56);

    this._showDialogue(
      targetV.rig.config.shortLabel,
      '「唔……好烫、别强行闯进我的意识……好难受……！」',
      targetV.rig.config.accentColor
    );
    this._toast(`👻 灵枢附身侵入中 → 【${targetV.rig.config.shortLabel}】痛苦挣扎，即将融为一体……`, targetV.rig.config.accentColor);

    this._startCaptureSequence(
      targetV,
      'soul',
      1.32,
      [
        {
          at: 0.52,
          fn: () => {
            const curFrom = this.camera.position.clone().add(new THREE.Vector3(0, -0.12, 0));
            this.vfx.spawnPossessionBeam(curFrom, targetV.rig.getEyeWorldPosition(), '#ffd978', 0.48);
            this.vfx.spawnAscendAuraRing(targetV.pos, targetV.rig.config.dominationColor, 0.68, 0.16, 1.62, 0.52);
          }
        },
        {
          at: 0.90,
          fn: () => {
            // PAIN -> RADIANT HAPPY SMILE COMPLETION MOMENT BEFORE SOUL DIVE!
            this.vfx.spawnDesireHearts(targetV.pos, 12);
            this.vfx.spawnShockwave(targetV.pos, '#ff52b8', 3.0, 0.42);
            this._showDialogue(
              targetV.rig.config.shortLabel,
              '「哈啊♥ 不痛了……好温暖好开心……请完全接管我的身体吧~」',
              targetV.rig.config.accentColor
            );
          }
        }
      ],
      () => {
        this._completePossession(newIndex, keepCurrentForm);
      }
    );
  }

  _completePossession(newIndex, keepCurrentForm = false) {
    if (this.mode !== 'play' || newIndex < 0 || newIndex >= this.vessels.length) return;

    if (!keepCurrentForm && this.controllerForm !== 'soul' && this.cameraMode === 'entity') {
      // Keep the dramatic screen atmosphere of tendril/hypno/zombie/parasite if the girl is under that state!
      const targetState = this.vessels[newIndex].rig.controlState;
      if (targetState === 'normal') this.controllerForm = 'soul';
    }

    const fromPos = this.camera.position.clone();
    const targetV = this.vessels[newIndex];
    const toPos = targetV.rig.getEyeWorldPosition();

    this.vfx.spawnPossessionBeam(fromPos, toPos, targetV.rig.config.dominationColor, 0.52);
    this.vfx.spawnShockwave(targetV.pos, targetV.rig.config.dominationColor, 3.6, 0.45);
    this.vfx.spawnSovereignPillar(targetV.pos, targetV.rig.config.dominationColor, 1.0, 0.5);
    this.sound.playPossess();

    this.soulFlight = {
      fromPos,
      fromQuat: this.camera.quaternion.clone(),
      targetIdx: newIndex,
      t: 0,
      duration: 0.40
    };

    this.vessels.forEach((v, idx) => {
      v.isPossessed = idx === newIndex;
      if (idx === newIndex) {
        v.waypoint = null;
        v.catwalking = false;
        v.following = false;
        v.targetFaceYaw = null;
        v.rig.triggerPossessPulse();
        v.rig.setDominationTarget(Math.max(0.85, v.rig.targetDomination));
        if (v.rig.poseMode === 'soul_capture') v.rig.setPose('idle');
      }
    });

    this.activeVesselIndex = newIndex;
    this.cameraMode = 'fp';
    this.fpYaw = targetV.yaw;
    this.fpPitch = -0.04;

    if (this.ui.triggerPossessFlash) {
      this.ui.triggerPossessFlash(targetV.rig.config.dominationColor);
    }
    this._showDialogue(targetV.rig.config.shortLabel, targetV.rig.config.possessLine, targetV.rig.config.accentColor);
    if (!keepCurrentForm) {
      this._toast(`✨ 第一视角附身成功 → 【${targetV.rig.config.shortLabel}】`, targetV.rig.config.accentColor);
    }
    this._pushHud();
  }

  _resolveCommandTargets(explicitTarget = null) {
    const key = explicitTarget || this.commandTarget;
    if (key === 'all') return this.vessels;
    if (key === 'self') {
      if (this.cameraMode === 'entity' && this.lookedAtVesselIdx !== -1) {
        return [this.vessels[this.lookedAtVesselIdx]];
      }
      return [this.vessels[this.activeVesselIndex]];
    }
    const found = this.vessels.find((v) => v.id === key);
    return found ? [found] : [this.vessels[this.activeVesselIndex]];
  }

  setCommandTarget(targetKey) {
    this.commandTarget = targetKey;
    this._pushHud();
  }

  /**
   * Real-Time Live Wardrobe Costume Switching!
   * Respects each heroine's designated wardrobe:
   * - A2 / A4: maid <-> nurse <-> original
   * - A7:      jk_black <-> jk_white <-> original
   * - A8 / A9: jk_white <-> jk_black <-> nurse <-> maid <-> original
   */
  setVesselOutfit(styleId, explicitTarget = null) {
    if (this.mode !== 'play' || !OUTFIT_META[styleId]) return;
    this.sound.unlock();
    const meta = OUTFIT_META[styleId];
    const targets = this._resolveCommandTargets(explicitTarget);
    const changed = [];

    for (const v of targets) {
      const allowed = v.rig.config.allowedOutfits || ['maid', 'nurse', 'jk_black', 'jk_white', 'original'];
      if (!allowed.includes(styleId)) continue;
      v.rig.setOutfitStyle(styleId);
      v.rig.triggerObeyJolt(0.95);
      if (v.rig.poseMode === 'idle' || v.rig.poseMode === 'bow_idle') {
        v.rig.setPose('twirl');
      }
      this.vfx.spawnShockwave(v.pos, meta.accent, 2.6, 0.42);
      this.vfx.spawnAscendAuraRing(v.pos, meta.accent, 0.78, 0.12, 1.58, 0.56);
      this.vfx.spawnDesireHearts(v.pos, 8);
      v.currentThought = `换上了【${meta.label}】♥ 主人喜欢${v.rig.config.name}现在的穿搭吗~`;
      v.thoughtTimer = 7.5;
      changed.push(v);
    }

    if (changed.length === 0) {
      const lead = targets[0];
      const allowedLabels = (lead?.rig.config.allowedOutfits || [])
        .map((id) => OUTFIT_META[id]?.shortLabel || id)
        .join(' / ');
      this._toast(`👗 【${lead?.rig.config.shortLabel || '当前角色'}】专属衣柜支持：${allowedLabels}`, '#ffd978');
      return;
    }

    this.sound.playDecree();
    const lead = changed[0];
    this._showDialogue(
      changed.length > 1 ? `同步换装 · ${changed.length}人` : lead.rig.config.shortLabel,
      `「${meta.icon} 已为您换上【${meta.label}】♥ 请尽情欣赏或照镜子检查每一处细节吧~」`,
      meta.accent
    );
    this._toast(
      `👗 实时换装成功 → ${changed.map((c) => c.rig.config.codeTag || c.rig.config.name).join('、')} 已换上【${meta.icon} ${meta.label}】`,
      meta.accent
    );
    this._pushHud();
  }

  _sendVesselToWhitePillar(v, autoAfterControl = false) {
    const seats = this.salon.pillarSeats || [];
    if (!seats.length) return;

    // Pick closest white marble pillar seat not occupied/targeted by another girl!
    const taken = new Set(
      this.vessels
        .filter((o) => o !== v)
        .map((o) => (o.seatedPillarIdx >= 0 ? o.seatedPillarIdx : o.waypoint?.pillarIdx))
        .filter((idx) => idx !== undefined && idx >= 0)
    );
    let bestIdx = -1;
    let bestDist = Infinity;
    for (let i = 0; i < seats.length; i++) {
      if (taken.has(i)) continue;
      const d = v.pos.distanceTo(seats[i].pos);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) bestIdx = v.index % seats.length;

    const seat = seats[bestIdx];
    v.catwalking = false;
    v.following = false;

    const viewerPos =
      this.cameraMode === 'entity' || this.cameraMode === 'spirit'
        ? this.entityPos.clone().setY(0)
        : new THREE.Vector3(this.camera.position.x, 0, this.camera.position.z);

    if (v.isPossessed && this.cameraMode === 'fp') {
      v.pos.copy(seat.pos);
      v.yaw = seat.yaw;
      this.fpYaw = seat.yaw;
      v.seatedPillarIdx = bestIdx;
      v.rig.setPose('pillar_bliss');
      this.vfx.spawnDesireHearts(v.pos, 14);
      this.vfx.spawnAscendAuraRing(v.pos, '#ff90e0', 0.9, 0.14, 1.62, 0.58);
      this._toast(`🤍 已坐上白玉光柱台座！按 [L] 可低头欣赏丝袜美腿垂落光柱边缘的享受视角`, '#ffd978');
      this._pushHud();
      return;
    }

    const faceTarget = autoAfterControl
      ? seat.pos.clone().add(new THREE.Vector3(Math.sin(seat.yaw), 0, Math.cos(seat.yaw)))
      : viewerPos.distanceTo(seat.pos) > 0.65
        ? viewerPos
        : seat.pos.clone().add(new THREE.Vector3(Math.sin(seat.yaw), 0, Math.cos(seat.yaw)));

    v.seatedPillarIdx = -1;
    v.waypoint = {
      pos: seat.pos.clone(),
      facePos: faceTarget,
      onArrivePose: 'pillar_bliss',
      pillarIdx: bestIdx
    };
  }

  _getActionLine(v, action) {
    const EXTRA_LINES = {
      pillar_sit: {
        maid: '「哈啊♥ 坐上温润发光的白玉光柱……浑身都被幸福感包围了，好享受、好舒服~」',
        nurse: '「嗯哼♥ 白玉光柱暖洋洋的……闭上眼睛感受主人的支配，赛琳娜好满足好开心~」',
        jk: '「呜♥ 坐上去的瞬间整个人都发软了……微眯着眼晃着腿，原来被支配这么享受呀~」'
      },
      seduce_wave: {
        maid: '「哈啊♥ 被主人看着扭动蛇腰，浑身都热起来了……请一直注视莉莉丝吧~」',
        nurse: '「嗯哼~ 只为您一个人绽放全部魅力……白丝与腰肢的晃动喜欢吗♥」',
        jk: '「呜♥ 明明好羞耻，身体却开心地为您扭个不停……请别移开眼睛啦~」'
      },
      arch_present: {
        maid: '「主人，喜欢莉莉丝转身塌腰回眸的样子吗？每一寸曲线都只为您展示♥」',
        nurse: '「回头望着您的目光，心跳都快融化了……想靠得更近一点看吗♥」',
        jk: '「哼♥ 专门为您转过身展示背影和裙摆……看入迷了吧~」'
      },
      kneel_plead: {
        maid: '「双膝发软跪在主人脚边……捧着滚烫的心口仰望您，请多疼爱莉莉丝♥」',
        nurse: '「跪着抬头撒娇的赛琳娜，您舍得移开视线吗？什么命令都会开心服从♥」',
        jk: '「呜呜……腿软得直接跪下了……抬头看着主人就觉得好开心好满足♥」'
      },
      tempt_sway: {
        maid: '「主人的视线好炽热……莉莉丝会为您缓缓摇曳展示每一寸曲线……」',
        nurse: '「呼……只为您一个人扭动腰肢……请把目光完全锁定在赛琳娜身上吧……」',
        jk: '「呜、身体完全被命令支配着摇摆起来了……请别移开视线……」'
      },
      worship: {
        maid: '「是，主人……双膝跪伏于您足前，仰望您的一切指令……身心俱属您支配。」',
        nurse: '「赛琳娜愿双膝跪地虔诚仰视您……无论多深的命令都会毫无保留地服从……」',
        jk: '「唔……身体不自觉双膝跪下了……抬头望着您，满脑子只剩服从……」'
      },
      follow: {
        maid: '「遵命，主人。莉莉丝会寸步不离地贴身追随您，随时弯腰恭候差遣。」',
        nurse: '「我会紧紧跟在您身侧侍奉……只要您停下脚步，立刻为您俯身待命~」',
        jk: '「知道了啦……我会乖乖贴在您身后寸步不离地跟着……」'
      },
      catwalk: {
        maid: '「谨遵命令，为您迈出最迷人的步态，每一晃都为您而舞……」',
        nurse: '「白丝踏着节拍为您走秀……喜欢赛琳娜现在的摇曳身姿吗？」',
        jk: '「被您这么盯着走猫步……心跳快得停不下来了……」'
      }
    };
    const archKey = v.rig.config.fallbackArchetype || v.id;
    const rawLine = EXTRA_LINES[action]?.[v.id] || EXTRA_LINES[action]?.[archKey] || v.rig.config.actionLines[action] || '「谨遵您的支配指令……身心皆由您掌控。」';
    return rawLine.replace(/莉莉丝/g, v.rig.config.name);
  }

  issueBehavior(action, explicitTarget = null) {
    if (this.mode !== 'play') return;
    this.sound.unlock();
    this.sound.playDecree();

    const targets = this._resolveCommandTargets(explicitTarget);
    const activeV = this.vessels[this.activeVesselIndex];
    const cmdOrigin = this.camera.position.clone().add(new THREE.Vector3(0, -0.2, 0));
    const viewerXZ =
      this.cameraMode === 'fp'
        ? activeV.pos.clone()
        : this.cameraMode === 'tp'
          ? new THREE.Vector3(this.camera.position.x, 0, this.camera.position.z)
          : this.entityPos.clone().setY(0);

    if (action === 'gather') {
      const spots = [
        new THREE.Vector3(-1.35, 0, -3.32),
        new THREE.Vector3(-0.45, 0, -3.38),
        new THREE.Vector3(0.45, 0, -3.38),
        new THREE.Vector3(1.35, 0, -3.32),
        new THREE.Vector3(-1.95, 0, -2.55),
        new THREE.Vector3(-0.68, 0, -2.50),
        new THREE.Vector3(0.68, 0, -2.50),
        new THREE.Vector3(1.95, 0, -2.55)
      ];
      this.vessels.forEach((v, i) => {
        const sp = spots[i] || spots[0];
        v.catwalking = false;
        v.following = false;
        v.rig.triggerObeyJolt(1.05);
        v.rig.setDominationTarget(Math.min(1.0, v.rig.targetDomination + 0.06));
        if (v.isPossessed && this.cameraMode === 'fp') {
          v.pos.copy(sp);
          v.yaw = Math.PI;
          this.fpYaw = Math.PI;
          v.rig.setPose('bow_idle');
        } else {
          v.waypoint = {
            pos: sp,
            facePos: new THREE.Vector3(sp.x, 0, -5.5),
            onArrivePose: 'bow_idle'
          };
          this.vfx.spawnPossessionBeam(cmdOrigin, v.rig.getEyeWorldPosition(), v.rig.config.dominationColor, 0.34);
        }
        this.vfx.spawnShockwave(v.pos, v.rig.config.dominationColor, 2.3, 0.36);
      });
      this._toast('👑 全员敕令：八位女生震颤领命，双排错落列队前往全身镜前俯身待命！', '#ffd978');
      this._pushHud();
      return;
    }

    let customToast = null;

    targets.forEach((v, idx) => {
      this._cancelCaptureFor(v);
      v.catwalking = false;
      if (action !== 'follow') v.following = false;

      const isHighDesire =
        action === 'pillar_sit' ||
        action === 'seduce_wave' ||
        action === 'arch_present' ||
        action === 'kneel_plead' ||
        action === 'tempt_sway';
      const joltAmt = isHighDesire || action === 'worship' ? 1.3 : 1.0;
      v.rig.triggerObeyJolt(joltAmt);
      v.rig.setDominationTarget(Math.min(1.0, v.rig.targetDomination + 0.08));
      this.vfx.spawnShockwave(v.pos, isHighDesire ? '#ff52b8' : v.rig.config.dominationColor, 2.5, 0.38);
      if (isHighDesire) {
        this.vfx.spawnDesireHearts(v.pos, 12);
        this.vfx.spawnAscendAuraRing(v.pos, '#ff52b8', 0.85, 0.14, 1.56, 0.56);
      }
      if (!(v.isPossessed && this.cameraMode === 'fp')) {
        this.vfx.spawnPossessionBeam(cmdOrigin, v.rig.getEyeWorldPosition(), v.rig.config.dominationColor, 0.32);
      }

      if (action !== 'pillar_sit') v.seatedPillarIdx = -1;

      if (action === 'pillar_sit') {
        this._sendVesselToWhitePillar(v, false);
        customToast = `🤍 已下令【${targets.length > 1 ? '全员' : v.rig.config.name}】坐上白玉光柱台座，闭目迷醉享受！`;
      } else if (action === 'follow') {
        if (v.isPossessed && this.cameraMode === 'fp') {
          const others = this.vessels.filter((o) => o !== v);
          others.forEach((o) => {
            o.waypoint = null;
            o.catwalking = false;
            o.following = true;
            o.rig.triggerObeyJolt(1.1);
            o.rig.setDominationTarget(Math.min(1.0, o.rig.targetDomination + 0.08));
            this.vfx.spawnPossessionBeam(cmdOrigin, o.rig.getEyeWorldPosition(), o.rig.config.dominationColor, 0.34);
            this.vfx.spawnShockwave(o.pos, o.rig.config.dominationColor, 2.4, 0.36);
            o.currentThought = this._getActionLine(o, 'follow').replace(/[「」]/g, '');
            o.thoughtTimer = 7.5;
          });
          customToast = '🐾 贴身侍奉指令：其余女生已寸步不离地跟随在您身旁！';
          return;
        }
        v.waypoint = null;
        v.following = true;
        customToast = `🐾 已下令【${targets.length > 1 ? '全员' : v.rig.config.name}】贴身跟随侍奉，停步即俯身仰望！`;
      } else if (action === 'summon') {
        const refPos = this.cameraMode === 'entity' || this.cameraMode === 'spirit' ? this.entityPos.clone().setY(0) : activeV.pos.clone();
        const refYaw = this.cameraMode === 'entity' || this.cameraMode === 'spirit' ? this.entityYaw : activeV.yaw;
        if (v.isPossessed && this.cameraMode === 'fp') {
          const others = this.vessels.filter((o) => o !== v);
          const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
          const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
          others.forEach((o, oi) => {
            o.catwalking = false;
            o.following = false;
            o.rig.triggerObeyJolt(1.1);
            this.vfx.spawnPossessionBeam(cmdOrigin, o.rig.getEyeWorldPosition(), o.rig.config.dominationColor, 0.32);
            this.vfx.spawnShockwave(o.pos, o.rig.config.dominationColor, 2.2, 0.35);
            const row = oi < 4 ? 0 : 1;
            const col = row === 0 ? oi : oi - 4;
            const rowCount = row === 0 ? Math.min(4, others.length) : others.length - 4;
            const fanX = (col - (rowCount - 1) / 2) * 0.86;
            const fanFwd = row === 0 ? 1.45 : 2.28;
            const spot = v.pos.clone().addScaledVector(fwd, fanFwd).addScaledVector(right, fanX);
            this._clampSalon(spot);
            o.waypoint = { pos: spot, facePos: v.pos.clone(), onArrivePose: 'bow_idle' };
          });
          return;
        }
        const fwd = new THREE.Vector3(Math.sin(refYaw), 0, Math.cos(refYaw));
        const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
        const offsetX = targets.length > 1 ? (idx - (targets.length - 1) / 2) * 1.05 : 0;
        const dest = refPos.clone().addScaledVector(fwd, 1.38).addScaledVector(right, offsetX);
        this._clampSalon(dest);
        v.waypoint = { pos: dest, facePos: refPos, onArrivePose: 'bow_idle' };
      } else if (action === 'mirror') {
        const xOff = targets.length > 1 ? (idx - (targets.length - 1) / 2) * 1.12 : 0;
        const dest = new THREE.Vector3(xOff, 0, -3.25);
        if (v.isPossessed && this.cameraMode === 'fp') {
          v.pos.copy(dest);
          v.yaw = Math.PI;
          this.fpYaw = Math.PI;
          v.rig.setPose('tempt_sway');
        } else {
          v.waypoint = { pos: dest, facePos: new THREE.Vector3(xOff, 0, -5.5), onArrivePose: 'tempt_sway' };
        }
      } else if (action === 'catwalk') {
        v.waypoint = null;
        v.catwalking = true;
        v.rig.setPose('catwalk');
      } else {
        // Stationary alluring / obedient poses: immediately obey & smoothly turn straight to face Master!
        v.waypoint = null;
        v.rig.setPose(action);
        if (!(v.isPossessed && this.cameraMode === 'fp')) {
          v.targetFaceYaw = Math.atan2(viewerXZ.x - v.pos.x, viewerXZ.z - v.pos.z);
        }
      }

      const line = this._getActionLine(v, action);
      v.currentThought = line.replace(/[「」]/g, '');
      v.thoughtTimer = 7.5;
    });

    const lead = targets[0];
    const line = this._getActionLine(lead, action);
    this._showDialogue(targets.length > 1 ? '全员同步响应' : lead.rig.config.shortLabel, line, lead.rig.config.accentColor);
    if (customToast) this._toast(customToast, '#ffd978');
    this._pushHud();
  }

  imprintMindset(mindsetKey, explicitTarget = null) {
    if (this.mode !== 'play') return;
    this.sound.unlock();
    this.sound.playPossess();

    const targets = this._resolveCommandTargets(explicitTarget);
    const activeV = this.vessels[this.activeVesselIndex];
    const viewerXZ =
      this.cameraMode === 'fp'
        ? activeV.pos.clone()
        : this.cameraMode === 'tp'
          ? new THREE.Vector3(this.camera.position.x, 0, this.camera.position.z)
          : this.entityPos.clone().setY(0);

    const mindsetPoseMap = {
      eager: 'seduce_wave',
      devoted: 'bow_idle',
      trance: 'bow_idle',
      shy: 'curtsy',
      tsundere: 'idle'
    };

    for (const v of targets) {
      this._cancelCaptureFor(v);
      v.catwalking = false;
      v.rig.setMindset(mindsetKey);
      v.rig.triggerObeyJolt(1.25);
      v.rig.setPose(mindsetPoseMap[mindsetKey] || 'idle');
      if (!(v.isPossessed && this.cameraMode === 'fp')) {
        v.targetFaceYaw = Math.atan2(viewerXZ.x - v.pos.x, viewerXZ.z - v.pos.z);
      }
      const pool = v.rig.config.mindsets[mindsetKey] || v.rig.config.mindsets.devoted;
      v.currentThought = pool[Math.floor(Math.random() * pool.length)];
      v.thoughtTimer = 7.0;

      this.vfx.spawnSovereignPillar(v.pos, v.rig.config.dominationColor, 1.0, 0.55);
      this.vfx.spawnShockwave(v.pos, '#ffd978', 2.8, 0.42);
      if (mindsetKey === 'eager' || mindsetKey === 'devoted') this.vfx.spawnDesireHearts(v.pos, 10);
    }

    const lead = targets[0];
    const label = MINDSET_LABELS[mindsetKey] || mindsetKey;
    this._toast(`🧠 心思篡改成功 → 【${targets.length > 1 ? '全员' : lead.rig.config.name}】写入「${label}」并即刻服从！`, lead.rig.config.dominationColor);
    this._showDialogue(lead.rig.config.shortLabel, `「${lead.currentThought}」`, lead.rig.config.accentColor);
    this._pushHud();
  }

  injectCustomThought(text, explicitTarget = null) {
    const clean = (text || '').trim();
    if (!clean || this.mode !== 'play') return;
    this.sound.unlock();
    this.sound.playPossess();

    // Semantic obedience: if the injected thought contains a behavior command, she ACTUALLY obeys it!
    let autoAction = null;
    if (/白柱|柱子|柱条|坐上去|坐上|享受/.test(clean)) autoAction = 'pillar_sit';
    else if (/拱背|翘臀|回头|背影/.test(clean)) autoAction = 'arch_present';
    else if (/蛇腰|扭腰|色|欲望|诱惑/.test(clean)) autoAction = 'seduce_wave';
    else if (/撒娇|求|跪姿/.test(clean)) autoAction = 'kneel_plead';
    else if (/双膝|跪|臣服|趴/.test(clean)) autoAction = 'worship';
    else if (/摇曳|扭|魅惑|诱|展示|身材/.test(clean)) autoAction = 'tempt_sway';
    else if (/弯腰|俯身|侍奉|服从|听话/.test(clean)) autoAction = 'bow_idle';
    else if (/跟随|跟着|寸步不离|身边/.test(clean)) autoAction = 'follow';
    else if (/镜子|全身镜|照镜/.test(clean)) autoAction = 'mirror';
    else if (/过来|面前/.test(clean)) autoAction = 'summon';
    else if (/转圈|转身/.test(clean)) autoAction = 'twirl';
    else if (/猫步|走秀/.test(clean)) autoAction = 'catwalk';

    if (autoAction) {
      this.issueBehavior(autoAction, explicitTarget);
    }

    const targets = this._resolveCommandTargets(explicitTarget);
    for (const v of targets) {
      v.rig.customThought = clean;
      v.currentThought = clean;
      v.thoughtTimer = 14.0;
      v.rig.triggerObeyJolt(1.25);
      v.rig.setDominationTarget(Math.min(1.0, v.rig.targetDomination + 0.15));
      this.vfx.spawnSovereignPillar(v.pos, '#e040fb', 0.9, 0.5);
      this.vfx.spawnShockwave(v.pos, '#ffd978', 2.6, 0.4);
    }

    const lead = targets[0];
    this._toast(
      autoAction
        ? `💭 心思植入生效 → 【${targets.length > 1 ? '全员' : lead.rig.config.name}】立刻化为真实服从动作！`
        : `💭 已强行植入心思至【${targets.length > 1 ? '全员' : lead.rig.config.name}】脑海！`,
      '#ffd978'
    );
    this._showDialogue(lead.rig.config.shortLabel, `（心声）${clean}`, lead.rig.config.accentColor);
    this._pushHud();
  }

  setDominationDepth(val01, explicitTarget = null) {
    const targets = this._resolveCommandTargets(explicitTarget);
    for (const v of targets) {
      v.rig.setDominationTarget(val01);
    }
  }

  setLightingPreset(preset) {
    this.salon.applyLightingPreset(preset);
  }

  setStringsVisible(show) {
    this.showStrings = show;
  }

  setThoughtsVisible(show) {
    this.showThoughts = show;
  }

  togglePointerLock() {
    if (this.mode !== 'play' || this.cameraMode === 'tp') return;
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    } else if (this.canvas.requestPointerLock) {
      this.canvas.requestPointerLock();
    }
  }

  /**
   * One-tap First-Person Look Down At Own Body & Silk-Stockinged Legs (and toggle back up to eye level!)
   */
  toggleLookAtBody() {
    if (this.mode !== 'play') return;
    if (this.cameraMode !== 'fp') {
      this.setCameraMode('fp');
    }
    const alreadyDown = this.fpPitch < -0.85 || (this._targetFpPitch !== null && this._targetFpPitch < -0.85);
    this._targetFpPitch = alreadyDown ? -0.05 : -1.44;
    if (!alreadyDown) {
      this._toast('👗 已切换低头俯视：清晰观赏自身服饰、双手、裙摆与丝袜美腿！', '#ffd978');
    }
    this._pushHud();
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) {
        return;
      }

      const code = e.code;
      this.keys.add(code);
      if (this.mode !== 'play') return;

      if (code === 'Digit1') this.possessVessel(0);
      else if (code === 'Digit2') this.possessVessel(1);
      else if (code === 'Digit3') this.possessVessel(2);
      else if (code === 'Digit4') this.possessVessel(3);
      else if (code === 'Digit5') this.possessVessel(4);
      else if (code === 'Digit6') this.possessVessel(5);
      else if (code === 'Digit7') this.possessVessel(6);
      else if (code === 'Digit8') this.possessVessel(7);
      else if (code === 'KeyE') {
        if (this.controllerForm === 'hypnotist' && this.cameraMode === 'entity') {
          this.isChanneling = true;
        }
        this.triggerControllerAction();
      } else if (code === 'KeyX') {
        this.launchDaughterParasite();
      } else if (code === 'KeyB') {
        this.issueBehavior('bow_idle');
      } else if (code === 'KeyC') {
        this.setCameraMode(this.cameraMode === 'fp' ? 'tp' : 'fp');
      } else if (code === 'KeyV') {
        this.setCameraMode(this.cameraMode === 'spirit' ? 'fp' : 'spirit');
      } else if (code === 'Tab') {
        e.preventDefault();
        this.togglePointerLock();
      } else if (code === 'KeyF') {
        this.issueBehavior('summon');
      } else if (code === 'KeyM') {
        this.issueBehavior('mirror');
      } else if (code === 'KeyQ') {
        this.issueBehavior('curtsy');
      } else if (code === 'KeyR') {
        this.issueBehavior('kneel');
      } else if (code === 'KeyT') {
        this.issueBehavior('twirl');
      } else if (code === 'KeyG') {
        this.issueBehavior('tempt_sway');
      } else if (code === 'KeyH') {
        this.issueBehavior('seduce_wave');
      } else if (code === 'KeyJ') {
        this.issueBehavior('arch_present');
      } else if (code === 'KeyU') {
        this.issueBehavior('kneel_plead');
      } else if (code === 'KeyP') {
        this.issueBehavior('pillar_sit');
      } else if (code === 'KeyK') {
        this.issueBehavior('worship');
      } else if (code === 'KeyL') {
        this.toggleLookAtBody();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyE') this.isChanneling = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.isPointerLocked = document.pointerLockElement === this.canvas;
      this._pushHud();
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      this.sound.unlock();
      if (this.mode !== 'play') return;

      const isPossessingZombie = this.vessels[this.activeVesselIndex]?.rig.controlState === 'zombie';
      if (e.button === 2 && (this.cameraMode === 'entity' || this.controllerForm !== 'soul' || isPossessingZombie)) {
        this.isChanneling = true;
        this.triggerControllerAction();
        return;
      }

      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 1) {
        this.isDragging = true;
        this.lookPointerId = e.pointerId;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this.prevPinchDist = null;
      } else if (this.activePointers.size === 2) {
        // Two-finger pinch-to-zoom in 3rd-Person Close-Up mode!
        this.isDragging = false;
        this.lookPointerId = null;
        const pts = [...this.activePointers.values()];
        this.prevPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.mode !== 'play') return;

      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // Two-finger pinch zoom for mobile 3rd-person close-up admiration
      if (this.activePointers.size === 2 && this.cameraMode === 'tp') {
        const pts = [...this.activePointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.prevPinchDist !== null) {
          const delta = this.prevPinchDist - dist;
          this.tpDist = THREE.MathUtils.clamp(this.tpDist + delta * 0.0085, 1.15, 4.8);
        }
        this.prevPinchDist = dist;
        return;
      }

      let dx = 0;
      let dy = 0;
      if (this.isPointerLocked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else if (this.isDragging && e.pointerId === this.lookPointerId) {
        dx = e.clientX - this.lastMouse.x;
        dy = e.clientY - this.lastMouse.y;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
      } else {
        return;
      }

      const touchBoost = e.pointerType === 'touch' ? 1.45 : 1.0;
      if (this.cameraMode === 'fp') {
        this._targetFpPitch = null; // Manual drag immediately takes control!
        this.fpYaw -= dx * 0.0042 * touchBoost;
        this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * 0.0040 * touchBoost, -1.53, 0.95);
      } else if (this.cameraMode === 'tp') {
        this.tpYaw -= dx * 0.0075 * touchBoost;
        this.tpPitch = THREE.MathUtils.clamp(this.tpPitch + dy * 0.0055 * touchBoost, -0.32, 0.65);
      } else {
        this.entityYaw -= dx * 0.0044 * touchBoost;
        this.entityPitch = THREE.MathUtils.clamp(this.entityPitch - dy * 0.0040 * touchBoost, -1.15, 0.92);
      }
    });

    const releasePointer = (e) => {
      this.activePointers.delete(e.pointerId);
      if (e.pointerId === this.lookPointerId) {
        this.isDragging = false;
        this.lookPointerId = null;
      }
      if (this.activePointers.size < 2) {
        this.prevPinchDist = null;
      }
      if (e.button === 2) this.isChanneling = false;
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.mode === 'play' && this.cameraMode === 'tp') {
          e.preventDefault();
          this.tpDist = THREE.MathUtils.clamp(this.tpDist + e.deltaY * 0.0020, 1.15, 4.8);
        }
      },
      { passive: false }
    );
  }

  _clampSalon(pos) {
    pos.x = THREE.MathUtils.clamp(pos.x, -4.85, 5.65);
    pos.z = THREE.MathUtils.clamp(pos.z, -4.65, 3.25);
  }

  _projectToScreen(worldPos) {
    const p = worldPos.clone().project(this.camera);
    return {
      x: (p.x * 0.5 + 0.5) * window.innerWidth,
      y: (-p.y * 0.5 + 0.5) * window.innerHeight,
      visible: p.z < 1 && p.z > -1
    };
  }

  _toast(msg, color = '#e040fb') {
    if (this.ui.showToast) this.ui.showToast(msg, color);
  }

  _showDialogue(speaker, text, color = '#e040fb') {
    if (this.ui.showDialogue) this.ui.showDialogue(speaker, text, color);
  }

  _pushHud() {
    if (!this.ui.updateHud) return;
    const active = this.vessels[this.activeVesselIndex];
    const targetList = this._resolveCommandTargets();
    const targetFocus = targetList[0];
    const formMeta = FORM_INFO[this.controllerForm] || FORM_INFO.soul;

    // Effective atmosphere state: either active controller entity form OR the possessed girl's controlState!
    const atmosphereMode =
      this.cameraMode === 'entity'
        ? this.controllerForm
        : active.rig.controlState !== 'normal'
        ? active.rig.controlState === 'hypno'
          ? 'hypnotist'
          : active.rig.controlState
        : 'soul';

    const anyPillarBliss = this.vessels.some((v) => v.rig.poseMode === 'pillar_bliss');
    const anyGlamour = this.vessels.some((v) =>
      ['pillar_bliss', 'seduce_wave', 'arch_present', 'kneel_plead', 'tempt_sway'].includes(v.rig.poseMode)
    );
    const anyCapture = this.captureSeqs.length > 0;

    this.ui.updateHud({
      mode: this.mode,
      cameraMode: this.cameraMode,
      controllerForm: this.controllerForm,
      formMeta,
      atmosphereMode,
      isChanneling: this.isChanneling,
      isBlissAtmo: anyPillarBliss || anyGlamour,
      isCaptureAtmo: anyCapture,
      activeId: active.id,
      activeIndex: this.activeVesselIndex,
      activeConfig: active.rig.config,
      commandTarget: this.commandTarget,
      targetMindset: targetFocus.rig.mindset,
      targetDomination: Math.round(targetFocus.rig.targetDomination * 100),
      targetOutfit: targetFocus.rig.outfitStyle,
      targetAllowedOutfits:
        this.commandTarget === 'all'
          ? ['maid', 'nurse', 'jk_black', 'jk_white', 'original']
          : targetFocus.rig.config.allowedOutfits || ['maid', 'nurse', 'jk_black', 'jk_white', 'original'],
      targetDisplayName: this.commandTarget === 'all' ? '全员（按各自衣柜匹配）' : targetFocus.rig.config.shortLabel,
      lookedAtVessel: this.lookedAtVesselIdx !== -1 ? this.vessels[this.lookedAtVesselIdx] : null,
      isPointerLocked: this.isPointerLocked,
      isLookingDown: this.cameraMode === 'fp' && (this.fpPitch < -0.85 || (this._targetFpPitch !== null && this._targetFpPitch < -0.85)),
      vesselsSummary: this.vessels.map((v) => {
        const oMeta = OUTFIT_META[v.rig.outfitStyle] || OUTFIT_META.original;
        return {
          id: v.id,
          codeTag: v.rig.config.codeTag || v.id.toUpperCase(),
          name: v.rig.config.shortLabel,
          outfitStyle: v.rig.outfitStyle,
          outfitLabel: oMeta.shortLabel,
          outfitIcon: oMeta.icon,
          mindsetLabel: STATE_LABELS[v.rig.controlState] || MINDSET_LABELS[v.rig.mindset] || v.rig.mindset,
          controlState: v.rig.controlState,
          progress: Math.round(v.rig.controlProgress),
          dom: Math.round(v.rig.targetDomination * 100),
          thought: v.currentThought,
          isPossessed: v.isPossessed
        };
      })
    });
  }

  _updatePlay(dt) {
    const active = this.vessels[this.activeVesselIndex];

    // 1. Movement (Keyboard WASD + Mobile Virtual Thumbstick!)
    let fInput = this.virtualMove.y;
    let rInput = this.virtualMove.x;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fInput += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fInput -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rInput += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rInput -= 1;
    const moving = Math.hypot(fInput, rInput) > 0.12;

    if (this.cameraMode === 'entity' || this.cameraMode === 'spirit') {
      const moveSpeed = this.controllerForm === 'parasite' ? 3.5 : 3.4;
      if (moving) {
        const fwd = new THREE.Vector3(Math.sin(this.entityYaw), 0, Math.cos(this.entityYaw));
        const right = new THREE.Vector3(-Math.cos(this.entityYaw), 0, Math.sin(this.entityYaw));
        const dir = new THREE.Vector3().addScaledVector(fwd, fInput).addScaledVector(right, rInput).normalize();
        const mag = Math.min(1, Math.hypot(fInput, rInput));
        this.entityPos.addScaledVector(dir, moveSpeed * mag * dt);
        this._clampSalon(this.entityPos);
      }
      // Vertical float control (Keyboard Space/Shift + Mobile ▲/▼ buttons!)
      if (this.keys.has('Space') || this.virtualFloat > 0) {
        this.entityPos.y = Math.min(3.1, this.entityPos.y + 1.8 * dt);
      }
      if (this.keys.has('ShiftLeft') || this.virtualFloat < 0) {
        const minH = this.controllerForm === 'parasite' ? 0.38 : 0.72;
        this.entityPos.y = Math.max(minH, this.entityPos.y - 1.8 * dt);
      }

      // Continuous Hypnosis Channeling while holding E or Right-Click (never interrupts an active hypno_capture climax!)
      if (this.isChanneling && this.controllerForm === 'hypnotist' && this.lookedAtVesselIdx !== -1) {
        this._channelVfxTimer -= dt;
        const tv = this.vessels[this.lookedAtVesselIdx];
        if (this._channelVfxTimer <= 0 && tv.rig.poseMode !== 'hypno_capture') {
          this._channelVfxTimer = 0.28;
          this._applyHypnosisToVessel(tv, 26, this.camera.position.clone().add(new THREE.Vector3(0, -0.1, 0)), tv.rig.getEyeWorldPosition());
        }
      }
    } else if (!this.soulFlight) {
      const moveYaw = this.cameraMode === 'fp' ? this.fpYaw : this.tpYaw + Math.PI;
      const fwd = new THREE.Vector3(Math.sin(moveYaw), 0, Math.cos(moveYaw));
      const right = new THREE.Vector3(-Math.cos(moveYaw), 0, Math.sin(moveYaw));

      if (moving) {
        active.waypoint = null;
        active.catwalking = false;
        active.following = false;
        active.seatedPillarIdx = -1;
        active.targetFaceYaw = null;
        if (active.rig.poseMode !== 'idle') active.rig.poseMode = 'idle';
        const dir = new THREE.Vector3().addScaledVector(fwd, fInput).addScaledVector(right, rInput).normalize();
        const walkSpeed = active.rig.controlState === 'zombie' ? 1.85 : 2.65;
        active.pos.addScaledVector(dir, walkSpeed * dt);
        this._clampSalon(active.pos);
        active.rig.moveSpeed = walkSpeed;

        if (this.cameraMode === 'tp') {
          const tYaw = Math.atan2(dir.x, dir.z);
          const diff = Math.atan2(Math.sin(tYaw - active.yaw), Math.cos(tYaw - active.yaw));
          active.yaw += diff * Math.min(1, dt * 10);
        }
      } else if (!active.catwalking && !active.waypoint) {
        active.rig.moveSpeed = 0;
      }

      if (this.cameraMode === 'fp') {
        const diff = Math.atan2(Math.sin(this.fpYaw - active.yaw), Math.cos(this.fpYaw - active.yaw));
        active.yaw += diff * Math.min(1, dt * 14);
        active.rig.turnVelocity = diff * 8;
      }
      active.rig.root.rotation.y = active.yaw;
    }

    // 1.5. Advance Active Multi-Stage Control Capture Sequences (Soul / Hypno / Tendril / Parasite / Zombie!)
    const activeSoulSeq = this.captureSeqs.find((s) => s.type === 'soul');
    if (activeSoulSeq && !this.soulFlight) {
      // Smoothly glide camera gaze to frame the target's heart-clutch -> open-arm yearning takeover before Soul Dive!
      const tv = activeSoulSeq.vessel;
      const toT = new THREE.Vector3(tv.pos.x - this.camera.position.x, 1.24 - this.camera.position.y, tv.pos.z - this.camera.position.z);
      const horiz = Math.hypot(toT.x, toT.z) || 1;
      const desiredYaw = Math.atan2(toT.x, toT.z);
      const desiredPitch = THREE.MathUtils.clamp(Math.atan2(toT.y, horiz), -0.65, 0.55);
      if (this.cameraMode === 'fp') {
        const dy = Math.atan2(Math.sin(desiredYaw - this.fpYaw), Math.cos(desiredYaw - this.fpYaw));
        this.fpYaw += dy * Math.min(1, dt * 9.5);
        this.fpPitch = THREE.MathUtils.lerp(this.fpPitch, desiredPitch, Math.min(1, dt * 8.5));
      } else if (this.cameraMode === 'entity' || this.cameraMode === 'spirit') {
        const dy = Math.atan2(Math.sin(desiredYaw - this.entityYaw), Math.cos(desiredYaw - this.entityYaw));
        this.entityYaw += dy * Math.min(1, dt * 9.5);
        this.entityPitch = THREE.MathUtils.lerp(this.entityPitch, desiredPitch, Math.min(1, dt * 8.5));
      }
    }

    for (let i = this.captureSeqs.length - 1; i >= 0; i--) {
      const seq = this.captureSeqs[i];
      seq.timer += dt;
      for (const cue of seq.cues) {
        if (!cue.fired && seq.timer >= cue.at) {
          cue.fired = true;
          cue.fn();
        }
      }
      if (seq.timer >= seq.duration) {
        this.captureSeqs.splice(i, 1);
        if (seq.onComplete) seq.onComplete();
        this._pushHud();
      }
    }

    // 2. Active Zombie Pounce / Claw-Slash Attack Execution + Autonomous Chain-Infection Hunt!
    for (const z of this.vessels) {
      if (z.zombieHuntCooldown > 0) z.zombieHuntCooldown = Math.max(0, z.zombieHuntCooldown - dt);

      if (z.zombieAttack) {
        const atk = z.zombieAttack;
        atk.timer += dt;

        // Track target slightly during windup so lunge connects cleanly
        if (atk.target && atk.timer < 0.32 && !z.isPossessed) {
          const dx = atk.target.pos.x - z.pos.x;
          const dz = atk.target.pos.z - z.pos.z;
          const tYaw = Math.atan2(dx, dz);
          const diff = Math.atan2(Math.sin(tYaw - z.yaw), Math.cos(tYaw - z.yaw));
          z.yaw += diff * Math.min(1, dt * 12);
          z.rig.root.rotation.y = z.yaw;
        }

        // Physical forward pounce surge during strike window (respecting personal-space gap!)
        if (atk.timer >= 0.24 && atk.timer <= 0.50) {
          const fwd = new THREE.Vector3(Math.sin(z.yaw), 0, Math.cos(z.yaw));
          const minDist = atk.target ? z.pos.distanceTo(atk.target.pos) : 99;
          if (minDist > 0.78) {
            z.pos.addScaledVector(fwd, 0.85 * dt);
            this._clampSalon(z.pos);
          }
        }

        // PEAK CLAW-GRAB & BITE IMPACT FRAME (0.42s)!
        if (!atk.hitApplied && atk.timer >= 0.42) {
          atk.hitApplied = true;
          const strikePos = z.pos.clone().add(new THREE.Vector3(Math.sin(z.yaw) * 0.45, 0, Math.cos(z.yaw) * 0.45));
          // Fierce X-shaped Crimson + Emerald Zombie Claw Slash VFX!
          this.vfx.spawnSlashArc(strikePos, z.yaw, {
            color: '#ff2850',
            radius: 0.95,
            thickness: 0.22,
            tiltZ: 0.45,
            duration: 0.28,
            sweepAngle: Math.PI * 0.85
          });
          this.vfx.spawnSlashArc(strikePos, z.yaw, {
            color: '#34f5b8',
            radius: 0.88,
            thickness: 0.18,
            tiltZ: -0.42,
            duration: 0.30,
            sweepAngle: Math.PI * 0.80
          });

          if (atk.target && atk.target.rig.controlState !== 'zombie' && z.pos.distanceTo(atk.target.pos) < 2.25) {
            this._applyZombieToVessel(atk.target, z.rig.getEyeWorldPosition(), atk.target.rig.getEyeWorldPosition(), true);
          } else {
            this.sound.playZombieInfect();
            this.vfx.spawnHitSparks(strikePos.clone().add(new THREE.Vector3(0, 1.15, 0)), '#ff3258', 12);
          }
        }

        if (atk.timer >= atk.duration) {
          z.zombieAttack = null;
          z.zombieHuntCooldown = 0.85;
          if (z.rig.poseMode === 'zombie_attack') z.rig.setPose('idle');
        }
      }
    }

    if (this.autoSpreadZombie) {
      this._zombieSpreadTimer -= dt;
      if (this._zombieSpreadTimer <= 0) {
        this._zombieSpreadTimer = 0.28;
        for (const z of this.vessels) {
          if (z.rig.controlState !== 'zombie' || z.isPossessed || z.zombieAttack) continue;
          if (z.rig.poseMode === 'zombie_bitten' || z.zombieHuntCooldown > 0) continue;

          // Hunt the NEAREST uninfected girl!
          let victim = null;
          let bestDist = Infinity;
          for (const o of this.vessels) {
            if (o === z || o.rig.controlState === 'zombie') continue;
            const d = z.pos.distanceTo(o.pos);
            if (d < bestDist) {
              bestDist = d;
              victim = o;
            }
          }

          if (victim) {
            if (bestDist <= 1.24) {
              // Close enough -> LAUNCH FIERCE ZOMBIE ATTACK-INFECTION POUNCE!
              this._startZombieAttack(z, victim);
            } else {
              // Stalk smoothly toward uninfected victim (updates dynamically!)
              const toV = new THREE.Vector3().subVectors(victim.pos, z.pos).setY(0).normalize();
              z.waypoint = { pos: victim.pos.clone().addScaledVector(toV, -1.02), facePos: victim.pos.clone() };
            }
          }
        }
      }
    }

    // 3. Update All 3 Girls' Waypoints, Catwalk, Loyal Following AI, Thoughts & Organic Breathing Rigs
    const viewerWorldPos = this.camera.position.clone();
    const leaderPos = this.cameraMode === 'entity' || this.cameraMode === 'spirit' ? this.entityPos : active.pos;
    const leaderYaw = this.cameraMode === 'entity' || this.cameraMode === 'spirit' ? this.entityYaw : active.yaw;
    const followerList = this.vessels.filter((o) => o.following && !o.zombieAttack);

    for (const v of this.vessels) {
      const isDirectControlled =
        v.isPossessed && this.cameraMode !== 'entity' && this.cameraMode !== 'spirit' && !v.catwalking && !v.waypoint && !v.following;

      if (!isDirectControlled) {
        if (v.catwalking) {
          v.catwalkAngle += dt * 0.72;
          const tx = Math.sin(v.catwalkAngle) * 2.4;
          const tz = -0.7 + Math.sin(v.catwalkAngle * 2) * 1.3;
          const dx = tx - v.pos.x;
          const dz = tz - v.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            const spd = 1.72;
            v.pos.x += (dx / dist) * spd * dt;
            v.pos.z += (dz / dist) * spd * dt;
            const targetYaw = Math.atan2(dx, dz);
            const diff = Math.atan2(Math.sin(targetYaw - v.yaw), Math.cos(targetYaw - v.yaw));
            v.yaw += diff * Math.min(1, dt * 7);
            v.rig.turnVelocity = diff * 5.0;
            v.rig.moveSpeed = spd;
          }
          v.rig.root.rotation.y = v.yaw;
        } else if (v.waypoint) {
          const dx = v.waypoint.pos.x - v.pos.x;
          const dz = v.waypoint.pos.z - v.pos.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.14) {
            const spd = v.rig.controlState === 'zombie' ? 1.35 : 2.15;
            v.pos.x += (dx / dist) * spd * dt;
            v.pos.z += (dz / dist) * spd * dt;
            const targetYaw = Math.atan2(dx, dz);
            const diff = Math.atan2(Math.sin(targetYaw - v.yaw), Math.cos(targetYaw - v.yaw));
            v.yaw += diff * Math.min(1, dt * 9);
            v.rig.turnVelocity = diff * 5.5;
            v.rig.moveSpeed = spd;
          } else {
            v.rig.moveSpeed = 0;
            if (v.waypoint.pillarIdx !== undefined && this.salon.pillarSeats?.[v.waypoint.pillarIdx]) {
              const seat = this.salon.pillarSeats[v.waypoint.pillarIdx];
              v.pos.copy(seat.pos);
              v.seatedPillarIdx = v.waypoint.pillarIdx;
              this.sound.playPossess();
              this.vfx.spawnDesireHearts(v.pos, 14);
              this.vfx.spawnAscendAuraRing(v.pos, '#ff90e0', 0.92, 0.14, 1.62, 0.58);
              const sitLine = this._getActionLine(v, 'pillar_sit');
              v.currentThought = sitLine.replace(/[「」]/g, '');
              v.thoughtTimer = 10.0;
              this._showDialogue(v.rig.config.shortLabel, sitLine, '#ff8ce6');
              this._pushHud();
            }
            if (v.waypoint.facePos) {
              v.targetFaceYaw = Math.atan2(v.waypoint.facePos.x - v.pos.x, v.waypoint.facePos.z - v.pos.z);
            }
            if (v.waypoint.onArrivePose) {
              v.rig.setPose(v.waypoint.onArrivePose);
            }
            v.waypoint = null;
          }
          v.rig.root.rotation.y = v.yaw;
        } else if (v.following && !v.zombieAttack) {
          // Loyal Escort Following AI: gracefully trails Master in alluring catwalk stride,
          // then pauses and holds a deep devoted bow gazing up whenever Master stops!
          const fIdx = Math.max(0, followerList.indexOf(v));
          const sideOff = followerList.length <= 1 ? 0 : (fIdx - (followerList.length - 1) / 2) * 1.05;
          const lFwdX = Math.sin(leaderYaw);
          const lFwdZ = Math.cos(leaderYaw);
          const lRightX = lFwdZ;
          const lRightZ = -lFwdX;
          const escortTarget = new THREE.Vector3(
            leaderPos.x - lFwdX * 1.28 + lRightX * sideOff,
            0,
            leaderPos.z - lFwdZ * 1.28 + lRightZ * sideOff
          );
          this._clampSalon(escortTarget);

          const dx = escortTarget.x - v.pos.x;
          const dz = escortTarget.z - v.pos.z;
          const dist = Math.hypot(dx, dz);

          if (dist > 0.34) {
            const spd = v.rig.controlState === 'zombie' ? 1.45 : Math.min(2.35, 1.35 + dist * 0.65);
            v.pos.x += (dx / dist) * spd * dt;
            v.pos.z += (dz / dist) * spd * dt;
            const targetYaw = Math.atan2(dx, dz);
            const diff = Math.atan2(Math.sin(targetYaw - v.yaw), Math.cos(targetYaw - v.yaw));
            v.yaw += diff * Math.min(1, dt * 8.5);
            v.rig.turnVelocity = diff * 5.2;
            v.rig.moveSpeed = spd;
            if (v.rig.poseMode !== 'catwalk') v.rig.poseMode = 'catwalk';
          } else {
            v.rig.moveSpeed = 0;
            if (v.rig.poseMode === 'catwalk' || v.rig.poseMode === 'idle') {
              v.rig.setPose('bow_idle');
            }
            const faceYaw = Math.atan2(leaderPos.x - v.pos.x, leaderPos.z - v.pos.z);
            const diff = Math.atan2(Math.sin(faceYaw - v.yaw), Math.cos(faceYaw - v.yaw));
            v.yaw += diff * Math.min(1, dt * 7.5);
            v.rig.turnVelocity = diff * 3.8;
          }
          v.rig.root.rotation.y = v.yaw;
        } else {
          v.rig.moveSpeed = 0;
          // Smooth arrival turn (eliminates 1-frame 180° snap & keeps hair/skirt SpringBones silky!)
          if (v.targetFaceYaw !== null) {
            const diff = Math.atan2(Math.sin(v.targetFaceYaw - v.yaw), Math.cos(v.targetFaceYaw - v.yaw));
            v.yaw += diff * Math.min(1, dt * 8.5);
            v.rig.turnVelocity = diff * 4.5;
            v.rig.root.rotation.y = v.yaw;
            if (Math.abs(diff) < 0.025) {
              v.yaw = v.targetFaceYaw;
              v.rig.root.rotation.y = v.yaw;
              v.targetFaceYaw = null;
            }
          }
        }
      }

      // Soft personal-space separation (never bump seated heroines off their white marble pillar!)
      if (v.rig.poseMode !== 'pillar_bliss') {
        for (const other of this.vessels) {
          if (other === v) continue;
          const dx = v.pos.x - other.pos.x;
          const dz = v.pos.z - other.pos.z;
          const dSq = dx * dx + dz * dz;
          const minD = 0.72;
          if (dSq > 0.0001 && dSq < minD * minD) {
            const d = Math.sqrt(dSq);
            const push = (minD - d) * 3.0 * dt;
            v.pos.x += (dx / d) * push;
            v.pos.z += (dz / d) * push;
            this._clampSalon(v.pos);
          }
        }
      } else {
        // Periodic blissful rose-gold hearts drifting up around heroines seated on the white marble pillars!
        v.blissHeartTimer -= dt;
        if (v.blissHeartTimer <= 0) {
          v.blissHeartTimer = 2.5 + Math.random() * 1.4;
          this.vfx.spawnDesireHearts(v.pos, 6);
        }
      }

      // Refresh living thoughts (prefers active controlState thoughts when hypnotized/tendriled/zombie/parasite!)
      v.thoughtTimer -= dt;
      if (v.thoughtTimer <= 0) {
        v.thoughtTimer = 5.5 + Math.random() * 4.0;
        if (!v.rig.customThought) {
          const stPool = v.rig.controlState !== 'normal' ? v.rig.config.stateThoughts[v.rig.controlState] : null;
          const pool = stPool || v.rig.config.mindsets[v.rig.mindset] || v.rig.config.mindsets.devoted;
          v.currentThought = pool[Math.floor(Math.random() * pool.length)];
        }
      }

      v.rig.gazeWorldTarget = viewerWorldPos;
      const isFPSelf = v.isPossessed && this.cameraMode === 'fp' && !this.soulFlight;
      const distSq = v.pos.distanceToSquared(viewerWorldPos);
      const reducedRate =
        !v.isPossessed &&
        (this.qualityPreset === 'turbo' || (this.qualityPreset === 'balanced' && distSq > 14.0));
      v.rig.update(dt, {
        isPossessed: v.isPossessed,
        isFirstPersonSelf: isFPSelf,
        fpPitch: this.fpPitch,
        reducedRate
      });
    }

    // 4. Camera Placement WITH Organic Living Breathing Feel!
    const breathBob = Math.sin(this.elapsed * 2.1) * 0.014;
    const walkBob = moving ? Math.abs(Math.sin(this.elapsed * 7.6)) * 0.022 : 0;

    if (this.soulFlight) {
      this.soulFlight.t += dt;
      const p = Math.min(1, this.soulFlight.t / this.soulFlight.duration);
      const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      const targetV = this.vessels[this.soulFlight.targetIdx];
      const destEye = targetV.rig.getEyeWorldPosition();
      const mid = this.soulFlight.fromPos.clone().lerp(destEye, 0.5);
      mid.y += 0.42;
      const inv = 1 - ease;
      this.camera.position.set(
        inv * inv * this.soulFlight.fromPos.x + 2 * inv * ease * mid.x + ease * ease * destEye.x,
        inv * inv * this.soulFlight.fromPos.y + 2 * inv * ease * mid.y + ease * ease * destEye.y,
        inv * inv * this.soulFlight.fromPos.z + 2 * inv * ease * mid.z + ease * ease * destEye.z
      );
      const lookDir = new THREE.Vector3(
        Math.sin(this.fpYaw) * Math.cos(this.fpPitch),
        Math.sin(this.fpPitch),
        Math.cos(this.fpYaw) * Math.cos(this.fpPitch)
      );
      const targetQuat = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(destEye, destEye.clone().add(lookDir), new THREE.Vector3(0, 1, 0))
      );
      this.camera.quaternion.copy(this.soulFlight.fromQuat).slerp(targetQuat, ease);
      if (p >= 1) this.soulFlight = null;
    } else if (this.cameraMode === 'fp') {
      // Smooth one-tap look-down glide when triggered via [L] / button
      if (this._targetFpPitch !== null) {
        this.fpPitch = THREE.MathUtils.lerp(this.fpPitch, this._targetFpPitch, Math.min(1, dt * 8.5));
        if (Math.abs(this.fpPitch - this._targetFpPitch) < 0.01) {
          this.fpPitch = this._targetFpPitch;
          this._targetFpPitch = null;
        }
      }

      const fpBase = active.rig.getFirstPersonBasePosition
        ? active.rig.getFirstPersonBasePosition()
        : active.rig.getEyeWorldPosition();
      const bodyFwd = new THREE.Vector3(Math.sin(active.yaw), 0, Math.cos(active.yaw));
      // Smoothly glide camera slightly forward & up as you look down so chest -> apron -> skirt -> thighs -> silk stockings -> shoes
      // sit completely unobstructed in the center of the viewport above the bottom HUD bar!
      const downT = THREE.MathUtils.clamp((-this.fpPitch - 0.15) / 1.32, 0, 1);
      const joltShiver =
        active.rig.obeyJoltTimer > 0
          ? Math.sin(active.rig.obeyJoltTimer * 30) * (active.rig.obeyJoltTimer / 0.44) * 0.011
          : 0;
      this.camera.position.copy(fpBase).addScaledVector(bodyFwd, 0.04 + downT * 0.135);
      this.camera.position.y += downT * 0.036 + breathBob * 0.78 + joltShiver;

      const lookDir = new THREE.Vector3(
        Math.sin(this.fpYaw) * Math.cos(this.fpPitch),
        Math.sin(this.fpPitch),
        Math.cos(this.fpYaw) * Math.cos(this.fpPitch)
      );
      this.camera.lookAt(this.camera.position.clone().add(lookDir));
    } else if (this.cameraMode === 'tp') {
      const focus = active.pos;
      const cx = focus.x + Math.sin(this.tpYaw) * Math.cos(this.tpPitch) * this.tpDist;
      const cy = this.tpTargetY + Math.sin(this.tpPitch) * this.tpDist;
      const cz = focus.z + Math.cos(this.tpYaw) * Math.cos(this.tpPitch) * this.tpDist;
      this.camera.position.lerp(new THREE.Vector3(cx, Math.max(0.32, cy), cz), Math.min(1, dt * 10));
      this.camera.lookAt(focus.x, this.tpTargetY, focus.z);
    } else {
      // First-Person Controller Entity Mode (Hypnotist / Shadow Tendril / Zombie / Low-Gliding Parasite!)
      const glideOsc = this.controllerForm === 'parasite' ? Math.sin(this.elapsed * 3.8) * 0.025 : breathBob + walkBob;
      this.camera.position.set(this.entityPos.x, this.entityPos.y + glideOsc, this.entityPos.z);
      const lookDir = new THREE.Vector3(
        Math.sin(this.entityYaw) * Math.cos(this.entityPitch),
        Math.sin(this.entityPitch),
        Math.cos(this.entityYaw) * Math.cos(this.entityPitch)
      );
      this.camera.lookAt(this.camera.position.clone().add(lookDir));
    }

    // Adaptive Natural FOV: wider in First-Person (especially portrait mobile!) so body, hands & stockings frame effortlessly!
    const isPortrait = window.innerHeight > window.innerWidth;
    const targetFov =
      this.cameraMode === 'fp'
        ? isPortrait ? 78 : 70
        : this.cameraMode === 'tp'
          ? 56
          : isPortrait ? 68 : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.15) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 8));
      this.camera.updateProjectionMatrix();
    }

    // Update First-Person 3D Controller Viewmodel Props!
    const showFpProp = this.cameraMode === 'entity' && this.controllerForm !== 'soul';
    this.fpRig.setMode(this.controllerForm, showFpProp);
    this.fpRig.update(dt, this.elapsed, this.isChanneling, showFpProp);

    // 5. Look-At Target Detection (zero per-frame Vector3 allocations!)
    const camDir = this.camera.getWorldDirection(this._tmpCamDir);
    let bestLookIdx = -1;
    let bestDot = 0.86;
    for (const v of this.vessels) {
      if (v.isPossessed && this.cameraMode === 'fp') continue;
      this._tmpChestPos.set(v.pos.x, v.pos.y + 1.25, v.pos.z);
      this._tmpToV.subVectors(this._tmpChestPos, this.camera.position);
      const dist = this._tmpToV.length();
      if (dist > 0.35 && dist < 8.5) {
        const dot = this._tmpToV.divideScalar(dist).dot(camDir);
        if (dot > bestDot) {
          bestDot = dot;
          bestLookIdx = v.index;
        }
      }
    }
    if (bestLookIdx !== this.lookedAtVesselIdx) {
      this.lookedAtVesselIdx = bestLookIdx;
      this._pushHud();
    }

    // 6. Puppet Strings
    if (this.showStrings) {
      const stringVessels = this.vessels.filter(
        (v) => !(v.isPossessed && this.cameraMode === 'fp') && v.rig.dominationLevel > 0.35
      );
      this.vfx.updatePuppetStrings(this.elapsed, stringVessels, this.entityPos, false, true);
    } else {
      this.vfx.updatePuppetStrings(this.elapsed, [], this.entityPos, false, true);
    }

    // 7. Floating Live Mind-Read Bubbles (throttled to 30Hz to cut DOM layout overhead by 50%!)
    this._bubbleUpdateAccum += dt;
    if (this.ui.updateMindBubbles && this._bubbleUpdateAccum >= 0.033) {
      this._bubbleUpdateAccum = 0;
      const bubbles = [];
      for (const v of this.vessels) {
        if (v.isPossessed && this.cameraMode === 'fp') continue;
        this._tmpHeadTop.set(v.pos.x, v.pos.y + 1.90, v.pos.z);
        const scr = this._projectToScreen(this._tmpHeadTop);
        if (!scr.visible) continue;
        if (this._tmpHeadTop.distanceToSquared(this.camera.position) > 121) continue;
        bubbles.push({
          id: v.id,
          index: v.index,
          name: v.rig.config.shortLabel,
          mindsetLabel: STATE_LABELS[v.rig.controlState] || MINDSET_LABELS[v.rig.mindset] || v.rig.mindset,
          controlState: v.rig.controlState,
          progress: Math.round(v.rig.controlProgress),
          thought: v.currentThought,
          color: v.rig.config.accentColor,
          isLookedAt: v.index === this.lookedAtVesselIdx,
          showThought: this.showThoughts,
          controllerForm: this.controllerForm,
          cameraMode: this.cameraMode,
          x: scr.x,
          y: scr.y
        });
      }
      this.ui.updateMindBubbles(bubbles);
    }
  }

  _updateTitle(dt) {
    this.fpRig.setMode('soul', false);
    const reduced = this.qualityPreset === 'turbo';
    for (const v of this.vessels) {
      v.rig.gazeWorldTarget = this.camera.position;
      v.rig.update(dt, { isPossessed: false, isFirstPersonSelf: false, reducedRate: reduced });
    }
    this.vfx.updatePuppetStrings(this.elapsed, this.vessels, this.entityPos, false, true);
    const sway = Math.sin(this.elapsed * 0.42) * 0.42;
    this._tmpTitleCam.set(sway, 1.44, 2.85);
    this.camera.position.lerp(this._tmpTitleCam, Math.min(1, dt * 4));
    this.camera.lookAt(0, 1.05, -1.60);
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const rawDt = Math.max(0.001, (now - this._lastTime) / 1000);
    const dt = Math.min(0.05, rawDt);
    this._lastTime = now;
    this.elapsed += dt;

    // Live FPS tracking & dynamic auto-resolution scaler in 'balanced' mode!
    this._fpsFrames++;
    this._fpsWindow += rawDt;
    if (this._fpsWindow >= 1.0) {
      this._currentFps = Math.round(this._fpsFrames / this._fpsWindow);
      this._fpsFrames = 0;
      this._fpsWindow = 0;
      if (this.qualityPreset === 'balanced' && this._vrmLoadedCount >= 3) {
        if (this._currentFps < 34) {
          this._lowFpsStreak++;
          if (this._lowFpsStreak >= 3 && this._autoPixelCap > 1.0) {
            this._autoPixelCap = Math.max(1.0, +(this._autoPixelCap - 0.15).toFixed(2));
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this._autoPixelCap));
            this._lowFpsStreak = 0;
          }
        } else {
          this._lowFpsStreak = 0;
        }
      }
      this._notifyPerf();
    }

    // Sync live White Marble Pillar Seat glow occupancy
    if (this.salon.pillarSeats) {
      for (let i = 0; i < this.salon.pillarSeats.length; i++) {
        this.salon.pillarSeats[i].occupied = this.vessels.some(
          (v) => v.rig.poseMode === 'pillar_bliss' && v.seatedPillarIdx === i
        );
      }
    }

    this.salon.update(dt, this.elapsed);
    this.vfx.update(dt, this.elapsed);

    if (this.mode === 'play') {
      this._updatePlay(dt);
    } else {
      this._updateTitle(dt);
    }

    // PASS 1: Real-Time Mirror Reflection (Show ALL heads, hide FPS viewmodels so mirror reflects clean room!)
    for (const v of this.vessels) v.rig.setHeadVisible(true);
    const prevFpVis = this.fpRig.root.visible;
    this.fpRig.root.visible = false;
    this.salon.renderMirror(this.renderer, this.camera);
    this.fpRig.root.visible = prevFpVis;

    // PASS 2: Main Viewport (Per-Vessel VRM Layer Isolation so ONLY own head hides in First-Person!)
    for (let layer = 10; layer <= 17; layer++) {
      this.camera.layers.enable(layer);
    }
    if (this.mode === 'play' && this.cameraMode === 'fp' && !this.soulFlight) {
      const activeRig = this.vessels[this.activeVesselIndex].rig;
      activeRig.setHeadVisible(false);
      this.camera.layers.disable(activeRig.thirdPersonLayer);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
