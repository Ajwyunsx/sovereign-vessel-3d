import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';

import { CHARACTER_ROSTER } from './AnimeCharacterRig.js';
import { createAnimeMaterial } from '../rendering/AnimeShaders.js';
import {
  createLaceTexture,
  createHypnoSpiralTexture,
  createMagicCircleTexture
} from './FaceTextureFactory.js';
import { buildRibbonBowMesh, buildTaperedTendrilGeometry } from './GeometryUtils.js';
import { applyVrmOutfitStyle } from './VrmOutfitStyler.js';

let sharedLoader = null;
let sharedLaceTex = null;
let sharedHypnoTex = null;
const sharedCircleTextures = {};

// Reusable scratch math objects (zero per-frame GC churn!)
const AX_X = new THREE.Vector3(1, 0, 0);
const AX_Y = new THREE.Vector3(0, 1, 0);
const AX_Z = new THREE.Vector3(0, 0, 1);
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qC = new THREE.Quaternion();
const _qD = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpVec = new THREE.Vector3();
const _cGrayBase = new THREE.Color('#bcc4cc');
const _cGrayShade = new THREE.Color('#505862');
const _cBodyShade = new THREE.Color('#747c86');
const _cRedEyeColor = new THREE.Color('#ff3652');
const _cRedEyeShade = new THREE.Color('#7a0618');
const _cRedEyeEmissive = new THREE.Color('#660414');
const _cPaleSclera = new THREE.Color('#d2d8e0');
const _cParasiteTint = new THREE.Color('#d2e8ff');
const _cTmp = new THREE.Color();
const _cTmp2 = new THREE.Color();

// Frame-rate independent exponential damping & expressive anime easing curves
function expDamp(speed, dt) {
  return 1 - Math.exp(-speed * Math.max(0.001, dt));
}
function easeOutCubic(u) {
  const x = Math.max(0, Math.min(1, u));
  return 1 - (1 - x) * (1 - x) * (1 - x);
}
function easeInOutCubic(u) {
  const x = Math.max(0, Math.min(1, u));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}
function easeInOutQuart(u) {
  const x = Math.max(0, Math.min(1, u));
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}
function easeOutBack(u) {
  const x = Math.max(0, Math.min(1, u));
  const c1 = 1.65;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function getVrmLoader() {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.register((parser) => new VRMLoaderPlugin(parser));
  }
  return sharedLoader;
}

function getLaceTex() {
  if (!sharedLaceTex) sharedLaceTex = createLaceTexture();
  return sharedLaceTex;
}
function getHypnoTex() {
  if (!sharedHypnoTex) sharedHypnoTex = createHypnoSpiralTexture();
  return sharedHypnoTex;
}
function getCircleTex(hex) {
  if (!sharedCircleTextures[hex]) {
    sharedCircleTextures[hex] = createMagicCircleTexture(hex, '#ffe082');
  }
  return sharedCircleTextures[hex];
}

// ============================================================================
// EXACT ANATOMICAL QUATERNION POSE BUILDERS (Canonical VRM 1.0: +Z front, +Y up, +X left)
// Automatically conjugated by R_y(PI) -> (-qx, +qy, -qz, qw) for VRM 0.x — 100% EXACT in SO(3)!
// ============================================================================
function makeTorsoQuat(pitch, yaw = 0, roll = 0, out = new THREE.Quaternion()) {
  _euler.set(pitch, yaw, roll, 'YXZ');
  return out.setFromEuler(_euler);
}

/**
 * Symmetric anatomical upper-arm quaternion:
 * - side:   +1 = Left (+X), -1 = Right (-X)
 * - down:   drop down from T-pose (0 = T-pose, ~1.15 = graceful relaxed at side)
 * - fwd:    swing hanging arm forward (+Z) around X
 * - inw:    sweep arm horizontally inward toward front center (+Z) around Y
 * - rollIn: internal shoulder roll (+ turns elbow bend INWARD toward chest/lap; - turns outward)
 */
function makeUpperArmQuat(side, down, fwd, inw = 0, rollIn = 0, out = new THREE.Quaternion()) {
  _qA.setFromAxisAngle(AX_X, rollIn);
  _qB.setFromAxisAngle(AX_Z, -side * down);
  _qC.setFromAxisAngle(AX_Y, -side * inw);
  _qD.setFromAxisAngle(AX_X, -fwd);
  return out.copy(_qD).multiply(_qC).multiply(_qB).multiply(_qA);
}

/**
 * Anatomical forearm elbow hinge: bend >= 0 ALWAYS bends forward/inward (NEVER backwards!).
 */
function makeLowerArmQuat(side, bend, pronate = 0, out = new THREE.Quaternion()) {
  _qA.setFromAxisAngle(AX_Y, -side * Math.max(0, bend));
  _qB.setFromAxisAngle(AX_X, pronate);
  return out.copy(_qA).multiply(_qB);
}

/**
 * Graceful wrist relaxation: bendDown > 0 droops wrist gently; flexIn > 0 curves hand slightly inward.
 */
function makeHandQuat(side, bendDown = 0, flexIn = 0, twist = 0, out = new THREE.Quaternion()) {
  _qA.setFromAxisAngle(AX_Z, -side * bendDown);
  _qB.setFromAxisAngle(AX_Y, -side * flexIn);
  _qC.setFromAxisAngle(AX_X, twist);
  return out.copy(_qB).multiply(_qA).multiply(_qC);
}

function makeShoulderQuat(side, lift = 0, fwd = 0, out = new THREE.Quaternion()) {
  _qA.setFromAxisAngle(AX_Z, side * lift);
  _qB.setFromAxisAngle(AX_Y, -side * fwd);
  return out.copy(_qB).multiply(_qA);
}

function makeUpperLegQuat(side, fwd, outAbduct = 0, yawOut = 0, out = new THREE.Quaternion()) {
  _qA.setFromAxisAngle(AX_X, -fwd);
  _qB.setFromAxisAngle(AX_Z, side * outAbduct);
  _qC.setFromAxisAngle(AX_Y, -side * yawOut);
  return out.copy(_qA).multiply(_qB).multiply(_qC);
}

function makeKneeQuat(bend, out = new THREE.Quaternion()) {
  return out.setFromAxisAngle(AX_X, Math.max(0, bend));
}

function makeFootQuat(toeUp, roll = 0, out = new THREE.Quaternion()) {
  _qA.setFromAxisAngle(AX_X, -toeUp);
  _qB.setFromAxisAngle(AX_Z, roll);
  return out.copy(_qA).multiply(_qB);
}

function makeFingerCurlQuat(side, curl, out = new THREE.Quaternion()) {
  return out.setFromAxisAngle(AX_Z, -side * curl);
}

/**
 * High-Craft Real VRM (VRoid / Open-Source Anime 3D Model) Character Adapter.
 * Features:
 * - Real VRM 0.x & 1.0 loading via @pixiv/three-vrm (MToon + SpringBone hair/skirt physics + Live Eye LookAt!)
 * - Exact SO(3) Quaternion Slerp animation system with 100% anatomically verified VRM 0.x & 1.0 joint axes
 * - Full-body natural posture: contrapposto hips, shoulder breathing, neck+head split, ankle floor-contact,
 *   and expressive feminine hand/finger gestures (relaxed, V-peace, skirt-pinch, zombie claw)!
 * - Per-pixel 3D-guided outfit & silk-stocking styler (Maid / White-Stockings Nurse / Black JK)
 * - Per-vessel First-Person Layer Isolation (layer 10+index) so your own head hides cleanly in FP
 *   while staying 100% VISIBLE in the Real-Time Mirror AND keeping other girls' heads fully visible!
 */
export class VrmCharacterRig {
  constructor(charId, vesselIndex = 0, modelUrl = null) {
    this.id = charId;
    this.vesselIndex = vesselIndex;
    this.thirdPersonLayer = 10 + vesselIndex; // 5 girls: layers 10, 11, 12, 13, 14
    this.config = CHARACTER_ROSTER[charId] || CHARACTER_ROSTER.a2;
    this.outfitStyle = this.config.defaultOutfit || 'maid';
    this.modelUrl = modelUrl;

    this.root = new THREE.Group();
    this.root.name = `vessel_vrm_${charId}`;

    this.vrm = null;
    this.isVrm0 = false;
    this.loaded = false;
    this.vrmMaterials = [];
    this.originalMatState = new Map();
    this._grayTexCache = new Map();
    this._usingGrayMaps = false;
    this._roleAccessoryMats = [];
    this.roleAccessorySets = {};

    // Shared gameplay state fields (exact parity with AnimeCharacterRig!)
    this.dominationLevel = 0.65;
    this.targetDomination = 0.65;
    this.controlState = 'normal'; // 'normal' | 'hypno' | 'tendril' | 'zombie' | 'parasite'
    this.controlProgress = 0;
    this.mindset = 'devoted';
    this.customThought = null;
    this.poseMode = 'idle'; // 'idle' | 'bow_idle' | 'curtsy' | 'kneel' | 'twirl' | 'cute' | 'catwalk'
    this.poseTimer = 0;
    this.animTime = Math.random() * 10;
    this.moveSpeed = 0;
    this.turnVelocity = 0;
    this.possessPulseTimer = 0;
    this.obeyJoltTimer = 0;
    this.obeyJoltStrength = 1.0;
    this.gazeWorldTarget = null;
    this.gazeEnabled = true;

    this.blinkCooldown = 2.2 + Math.random() * 2.5;
    this.blinkPhase = 0;
    this._doubleBlinkLeft = 0;
    this._statusBlend = 0;
    this._baseHipsX = 0.0;
    this._baseHipsY = 0.94;
    this._baseHipsZ = 0.0;
    this._hasUpperChest = false;
    this._walkPhase = Math.random() * Math.PI * 2;
    this._walkBlend = 0;
    this._smoothTurn = 0;
    this._boneQuats = new Map(); // Smoothly slerped normalized quaternion state per bone
    this._tmpQuat = new THREE.Quaternion();
    this._tmpQuat2 = new THREE.Quaternion();
    this._accumDt = 0;
    this._skipToggle = vesselIndex & 1;
    this._cachedStringAnchors = [];

    // Live VRM Eye-LookAt local target anchor
    this._lookAtTarget = new THREE.Object3D();
    this._lookAtTarget.position.set(0, 1.50, 2.5);
    this.root.add(this._lookAtTarget);

    // STRICT REAL VRM ONLY — never instantiate or display any procedural code-drawn body!
    this.fallbackRig = null;

    this.stringAnchors = [];
    this.attachments = {};
    this.bodyTendrils = [];
    this.eyeAnchor = new THREE.Object3D();
    this.eyeAnchor.position.set(0, 1.46, 0.08);
    this.root.add(this.eyeAnchor);
    this.fpNeckAnchor = new THREE.Object3D();
    this.fpNeckAnchor.position.set(0, 1.44, 0.04);
    this.root.add(this.fpNeckAnchor);

    this._buildFloorCircle();

    if (modelUrl) {
      this.loadVrmFromUrl(modelUrl);
    }
  }

  _buildFloorCircle() {
    const circleMat = new THREE.MeshBasicMaterial({
      map: getCircleTex(this.config.dominationColor),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const circleMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), circleMat);
    circleMesh.rotation.x = -Math.PI / 2;
    circleMesh.position.y = 0.018;
    this.root.add(circleMesh);
    this.footCircle = circleMesh;
  }

  async loadVrmFromUrl(url, options = {}) {
    const { isCustomUpload = false, onLoaded = null } = options;
    const loader = getVrmLoader();

    try {
      const gltf = await loader.loadAsync(url);
      const vrm = gltf.userData.vrm;
      if (!vrm) {
        console.warn(`[VRM] File ${url} did not contain VRM data.`);
        return false;
      }

      this._disposeCurrentVrm();

      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.removeUnnecessaryJoints(gltf.scene);
      VRMUtils.rotateVRM0(vrm);

      this.vrm = vrm;
      this.isVrm0 = vrm.meta?.metaVersion === '0';
      this.loaded = true;

      // Apply per-pixel 3D-coordinate-guided Maid / White-Stockings Nurse / Black JK / White-Stockings JK outfit!
      if (!isCustomUpload) {
        try {
          applyVrmOutfitStyle(vrm, this.outfitStyle, this.isVrm0);
        } catch (styleErr) {
          console.error(`[VRM] Outfit styling failed for ${url}, keeping original VRM textures:`, styleErr);
        }
      }

      // Normalize height & floor grounding cleanly (~1.58-1.60m anime proportions)
      vrm.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(vrm.scene);
      const rawHeight = Math.max(0.5, box.max.y - box.min.y);
      const targetHeight = 1.58 + (this.vesselIndex % 3) * 0.01;
      const scaleFactor = THREE.MathUtils.clamp(targetHeight / rawHeight, 0.72, 1.35);
      vrm.scene.scale.setScalar(scaleFactor);
      vrm.scene.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(vrm.scene);
      vrm.scene.position.y -= scaledBox.min.y;

      vrm.scene.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.frustumCulled = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m || this.originalMatState.has(m)) continue;
            if (m.map) m.map.anisotropy = Math.min(m.map.anisotropy || 1, 4);
            this.vrmMaterials.push(m);
            this.originalMatState.set(m, {
              name: m.name || '',
              color: m.color ? m.color.clone() : new THREE.Color('#ffffff'),
              shadeColorFactor: m.shadeColorFactor ? m.shadeColorFactor.clone() : null,
              emissive: m.emissive ? m.emissive.clone() : null,
              map: m.map || null,
              shadeMultiplyTexture: m.shadeMultiplyTexture || null
            });
          }
        }
      });

      // Setup per-vessel First-Person layer isolation + guaranteed Face/Hair/Skull-cap masking!
      // (VRoid beta/stable VRMs often ship with empty meshAnnotations[], so we explicitly isolate head meshes!)
      if (vrm.firstPerson) {
        vrm.firstPerson.setup({
          firstPersonOnlyLayer: 9,
          thirdPersonOnlyLayer: this.thirdPersonLayer
        });
      }
      this._setupFirstPersonHeadMask(vrm);

      // Hook up live VRM anime eye-tracking pupils!
      if (vrm.lookAt) {
        vrm.lookAt.target = this._lookAtTarget;
      }

      // Record rest NORMALIZED hips position & upperChest availability for continuous spine S-curves!
      const hipsNorm = vrm.humanoid?.getNormalizedBoneNode('hips');
      if (hipsNorm) {
        this._baseHipsX = hipsNorm.position.x;
        this._baseHipsY = hipsNorm.position.y;
        this._baseHipsZ = hipsNorm.position.z;
      }
      this._hasUpperChest = Boolean(vrm.humanoid?.getNormalizedBoneNode('upperChest'));

      this.root.add(vrm.scene);
      this._attachVrmRigAccessories(!isCustomUpload);

      // Immediately snap into initial graceful pose & settle SpringBones so there is ZERO T-pose flash!
      this.update(0.016, { snapImmediate: true });
      if (vrm.springBoneManager?.reset) {
        vrm.springBoneManager.reset();
      }

      if (onLoaded) onLoaded(this);
      return true;
    } catch (err) {
      const attempt = options._attempt || 0;
      if (!isCustomUpload && attempt < 2) {
        console.warn(`[VRM] Load attempt ${attempt + 1} failed for ${url}, retrying...`, err);
        await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
        return this.loadVrmFromUrl(url, { ...options, _attempt: attempt + 1 });
      }
      console.error(`[VRM] Failed to load real VRM model ${url}:`, err);
      return false;
    }
  }

  _disposeCurrentVrm() {
    if (!this.vrm) return;
    for (const tex of this._grayTexCache.values()) {
      if (tex && tex.dispose) tex.dispose();
    }
    this._grayTexCache.clear();
    this._usingGrayMaps = false;
    this.root.remove(this.vrm.scene);
    VRMUtils.deepDispose(this.vrm.scene);
    this.vrm = null;
    this.vrmMaterials = [];
    this.originalMatState.clear();
    this._roleAccessoryMats = [];
    this.roleAccessorySets = {};
    this._boneQuats.clear();
    this.stringAnchors = [];
    this.attachments = {};
    this.bodyTendrils = [];
  }

  /**
   * Lazily builds and caches infected textures ONLY for Body/Face skin (cool ashen zombie gray,
   * preserving stockings/lace/garters cleanly!) + Glowing Crimson-Red Infected Eyes (红眼)!
   * Outfits, hair, stockings, and 3D accessories stay 100% vivid original color!
   */
  _getOrCreateInfectedTexture(origTex, mode) {
    if (!origTex || !origTex.image) return null;
    const cacheKey = `${origTex.uuid}_${mode}`;
    if (this._grayTexCache.has(cacheKey)) {
      return this._grayTexCache.get(cacheKey);
    }

    const img = origTex.image;
    const srcW = img.width || img.naturalWidth || 512;
    const srcH = img.height || img.naturalHeight || 512;
    const maxDim = mode === 'body_skin' ? 768 : 512;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const W = Math.max(32, Math.round(srcW * scale));
    const Ht = Math.max(32, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = Ht;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, W, Ht);

    const imgData = ctx.getImageData(0, 0, W, Ht);
    const px = imgData.data;

    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue;
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      const luma = r * 0.299 + g * 0.587 + b * 0.114;

      if (mode === 'red_eye') {
        // Intense Crimson-Red Infected Anime Iris (preserves dark pupil & ring detail!)
        const norm = luma / 255;
        const glow = Math.pow(norm, 0.72);
        px[i] = Math.min(255, Math.round(glow * 246 + 24));
        px[i + 1] = Math.min(255, Math.round(glow * 24));
        px[i + 2] = Math.min(255, Math.round(glow * 38));
      } else if (mode === 'body_skin') {
        // Only turn warm SKIN pixels pale ashen-gray; keep white silk stockings, black stockings,
        // snow-white lace garters & vivid crimson garter ribbons 100% untouched!
        const isWarmSkin = r > 95 && r >= g - 4 && g >= b - 10 && r - b > 13 && r - g < 88;
        if (!isWarmSkin) continue;
        const gr = luma * 0.75;
        const gg = luma * 0.78;
        const gb = luma * 0.81;
        px[i] = r * 0.05 + gr * 0.95;
        px[i + 1] = g * 0.05 + gg * 0.95;
        px[i + 2] = b * 0.05 + gb * 0.95;
      } else if (mode === 'face_skin') {
        // Full pale cool ashen-gray corpse skin across Face_00_SKIN (matches Body_00_SKIN seamlessly!)
        const gr = luma * 0.75;
        const gg = luma * 0.78;
        const gb = luma * 0.81;
        px[i] = r * 0.05 + gr * 0.95;
        px[i + 1] = g * 0.05 + gg * 0.95;
        px[i + 2] = b * 0.05 + gb * 0.95;
      } else if (mode === 'mouth') {
        // Muted pale cool-ash lips so bright pink lips don't clash with pale gray zombie face
        const gr = luma * 0.76;
        const gg = luma * 0.76;
        const gb = luma * 0.80;
        px[i] = r * 0.22 + gr * 0.78;
        px[i + 1] = g * 0.22 + gg * 0.78;
        px[i + 2] = b * 0.22 + gb * 0.78;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const outTex = new THREE.CanvasTexture(canvas);
    outTex.colorSpace = THREE.SRGBColorSpace;
    outTex.flipY = origTex.flipY;
    outTex.wrapS = origTex.wrapS;
    outTex.wrapT = origTex.wrapT;
    outTex.anisotropy = 4;
    outTex.needsUpdate = true;

    this._grayTexCache.set(cacheKey, outTex);
    return outTex;
  }

  _classifyInfectedMatRole(matName) {
    if (/EyeIris/i.test(matName)) return 'red_eye';
    if (/EyeWhite/i.test(matName)) return 'eye_white';
    if (/Face_00_SKIN|FaceSkin/i.test(matName)) return 'face_skin';
    if (/Body/i.test(matName)) return 'body_skin';
    if (/FaceMouth|Mouth/i.test(matName)) return 'mouth';
    return null; // Leave Hair, Tops, Bottoms, Accessory/Tie, Shoes 100% untouched!
  }

  _setInfectedGrayMaps(enableInfected) {
    if (this._usingGrayMaps === enableInfected) return;
    this._usingGrayMaps = enableInfected;

    for (const m of this.vrmMaterials) {
      const st = this.originalMatState.get(m);
      if (!st) continue;
      const role = this._classifyInfectedMatRole(st.name);
      if (!role || role === 'eye_white') continue;

      if (enableInfected) {
        if (st.map) {
          const tex = this._getOrCreateInfectedTexture(st.map, role);
          if (tex) m.map = tex;
        }
        if (st.shadeMultiplyTexture) {
          const stex = this._getOrCreateInfectedTexture(st.shadeMultiplyTexture, role);
          if (stex) m.shadeMultiplyTexture = stex;
        }
      } else {
        m.map = st.map;
        if ('shadeMultiplyTexture' in m) {
          m.shadeMultiplyTexture = st.shadeMultiplyTexture;
        }
      }
      m.needsUpdate = true;
    }
  }

  /**
   * Explicitly isolates Face, Eyes, Mouth, Brow, Hair, HairBack, and Back-of-Skull meshes onto
   * `this.thirdPersonLayer` so First-Person NEVER clips into bangs/chin/eyeballs while looking down
   * at your own chest, outfit, hands, skirt & silk stockings — yet keeps 100% full head & hair
   * visible in the Real-Time Full-Length Mirror and to other cameras!
   */
  _setupFirstPersonHeadMask(vrm) {
    let rawMinY = Infinity;
    let rawMaxY = -Infinity;
    vrm.scene.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      if (!obj.geometry?.attributes?.position) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        if (bb.min.y < rawMinY) rawMinY = bb.min.y;
        if (bb.max.y > rawMaxY) rawMaxY = bb.max.y;
      }
    });
    const rawH = Math.max(1.0, rawMaxY - rawMinY);

    vrm.scene.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const matNames = mats.map((m) => m?.name || '').join(' ');
      const objName = obj.name || '';

      if (/Face|Eye|Hair|Brow|Lash|Mouth/i.test(matNames) || /Face|Hair/i.test(objName)) {
        obj.layers.set(this.thirdPersonLayer);
        return;
      }

      if (/Body/i.test(matNames)) {
        const bb = obj.geometry?.boundingBox;
        if (bb && (bb.min.y - rawMinY) / rawH > 0.83) {
          obj.layers.set(this.thirdPersonLayer);
          return;
        }
      }

      // Keep 100% of Body torso, arms, hands, thighs, stockings, Tops, Bottoms, Ribbon, Shoes visible in FP!
      obj.layers.set(0);
    });
  }

  /**
   * Mounts Eye Anchor, Snug Role Accessories, Domination Halo, Puppet-String Anchors,
   * and Control-State 3D Attachments directly onto real VRM humanoid bones!
   */
  _attachVrmRigAccessories(addRoleHeadgear = true) {
    const vrm = this.vrm;
    if (!vrm || !vrm.humanoid) return;

    const headBone = vrm.humanoid.getRawBoneNode('head') || vrm.scene;
    const neckBone = vrm.humanoid.getRawBoneNode('neck') || headBone;
    const chestBone = vrm.humanoid.getRawBoneNode('upperChest') || vrm.humanoid.getRawBoneNode('chest') || vrm.scene;
    const spineBone = vrm.humanoid.getRawBoneNode('spine') || vrm.humanoid.getRawBoneNode('hips') || vrm.scene;
    const leftHand = vrm.humanoid.getRawBoneNode('leftHand');
    const rightHand = vrm.humanoid.getRawBoneNode('rightHand');

    // In VRM 0.x, vrm.scene is rotated 180° around Y, so local -Z inside raw bones faces world +Z!
    const fz = this.isVrm0 ? -1 : 1;

    // 1. Exact First-Person Eye Anchor (for gaze/mirror) & Stable Neck Anchor (for rock-solid FP look-down!)
    const fpEye = new THREE.Object3D();
    fpEye.position.set(0, 0.062, fz * 0.088);
    headBone.add(fpEye);
    this.eyeAnchor = fpEye;

    const fpNeck = new THREE.Object3D();
    fpNeck.position.set(0, 0.135, fz * 0.032);
    neckBone.add(fpNeck);
    this.fpNeckAnchor = fpNeck;

    const setHeadLayer = (obj) => {
      obj.traverse((child) => child.layers.set(this.thirdPersonLayer));
    };

    // 2. Tailored Snug-Fit 3D Role Accessories
    if (addRoleHeadgear) {
      const whiteMat = createAnimeMaterial({
        color: '#f8f5fc',
        shadowColor: '#cbc0dc',
        rimColor: '#ffffff',
        rimStrength: 0.2,
        side: THREE.DoubleSide
      });
      const crimsonMat = createAnimeMaterial({
        color: '#df1f49',
        shadowColor: '#84102d',
        rimColor: '#ffa8c0',
        rimStrength: 0.35,
        side: THREE.DoubleSide
      });
      const laceMat = createAnimeMaterial({
        color: '#ffffff',
        shadowColor: '#d8cde8',
        map: getLaceTex(),
        alphaTest: 0.35,
        transparent: true,
        side: THREE.DoubleSide
      });
      const blackMat = createAnimeMaterial({
        color: '#1b1726',
        shadowColor: '#0c0914',
        side: THREE.DoubleSide
      });

      // Track 3D role accessory materials so ribbons/caps ALSO desaturate into ashen-gray on infection!
      this._roleAccessoryMats = [whiteMat, crimsonMat, laceMat, blackMat].map((mat) => ({
        mat,
        origColor: mat.uniforms.uColor.value.clone(),
        origShadow: mat.uniforms.uShadowColor.value.clone(),
        origRim: mat.uniforms.uRimColor.value.clone()
      }));

      // Build ALL 3 tailored 3D accessory sets (Maid / Nurse / JK) so LIVE outfit switching swaps headwear & bows instantly!
      this.roleAccessorySets = { maid: [], nurse: [], jk: [] };

      // --- A. Maid 3D Set: White Lace Headband + Big White Back Waist Bow + Crimson Collar Bow ---
      const hb = new THREE.Group();
      hb.position.set(0, 0.122, fz * 0.008);
      hb.rotation.x = fz * -0.22;
      if (this.isVrm0) hb.rotation.y = Math.PI;
      hb.add(new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.008, 10, 32, Math.PI), blackMat));
      const laceArc = new THREE.Mesh(new THREE.RingGeometry(0.114, 0.152, 36, 1, 0.08, Math.PI - 0.16), laceMat);
      laceArc.position.z = 0.003;
      hb.add(laceArc);
      for (const side of [-1, 1]) {
        const bow = buildRibbonBowMesh(crimsonMat, 0.34, 0.042);
        bow.position.set(side * 0.112, 0.018, 0.006);
        bow.rotation.z = side * -0.4;
        hb.add(bow);
      }
      setHeadLayer(hb);
      headBone.add(hb);

      const backBow = buildRibbonBowMesh(whiteMat, 1.28, 0.22);
      backBow.position.set(0, 0.012, -fz * 0.102);
      backBow.rotation.set(fz * 0.16, this.isVrm0 ? 0 : Math.PI, 0);
      spineBone.add(backBow);

      const chestBowMaid = buildRibbonBowMesh(crimsonMat, 0.38, 0.072);
      chestBowMaid.position.set(0, 0.058, fz * 0.078);
      chestBowMaid.rotation.y = this.isVrm0 ? Math.PI : 0;
      chestBone.add(chestBowMaid);
      this.roleAccessorySets.maid.push(hb, backBow, chestBowMaid);

      // --- B. Nurse 3D Set: Crisp White Anime Nurse Cap with Crimson Medical Cross ---
      const cap = new THREE.Group();
      cap.position.set(0.008, 0.208, fz * 0.030);
      cap.rotation.set(fz * -0.20, this.isVrm0 ? Math.PI : 0, -0.08);
      const shape = new THREE.Shape();
      shape.moveTo(-0.082, 0);
      shape.lineTo(-0.092, 0.054);
      shape.quadraticCurveTo(0, 0.084, 0.092, 0.054);
      shape.lineTo(0.082, 0);
      shape.closePath();
      const capGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.0035,
        bevelSize: 0.0035,
        bevelSegments: 2
      });
      capGeo.translate(0, 0, -0.014);
      cap.add(new THREE.Mesh(capGeo, whiteMat));
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.036, 0.005), crimsonMat);
      crossV.position.set(0, 0.036, 0.019);
      cap.add(crossV);
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.011, 0.005), crimsonMat);
      crossH.position.set(0, 0.036, 0.019);
      cap.add(crossH);
      setHeadLayer(cap);
      headBone.add(cap);
      this.roleAccessorySets.nurse.push(cap);

      // --- C. JK 3D Set: Crimson Sailor Chest Ribbon + Chic Side Hair-Ribbon Clip ---
      const jkChestBow = buildRibbonBowMesh(crimsonMat, 0.44, 0.082);
      jkChestBow.position.set(0, 0.048, fz * 0.082);
      jkChestBow.rotation.y = this.isVrm0 ? Math.PI : 0;
      chestBone.add(jkChestBow);

      const jkClip = buildRibbonBowMesh(crimsonMat, 0.36, 0.054);
      jkClip.position.set(fz * 0.092, 0.118, fz * 0.048);
      jkClip.rotation.set(0, this.isVrm0 ? Math.PI - 0.52 : 0.52, -0.30);
      setHeadLayer(jkClip);
      headBone.add(jkClip);
      this.roleAccessorySets.jk.push(jkChestBow, jkClip);

      this._syncRoleAccessories(this.outfitStyle);
    }

    // 3. Sovereign Domination Halo & Crown above VRM head
    const halo = new THREE.Group();
    halo.position.set(0, 0.30, -fz * 0.015);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.config.dominationColor),
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const goldMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd86b'),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.145, 0.160, 48), ringMat);
    outerRing.rotation.x = Math.PI / 2;
    halo.add(outerRing);
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.114, 36), goldMat);
    innerRing.rotation.x = Math.PI / 2;
    halo.add(innerRing);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), goldMat);
      spike.scale.set(0.55, 1.45, 0.55);
      spike.position.set(Math.cos(a) * 0.152, 0.016, Math.sin(a) * 0.152);
      halo.add(spike);
    }
    setHeadLayer(halo);
    headBone.add(halo);
    this.dominationHalo = halo;

    // Puppet String Anchors on Wrists & Halo
    this.stringAnchors = [];
    if (leftHand) {
      const a = new THREE.Object3D();
      leftHand.add(a);
      this.stringAnchors.push(a);
    }
    if (rightHand) {
      const a = new THREE.Object3D();
      rightHand.add(a);
      this.stringAnchors.push(a);
    }
    const haloAnchor = new THREE.Object3D();
    haloAnchor.position.set(0, 0.02, 0);
    halo.add(haloAnchor);
    this.stringAnchors.push(haloAnchor);

    // 4. All 4 Control-State 3D Attachments (Hypno Spiral, Shadow Tendrils, Zombie Talisman, Neck Parasite!)
    const hypnoDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.56, 0.56),
      new THREE.MeshBasicMaterial({
        map: getHypnoTex(),
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    hypnoDisc.position.set(0, 0.10, -fz * 0.17);
    hypnoDisc.visible = false;
    setHeadLayer(hypnoDisc);
    headBone.add(hypnoDisc);
    this.attachments.hypno = hypnoDisc;

    // Shadow Tendrils coiling around VRM chest & shoulders
    const tendrilGroup = new THREE.Group();
    tendrilGroup.visible = false;
    const tMat = new THREE.MeshStandardMaterial({
      color: '#1b0d2c',
      emissive: new THREE.Color('#9624f5'),
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.65
    });
    this.bodyTendrils = [];
    for (const side of [-1, 1]) {
      const ptsUpper = [
        new THREE.Vector3(side * 0.04, 0.06, -fz * 0.11),
        new THREE.Vector3(side * 0.28, 0.22, -fz * 0.24),
        new THREE.Vector3(side * 0.44, 0.28, -fz * 0.05),
        new THREE.Vector3(side * 0.34, 0.18, fz * 0.16)
      ];
      const upperMesh = new THREE.Mesh(buildTaperedTendrilGeometry(ptsUpper, 0.028, 0.006, 18, 8), tMat);
      tendrilGroup.add(upperMesh);
      this.bodyTendrils.push({ mesh: upperMesh, side, phase: side * 1.4 });

      const ptsLower = [
        new THREE.Vector3(side * 0.05, -0.05, -fz * 0.12),
        new THREE.Vector3(side * 0.24, -0.10, -fz * 0.18),
        new THREE.Vector3(side * 0.34, 0.0, fz * 0.04),
        new THREE.Vector3(side * 0.20, -0.02, fz * 0.18)
      ];
      const lowerMesh = new THREE.Mesh(buildTaperedTendrilGeometry(ptsLower, 0.024, 0.005, 16, 8), tMat);
      tendrilGroup.add(lowerMesh);
      this.bodyTendrils.push({ mesh: lowerMesh, side, phase: side * 2.7 });
    }
    chestBone.add(tendrilGroup);
    this.attachments.tendril = tendrilGroup;

    // Spectral Zombie Orbiting Talisman Ring
    const zombieGroup = new THREE.Group();
    zombieGroup.visible = false;
    const zRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.012, 8, 36),
      new THREE.MeshBasicMaterial({ color: '#34f5b8', transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending })
    );
    zRing.rotation.x = Math.PI / 2;
    zRing.position.y = 0.05;
    zombieGroup.add(zRing);
    const talMat = new THREE.MeshBasicMaterial({ color: '#c8ff8c', transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const seal = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.17), talMat);
      seal.position.set(Math.cos(a) * 0.46, 0.12, Math.sin(a) * 0.46);
      seal.rotation.y = -a + Math.PI / 2;
      zombieGroup.add(seal);
    }
    chestBone.add(zombieGroup);
    this.attachments.zombie = zombieGroup;

    // Bioluminescent Crystal Parasite perched on VRM nape
    const parasiteGroup = new THREE.Group();
    parasiteGroup.visible = false;
    const symMat = new THREE.MeshStandardMaterial({
      color: '#22ecff',
      emissive: new THREE.Color('#ff2fd8'),
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.45
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 1), symMat);
    core.scale.set(0.85, 1.35, 0.65);
    core.position.set(0, 0.02, -fz * 0.085);
    parasiteGroup.add(core);
    for (const side of [-1, 1]) {
      const filPts = [
        new THREE.Vector3(0, 0.02, -fz * 0.085),
        new THREE.Vector3(side * 0.09, 0.06, -fz * 0.065),
        new THREE.Vector3(side * 0.14, 0.0, fz * 0.02)
      ];
      parasiteGroup.add(new THREE.Mesh(buildTaperedTendrilGeometry(filPts, 0.011, 0.002, 12, 6), symMat));
    }
    neckBone.add(parasiteGroup);
    this.attachments.parasite = parasiteGroup;
  }

  _syncRoleAccessories(styleId) {
    const activeGroup =
      styleId === 'maid'
        ? 'maid'
        : styleId === 'nurse'
          ? 'nurse'
          : styleId === 'jk_black' || styleId === 'jk_white' || styleId === 'jk'
            ? 'jk'
            : null;
    for (const [k, list] of Object.entries(this.roleAccessorySets || {})) {
      const show = k === activeGroup;
      for (const obj of list) obj.visible = show;
    }
  }

  /**
   * Live Instant Costume Switcher! Swaps Maid / White-Stockings Nurse / Black JK / White-Stockings JK / Original
   * non-destructively in real time while preserving Zombie ash-gray skin & red eyes cleanly!
   */
  setOutfitStyle(styleId) {
    this.outfitStyle = styleId;
    if (!this.vrm) return;

    const wasZombieGray = this._usingGrayMaps;
    if (wasZombieGray) {
      this._setInfectedGrayMaps(false);
    }

    applyVrmOutfitStyle(this.vrm, styleId, this.isVrm0);

    // Refresh baseline material snapshots so Zombie skin-desaturation & purification use the newly equipped costume!
    for (const m of this.vrmMaterials) {
      const st = this.originalMatState.get(m);
      if (!st) continue;
      if (st.map !== (m.map || null)) {
        this._grayTexCache.delete(m);
      }
      st.map = m.map || null;
      st.shadeMultiplyTexture = m.shadeMultiplyTexture || null;
      if (m.color) st.color.copy(m.color);
      if (m.shadeColorFactor && st.shadeColorFactor) st.shadeColorFactor.copy(m.shadeColorFactor);
    }

    // Re-apply zombie gray skin over the new stockings if currently infected!
    if (wasZombieGray) {
      this._setInfectedGrayMaps(true);
    }

    this._syncRoleAccessories(styleId);
    this.triggerObeyJolt(0.95);
  }

  setControlState(stateName, keepPose = false) {
    this.controlState = stateName;
    this.controlProgress = stateName === 'normal' ? 0 : 100;
    this.possessPulseTimer = 0.65;

    if (stateName === 'hypno') {
      this.setDominationTarget(1.0);
      if (!keepPose) this.setPose('bow_idle');
    } else if (stateName === 'tendril') {
      this.setDominationTarget(0.95);
      if (!keepPose) this.setPose('bow_idle');
    } else if (stateName === 'zombie') {
      this.setDominationTarget(0.88);
      if (!keepPose) this.setPose('idle');
    } else if (stateName === 'parasite') {
      this.setDominationTarget(1.0);
      if (!keepPose) this.setPose('bow_idle');
    } else {
      this.setDominationTarget(0.65);
      if (!keepPose) this.setPose('idle');
    }
  }

  setHeadVisible(_visible) {
    // Head visibility is handled natively via per-vessel Three.js camera layers (10..14).
  }

  getEyeWorldPosition(out = new THREE.Vector3(), forceMatrix = false) {
    if (forceMatrix) this.root.updateMatrixWorld(true);
    return this.eyeAnchor.getWorldPosition(out);
  }

  getFirstPersonBasePosition(out = new THREE.Vector3(), forceMatrix = false) {
    if (forceMatrix) this.root.updateMatrixWorld(true);
    return (this.fpNeckAnchor || this.eyeAnchor).getWorldPosition(out);
  }

  setDominationTarget(val) {
    this.targetDomination = THREE.MathUtils.clamp(val, 0, 1);
  }

  setMindset(mindsetKey) {
    this.mindset = mindsetKey;
    this.customThought = null;
    if (mindsetKey === 'trance') this.setDominationTarget(1.0);
    else if (mindsetKey === 'devoted') this.setDominationTarget(0.85);
    else if (mindsetKey === 'shy') this.setDominationTarget(0.72);
    else if (mindsetKey === 'tsundere') this.setDominationTarget(0.55);
    else this.setDominationTarget(0.75);
    this.possessPulseTimer = 0.55;
  }

  triggerPossessPulse() {
    this.possessPulseTimer = 0.65;
  }

  /**
   * Visceral psychic obedience shiver when receiving a Master's command or mind rewrite!
   */
  triggerObeyJolt(strength = 1.0) {
    this.obeyJoltTimer = 0.44;
    this.obeyJoltStrength = THREE.MathUtils.clamp(strength, 0.5, 1.5);
    this.possessPulseTimer = Math.max(this.possessPulseTimer, 0.55);
  }

  setPose(poseName) {
    this.poseMode = poseName;
    this.poseTimer = 0;
  }

  getStringAnchorWorldPositions() {
    while (this._cachedStringAnchors.length < this.stringAnchors.length) {
      this._cachedStringAnchors.push(new THREE.Vector3());
    }
    for (let i = 0; i < this.stringAnchors.length; i++) {
      this.stringAnchors[i].getWorldPosition(this._cachedStringAnchors[i]);
    }
    this._cachedStringAnchors.length = this.stringAnchors.length;
    return this._cachedStringAnchors;
  }

  /**
   * Smoothly slerps any VRM normalized humanoid bone to a canonical VRM 1.0 target quaternion,
   * automatically applying the exact SO(3) VRM 0.x conjugation (-qx, +qy, -qz, qw)!
   */
  _slerpBoneQuat(name, canonicalQuat, damp) {
    const node = this.vrm?.humanoid?.getNormalizedBoneNode(name);
    if (!node) return;

    const target = this._tmpQuat2;
    if (this.isVrm0) {
      target.set(-canonicalQuat.x, canonicalQuat.y, -canonicalQuat.z, canonicalQuat.w);
    } else {
      target.copy(canonicalQuat);
    }

    let cur = this._boneQuats.get(name);
    if (!cur) {
      cur = target.clone();
      this._boneQuats.set(name, cur);
    } else if (damp >= 0.999) {
      cur.copy(target);
    } else {
      cur.slerp(target, damp);
    }
    node.quaternion.copy(cur);
  }

  /**
   * Applies natural feminine anime finger curling & expressive hand gestures
   * ('relaxed' | 'peace' | 'pinch' | 'zombie') so hands NEVER stay frozen in stiff T-pose!
   */
  _applyHandFingers(side, gesture, damp) {
    const prefix = side > 0 ? 'left' : 'right';
    let idx = [0.16, 0.22];
    let mid = [0.28, 0.34];
    let rng = [0.40, 0.46];
    let lit = [0.50, 0.56];
    let thm = 0.22;

    if (gesture === 'peace') {
      // Adorable anime V-peace sign (index & middle open, ring & little tucked!)
      idx = [0.03, 0.04];
      mid = [0.05, 0.06];
      rng = [1.32, 1.42];
      lit = [1.38, 1.45];
      thm = 0.62;
    } else if (gesture === 'pinch') {
      // Dainty Victorian skirt-hold curtsy fingers!
      idx = [0.42, 0.52];
      mid = [0.22, 0.28];
      rng = [0.30, 0.36];
      lit = [0.42, 0.48];
      thm = 0.38;
    } else if (gesture === 'zombie') {
      // Eerie arched spectral claw!
      idx = [0.34, 0.62];
      mid = [0.40, 0.68];
      rng = [0.46, 0.72];
      lit = [0.52, 0.74];
      thm = 0.28;
    } else if (gesture === 'clasp') {
      // Softly folded obedient fingers!
      idx = [0.30, 0.38];
      mid = [0.36, 0.44];
      rng = [0.42, 0.50];
      lit = [0.48, 0.56];
      thm = 0.30;
    }

    const q = this._tmpQuat;
    this._slerpBoneQuat(`${prefix}IndexProximal`, makeFingerCurlQuat(side, idx[0], q), damp);
    this._slerpBoneQuat(`${prefix}IndexIntermediate`, makeFingerCurlQuat(side, idx[1], q), damp);
    this._slerpBoneQuat(`${prefix}MiddleProximal`, makeFingerCurlQuat(side, mid[0], q), damp);
    this._slerpBoneQuat(`${prefix}MiddleIntermediate`, makeFingerCurlQuat(side, mid[1], q), damp);
    this._slerpBoneQuat(`${prefix}RingProximal`, makeFingerCurlQuat(side, rng[0], q), damp);
    this._slerpBoneQuat(`${prefix}RingIntermediate`, makeFingerCurlQuat(side, rng[1], q), damp);
    this._slerpBoneQuat(`${prefix}LittleProximal`, makeFingerCurlQuat(side, lit[0], q), damp);
    this._slerpBoneQuat(`${prefix}LittleIntermediate`, makeFingerCurlQuat(side, lit[1], q), damp);
    // Gentle inward thumb tuck
    _qA.setFromAxisAngle(AX_Y, side * thm);
    _qB.setFromAxisAngle(AX_Z, -side * (thm * 0.55));
    this._slerpBoneQuat(`${prefix}ThumbProximal`, q.copy(_qA).multiply(_qB), damp);
  }

  update(dt, opts = {}) {
    const {
      isPossessed = false,
      isFirstPersonSelf = false,
      fpPitch = 0,
      snapImmediate = false,
      reducedRate = false
    } = opts;

    if (!this.loaded) {
      // Show only a gentle glowing magic summoning circle on the floor while real VRM streams in — NEVER a procedural body!
      this.animTime += dt;
      if (this.footCircle) {
        this.footCircle.material.opacity = 0.28 + Math.sin(this.animTime * 4.2) * 0.14;
        this.footCircle.rotation.z += dt * 1.1;
      }
      return;
    }

    // Half-rate companion stepping (30Hz) for distant/turbo-mode girls — saves ~45% CPU SpringBone + skeleton cost!
    if (reducedRate && !snapImmediate && !isPossessed) {
      this._accumDt += dt;
      this._skipToggle ^= 1;
      if (this._skipToggle === 1 && this._accumDt < 0.045) {
        return;
      }
      dt = Math.min(0.065, this._accumDt);
      this._accumDt = 0;
    } else if (this._accumDt > 0) {
      dt = Math.min(0.065, dt + this._accumDt);
      this._accumDt = 0;
    }

    this.animTime += dt;
    this.poseTimer += dt;
    if (this.possessPulseTimer > 0) this.possessPulseTimer = Math.max(0, this.possessPulseTimer - dt);
    if (this.obeyJoltTimer > 0) this.obeyJoltTimer = Math.max(0, this.obeyJoltTimer - dt);
    const obeyJolt = this.obeyJoltTimer > 0 ? Math.sin((this.obeyJoltTimer / 0.44) * Math.PI) * this.obeyJoltStrength : 0;

    const vrm = this.vrm;
    const t = this.animTime;
    const fingerDamp = snapImmediate ? 1.0 : expDamp(13.0, dt);

    // Desire / Captivation intensity driven live by Domination Depth + Control State + Mindset!
    const desire = THREE.MathUtils.clamp(
      (this.dominationLevel - 0.30) / 0.70 +
        (this.controlState === 'hypno' || this.controlState === 'tendril' || this.controlState === 'parasite' ? 0.28 : 0) +
        (this.mindset === 'eager' || this.mindset === 'trance' ? 0.18 : 0),
      0,
      1.15
    );

    // 1. Living Eye Blink + Captivated Alluring Facial Expressions (Bedroom Eyes + Breathless Parted Lips!)
    this.blinkCooldown -= dt;
    if (this.blinkCooldown <= 0) {
      this.blinkPhase += dt * (this._doubleBlinkLeft > 0 ? 11.5 : 7.6);
      if (this.blinkPhase >= Math.PI) {
        this.blinkPhase = 0;
        if (this._doubleBlinkLeft > 0) {
          this._doubleBlinkLeft--;
          this.blinkCooldown = 0.08;
        } else {
          this._doubleBlinkLeft = Math.random() < 0.26 && this.controlState !== 'hypno' ? 1 : 0;
          this.blinkCooldown = this.controlState === 'hypno' ? 4.4 : 2.2 + Math.random() * 2.8;
        }
      }
    }
    const blinkAmt = this.blinkPhase > 0 ? Math.sin(this.blinkPhase) : 0;
    const exprBreath01 = Math.sin(t * 2.1) * 0.5 + 0.5;

    if (vrm.expressionManager) {
      const em = vrm.expressionManager;
      const setExpr = (k, val) => {
        try {
          em.setValue(k, THREE.MathUtils.clamp(val, 0, 1));
        } catch {}
      };
      const isHyp = this.controlState === 'hypno' || this.mindset === 'trance';
      const isInf = this.controlState === 'zombie' || this.controlState === 'parasite';
      const pulseSurprise = this.possessPulseTimer > 0.25 ? (this.possessPulseTimer - 0.25) * 1.4 : 0;

      const isZombieAtk = this.poseMode === 'zombie_attack';
      const isZombieBit = this.poseMode === 'zombie_bitten';
      const isSoulCap = this.poseMode === 'soul_capture';
      const isHypSink = this.poseMode === 'hypno_sinking';
      const isHypCap = this.poseMode === 'hypno_capture';
      const isTendBind = this.poseMode === 'tendril_bind';
      const isParaMerge = this.poseMode === 'parasite_merge';
      const isProcessPose = isSoulCap || isHypSink || isHypCap || isTendBind || isParaMerge || isZombieBit;
      const isPillarBliss = this.poseMode === 'pillar_bliss';
      const isGlamourPose =
        this.poseMode === 'seduce_wave' ||
        this.poseMode === 'arch_present' ||
        this.poseMode === 'kneel_plead';

      const isAllurePose =
        isGlamourPose ||
        isPillarBliss ||
        this.poseMode === 'tempt_sway' ||
        this.poseMode === 'bow_idle' ||
        this.poseMode === 'worship' ||
        this.poseMode === 'kneel';
      const atkU = isZombieAtk ? Math.min(1, this.poseTimer / 1.15) : 0;
      const atkStrike = isZombieAtk && atkU >= 0.25 && atkU < 0.70 ? Math.sin(((atkU - 0.25) / 0.45) * Math.PI) : 0;

      // Clear pain-grimace channels by default so they never stick!
      setExpr('sad', 0);
      setExpr('ee', 0);

      // === DRAMATIC PAIN (痛苦挣扎) -> MELT (动摇瓦解) -> RADIANT HAPPY SMILE (开心微笑 = 控制完成!) ===
      if (isProcessPose) {
        const pt = this.poseTimer;
        const flutter = Math.sin(t * 14.0) * 0.08;
        setExpr('blinkLeft', 0);
        setExpr('blinkRight', 0);
        setExpr('angry', 0);

        if (isSoulCap) {
          // 1. Soul Possession (1.35s): Painful soul-intrusion resistance -> Melting gasp -> Radiant Happy Smile!
          const u = Math.min(1, pt / 1.35);
          if (u < 0.40) {
            const pain = Math.sin((u / 0.40) * Math.PI * 0.90);
            setExpr('sad', 0.92 * pain);
            setExpr('angry', 0.56 * pain);
            setExpr('blink', Math.max(blinkAmt, 0.80 * pain));
            setExpr('ee', 0.60 * pain);
            setExpr('aa', 0.32 * pain);
            setExpr('oh', 0.16 * pain);
            setExpr('happy', 0);
            setExpr('relaxed', 0);
            setExpr('surprised', 0.28 * pain);
          } else if (u < 0.68) {
            const m = (u - 0.40) / 0.28;
            const gasp = Math.sin(m * Math.PI);
            setExpr('sad', 0.42 * (1 - m));
            setExpr('angry', 0.24 * (1 - m));
            setExpr('blink', Math.max(blinkAmt, 0.48 + flutter * 0.5));
            setExpr('surprised', 0.42 * gasp);
            setExpr('relaxed', 0.60 * m);
            setExpr('happy', 0.35 * m);
            setExpr('oh', 0.62 * gasp + 0.18);
            setExpr('aa', 0.24 * m);
          } else {
            // CONTROL COMPLETE -> RADIANT CAPTIVATED HAPPY SMILE!
            const joy = easeOutCubic((u - 0.68) / 0.32);
            setExpr('happy', 0.35 + 0.65 * joy);
            setExpr('relaxed', 0.52 * joy);
            setExpr('blink', Math.max(blinkAmt, 0.18));
            setExpr('surprised', 0);
            setExpr('oh', 0.18 * (1 - joy));
            setExpr('aa', 0.26 * joy);
          }
        } else if (isHypSink) {
          // 2A. Partial Hypnosis (< 100%): Pained dizzy struggle trying to resist the golden pendulum!
          const prog = THREE.MathUtils.clamp(this.controlProgress / 100, 0.2, 0.95);
          const struggle = Math.max(0.25, 1.0 - prog * 0.62);
          setExpr('sad', 0.78 * struggle);
          setExpr('angry', 0.44 * struggle);
          setExpr('ee', 0.36 * struggle);
          setExpr('blink', Math.max(blinkAmt, 0.42 + struggle * 0.26 + Math.sin(t * 2.6) * 0.06));
          setExpr('relaxed', 0.35 + prog * 0.45);
          setExpr('happy', 0);
          setExpr('surprised', 0.22 * struggle);
          setExpr('oh', 0.34 + prog * 0.24);
          setExpr('aa', 0.18 * struggle);
        } else if (isHypCap) {
          // 2B. Hypnosis Fall (2.20s): Agonizing mental resistance -> Melting dizzy trance -> Blissful Happy Smile!
          const u = Math.min(1, pt / 2.20);
          if (u < 0.36) {
            const pain = Math.sin((u / 0.36) * Math.PI * 0.90);
            setExpr('sad', 0.94 * pain);
            setExpr('angry', 0.54 * pain);
            setExpr('blink', Math.max(blinkAmt, 0.82 * pain));
            setExpr('ee', 0.56 * pain);
            setExpr('aa', 0.34 * pain);
            setExpr('oh', 0.20 * pain);
            setExpr('happy', 0);
            setExpr('relaxed', 0);
            setExpr('surprised', 0.26 * pain);
          } else if (u < 0.68) {
            const m = (u - 0.36) / 0.32;
            setExpr('sad', 0.48 * (1 - m));
            setExpr('angry', 0.22 * (1 - m));
            setExpr('blink', Math.max(blinkAmt, 0.54 + Math.sin(t * 3.1) * 0.06));
            setExpr('relaxed', 0.84 * m);
            setExpr('happy', 0.32 * m);
            setExpr('surprised', 0.26 * (1 - m));
            setExpr('oh', 0.58 * Math.sin(m * Math.PI) + 0.22);
            setExpr('aa', 0.18);
          } else {
            // HYPNOSIS COMPLETE -> BLISSFUL CAPTIVATED HAPPY SMILE!
            const joy = easeOutCubic((u - 0.68) / 0.32);
            setExpr('happy', 0.34 + 0.66 * joy);
            setExpr('relaxed', 0.60);
            setExpr('blink', Math.max(blinkAmt, 0.22));
            setExpr('surprised', 0);
            setExpr('oh', 0.18 * (1 - joy));
            setExpr('aa', 0.24 * joy);
          }
        } else if (isTendBind) {
          // 3. Shadow Tendril Levitation (2.35s): Painful binding struggle -> Suspended yearning melt -> Euphoric Happy Smile!
          const u = Math.min(1, pt / 2.35);
          if (u < 0.34) {
            const pain = Math.sin((u / 0.34) * Math.PI * 0.92);
            setExpr('sad', 0.95 * pain);
            setExpr('angry', 0.64 * pain);
            setExpr('blink', Math.max(blinkAmt, 0.84 * pain));
            setExpr('ee', 0.68 * pain);
            setExpr('aa', 0.44 * pain);
            setExpr('surprised', 0.46 * pain);
            setExpr('oh', 0.28 * pain);
            setExpr('happy', 0);
            setExpr('relaxed', 0);
          } else if (u < 0.68) {
            const m = (u - 0.34) / 0.34;
            setExpr('sad', 0.45 * (1 - m));
            setExpr('angry', 0.28 * (1 - m));
            setExpr('blink', Math.max(blinkAmt, 0.48 + flutter));
            setExpr('relaxed', 0.78 * m);
            setExpr('happy', 0.34 * m);
            setExpr('surprised', 0.20 * (1 - m));
            setExpr('oh', 0.62 + exprBreath01 * 0.12);
            setExpr('aa', 0.30 * (0.5 + 0.5 * Math.sin(t * 7.0)));
          } else {
            // TENDRIL BIND COMPLETE -> ECSTATIC HAPPY SMILE ON TOUCHDOWN!
            const joy = easeOutCubic((u - 0.68) / 0.32);
            setExpr('happy', 0.36 + 0.64 * joy);
            setExpr('relaxed', 0.58);
            setExpr('blink', Math.max(blinkAmt, 0.20));
            setExpr('surprised', 0);
            setExpr('oh', 0.18 * (1 - joy));
            setExpr('aa', 0.25 * joy);
          }
        } else if (isParaMerge) {
          // 4. Astral Parasite Merge (2.25s): Dread -> Intense nape electric pain -> Electric desire -> Radiant Happy Smile!
          const u = Math.min(1, pt / 2.25);
          if (u < 0.18) {
            setExpr('surprised', 0.88);
            setExpr('sad', 0.56);
            setExpr('oh', 0.60);
            setExpr('blink', blinkAmt);
            setExpr('happy', 0);
            setExpr('relaxed', 0);
          } else if (u < 0.50) {
            const pain = Math.sin(((u - 0.18) / 0.32) * Math.PI * 0.92);
            setExpr('sad', 0.96 * pain);
            setExpr('angry', 0.62 * pain);
            setExpr('blink', Math.max(blinkAmt, 0.86 * pain));
            setExpr('ee', 0.72 * pain);
            setExpr('aa', 0.48 * pain);
            setExpr('surprised', 0.42 * pain);
            setExpr('oh', 0.30 * pain);
            setExpr('happy', 0);
            setExpr('relaxed', 0);
          } else if (u < 0.74) {
            const m = (u - 0.50) / 0.24;
            setExpr('sad', 0.42 * (1 - m));
            setExpr('angry', 0.20 * (1 - m));
            setExpr('blink', Math.max(blinkAmt, 0.48 + Math.sin(t * 18) * 0.08));
            setExpr('relaxed', 0.80 * m);
            setExpr('happy', 0.38 * m);
            setExpr('surprised', 0.18 * (1 - m));
            setExpr('oh', 0.60 * (1 - m * 0.5));
            setExpr('aa', 0.34 * (0.5 + 0.5 * Math.sin(t * 8.0)));
          } else {
            // PARASITE FUSION COMPLETE -> RADIANT HAPPY SMILE!
            const joy = easeOutCubic((u - 0.74) / 0.26);
            setExpr('happy', 0.38 + 0.62 * joy);
            setExpr('relaxed', 0.54);
            setExpr('blink', Math.max(blinkAmt, 0.18));
            setExpr('surprised', 0);
            setExpr('oh', 0.16 * (1 - joy));
            setExpr('aa', 0.26 * joy);
          }
        } else if (isZombieBit) {
          // 5. Zombie Infection Awakening (2.25s): Bite agony & skin graying -> Feverish siren melt -> Crimson Happy Smile!
          const u = Math.min(1, pt / 2.25);
          if (u < 0.40) {
            const pain = Math.sin((u / 0.40) * Math.PI * 0.92);
            setExpr('sad', 0.96 * pain);
            setExpr('angry', 0.70 * pain);
            setExpr('blink', Math.max(blinkAmt, 0.84 * pain));
            setExpr('ee', 0.68 * pain);
            setExpr('aa', 0.52 * pain);
            setExpr('surprised', 0.45 * pain);
            setExpr('oh', 0.34 * pain);
            setExpr('happy', 0);
            setExpr('relaxed', 0);
          } else if (u < 0.72) {
            const m = (u - 0.40) / 0.32;
            setExpr('sad', 0.42 * (1 - m));
            setExpr('angry', 0.28 * (1 - m));
            setExpr('blink', Math.max(blinkAmt, 0.48 + flutter * 0.6));
            setExpr('relaxed', 0.68 * m);
            setExpr('happy', 0.32 * m);
            setExpr('surprised', 0.16 * (1 - m));
            setExpr('oh', 0.56 + exprBreath01 * 0.12);
            setExpr('aa', 0.34 + exprBreath01 * 0.14);
          } else {
            // INFECTION CONTROL COMPLETE -> CAPTIVATED CRIMSON-EYED HAPPY SMILE!
            const joy = easeOutCubic((u - 0.72) / 0.28);
            setExpr('happy', 0.34 + 0.62 * joy);
            setExpr('relaxed', 0.44);
            setExpr('blink', Math.max(blinkAmt, 0.14));
            setExpr('surprised', 0);
            setExpr('angry', 0);
            setExpr('oh', 0.16 * (1 - joy));
            setExpr('aa', 0.28 * joy);
          }
        }
      } else if (isPillarBliss) {
        // === WHITE PILLAR SEAT DEEP ENJOYMENT & BLISS EXPRESSION (极度享受 · 迷醉闭眼甜笑!) ===
        const sitBuild = easeOutCubic(Math.min(1, this.poseTimer / 0.72));
        const sigh = Math.pow(Math.max(0, Math.sin(t * 1.15 + this.vesselIndex * 1.3)), 3);
        const blissLid = 0.42 + sitBuild * 0.14 + sigh * 0.34 + Math.sin(t * 2.2) * 0.06;
        setExpr('blinkLeft', 0);
        setExpr('blinkRight', 0);
        setExpr('blink', Math.max(blinkAmt, blissLid));
        setExpr('happy', 0.78 + sitBuild * 0.16 + sigh * 0.06);
        setExpr('relaxed', 0.76 + sigh * 0.22);
        setExpr('angry', 0);
        setExpr('surprised', 0);
        setExpr('oh', 0.22 + sigh * 0.30 + exprBreath01 * 0.12);
        setExpr('aa', 0.16 + sigh * 0.20 + exprBreath01 * 0.10);
      } else if (isGlamourPose) {
        // High-Desire Glamour Poses: Brief shy/flustered buildup (0..0.68s) -> Full Desire-Unleashed Smile & Bedroom Eyes!
        const gBuild = Math.min(1, this.poseTimer / 0.68);
        const shyMelt = 1 - gBuild;
        const seduceWink = this.poseMode === 'arch_present' && Math.sin(t * 1.45) > 0.72 ? 0.78 : 0;
        if (seduceWink > 0.1) {
          setExpr('blinkLeft', Math.max(0.28, blinkAmt));
          setExpr('blinkRight', Math.max(seduceWink, blinkAmt));
          setExpr('blink', 0);
        } else {
          setExpr('blinkLeft', 0);
          setExpr('blinkRight', 0);
          setExpr('blink', Math.max(blinkAmt, 0.28 + gBuild * 0.12 + Math.sin(t * 3.0) * 0.04));
        }
        setExpr('sad', 0.46 * shyMelt);
        setExpr('surprised', 0.32 * Math.sin(gBuild * Math.PI));
        setExpr('happy', 0.18 + 0.76 * easeOutCubic(gBuild));
        setExpr('relaxed', 0.35 + 0.45 * gBuild);
        setExpr('angry', 0);
        setExpr('oh', 0.34 + 0.18 * exprBreath01 + 0.20 * shyMelt);
        setExpr('aa', 0.16 + 0.18 * exprBreath01 * gBuild);
      } else {
        // Soft half-lidded alluring gaze ("bedroom eyes") + Happy Controlled Bliss!
        const isControlled = this.controlState !== 'normal';
        const halfLidBase = isHyp
          ? 0.36
          : !isZombieAtk
            ? Math.min(0.34, desire * 0.22 + (isAllurePose ? 0.12 : 0) + obeyJolt * 0.32)
            : 0;

        // Playful wink on 'cute' pose!
        if (this.poseMode === 'cute' && !isHyp && !isInf) {
          setExpr('blinkLeft', Math.max(halfLidBase * 0.5, blinkAmt));
          setExpr('blinkRight', Math.max(0.88, blinkAmt));
          setExpr('blink', 0);
        } else {
          setExpr('blinkLeft', 0);
          setExpr('blinkRight', 0);
          setExpr('blink', Math.max(halfLidBase, blinkAmt));
        }
        setExpr(
          'happy',
          isZombieAtk
            ? 0.0
            : isControlled
              ? 0.62 + desire * 0.26
              : this.mindset === 'devoted' || this.mindset === 'eager' || this.poseMode === 'cute' || this.poseMode === 'tempt_sway'
                ? 0.42 + desire * 0.30
                : 0.0
        );
        setExpr(
          'relaxed',
          isHyp
            ? 0.78
            : !isZombieAtk
              ? Math.max(this.mindset === 'shy' ? 0.56 : 0, desire * 0.48 + (isAllurePose ? 0.22 : 0))
              : 0.0
        );
        setExpr('angry', isZombieAtk ? 0.92 : !isHyp && !isInf && this.mindset === 'tsundere' ? 0.50 : 0.0);
        setExpr('surprised', isZombieAtk ? 0.35 : Math.max(pulseSurprise * 0.7, obeyJolt * 0.28));
        // Soft breathless parted lips pulsing gently with desire, deep breathing & obedience jolts!
        setExpr(
          'aa',
          isZombieAtk
            ? 0.85 * atkStrike + 0.18
            : Math.min(0.42, desire * 0.16 * exprBreath01 + (isAllurePose ? 0.12 : 0) + obeyJolt * 0.24)
        );
        setExpr(
          'oh',
          isHyp
            ? 0.32 + exprBreath01 * 0.10
            : Math.min(0.45, desire * 0.18 + (isAllurePose ? 0.14 : 0) + obeyJolt * 0.32)
        );
      }
    }

    // 2. Infected Visuals: ONLY Body/Face Skin Turns Pale Ash-Gray + Glowing Crimson-Red Eyes (红眼)!
    //    During 'zombie_bitten', skin & red eyes transform GRADUALLY over ~1.4s so you watch the viral conversion unfold!
    const isZombieInf = this.controlState === 'zombie' || (this.poseMode === 'zombie_bitten' && this.poseTimer >= 0.26);
    const isParasiteInf = this.controlState === 'parasite' || (this.poseMode === 'parasite_merge' && this.poseTimer >= 0.40);
    const wantTint = isZombieInf || isParasiteInf;

    this._setInfectedGrayMaps(isZombieInf);

    const statusLerpRate = this.poseMode === 'zombie_bitten' ? 1.45 : this.poseMode === 'parasite_merge' ? 2.2 : 6.0;
    this._statusBlend = THREE.MathUtils.lerp(this._statusBlend, wantTint ? 1 : 0, Math.min(1, dt * statusLerpRate));

    if (this._statusBlend > 0.01) {
      for (const m of this.vrmMaterials) {
        const st = this.originalMatState.get(m);
        if (!st) continue;

        if (isZombieInf) {
          const role = this._classifyInfectedMatRole(st.name);
          if (role === 'red_eye') {
            // Vivid glowing crimson-red infected irises!
            if (m.color) m.color.copy(st.color).lerp(_cRedEyeColor, this._statusBlend * 0.72);
            if (m.shadeColorFactor && st.shadeColorFactor) {
              m.shadeColorFactor.copy(st.shadeColorFactor).lerp(_cRedEyeShade, this._statusBlend * 0.92);
            }
            if (m.emissive && st.emissive) {
              m.emissive.copy(st.emissive).lerp(_cRedEyeEmissive, this._statusBlend);
            }
          } else if (role === 'eye_white') {
            if (m.color) m.color.copy(st.color).lerp(_cPaleSclera, this._statusBlend * 0.75);
          } else if (role === 'face_skin' || role === 'mouth') {
            // Pale cool ashen-gray face skin & cold shadow tone
            if (m.color) {
              _cTmp.copy(st.color).multiply(_cGrayBase);
              m.color.copy(st.color).lerp(_cTmp, this._statusBlend * 0.65);
            }
            if (m.shadeColorFactor && st.shadeColorFactor) {
              m.shadeColorFactor.copy(st.shadeColorFactor).lerp(_cGrayShade, this._statusBlend * 0.90);
            }
          } else if (role === 'body_skin') {
            // Keep base white so stockings/lace stay crisp while skin pixels are desaturated in texture + cool ash shadows!
            if (m.color) m.color.copy(st.color);
            if (m.shadeColorFactor && st.shadeColorFactor) {
              m.shadeColorFactor.copy(st.shadeColorFactor).lerp(_cBodyShade, this._statusBlend * 0.72);
            }
          } else {
            // Outfits, hair & shoes stay 100% vibrant original color!
            if (m.color) m.color.copy(st.color);
            if (m.shadeColorFactor && st.shadeColorFactor) m.shadeColorFactor.copy(st.shadeColorFactor);
            if (m.emissive && st.emissive) m.emissive.copy(st.emissive);
          }
        } else {
          // Subtle cool pale tint on Parasite mode (skin only!)
          const role = this._classifyInfectedMatRole(st.name);
          if ((role === 'face_skin' || role === 'body_skin') && m.color) {
            _cTmp.copy(st.color).multiply(_cParasiteTint);
            m.color.copy(st.color).lerp(_cTmp, this._statusBlend * 0.35);
          } else if (m.color) {
            m.color.copy(st.color);
          }
          if (m.shadeColorFactor && st.shadeColorFactor) m.shadeColorFactor.copy(st.shadeColorFactor);
          if (m.emissive && st.emissive) m.emissive.copy(st.emissive);
        }
      }
    } else {
      for (const m of this.vrmMaterials) {
        const st = this.originalMatState.get(m);
        if (!st) continue;
        if (m.color) m.color.copy(st.color);
        if (m.shadeColorFactor && st.shadeColorFactor) m.shadeColorFactor.copy(st.shadeColorFactor);
        if (m.emissive && st.emissive) m.emissive.copy(st.emissive);
      }
    }

    // 3. Domination Halo, Magic Circle & Real-Time Growing 3D Control-State Attachments!
    this.dominationLevel = THREE.MathUtils.lerp(this.dominationLevel, this.targetDomination, Math.min(1, dt * 6));
    const pulse = this.possessPulseTimer > 0 ? Math.sin(this.possessPulseTimer * Math.PI * 3) * 0.25 : 0;
    const soulHaloBoost = this.poseMode === 'soul_capture' ? 0.28 * Math.sin(Math.min(1, this.poseTimer / 0.95) * Math.PI) : 0;

    if (this.dominationHalo) {
      this.dominationHalo.scale.setScalar(0.01 + this.dominationLevel * 0.99 + Math.max(0, pulse) + soulHaloBoost);
      this.dominationHalo.visible = this.dominationLevel > 0.1 || this.poseMode === 'soul_capture';
      this.dominationHalo.rotation.y += dt * (1.0 + this.dominationLevel * 1.4 + soulHaloBoost * 5.0);
    }
    this.footCircle.material.opacity = isPossessed || this.poseMode === 'soul_capture' ? 0.52 : this.dominationLevel * 0.24;
    this.footCircle.rotation.z -= dt * (isPossessed || this.poseMode === 'soul_capture' ? 0.85 : 0.25);

    if (this.attachments.hypno) {
      const showHyp =
        this.controlState === 'hypno' ||
        this.poseMode === 'hypno_capture' ||
        (this.poseMode === 'hypno_sinking' && this.controlProgress > 18);
      this.attachments.hypno.visible = showHyp;
      if (showHyp) {
        const hScale =
          this.poseMode === 'hypno_capture'
            ? 0.25 + 0.85 * easeOutBack(Math.min(1, this.poseTimer / 0.72))
            : this.poseMode === 'hypno_sinking'
              ? 0.25 + 0.70 * (this.controlProgress / 100)
              : 1.0;
        this.attachments.hypno.scale.setScalar(hScale);
        this.attachments.hypno.rotation.z -= dt * (this.poseMode === 'hypno_capture' ? 5.2 : 2.2);
      }
    }
    if (this.attachments.tendril) {
      const showTend = this.controlState === 'tendril' || this.poseMode === 'tendril_bind';
      this.attachments.tendril.visible = showTend;
      if (showTend) {
        const tGrow = this.poseMode === 'tendril_bind' ? easeOutBack(Math.min(1, this.poseTimer / 0.62)) : 1.0;
        const speedMul = this.poseMode === 'tendril_bind' ? 2.4 : 1.0;
        this.attachments.tendril.scale.setScalar(Math.max(0.05, tGrow));
        for (const bt of this.bodyTendrils) {
          bt.mesh.rotation.y = Math.sin(t * 2.6 * speedMul + bt.phase) * (0.18 * (this.poseMode === 'tendril_bind' ? 1.55 : 1.0));
          bt.mesh.rotation.z = Math.cos(t * 2.2 * speedMul + bt.phase) * (0.14 * (this.poseMode === 'tendril_bind' ? 1.55 : 1.0));
        }
      }
    }
    if (this.attachments.zombie) {
      const showZom = this.controlState === 'zombie' || (this.poseMode === 'zombie_bitten' && this.poseTimer >= 0.35);
      this.attachments.zombie.visible = showZom;
      if (showZom) {
        const zGrow = this.poseMode === 'zombie_bitten' ? easeOutCubic(Math.min(1, (this.poseTimer - 0.35) / 0.95)) : 1.0;
        this.attachments.zombie.scale.setScalar(Math.max(0.02, zGrow));
        this.attachments.zombie.rotation.y += dt * (this.poseMode === 'zombie_bitten' ? 2.4 : 1.15);
        this.attachments.zombie.position.y = Math.sin(t * 2.4) * 0.04;
      }
    }
    if (this.attachments.parasite) {
      const showPara = this.controlState === 'parasite' || (this.poseMode === 'parasite_merge' && this.poseTimer >= 0.38);
      this.attachments.parasite.visible = showPara;
      if (showPara) {
        const pGrow =
          this.poseMode === 'parasite_merge'
            ? easeOutBack(Math.min(1, (this.poseTimer - 0.38) / 0.45))
            : 1.0;
        this.attachments.parasite.scale.setScalar(Math.max(0.01, pGrow) * (1.0 + Math.sin(t * (this.poseMode === 'parasite_merge' ? 10.0 : 5.2)) * 0.10));
      }
    }

    // 4. Organic Multi-Harmonic Breathing & Smooth Locomotion / Turn Blending
    const breathRate =
      this.mindset === 'shy' || this.controlState === 'parasite'
        ? 2.55
        : this.controlState === 'hypno'
          ? 1.55
          : this.id === 'jk'
            ? 2.15
            : 1.9;
    // Realistic inhale -> gentle peak -> smooth exhale wave (far more alive than pure sin!)
    const rawBreath = Math.sin(t * breathRate) + 0.24 * Math.sin(t * breathRate * 2.0 - 0.65);
    const breath = THREE.MathUtils.clamp(rawBreath / 1.2, -1, 1);
    const breath01 = breath * 0.5 + 0.5;
    const sway = Math.sin(t * 0.85 + this.vesselIndex * 2.1);
    const microSway = Math.sin(t * 1.45 + this.vesselIndex * 0.9);

    // Smooth walk <-> idle blend (eliminates abrupt start/stop snapping!) & smooth turn banking
    const targetWalk = this.moveSpeed > 0.14 ? Math.min(1, this.moveSpeed / 2.35) : 0;
    this._walkBlend = snapImmediate
      ? targetWalk
      : THREE.MathUtils.lerp(this._walkBlend, targetWalk, expDamp(targetWalk > this._walkBlend ? 10.5 : 8.0, dt));
    this._smoothTurn = snapImmediate
      ? 0
      : THREE.MathUtils.lerp(this._smoothTurn, THREE.MathUtils.clamp(this.turnVelocity, -3.5, 3.5), expDamp(9.0, dt));
    this.turnVelocity *= Math.max(0, 1 - dt * 10);

    // 5. Full-Body Layered Anime Choreography (Canonical VRM 1.0 parameters!)
    const pose = this.poseMode;
    const hipsScale = this._baseHipsY / 0.98;
    const isCapturePose =
      pose === 'soul_capture' ||
      pose === 'hypno_sinking' ||
      pose === 'hypno_capture' ||
      pose === 'tendril_bind' ||
      pose === 'parasite_merge';
    const isActionPose = pose === 'zombie_attack' || pose === 'zombie_bitten' || isCapturePose;

    // Character-specific alluring dynamic anime idle (lush figure-8 hip sway & deep longing breath!)
    const idBiasYaw = this.id === 'jk' ? -0.12 : this.id === 'nurse' ? 0.08 : -0.09;
    const idBiasHeadRoll = this.id === 'nurse' ? 0.075 : this.id === 'jk' ? -0.055 : 0.04;
    const allureSway = Math.sin(t * 1.15 + this.vesselIndex * 2.1);
    const allureWave = Math.sin(t * 1.15 - 0.55 + this.vesselIndex * 2.1);
    const hipSwayScale = (this.id === 'jk' ? 0.036 : 0.028) * (0.75 + desire * 0.55);

    let hipsDrop = (0.008 + breath01 * 0.008) * hipsScale;
    let hipsLat = allureSway * hipSwayScale * hipsScale;
    let hipsBack = 0;
    let hipsRot = [0.03, idBiasYaw + allureSway * (0.048 + desire * 0.035), 0.042 + allureSway * (0.045 + desire * 0.03)];
    let hipsDirectSpin = false;
    let spineRot = [-0.015 + breath01 * (0.028 + desire * 0.016), -idBiasYaw * 0.6 - allureWave * 0.036, -0.032 - allureWave * 0.034];
    let chestRot = [-0.030 + breath * (0.042 + desire * 0.028), -idBiasYaw * 0.4, -0.018 - allureWave * 0.018];
    let neckRot = [0.01 - breath * 0.018, 0, idBiasHeadRoll * 0.45 + allureWave * 0.024];
    let headRot = [0.02 - breath * 0.022, microSway * 0.042, idBiasHeadRoll + allureWave * 0.042];

    let lShoulder = [-0.045 + breath01 * (0.042 + desire * 0.022), 0.03];
    let rShoulder = [-0.045 + breath01 * (0.042 + desire * 0.022), 0.03];

    let lArm = [1.10 - breath01 * 0.028, 0.06 + allureSway * 0.035, 0.05, 0.34];
    let rArm = [1.08 - breath01 * 0.028, 0.12 - allureSway * 0.035, 0.08, 0.44];
    let lFore = [0.30 + breath01 * 0.05 + microSway * 0.03, 0.0];
    let rFore = [0.42 + breath01 * 0.06 - microSway * 0.03, 0.0];
    let lHand = [0.12 + breath * 0.045, 0.09 + microSway * 0.04, 0.0];
    let rHand = [0.14 + breath * 0.045, 0.12 - microSway * 0.04, 0.0];
    let lFingerGesture = 'relaxed';
    let rFingerGesture = 'relaxed';

    let lLeg = [0.02, 0.022, 0.05];
    let rLeg = [0.08 + Math.max(0, allureSway) * 0.03, 0.035, 0.09];
    let lKnee = 0.035 + Math.max(0, -allureSway) * 0.03;
    let rKnee = 0.10 + Math.max(0, allureSway) * 0.035;
    let lFoot = [0.01, -0.02];
    let rFoot = [-0.02, 0.02];

    // --- 5A. HIGH-PRIORITY DRAMATIC ACTION POSES (Zombie Pounce Attack & Bitten Awakening) ---
    if (pose === 'zombie_attack') {
      const u = Math.min(1, this.poseTimer / 1.15);
      if (u < 0.26) {
        // Phase 1: Eased crouch windup — coiling back with high-raised claws!
        const w = easeOutCubic(u / 0.26);
        hipsDrop = 0.08 * w * hipsScale;
        hipsBack = 0.07 * w * hipsScale;
        hipsRot = [0.06 * w, -0.16 * w, 0.05 * w];
        spineRot = [-0.10 * w, -0.18 * w, 0.05 * w];
        chestRot = [-0.07 * w, -0.12 * w, 0.04 * w];
        neckRot = [0.04 * w, 0.07 * w, 0.09 * w];
        headRot = [0.05 * w, 0.12 * w, 0.24 * w];
        lShoulder = [0.09 * w, -0.12 * w];
        rShoulder = [0.16 * w, -0.14 * w];
        lArm = [0.44, -0.18 * w, 0.40, 0.24];
        rArm = [0.18, -0.24 * w, 0.32, 0.28];
        lFore = [1.12, 0];
        rFore = [1.26, 0];
        lHand = [0.54, 0.12, 0];
        rHand = [0.60, 0.12, 0];
        lLeg = [0.26 * w, 0.04, 0.05];
        rLeg = [-0.20 * w, 0.04, 0.05];
        lKnee = 0.36 * w;
        rKnee = 0.28 * w;
        lFoot = [0.10 * w, 0];
        rFoot = [-0.08 * w, 0];
      } else if (u < 0.68) {
        // Phase 2: Whip-fast forward lunge + asymmetric double claw-slash & bite thrust!
        const p = (u - 0.26) / 0.42;
        const strike = Math.sin(easeOutCubic(Math.min(1, p * 1.18)) * Math.PI);
        const snap = easeOutCubic(Math.min(1, p * 1.55));
        hipsDrop = (0.075 + 0.065 * strike) * hipsScale;
        hipsBack = -0.155 * strike * hipsScale;
        hipsRot = [0.15 * strike, 0.20 * strike, -0.06 * strike];
        spineRot = [0.40 * strike + 0.10, 0.24 * strike, -0.05 * strike];
        chestRot = [0.28 * strike + 0.06, 0.20 * strike, -0.04 * strike];
        neckRot = [-0.15 * strike, -0.10 * strike, 0.06];
        headRot = [-0.22 * strike, -0.12 * strike, 0.18 * (1 - strike) - 0.15 * strike];
        lShoulder = [0.06, 0.24 * strike];
        rShoulder = [0.12, 0.30 * strike];
        lArm = [0.16 + 0.14 * p, 0.20 * strike, 1.40 + 0.18 * snap, 0.40 * strike];
        rArm = [0.06 + 0.52 * snap, 0.28 * strike, 1.50 + 0.18 * snap, 0.65 * strike];
        lFore = [0.22 + 0.54 * strike, 0];
        rFore = [0.14 + 0.72 * strike, 0];
        lHand = [0.70, 0.22 * strike, 0];
        rHand = [0.78, 0.26 * strike, 0];
        lLeg = [0.42 * strike, 0.04, 0.04];
        lKnee = 0.52 * strike;
        lFoot = [0.14 * strike, 0];
        rLeg = [-0.36 * strike, 0.04, 0.04];
        rKnee = 0.26 * strike;
        rFoot = [-0.24 * strike, 0];
      } else {
        // Phase 3: Eerie twitching undead recovery into zombie stance
        const rem = 1 - easeInOutCubic((u - 0.68) / 0.32);
        const twitch = Math.sin(t * 26) * 0.075 * rem;
        hipsDrop = 0.04 * rem * hipsScale;
        spineRot = [0.18 + 0.14 * rem, 0, twitch];
        chestRot = [0.08 + 0.08 * rem, 0, twitch * 0.8];
        headRot = [-0.08, 0, 0.20 + twitch * 1.6];
        lArm = [0.22, 0.08, 1.34, 0.10 * rem];
        rArm = [0.22, 0.08, 1.34, 0.10 * rem];
        lFore = [0.28 + 0.22 * rem, 0];
        rFore = [0.28 + 0.22 * rem, 0];
        lHand = [0.60, 0.06, 0];
        rHand = [0.60, 0.06, 0];
      }
      lFingerGesture = 'zombie';
      rFingerGesture = 'zombie';
      if (this.poseTimer > 1.18) {
        this.poseMode = 'idle';
      }
    } else if (pose === 'soul_capture') {
      // === 1. 灵枢附身过程动画 (1.35s: 痛苦抗拒捧心 -> 颤抖软化 -> 开心微笑张臂迎灵!) ===
      const u = Math.min(1, this.poseTimer / 1.35);
      const shiver = Math.sin(t * 24.0) * 0.036 * Math.sin(u * Math.PI);
      const resistShake = u < 0.40 ? Math.sin(t * 17.0) * 0.15 * Math.sin((u / 0.40) * Math.PI) : 0;
      if (u < 0.42) {
        // Phase 1: Painful soul-intrusion resistance — hunching & clutching heart shaking head!
        const p = easeOutCubic(u / 0.42);
        hipsDrop = 0.032 * p * hipsScale;
        hipsBack = 0.055 * p * hipsScale;
        hipsLat = Math.sin(u * Math.PI) * 0.025 * hipsScale;
        hipsRot = [-0.03 * p, 0.06 * p, 0.04 * p];
        spineRot = [0.06 * p, -0.04 * p, -0.03 * p + shiver];
        chestRot = [0.04 * p + shiver, -0.03 * p, shiver];
        neckRot = [0.08 * p, resistShake * 0.4, 0.06 * p];
        headRot = [0.10 * p, resistShake, 0.12 * p + shiver * 1.4];
        lShoulder = [0.12 * p, 0.18 * p];
        rShoulder = [0.12 * p, 0.18 * p];
        lArm = [0.88, 0.52 * p, 0.18 * p, 0.15 * p];
        rArm = [0.88, 0.52 * p, 0.18 * p, 0.15 * p];
        lFore = [0.35 + 1.53 * p, 0];
        rFore = [0.35 + 1.53 * p, 0];
        lHand = [0.18 * p, 0.14 * p, 0];
        rHand = [0.18 * p, 0.14 * p, 0];
        lFingerGesture = 'clasp';
        rFingerGesture = 'clasp';
        lLeg = [0.18 * p, 0.02, -0.04];
        lKnee = 0.28 * p;
        lFoot = [0.08 * p, 0];
        rLeg = [0.08 * p, 0.02, -0.04];
        rKnee = 0.18 * p;
        rFoot = [0.06 * p, 0];
      } else {
        // Phase 2 -> 3: Pain melts into radiant HAPPY open-arm surrender welcoming Sovereign fusion!
        const p = easeInOutCubic((u - 0.42) / 0.58);
        const heave = Math.sin(p * Math.PI * 1.5) * 0.045;
        hipsDrop = (0.032 + 0.016 * p) * hipsScale;
        hipsBack = (0.055 - 0.025 * p) * hipsScale;
        hipsLat = -0.026 * p * hipsScale;
        hipsRot = [-0.06, 0.06 - 0.12 * p, 0.04 - 0.08 * p];
        spineRot = [0.06 - 0.17 * p - heave, -0.04 + 0.08 * p, 0.02 * p + shiver];
        chestRot = [0.04 - 0.24 * p - heave * 1.4, 0.02 * p, shiver];
        neckRot = [0.08 - 0.12 * p, 0, -0.05 * p];
        headRot = [0.10 - 0.16 * p, 0, -0.10 * p + shiver * 1.1];
        lShoulder = [0.12 - 0.08 * p, 0.18 - 0.28 * p];
        rShoulder = [0.12 - 0.08 * p, 0.18 - 0.28 * p];
        lArm = [0.88 - 0.06 * p, 0.52 - 0.70 * p, 0.18 + 0.08 * p, 0.15 - 0.40 * p];
        rArm = [0.88 - 0.06 * p, 0.52 - 0.70 * p, 0.18 + 0.08 * p, 0.15 - 0.40 * p];
        lFore = [1.88 - 1.36 * p, -0.35 * p];
        rFore = [1.88 - 1.36 * p, -0.35 * p];
        lHand = [-0.22 * p, 0.16, 0];
        rHand = [-0.22 * p, 0.16, 0];
        lLeg = [0.20, 0.03, 0.08];
        lKnee = 0.34;
        lFoot = [0.12, 0];
        rLeg = [0.12, 0.03, 0.08];
        rKnee = 0.26;
        rFoot = [0.10, 0];
      }
      if (this.poseTimer > 1.45) {
        this.setPose('bow_idle');
      }
    } else if (pose === 'hypno_sinking') {
      // === 2A. 催眠师控制过程 · 痛苦抗拒摆锤摇摆 (DIZZY RESISTANCE + PENDULUM-SYNCED TRANCE!) ===
      const pend = Math.sin(t * 2.6);
      const lag = Math.sin(t * 2.6 - 0.55);
      const enter = easeOutCubic(Math.min(1, this.poseTimer / 0.32));
      const depth = THREE.MathUtils.clamp(this.controlProgress / 100, 0.25, 1.0);
      const resist = Math.sin(t * 15.0) * 0.09 * (1 - depth * 0.7) * enter;
      hipsDrop = (0.022 + 0.022 * depth) * enter * hipsScale;
      hipsLat = pend * (0.032 + 0.018 * depth) * enter * hipsScale;
      hipsRot = [0.03 * enter, pend * 0.11 * enter, pend * 0.075 * enter];
      spineRot = [0.06 * enter, -lag * 0.07 * enter, -lag * 0.045 * enter];
      chestRot = [-0.04 * enter + breath * 0.045, -lag * 0.05 * enter, -lag * 0.03 * enter];
      neckRot = [0.03 * (1 - depth), pend * 0.14 * enter + resist * 0.4, pend * 0.09 * enter];
      headRot = [0.04 * (1 - depth) + depth * 0.04, pend * 0.20 * enter + resist, pend * 0.17 * enter];
      lShoulder = [0.06 * enter + breath01 * 0.04, 0.08];
      rShoulder = [0.11 * enter + breath01 * 0.04, 0.14 * enter];
      lArm = [1.06, 0.32 * enter, 0.12, 0.85];
      lFore = [1.28 * enter + 0.20, 0];
      lHand = [0.20, 0.10, 0];
      rArm = [0.55 + (1 - enter) * 0.45, 0.60 * enter, 0.20, -0.80 * enter];
      rFore = [0.35 + 1.75 * enter + pend * 0.06, 0];
      rHand = [-0.14, 0.16, 0.08 * pend];
      lFingerGesture = 'clasp';
      rFingerGesture = 'relaxed';
      lLeg = [0.10 + Math.max(0, -pend) * 0.06, 0.02, 0.05];
      lKnee = 0.18 + Math.max(0, -pend) * 0.08;
      lFoot = [0.06, 0];
      rLeg = [0.14 + Math.max(0, pend) * 0.06, 0.02, 0.08];
      rKnee = 0.24 + Math.max(0, pend) * 0.08;
      rFoot = [0.06, 0];
      if (this.poseTimer > 1.35) {
        this.setPose('idle');
      }
    } else if (pose === 'hypno_capture') {
      // === 2B. 催眠师深度沦陷过程动画 (2.20s: 痛苦摇头抵抗 -> 迷醉瓦解 -> 甜笑软腰臣服!) ===
      const u = Math.min(1, this.poseTimer / 2.20);
      const pend = Math.sin(t * 3.1);
      const shiver = Math.sin(t * 20.0) * 0.028 * Math.sin(u * Math.PI);
      const resistShake = u < 0.36 ? Math.sin(t * 16.5) * 0.18 * Math.sin((u / 0.36) * Math.PI) : 0;
      if (u < 0.36) {
        // Phase 1 (0..0.79s): Painful resistance — clutching temple/heart & shaking head against the spirals!
        const p = easeOutCubic(u / 0.36);
        hipsDrop = 0.028 * p * hipsScale;
        hipsLat = pend * 0.044 * p * hipsScale;
        hipsRot = [0.04 * p, pend * 0.15 * p, pend * 0.09 * p];
        spineRot = [0.04 * p, -pend * 0.08 * p, -pend * 0.05 * p];
        chestRot = [-0.04 * p + breath * 0.05, -pend * 0.05 * p, shiver];
        neckRot = [0.04 * p, pend * 0.10 * p + resistShake * 0.45, pend * 0.10 * p];
        headRot = [0.06 * p, pend * 0.14 * p + resistShake, pend * 0.16 * p];
        lShoulder = [0.10 * p, 0.16 * p];
        rShoulder = [0.13 * p, 0.16 * p];
        lArm = [0.88, 0.52 * p, 0.18 * p, 0.15 * p];
        lFore = [0.35 + 1.53 * p, 0];
        rArm = [0.55 + (1 - p) * 0.45, 0.60 * p, 0.20, -0.80 * p];
        rFore = [0.35 + 1.75 * p, 0];
        lHand = [0.18, 0.14, 0];
        rHand = [-0.16, 0.18, 0];
        lFingerGesture = 'clasp';
        rFingerGesture = 'clasp';
        lLeg = [0.14 * p, 0.02, 0.06];
        lKnee = 0.24 * p;
        lFoot = [0.06 * p, 0];
        rLeg = [0.12 * p, 0.02, 0.08];
        rKnee = 0.22 * p;
        rFoot = [0.06 * p, 0];
      } else if (u < 0.74) {
        // Phase 2 (0.68..1.40s): Languid Melting S-Curve Sink — knees soften, waist curves forward, eyes stay locked UP!
        const p = easeInOutCubic((u - 0.36) / 0.38);
        hipsDrop = (0.022 + 0.024 * p) * hipsScale;
        hipsBack = 0.095 * p * hipsScale;
        hipsLat = Math.sin(p * Math.PI) * 0.028 * hipsScale;
        hipsRot = [0.04 + 0.14 * p, 0.06 * (1 - p), 0.04 * Math.sin(p * Math.PI)];
        spineRot = [-0.04 + 0.42 * p, 0, shiver];
        chestRot = [-0.10 - 0.06 * p + breath * 0.05, 0, shiver * 0.8];
        neckRot = [-0.04 - 0.14 * p, 0, 0.08 * p];
        headRot = [-0.08 - 0.20 * p, 0, 0.14 * p + shiver];
        lShoulder = [0.06, 0.14];
        rShoulder = [0.10 - 0.04 * p, 0.14];
        lArm = [0.88 + 0.08 * p, 0.52 - 0.10 * p, 0.18 - 0.04 * p, 0.15 + 0.65 * p];
        rArm = [0.55 + 0.41 * p, 0.60 - 0.18 * p, 0.20 - 0.06 * p, -0.80 + 1.60 * p];
        lFore = [1.88 - 0.50 * p, 0];
        rFore = [2.10 - 0.64 * p, 0];
        lHand = [0.22, 0.12, 0];
        rHand = [0.22, 0.12, 0];
        lFingerGesture = 'clasp';
        rFingerGesture = 'clasp';
        lLeg = [0.14 + 0.14 * p, 0.03, 0.04];
        lKnee = 0.24 + 0.14 * p;
        lFoot = [0.06 + 0.04 * p, 0];
        rLeg = [0.12 + 0.10 * p, 0.03, 0.06];
        rKnee = 0.22 + 0.12 * p;
        rFoot = [0.06 + 0.04 * p, 0];
      } else {
        // Phase 3 (1.40..1.90s): Settle warmly into Deep Alluring Devoted Bow!
        const p = easeInOutCubic((u - 0.74) / 0.26);
        hipsDrop = (0.046 - 0.008 * p) * hipsScale;
        hipsBack = (0.095 + 0.035 * p) * hipsScale;
        hipsRot = [0.18 + 0.05 * p, 0, 0.02 * Math.sin(t * 1.4)];
        spineRot = [0.38 + 0.08 * p, 0, 0];
        chestRot = [-0.16 + breath * 0.04, 0, 0];
        neckRot = [-0.18 - 0.04 * p, 0, 0.08];
        headRot = [-0.28 - 0.06 * p, 0, 0.14];
        lArm = [0.96, 0.42 - 0.12 * p, 0.14 - 0.05 * p, 0.80];
        rArm = [0.96, 0.42 - 0.12 * p, 0.14 - 0.05 * p, 0.80];
        lFore = [1.38 - 0.55 * p, 0];
        rFore = [1.46 - 0.63 * p, 0];
        lFingerGesture = 'clasp';
        rFingerGesture = 'clasp';
        lLeg = [0.28 - 0.12 * p, 0.03, 0.04];
        lKnee = 0.38 - 0.18 * p;
        lFoot = [0.10 - 0.04 * p, 0];
        rLeg = [0.22 - 0.08 * p, 0.03, 0.06];
        rKnee = 0.34 - 0.16 * p;
        rFoot = [0.10 - 0.04 * p, 0];
      }
      if (this.poseTimer > 2.22) {
        this.setPose('bow_idle');
      }
    } else if (pose === 'tendril_bind') {
      // === 3. 暗影触手本体控制过程动画 (2.35s: 痛苦挣扎缠绕 -> 25cm 悬空弓背酥麻 -> 开心甜笑柔美落地!) ===
      const u = Math.min(1, this.poseTimer / 2.35);
      const writhing = Math.sin(t * 7.5);
      const microTremor = Math.sin(t * 24.0) * 0.032;
      const struggleTwist = u < 0.34 ? Math.sin(t * 17.5) * 0.16 * Math.sin((u / 0.34) * Math.PI) : 0;
      if (u < 0.30) {
        // Phase 1 (0..0.70s): Shadow whips coil up her legs & waist — pained struggling twist!
        const p = easeOutCubic(u / 0.30);
        hipsDrop = 0.030 * p * hipsScale;
        hipsBack = 0.04 * p * hipsScale;
        hipsRot = [-0.05 * p, 0.08 * p + struggleTwist * 0.4, 0.05 * p];
        spineRot = [-0.08 * p, -0.06 * p - struggleTwist * 0.4, -0.04 * p + microTremor * p];
        chestRot = [-0.12 * p, -0.04 * p, microTremor * p];
        neckRot = [0.06 * p, struggleTwist * 0.5, 0.08 * p];
        headRot = [0.08 * p, struggleTwist, 0.14 * p];
        lShoulder = [0.12 * p, 0.12 * p];
        rShoulder = [0.12 * p, 0.12 * p];
        lArm = [0.88 - 0.30 * p, 0.42 * p, 0.22 * p, 0.15 - 0.25 * p];
        rArm = [0.88 - 0.30 * p, 0.42 * p, 0.22 * p, 0.15 - 0.25 * p];
        lFore = [0.35 + 1.05 * p, 0];
        rFore = [0.35 + 1.05 * p, 0];
        lFingerGesture = 'clasp';
        rFingerGesture = 'clasp';
        lLeg = [0.14 * p, -0.02, -0.04];
        lKnee = 0.26 * p;
        lFoot = [0.08 * p, 0];
        rLeg = [0.10 * p, -0.02, -0.04];
        rKnee = 0.22 * p;
        rFoot = [0.08 * p, 0];
      } else if (u < 0.74) {
        // Phase 2 (0.56..1.59s): LEVITATED SUSPENDED S-CURVE ARCH EN POINTE! (25cm mid-air rapture!)
        const p = (u - 0.26) / 0.48;
        const lift = easeInOutCubic(Math.min(1, p * 2.1));
        const holdWave = Math.sin(p * Math.PI * 2.2) * 0.028;
        hipsDrop = (0.030 * (1 - lift) - (0.25 + holdWave) * lift) * hipsScale;
        hipsBack = 0.04 * hipsScale;
        hipsLat = (0.025 + Math.sin(t * 3.0) * 0.032) * lift * hipsScale;
        hipsRot = [-0.12 * lift, 0.08 + writhing * 0.06, 0.06 + Math.cos(t * 2.8) * 0.06];
        spineRot = [-0.10 - 0.10 * lift + holdWave * 1.4, -0.06 - writhing * 0.05, -0.05 + microTremor];
        chestRot = [-0.14 - 0.10 * lift + holdWave * 1.8, -0.04, -0.04 + microTremor];
        // Chin tilts gently forward so her dreaming half-lidded eyes STILL gaze alluringly down-forward at YOU!
        neckRot = [0.14 * lift, 0, 0.10 * lift];
        headRot = [0.18 * lift + holdWave, 0.04 + writhing * 0.04, 0.18 * lift + microTremor];
        lShoulder = [0.14 * lift, -0.12 * lift];
        rShoulder = [0.14 * lift, -0.12 * lift];
        // Arms held gracefully wide-and-upward by violet shadow coils!
        lArm = [0.58 - 0.36 * lift + writhing * 0.05, 0.42 - 0.60 * lift, 0.22 + 0.12 * lift, -0.10 - 0.25 * lift];
        rArm = [0.58 - 0.40 * lift - writhing * 0.05, 0.42 - 0.58 * lift, 0.22 + 0.14 * lift, -0.10 - 0.25 * lift];
        lFore = [1.40 - 0.44 * lift + writhing * 0.08, 0];
        rFore = [1.40 - 0.38 * lift - writhing * 0.08, 0];
        lHand = [0.34 * lift, 0.14, 0];
        rHand = [0.34 * lift, 0.14, 0];
        lFingerGesture = 'relaxed';
        rFingerGesture = 'relaxed';
        // Left knee bent gracefully en pointe; Right leg draped downward with pointed toes!
        lLeg = [0.14 + 0.24 * lift, 0.04, 0.08];
        lKnee = 0.26 + 0.68 * lift + writhing * 0.08;
        lFoot = [0.08 - 0.76 * lift, 0];
        rLeg = [0.10 - 0.20 * lift, 0.02, 0.06];
        rKnee = 0.22 + 0.16 * lift - writhing * 0.06;
        rFoot = [0.08 - 0.66 * lift, 0];
      } else {
        // Phase 3 (1.59..2.15s): Silky velvet touchdown onto marble floor & melting into bound bow!
        const p = easeInOutCubic((u - 0.74) / 0.26);
        const cushion = Math.sin(p * Math.PI) * 0.032;
        hipsDrop = (-0.25 * (1 - p) + (0.036 + cushion) * p) * hipsScale;
        hipsBack = (0.04 + 0.08 * p) * hipsScale;
        hipsRot = [-0.12 * (1 - p) + 0.20 * p, 0.08 * (1 - p), 0.06 * (1 - p)];
        spineRot = [-0.20 * (1 - p) + 0.44 * p, 0, 0];
        chestRot = [-0.24 * (1 - p) - 0.14 * p, 0, 0];
        neckRot = [0.14 * (1 - p) - 0.20 * p, 0, 0.10];
        headRot = [0.18 * (1 - p) - 0.32 * p, 0, 0.18 - 0.04 * p];
        lArm = [0.22 + 0.74 * p, -0.18 + 0.48 * p, 0.34 - 0.25 * p, -0.35 + 1.15 * p];
        rArm = [0.18 + 0.78 * p, -0.16 + 0.46 * p, 0.36 - 0.27 * p, -0.35 + 1.15 * p];
        lFore = [0.96 - 0.12 * p, 0];
        rFore = [1.02 - 0.18 * p, 0];
        lLeg = [0.38 - 0.22 * p, 0.03, 0.06];
        lKnee = 0.94 - 0.72 * p + cushion * 3.0;
        lFoot = [-0.68 * (1 - p) + 0.06 * p, 0];
        rLeg = [-0.10 + 0.24 * p, 0.03, 0.06];
        rKnee = 0.38 - 0.18 * p + cushion * 3.0;
        rFoot = [-0.58 * (1 - p) + 0.06 * p, 0];
      }
      if (this.poseTimer > 2.38) {
        this.setPose('bow_idle');
      }
    } else if (pose === 'parasite_merge') {
      // === 4. 寄生虫控制过程动画 (2.25s: 惊恐 -> 后颈剧痛脊背电流波 -> 酥麻渴望 -> 开心甜笑融合!) ===
      const u = Math.min(1, this.poseTimer / 2.25);
      if (u < 0.20) {
        // Phase 1 (0..0.41s): Anticipation — sees glowing cyan parasite darting straight at her!
        const p = easeOutCubic(u / 0.20);
        hipsDrop = 0.018 * p * hipsScale;
        hipsBack = 0.03 * p * hipsScale;
        spineRot = [-0.04 * p, 0.04 * p, 0];
        chestRot = [-0.06 * p, 0, 0];
        headRot = [-0.04 * p, 0, -0.06 * p];
        lArm = [0.96, 0.30 * p, 0.14, 0.30];
        rArm = [0.96, 0.30 * p, 0.14, 0.30];
        lFore = [0.45 + 0.65 * p, 0];
        rFore = [0.45 + 0.65 * p, 0];
      } else if (u < 0.78) {
        // Phase 2 (0.41..1.60s): Nape Latch & Cascading Electric Spine-Ripple Wave (neck -> chest -> spine -> hips!)
        const p = (u - 0.20) / 0.58;
        const env = Math.sin(p * Math.PI);
        const freq = t * 13.5;
        // Phase-shifted traveling wave down the spine!
        const wNeck = Math.sin(freq) * 0.11 * env;
        const wChest = Math.sin(freq - 0.85) * 0.13 * env;
        const wSpine = Math.sin(freq - 1.70) * 0.11 * env;
        const wHips = Math.sin(freq - 2.55) * 0.07 * env;
        const enter = easeOutCubic(Math.min(1, p * 3.2));

        hipsDrop = (0.036 + 0.016 * env) * hipsScale;
        hipsBack = 0.042 * enter * hipsScale;
        hipsLat = (-0.035 * enter + Math.sin(freq * 0.5) * 0.026 * env) * hipsScale;
        hipsRot = [-0.05 * enter + wHips, -0.10 * enter, -0.07 * enter + wHips];
        spineRot = [-0.12 * enter + wSpine, 0.08 * enter, 0.06 * enter + wSpine * 0.6];
        chestRot = [-0.16 * enter + wChest, 0.06 * enter, 0.05 * enter + wChest * 0.5];
        neckRot = [0.06 * enter - wNeck * 0.8, -0.08 * enter, -0.11 * enter + wNeck];
        headRot = [0.10 * enter - wNeck, -0.08 * enter, -0.18 * enter + wNeck * 1.2];
        lShoulder = [0.09 * enter + Math.abs(wChest) * 0.6, 0.14 * enter];
        rShoulder = [0.14 * enter + Math.abs(wNeck) * 0.7, 0.12 * enter];
        // Left hand clutches heart/collarbone; Right hand reaches tenderly to neck/nape!
        lArm = [0.88, 0.52 * enter, 0.18 * enter, 0.15 * enter];
        lFore = [1.88 * enter + 0.20 * (1 - enter), 0];
        lHand = [0.16, 0.14, 0];
        rArm = [0.48 + (1 - enter) * 0.48, 0.48 * enter, 0.26 * enter, -0.75 * enter];
        rFore = [0.45 + 1.67 * enter + wNeck * 0.4, 0];
        rHand = [-0.16, 0.18, 0];
        lFingerGesture = 'clasp';
        rFingerGesture = 'clasp';
        // Delicate inward knees softening under electric shiver!
        lLeg = [0.20 * enter, -0.02, -0.08];
        lKnee = 0.32 * enter + Math.abs(wHips) * 1.2;
        lFoot = [0.10 * enter, 0];
        rLeg = [0.14 * enter, -0.02, -0.06];
        rKnee = 0.26 * enter + Math.abs(wHips) * 1.2;
        rFoot = [0.10 * enter, 0];
      } else {
        // Phase 3 (1.60..2.05s): Synaptic Bliss — shivers melt into captivating hive-mind sway!
        const p = easeInOutCubic((u - 0.78) / 0.22);
        const hSway = Math.sin(t * 2.2) * 0.032;
        hipsDrop = (0.036 - 0.020 * p) * hipsScale;
        hipsLat = (-0.035 * (1 - p) + hSway) * hipsScale;
        hipsRot = [-0.05 * (1 - p) + 0.04 * p, -0.10 * (1 - p) + hSway * 3.0, -0.07 * (1 - p) + hSway * 2.2];
        spineRot = [-0.12 * (1 - p) - 0.02 * p, 0.08 * (1 - p), 0.06 * (1 - p)];
        chestRot = [-0.16 * (1 - p) - 0.06 * p + breath * 0.05, 0, 0];
        neckRot = [0.06 * (1 - p), 0, -0.11 * (1 - p) + 0.04 * p];
        headRot = [0.10 * (1 - p) - 0.04 * p, 0, -0.18 * (1 - p) + 0.09 * p];
        lArm = [0.88 + 0.10 * p, 0.52 - 0.44 * p, 0.18 - 0.24 * p, 0.15 + 0.85 * p];
        lFore = [1.88 - 0.60 * p, 0];
        rArm = [0.48 + 0.12 * p, 0.48 + 0.08 * p, 0.26, -0.75 + 0.05 * p];
        rFore = [2.12 - 0.10 * p, 0];
        lLeg = [0.20 - 0.12 * p, 0.02, 0.04];
        lKnee = 0.32 - 0.20 * p;
        lFoot = [0.10 - 0.08 * p, 0];
        rLeg = [0.14 - 0.06 * p, 0.02, 0.06];
        rKnee = 0.26 - 0.16 * p;
        rFoot = [0.10 - 0.08 * p, 0];
      }
      if (this.poseTimer > 2.28) {
        this.setPose('seduce_wave');
      }
    } else if (pose === 'zombie_bitten') {
      // === 5. 僵尸感染觉醒过程动画 (2.25s: 剧痛捂颈褪灰 -> 发热微醺喘息 -> 红眼开心沦陷甜笑!) ===
      const u = Math.min(1, this.poseTimer / 2.25);
      if (u < 0.25) {
        // Phase 1 (0..0.51s): Sharp bite / viral surge stagger, hands recoiling to throat/shoulder!
        const f = Math.sin(easeOutCubic(u / 0.25) * Math.PI * 0.85);
        hipsDrop = 0.050 * f * hipsScale;
        hipsBack = 0.11 * f * hipsScale;
        hipsRot = [-0.06 * f, 0.11 * f, -0.05 * f];
        spineRot = [-0.20 * f, 0.13 * f, -0.06 * f];
        chestRot = [-0.15 * f, 0.09 * f, -0.05 * f];
        neckRot = [-0.08 * f, -0.06 * f, 0.08 * f];
        headRot = [-0.20 * f, -0.14 * f, 0.22 * f];
        lArm = [0.82, 0.52, 0.24, 0.18];
        rArm = [0.68, 0.56, 0.28, -0.55];
        lFore = [1.66, 0];
        rFore = [1.98, 0];
        lHand = [-0.16, 0.12, 0];
        rHand = [-0.18, 0.14, 0];
        lLeg = [0.16 * f, 0.04, -0.04];
        rLeg = [-0.14 * f, 0.04, -0.04];
        lKnee = 0.24 * f;
        rKnee = 0.20 * f;
      } else if (u < 0.72) {
        // Phase 2 (0.51..1.48s): Feverish Dark-Siren Arch — skin shifts pale-gray & eyes ignite crimson while panting!
        const p = (u - 0.25) / 0.47;
        const env = Math.sin(p * Math.PI);
        const pant = Math.sin(t * 7.8) * 0.055;
        const shiver = Math.sin(t * 24.0) * 0.030 * env;
        hipsDrop = (0.038 + 0.015 * env) * hipsScale;
        hipsBack = 0.05 * hipsScale;
        hipsLat = (0.030 + Math.sin(t * 2.4) * 0.022) * hipsScale;
        hipsRot = [-0.05, 0.12, 0.06];
        spineRot = [-0.13 + pant * 0.6, -0.06, -0.05 + shiver];
        chestRot = [-0.16 + pant * 1.3, -0.04, -0.04 + shiver];
        neckRot = [0.06 - pant * 0.5, 0.06, 0.11 + shiver];
        headRot = [0.08 - pant * 0.7, 0.08, 0.20 + shiver * 1.4];
        lShoulder = [0.06 + Math.max(0, pant), 0.10];
        rShoulder = [0.12 + Math.max(0, pant), 0.14];
        // Right hand brushes feverishly near lips/cheek with curling claws; Left hand presses waist/ribs!
        lArm = [0.96, 0.46, 0.18, 0.86];
        lFore = [1.44 + pant * 0.5, 0];
        lHand = [0.24, 0.12, 0];
        rArm = [0.55, 0.60, 0.20, -0.80];
        rFore = [2.08 - p * 0.18, 0];
        rHand = [0.28 * p, 0.14, 0];
        lFingerGesture = p > 0.45 ? 'zombie' : 'clasp';
        rFingerGesture = p > 0.35 ? 'zombie' : 'clasp';
        lLeg = [0.22, 0.02, -0.06];
        lKnee = 0.34;
        lFoot = [0.10, 0];
        rLeg = [0.14, 0.02, -0.05];
        rKnee = 0.26;
        rFoot = [0.10, 0];
      } else {
        // Phase 3 (1.48..2.05s): Predatory Devoted Crimson-Eyed Awakening into Undead Siren Stance!
        const a = easeInOutCubic((u - 0.72) / 0.28);
        const twitch = Math.sin(t * 28) * 0.065 * (1 - a * 0.6);
        hipsDrop = (0.038 * (1 - a) + 0.015 * a) * hipsScale;
        hipsBack = 0.05 * (1 - a) * hipsScale;
        spineRot = [-0.13 * (1 - a) + 0.19 * a, 0, twitch];
        chestRot = [-0.16 * (1 - a) + 0.09 * a, 0, twitch * 0.8];
        neckRot = [0.06 * (1 - a) - 0.04 * a, 0, 0.10];
        headRot = [0.08 * (1 - a) - 0.09 * a, 0, 0.20 + twitch * 1.6];
        lArm = [0.96 * (1 - a) + 0.22 * a, 0.46 * (1 - a) + 0.07 * a, 0.18 * (1 - a) + 1.32 * a, 0.86 * (1 - a) + 0.03 * a];
        rArm = [0.55 * (1 - a) + 0.22 * a, 0.60 * (1 - a) + 0.07 * a, 0.20 * (1 - a) + 1.32 * a, -0.80 * (1 - a) + 0.03 * a];
        lFore = [1.44 * (1 - a) + 0.26 * a, 0];
        rFore = [1.90 * (1 - a) + 0.26 * a, 0];
        lHand = [0.24 * (1 - a) + 0.58 * a, 0.06, 0];
        rHand = [0.28 * (1 - a) + 0.58 * a, 0.06, 0];
        lFingerGesture = 'zombie';
        rFingerGesture = 'zombie';
        lLeg = [0.22 * (1 - a) + 0.05 * a, 0.02, -0.06];
        lKnee = 0.34 * (1 - a) + 0.09 * a;
        rLeg = [0.14 * (1 - a) - 0.04 * a, 0.02, -0.05];
        rKnee = 0.26 * (1 - a) + 0.09 * a;
      }
      if (this.poseTimer > 2.28) {
        this.poseMode = 'idle';
      }
    } else if (this._walkBlend > 0.03) {
      // --- 5B. SILKY BLENDED FEMININE WALK / CATWALK / ASYMMETRIC ZOMBIE SHAMBLE ---
      const w = this._walkBlend;
      const isZombieWalk = this.controlState === 'zombie';
      const isCatwalk = pose === 'catwalk';
      const freq = isZombieWalk ? 4.4 : isCatwalk ? 6.1 : 7.5;
      this._walkPhase += dt * freq * (0.45 + 0.55 * w);
      const ph = this._walkPhase;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      const sLag = Math.sin(ph - 0.36); // Natural upper-body counter-twist lag!
      const turnBank = THREE.MathUtils.clamp(this._smoothTurn * 0.055, -0.14, 0.14);

      if (isZombieWalk) {
        // Asymmetric eerie shambling limp (right drag + creepy sporadic twitch!)
        const zTwitch = Math.pow(Math.max(0, Math.sin(t * 1.35)), 16) * Math.sin(t * 34) * 0.14;
        const limp = Math.max(0, s) * 0.045;
        hipsDrop = (Math.abs(s) * 0.032 + limp) * w * hipsScale;
        hipsLat = (s * 0.036 + 0.012) * w * hipsScale;
        hipsRot = [0.10 * w, -s * 0.12 * w, (s * 0.09 + 0.04) * w];
        spineRot = [0.20 * w, sLag * 0.09 * w, (-s * 0.06 + zTwitch * 0.6) * w];
        chestRot = [0.08 * w + breath * 0.025, sLag * 0.08 * w, -s * 0.05 * w];
        neckRot = [-0.04, 0, 0.08 + zTwitch];
        headRot = [-0.10, -s * 0.06 * w, 0.22 + s * 0.06 * w + zTwitch * 1.5];
        lLeg = [s * 0.36 * w, 0.03, -0.04];
        rLeg = [-s * 0.24 * w, 0.05, 0.06];
        lKnee = Math.max(0.06, (c * 0.56 + 0.24) * w);
        rKnee = Math.max(0.08, (-c * 0.36 + 0.20) * w);
        lFoot = [Math.max(-0.20, (s * 0.22 - c * 0.14) * w), 0];
        rFoot = [Math.max(-0.24, (-s * 0.14 + c * 0.10) * w), 0];
        lArm = [0.22 + s * 0.08 * w, 0.10 * w, 1.32, 0.04];
        rArm = [0.26 - s * 0.08 * w, 0.10 * w, 1.30, 0.04];
        lFore = [0.28 + Math.max(0, s) * 0.12 * w, 0];
        rFore = [0.30 + Math.max(0, -s) * 0.12 * w, 0];
        lHand = [0.58 + c * 0.12 * w, 0.06, 0];
        rHand = [0.58 - c * 0.12 * w, 0.06, 0];
        lFingerGesture = 'zombie';
        rFingerGesture = 'zombie';
      } else {
        // Glamorous high-dynamism runway catwalk & alluring walk with lush hip swing & wrist drag!
        const strideAmp = isCatwalk ? 0.54 : 0.46;
        const catCross = isCatwalk ? -0.075 : -0.015;
        const hipRoll = (isCatwalk ? 0.125 : 0.078) * w;
        const hipYaw = (isCatwalk ? 0.22 : 0.13) * w;

        hipsDrop = (0.012 + Math.abs(s) * 0.028) * w * hipsScale;
        hipsLat = s * (isCatwalk ? 0.048 : 0.030) * w * hipsScale;
        hipsRot = [0.045 * w, -s * hipYaw, s * hipRoll + turnBank * 0.4];
        spineRot = [0.035 * w, sLag * hipYaw * 0.70, -s * hipRoll * 0.62 + turnBank * 0.45];
        chestRot = [-0.02 + breath * 0.032, sLag * hipYaw * 0.62, -s * hipRoll * 0.45 + turnBank * 0.25];
        neckRot = [-0.01, -sLag * 0.04 * w + turnBank * 0.35, -turnBank * 0.2];
        headRot = [-0.02, -sLag * 0.05 * w + turnBank * 0.55, -s * 0.032 * w];

        lLeg = [s * strideAmp * w, catCross * w + 0.02 * (1 - w), 0.04];
        rLeg = [-s * strideAmp * w, catCross * w + 0.02 * (1 - w), 0.04];
        lKnee = Math.max(0.04, (c * 0.68 + 0.24) * w + 0.03 * (1 - w));
        rKnee = Math.max(0.04, (-c * 0.68 + 0.24) * w + 0.03 * (1 - w));
        lFoot = [THREE.MathUtils.clamp((s * 0.26 - c * 0.18) * w, -0.26, 0.26), 0];
        rFoot = [THREE.MathUtils.clamp((-s * 0.26 + c * 0.18) * w, -0.26, 0.26), 0];

        lShoulder = [-0.04 + breath01 * 0.025, -sLag * 0.07 * w];
        rShoulder = [-0.04 + breath01 * 0.025, sLag * 0.07 * w];
        lArm = [1.12, -s * 0.38 * w, 0.05, 0.30];
        rArm = [1.12, s * 0.38 * w, 0.05, 0.30];
        lFore = [0.26 + Math.max(0, -s) * 0.38 * w, 0];
        rFore = [0.26 + Math.max(0, s) * 0.38 * w, 0];
        lHand = [0.12 + c * 0.18 * w, 0.08, 0];
        rHand = [0.12 - c * 0.18 * w, 0.08, 0];
      }
    } else if (pose === 'bow_idle') {
      // === DEEP ALLURING SUBSERVIENT BOW-IDLE (深度弯腰侍奉 · 塌腰S曲线 + 极致上目遣い!) ===
      const ent = easeOutCubic(Math.min(1, this.poseTimer / 0.45));
      const hipFloat = Math.sin(t * 1.25) * 0.032;
      hipsDrop = (0.062 * ent + breath01 * 0.012) * hipsScale;
      hipsBack = 0.085 * ent * hipsScale;
      hipsLat = hipFloat * hipsScale;
      hipsRot = [0.26 * ent, sway * 0.032, sway * 0.034];
      spineRot = [0.26 * ent + breath01 * 0.042, -sway * 0.02, -sway * 0.022];
      chestRot = [0.05 * ent + breath * 0.055, 0, -sway * 0.015];
      neckRot = [-0.25 * ent - breath * 0.024, 0, sway * 0.025];
      headRot = [-0.34 * ent - breath * 0.022, microSway * 0.032, 0.06 + sway * 0.042];
      lShoulder = [-0.02 + breath01 * 0.048, 0.12 * ent];
      rShoulder = [-0.02 + breath01 * 0.048, 0.12 * ent];
      lArm = [1.10 - breath01 * 0.022, 0.50 * ent + breath01 * 0.035, 0.15 * ent, 0.72 * ent];
      rArm = [1.10 - breath01 * 0.022, 0.50 * ent + breath01 * 0.035, 0.15 * ent, 0.72 * ent];
      lFore = [0.22 + 0.68 * ent + breath01 * 0.04, 0.0];
      rFore = [0.22 + 0.68 * ent + breath01 * 0.04, 0.0];
      lHand = [0.16 + breath * 0.04, 0.18, 0.0];
      rHand = [0.16 + breath * 0.04, 0.18, 0.0];
      lFingerGesture = 'clasp';
      rFingerGesture = 'clasp';
      lLeg = [0.22 * ent, 0.025, -0.055];
      rLeg = [0.22 * ent, 0.025, -0.055];
      lKnee = 0.38 * ent;
      rKnee = 0.38 * ent;
      lFoot = [0.16 * ent, 0];
      rFoot = [0.16 * ent, 0];
    } else if (pose === 'tempt_sway') {
      // === HYPNOTIC SENSUAL BODY-ROLL & FIGURE-8 ALLURE SWAY (💃 魅惑摇曳展示!) ===
      const ent = easeOutCubic(Math.min(1, this.poseTimer / 0.45));
      const wv = t * 1.68;
      const sHip = Math.sin(wv);
      const sWaist = Math.sin(wv - 0.52);
      const sChest = Math.sin(wv - 1.05);
      const bodyRoll = Math.sin(wv * 2.0);

      hipsDrop = (0.022 + Math.abs(sHip) * 0.016) * ent * hipsScale;
      hipsLat = sHip * 0.052 * ent * hipsScale;
      hipsRot = [0.05 + bodyRoll * 0.04, -0.16 * ent + sHip * 0.12, sHip * 0.125 * ent];
      spineRot = [-0.05 - bodyRoll * 0.05, 0.12 * ent - sWaist * 0.09, -sWaist * 0.092 * ent];
      chestRot = [-0.07 + bodyRoll * 0.065 + breath * 0.045, 0.06 - sChest * 0.06, -sChest * 0.055 * ent];
      neckRot = [0.03 - bodyRoll * 0.03, -sChest * 0.04, 0.06 + sChest * 0.05];
      headRot = [0.04 - breath * 0.02, -0.06 - sChest * 0.06, 0.14 * ent + sChest * 0.08];

      const tease = Math.sin(t * 2.2);
      lShoulder = [-0.04, 0.04];
      rShoulder = [0.06 + breath01 * 0.03, 0.12];
      rArm = [0.54 + tease * 0.06, 0.60 * ent, 0.22 * ent, -0.78 * ent];
      rFore = [2.08 + tease * 0.10, 0.0];
      rHand = [-0.14 + tease * 0.12, 0.16, tease * 0.10];
      rFingerGesture = 'relaxed';
      lArm = [0.90, 0.04, -0.10 * ent, 1.10];
      lFore = [1.24 + sHip * 0.08, 0.0];
      lHand = [0.22, 0.10, 0.0];
      lFingerGesture = 'clasp';

      lLeg = [0.04 + Math.max(0, -sHip) * 0.08, 0.03, 0.06];
      rLeg = [0.18 + Math.max(0, sHip) * 0.10, 0.04, 0.09];
      lKnee = 0.06 + Math.max(0, -sHip) * 0.12;
      rKnee = 0.24 + Math.max(0, sHip) * 0.12;
      lFoot = [0.0, 0];
      rFoot = [-0.16, 0];
    } else if (pose === 'seduce_wave') {
      // === NEW GLAMOUR 1: 💋 极魅蛇腰扭动 (羞怯颤抖铺垫过程 -> 极致大波浪8字扭胯 + 交替拂唇扶胯!) ===
      const wv = t * 2.15;
      const sHip = Math.sin(wv);
      const sWaist = Math.sin(wv - 0.50);
      const sChest = Math.sin(wv - 1.00);
      const bodyRoll = Math.sin(wv * 2.0);
      // Smoothly alternates teasing right-hand-to-lips / left-hand-to-lips every ~2.8s!
      const handSwitch = Math.sin(t * 1.1) * 0.5 + 0.5;
      const rUp = easeInOutCubic(handSwitch);
      const lUp = 1 - rUp;

      if (this.poseTimer < 0.68) {
        // Buildup Process: Bashful shiver -> chest lift -> desire awakening!
        const p = easeOutCubic(this.poseTimer / 0.68);
        const shiv = Math.sin(t * 18) * 0.028 * (1 - p);
        hipsDrop = 0.026 * p * hipsScale;
        hipsLat = Math.sin(p * Math.PI) * 0.045 * hipsScale;
        hipsRot = [0.05 * p, -0.22 * p, -0.11 * p];
        spineRot = [0.04 * p, 0.14 * p, 0.08 * p + shiv];
        chestRot = [-0.08 * p, 0.08 * p, 0.05 * p];
        neckRot = [-0.02 * p, 0, -0.06 * p];
        headRot = [-0.03 * p, 0, -0.12 * p];
        lArm = [0.92, 0.25 * (1 - p) + 0.06 * p, -0.06 * p, 0.45 + 0.60 * p];
        lFore = [1.28, 0];
        rArm = [0.92 - 0.38 * p, 0.25 + 0.37 * p, 0.20 * p, 0.20 - 1.02 * p];
        rFore = [1.10 + 1.02 * p, 0];
        lLeg = [0.16 * p, 0.03, 0.08];
        lKnee = 0.24 * p;
        rLeg = [0.06 * p, 0.03, 0.09];
        rKnee = 0.10 * p;
      } else {
        hipsDrop = (0.024 + Math.abs(sHip) * 0.024) * hipsScale;
        hipsLat = sHip * 0.068 * hipsScale;
        hipsRot = [0.06 + bodyRoll * 0.065, -sHip * 0.26, -sHip * 0.14];
        spineRot = [0.04 - bodyRoll * 0.075, sWaist * 0.18, sWaist * 0.10];
        chestRot = [-0.09 + bodyRoll * 0.085 + breath * 0.05, sChest * 0.11, sChest * 0.065];
        neckRot = [-0.03 - bodyRoll * 0.03, -sChest * 0.05, -sChest * 0.06];
        headRot = [-0.04 - breath * 0.025, sChest * 0.05, -sChest * 0.14];

        lShoulder = [0.04 + lUp * 0.04 + breath01 * 0.03, 0.04 + lUp * 0.08];
        rShoulder = [0.04 + rUp * 0.04 + breath01 * 0.03, 0.04 + rUp * 0.08];
        // Each arm alternates cleanly between FK-verified Hip-Sway [0.88, 0.06, -0.08, 1.05] and Lips-Trace [0.54, 0.62, 0.20, -0.82]!
        lArm = [
          0.88 * (1 - lUp) + 0.54 * lUp,
          0.06 * (1 - lUp) + 0.62 * lUp,
          -0.08 * (1 - lUp) + 0.20 * lUp,
          1.05 * (1 - lUp) - 0.82 * lUp
        ];
        lFore = [1.26 * (1 - lUp) + (2.12 + sChest * 0.08) * lUp, 0];
        lHand = [0.22 * (1 - lUp) - 0.14 * lUp, 0.14, sChest * 0.10];
        rArm = [
          0.88 * (1 - rUp) + 0.54 * rUp,
          0.06 * (1 - rUp) + 0.62 * rUp,
          -0.08 * (1 - rUp) + 0.20 * rUp,
          1.05 * (1 - rUp) - 0.82 * rUp
        ];
        rFore = [1.26 * (1 - rUp) + (2.12 - sChest * 0.08) * rUp, 0];
        rHand = [0.22 * (1 - rUp) - 0.14 * rUp, 0.14, -sChest * 0.10];
        lFingerGesture = lUp > 0.5 ? 'relaxed' : 'clasp';
        rFingerGesture = rUp > 0.5 ? 'relaxed' : 'clasp';

        lLeg = [0.06 + Math.max(0, sHip) * 0.16, 0.03, 0.08];
        lKnee = 0.08 + Math.max(0, sHip) * 0.22;
        lFoot = [0.02 + Math.max(0, sHip) * 0.06, 0];
        rLeg = [0.06 + Math.max(0, -sHip) * 0.16, 0.03, 0.10];
        rKnee = 0.08 + Math.max(0, -sHip) * 0.22;
        rFoot = [0.02 + Math.max(0, -sHip) * 0.06, 0];
      }
    } else if (pose === 'arch_present') {
      // === NEW GLAMOUR 2: 🔥 拱背翘臀回头杀 (优雅126°转身铺垫过程 -> 深度塌腰拱背 + 回眸魅笑!) ===
      const turnT = easeInOutCubic(Math.min(1, this.poseTimer / 0.85));
      const holdSway = this.poseTimer > 0.85 ? Math.sin((this.poseTimer - 0.85) * 2.2) : 0;
      const hipDip = Math.sin(turnT * Math.PI) * 0.025;

      hipsDrop = (0.036 * turnT + hipDip + Math.abs(holdSway) * 0.014) * hipsScale;
      hipsBack = 0.05 * turnT * hipsScale;
      hipsLat = (0.042 * turnT + holdSway * 0.038) * hipsScale;
      // Smooth 126° three-quarter back turn + deep S-curve pelvic tilt + rhythmic hip sway!
      hipsRot = [0.22 * turnT + holdSway * 0.03, 2.20 * turnT + holdSway * 0.08, -0.08 * turnT + holdSway * 0.08];
      spineRot = [0.34 * turnT + breath01 * 0.03, -0.58 * turnT - holdSway * 0.04, 0.06 * turnT - holdSway * 0.04];
      chestRot = [-0.18 * turnT + breath * 0.045, -0.52 * turnT, 0.05 * turnT];
      // Neck & head twist cleanly back over shoulder gazing straight into your eyes!
      neckRot = [-0.08 * turnT, -0.52 * turnT, -0.08 * turnT];
      headRot = [0.02 * turnT - breath * 0.02, -0.58 * turnT + holdSway * 0.05, -0.14 * turnT + holdSway * 0.05];

      lShoulder = [0.05 * turnT, 0.08 * turnT];
      rShoulder = [0.08 * turnT + breath01 * 0.03, 0.10 * turnT];
      // Left hand grazes hip/skirt hem; Right hand rises gracefully near lips/chin!
      lArm = [0.90, 0.05 * turnT, -0.08 * turnT, 1.02 * turnT];
      lFore = [0.30 + 0.88 * turnT + holdSway * 0.08, 0];
      lHand = [0.22 * turnT, 0.14, 0];
      lFingerGesture = 'pinch';
      rArm = [1.02 - 0.46 * turnT, 0.58 * turnT, 0.22 * turnT, 0.30 - 1.08 * turnT];
      rFore = [0.35 + 1.70 * turnT + holdSway * 0.06, 0];
      rHand = [-0.16 * turnT, 0.16, holdSway * 0.08];
      rFingerGesture = 'relaxed';

      lLeg = [0.26 * turnT, 0.04, 0.06];
      lKnee = 0.34 * turnT + Math.max(0, holdSway) * 0.08;
      lFoot = [0.08 * turnT, 0];
      rLeg = [0.10 * turnT, 0.04, 0.08];
      rKnee = 0.16 * turnT + Math.max(0, -holdSway) * 0.08;
      rFoot = [0.04 * turnT, 0];
    } else if (pose === 'kneel_plead') {
      // === NEW GLAMOUR 3: 💗 跪姿仰望撒娇 (发软轻颤跪落过程 -> 捧心仰首渴望伸手撒娇!) ===
      const dropT = easeInOutCubic(Math.min(1, this.poseTimer / 0.82));
      const pleadT = easeOutCubic(Math.max(0, Math.min(1, (this.poseTimer - 0.35) / 0.50)));
      const kSway = Math.sin(t * 1.95) * pleadT;
      const dropShiv = this.poseTimer < 0.72 ? Math.sin(t * 20) * 0.025 * (1 - dropT) : 0;

      hipsDrop = (0.415 * dropT + breath01 * 0.010) * hipsScale;
      hipsBack = 0.04 * dropT * hipsScale;
      hipsLat = (0.026 * pleadT + kSway * 0.024) * hipsScale;
      hipsRot = [0.16 * dropT, -0.08 * pleadT + kSway * 0.08, -0.06 * pleadT + kSway * 0.06];
      spineRot = [0.22 * dropT + breath01 * 0.04, 0.08 * pleadT - kSway * 0.05, 0.05 * pleadT + dropShiv];
      chestRot = [-0.18 * pleadT + breath * 0.055, 0.04 * pleadT, 0.04 * pleadT];
      neckRot = [-0.18 * pleadT - breath * 0.02, 0, -0.06 * pleadT + kSway * 0.04];
      headRot = [-0.24 * pleadT - breath * 0.02, kSway * 0.05, -0.12 * pleadT + kSway * 0.06];

      lShoulder = [0.06 * pleadT + breath01 * 0.04, 0.12 * pleadT];
      rShoulder = [0.08 * pleadT + breath01 * 0.04, 0.14 * pleadT];
      // Left hand pressed tenderly over beating heart; Right hand reaching alluringly up/near lips toward Master!
      lArm = [0.88, 0.52 * pleadT, 0.18 * pleadT, 0.15 * pleadT];
      lFore = [0.35 + 1.53 * pleadT + breath01 * 0.04, 0];
      lHand = [0.16, 0.14, 0];
      lFingerGesture = 'clasp';
      rArm = [0.95 - 0.53 * pleadT, 0.62 * pleadT, 0.18 * pleadT, 0.25 - 0.97 * pleadT];
      rFore = [0.35 + 1.20 * pleadT + kSway * 0.10, 0];
      rHand = [-0.22 * pleadT, 0.14, kSway * 0.10];
      rFingerGesture = 'relaxed';

      lLeg = [0.16 * dropT, 0.08 * dropT, -0.04 * dropT];
      lKnee = 1.98 * dropT;
      lFoot = [-0.72 * dropT, 0];
      rLeg = [0.16 * dropT, 0.08 * dropT, -0.04 * dropT];
      rKnee = 1.98 * dropT;
      rFoot = [-0.72 * dropT, 0];
    } else if (pose === 'pillar_bliss') {
      // === WHITE MARBLE PILLAR SEAT DEEP ENJOYMENT POSE (🤍 坐上白玉光柱 · 极度享受微晃!) ===
      // FK-verified for topY = 0.54m, R = 0.34m white marble pedestal (hips at y=0.61, shins draped cleanly off front!)
      const sitT = easeInOutCubic(Math.min(1, this.poseTimer / 0.65));
      const sigh = Math.pow(Math.max(0, Math.sin(t * 1.15 + this.vesselIndex * 1.3)), 3);
      const blissSway = Math.sin(t * 1.35 + this.vesselIndex * 1.7);
      const footSwing = Math.sin(t * 2.15 + this.vesselIndex) * 0.11;
      const handSwap = easeInOutCubic(Math.sin(t * 0.65 + this.vesselIndex) * 0.5 + 0.5);

      hipsDrop = (0.29 * sitT + breath01 * 0.008) * hipsScale;
      hipsLat = (0.015 * sitT + blissSway * 0.022 * sitT) * hipsScale;
      hipsRot = [-0.06 * sitT - sigh * 0.03, 0.06 * sitT + blissSway * 0.07, 0.04 * sitT + blissSway * 0.055];
      spineRot = [-0.08 * sitT - sigh * 0.06, -0.04 * sitT - blissSway * 0.05, -0.03 * sitT - blissSway * 0.04];
      chestRot = [-0.14 * sitT - sigh * 0.09 + breath * 0.055, -0.02 * sitT, -0.02 * sitT - blissSway * 0.025];
      neckRot = [0.06 * sitT - sigh * 0.05, blissSway * 0.05, 0.08 * sitT + blissSway * 0.05];
      headRot = [0.08 * sitT - sigh * 0.08, 0.04 * sitT + blissSway * 0.06, 0.14 * sitT + blissSway * 0.08];

      lShoulder = [0.05 * sitT + sigh * 0.05 + breath01 * 0.035, 0.10 * sitT];
      rShoulder = [0.09 * sitT + sigh * 0.05 + breath01 * 0.035, 0.12 * sitT];
      // Hands softly alternate between resting tenderly over beating heart & brushing smiling cheek!
      const lCheek = handSwap * sitT;
      const rCheek = (1 - handSwap) * sitT;
      lArm = [
        0.88 * (1 - lCheek) + 0.55 * lCheek,
        0.52 * sitT + 0.08 * lCheek,
        0.18 * sitT + 0.02 * lCheek,
        0.15 * (1 - lCheek) - 0.80 * lCheek
      ];
      lFore = [0.35 + (1.53 * (1 - handSwap) + 1.75 * handSwap) * sitT + sigh * 0.06, 0];
      lHand = [0.16 * (1 - handSwap) - 0.14 * handSwap, 0.16, blissSway * 0.08];
      rArm = [
        0.88 * (1 - rCheek) + 0.55 * rCheek,
        0.52 * sitT + 0.08 * rCheek,
        0.18 * sitT + 0.02 * rCheek,
        0.15 * (1 - rCheek) - 0.80 * rCheek
      ];
      rFore = [0.35 + (1.53 * handSwap + 1.75 * (1 - handSwap)) * sitT + sigh * 0.06, 0];
      rHand = [0.16 * handSwap - 0.14 * (1 - handSwap), 0.16, -blissSway * 0.08];
      lFingerGesture = handSwap > 0.5 ? 'relaxed' : 'clasp';
      rFingerGesture = handSwap > 0.5 ? 'clasp' : 'relaxed';

      // Graceful perched thighs on white marble cushion + playfully swaying silk-stockinged shins!
      lLeg = [1.56 * sitT, 0.04 * sitT, 0.06 * sitT];
      lKnee = 1.44 * sitT + footSwing * sitT;
      lFoot = [-0.42 * sitT - footSwing * 0.5, 0];
      rLeg = [1.52 * sitT, 0.08 * sitT, -0.04 * sitT];
      rKnee = 1.56 * sitT - footSwing * sitT;
      rFoot = [-0.48 * sitT + footSwing * 0.5, 0];
    } else if (pose === 'worship') {
      // === TOTAL DEVOTION DOUBLE-KNEE WORSHIP & LONGING UPWARD GAZE (👑 双膝跪伏仰望臣服!) ===
      const dropT = easeInOutCubic(Math.min(1, this.poseTimer / 0.55));
      const archT = easeOutCubic(Math.max(0, Math.min(1, (this.poseTimer - 0.18) / 0.42)));
      hipsDrop = (0.54 * dropT + breath01 * 0.010) * hipsScale;
      hipsLat = sway * 0.018 * dropT * hipsScale;
      hipsRot = [0.18 * dropT, sway * 0.025, sway * 0.028];
      spineRot = [0.24 * archT + breath01 * 0.038, 0, -sway * 0.018];
      chestRot = [0.06 * archT + breath * 0.048, 0, 0];
      neckRot = [-0.22 * archT - breath * 0.02, 0, sway * 0.022];
      headRot = [-0.28 * archT - breath * 0.018, microSway * 0.035, 0.07 * archT + sway * 0.036];
      lShoulder = [-0.02 + breath01 * 0.045, 0.10 * archT];
      rShoulder = [-0.02 + breath01 * 0.045, 0.10 * archT];
      lArm = [1.06, 0.60 * archT + breath01 * 0.025, 0.16 * archT, 0.68 * archT];
      rArm = [1.06, 0.60 * archT + breath01 * 0.025, 0.16 * archT, 0.68 * archT];
      lFore = [0.24 + 0.30 * archT + breath01 * 0.04, 0.0];
      rFore = [0.24 + 0.30 * archT + breath01 * 0.04, 0.0];
      lHand = [0.22, 0.14, 0.0];
      rHand = [0.22, 0.14, 0.0];
      lFingerGesture = 'clasp';
      rFingerGesture = 'clasp';
      lLeg = [0.22 * dropT, 0.08 * dropT, -0.08 * dropT];
      rLeg = [0.22 * dropT, 0.08 * dropT, -0.08 * dropT];
      lKnee = 2.15 * dropT;
      rKnee = 2.15 * dropT;
      lFoot = [-0.85 * dropT, 0];
      rFoot = [-0.85 * dropT, 0];
    } else if (pose === 'curtsy') {
      // === ALLURING 2-BEAT VICTORIAN CURTSY BOW (提裙撤步 → 魅惑屈膝回眸行礼!) ===
      const stepT = easeOutCubic(Math.min(1, this.poseTimer / 0.32));
      const dipT = easeInOutCubic(Math.max(0, Math.min(1, (this.poseTimer - 0.12) / 0.44)));
      hipsDrop = (0.062 * dipT + breath01 * 0.010) * hipsScale;
      hipsLat = (-0.028 * dipT + sway * 0.018) * hipsScale;
      hipsRot = [0.08 * dipT, -0.11 * stepT, 0.042 * dipT + sway * 0.022];
      spineRot = [0.21 * dipT + breath01 * 0.028, 0.06 * stepT, -0.024 * dipT];
      chestRot = [0.08 * dipT + breath * 0.036, 0.04 * stepT, 0];
      neckRot = [-0.14 * dipT, 0, 0.055 * dipT];
      headRot = [-0.20 * dipT, 0, 0.11 * dipT + sway * 0.032];
      lArm = [1.14 - 0.24 * stepT, 0.16 * stepT, -0.08 * stepT, 0.25];
      rArm = [1.14 - 0.24 * stepT, 0.16 * stepT, -0.08 * stepT, 0.25];
      lFore = [0.22 + 0.28 * stepT + breath01 * 0.04, 0.0];
      rFore = [0.22 + 0.28 * stepT + breath01 * 0.04, 0.0];
      lHand = [-0.16 * stepT + breath * 0.04, 0.14, 0];
      rHand = [-0.16 * stepT + breath * 0.04, 0.14, 0];
      lFingerGesture = 'pinch';
      rFingerGesture = 'pinch';
      lLeg = [0.36 * dipT, 0.02, 0.14 * stepT];
      lKnee = 0.58 * dipT;
      lFoot = [0.22 * dipT, 0];
      rLeg = [-0.26 * stepT, -0.08 * stepT, -0.15 * stepT];
      rKnee = 0.62 * dipT;
      rFoot = [-0.38 * stepT, 0];
    } else if (pose === 'kneel') {
      // === DEVOTED ONE-KNEE KNEEL WITH LONGING UPWARD GAZE (单膝抚心 · 仰望臣服!) ===
      const dropT = easeInOutCubic(Math.min(1, this.poseTimer / 0.52));
      const heartT = easeOutCubic(Math.max(0, Math.min(1, (this.poseTimer - 0.18) / 0.40)));
      hipsDrop = (0.45 * dropT + breath01 * 0.008) * hipsScale;
      hipsRot = [0.08 * dropT, sway * 0.018, sway * 0.016];
      spineRot = [0.16 * dropT + breath01 * 0.034, 0, -sway * 0.012];
      chestRot = [0.06 * dropT + breath * 0.044, 0, 0];
      neckRot = [-0.16 * heartT - breath * 0.016, 0, sway * 0.018];
      headRot = [-0.22 * heartT - breath * 0.016, microSway * 0.028, 0.06 * heartT + sway * 0.028];
      lShoulder = [-0.02 + breath01 * 0.04, 0.05];
      rShoulder = [-0.02 + breath01 * 0.04, 0.08];
      rArm = [1.04, 0.58 * heartT, 0.12 * heartT, 0.92 * heartT];
      rFore = [0.24 + 1.46 * heartT + breath01 * 0.04, 0.0];
      rHand = [0.08, 0.14, 0.0];
      rFingerGesture = 'clasp';
      lArm = [1.02, 0.62 * dropT, 0.18 * dropT, 0.55 * dropT];
      lFore = [0.24 + 0.28 * dropT, 0.0];
      lHand = [0.16, 0.06, 0.0];
      lLeg = [1.68 * dropT, 0.04, 0.05];
      lKnee = 1.62 * dropT;
      lFoot = [-0.05 * dropT, 0];
      rLeg = [-0.12 * dropT, 0.02, 0];
      rKnee = 1.62 * dropT;
      rFoot = [-0.55 * dropT, 0];
    } else if (pose === 'twirl') {
      // === HIGH-ENERGY WHIP 360° TWIRL + SEDUCTIVE OVER-SHOULDER RUNWAY GLANCE ===
      const prepDur = 0.18;
      const spinDur = 1.24;
      if (this.poseTimer < prepDur) {
        const w = easeOutCubic(this.poseTimer / prepDur);
        hipsDrop = 0.038 * w * hipsScale;
        hipsRot = [0.03 * w, -0.30 * w, -0.04 * w];
        hipsDirectSpin = true;
        spineRot = [0.03 * w, 0.15 * w, 0];
        lArm = [0.92 - 0.22 * w, 0.14 * w, 0.12 * w, 0.30];
        rArm = [0.92 - 0.22 * w, 0.14 * w, 0.12 * w, 0.30];
        lFore = [0.58, 0];
        rFore = [0.58, 0];
        lKnee = 0.18 * w;
        rKnee = 0.18 * w;
      } else if (this.poseTimer < prepDur + spinDur) {
        const u = (this.poseTimer - prepDur) / spinDur;
        const spinEase = easeInOutQuart(u);
        const arc = Math.sin(u * Math.PI);
        hipsDrop = -0.020 * arc * hipsScale;
        hipsRot = [0.0, -0.30 + spinEase * (Math.PI * 2 + 0.30), 0.055 * arc];
        hipsDirectSpin = true;
        spineRot = [-0.04 * arc, 0, -0.04 * arc];
        chestRot = [-0.06 * arc, 0, 0];
        headRot = [-0.05, 0, 0.10 * arc];
        lArm = [0.74 - 0.42 * arc, 0.20 * arc, 0.16 * arc, 0.30];
        rArm = [0.74 - 0.42 * arc, 0.20 * arc, 0.16 * arc, 0.30];
        lFore = [0.46 + 0.18 * arc, 0];
        rFore = [0.46 + 0.18 * arc, 0];
        lHand = [-0.26 * arc, 0.16, 0];
        rHand = [-0.26 * arc, 0.16, 0];
        lLeg = [0.10 * arc, 0.02, 0.10];
        rLeg = [-0.10 * arc, 0.02, 0.10];
        lKnee = 0.08;
        rKnee = 0.16 * arc;
        lFoot = [-0.22 * arc, 0];
        rFoot = [-0.22 * arc, 0];
      } else {
        const landU = Math.min(1, (this.poseTimer - prepDur - spinDur) / 0.36);
        const cushion = Math.sin(landU * Math.PI) * (1 - landU * 0.5);
        const fin = easeOutBack(landU);
        hipsDrop = 0.040 * cushion * hipsScale;
        hipsLat = (-0.036 * fin + sway * 0.018) * hipsScale;
        hipsRot = [0.04, 0.30 * fin, 0.085 * fin + sway * 0.02];
        spineRot = [-0.02, -0.18 * fin, -0.055 * fin];
        chestRot = [-0.05 + breath * 0.032, -0.10 * fin, -0.035 * fin];
        neckRot = [-0.02, -0.06 * fin, 0.07 * fin];
        headRot = [-0.03, -0.10 * fin, 0.14 * fin + sway * 0.03];
        rArm = [0.34, 0.48, 0.36, 0.55];
        rFore = [1.94, 0];
        rHand = [-0.14 + Math.sin(t * 4.2) * 0.10, 0.10, 0];
        rFingerGesture = 'peace';
        lArm = [0.88, 0.04, -0.09, 1.08];
        lFore = [1.24, 0];
        lHand = [0.20, 0.08, 0];
        lLeg = [0.12, 0.03, 0.09];
        lKnee = 0.16 + 0.16 * cushion;
        rKnee = 0.05 + 0.14 * cushion;
      }
    } else if (pose === 'cute') {
      // === LIVELY ALLURING ANIME IDOL POSE (弹性跃入 · 魅惑眨眼 · 俏皮摆胯!) ===
      const pop = easeOutBack(Math.min(1, this.poseTimer / 0.40));
      const bounce = Math.sin(t * 3.4) * 0.018;
      const peaceWiggle = Math.sin(t * 5.2) * 0.15;
      hipsDrop = Math.max(0, -bounce) * hipsScale;
      hipsLat = (0.040 * pop + sway * 0.022) * hipsScale;
      hipsRot = [0.03, -0.18 * pop, -0.085 * pop + sway * 0.026];
      spineRot = [-0.01, 0.14 * pop, 0.055 * pop];
      chestRot = [-0.05 + breath * 0.032, 0.06 * pop, 0.040 * pop];
      neckRot = [-0.03, 0, -0.065 * pop];
      headRot = [-0.04 + bounce * 1.6, 0.04, -0.15 * pop + sway * 0.038];
      rArm = [0.28 + bounce * 1.4, 0.50 * pop, 0.38 * pop, 0.48];
      rFore = [1.98 + Math.sin(t * 5.2) * 0.07, 0];
      rHand = [-0.16, 0.06 + peaceWiggle, peaceWiggle * 0.65];
      rFingerGesture = 'peace';
      lArm = [0.86, 0.04, -0.10, 1.08];
      lFore = [1.24, 0];
      lHand = [0.22, 0.08, 0];
      lLeg = [0.18 * pop, 0.04, 0.09];
      lKnee = 0.25 * pop + Math.max(0, bounce) * 2.0;
      lFoot = [-0.20 * pop, 0];
    } else if (this.controlState === 'zombie') {
      // === CREEPY LIVING UNDEAD IDLE (不规则神经抽搐 + 缓慢抓挠手指!) ===
      const zSway = Math.sin(t * 1.25) * 0.065;
      const zTwitch = Math.pow(Math.max(0, Math.sin(t * 1.32 + this.vesselIndex)), 18) * Math.sin(t * 36);
      hipsDrop = (0.015 + breath01 * 0.012) * hipsScale;
      hipsLat = zSway * 0.28 * hipsScale;
      hipsRot = [0.05, zSway * 0.55, zSway * 0.45];
      spineRot = [0.19 + breath01 * 0.032, 0, zSway * 0.4 + zTwitch * 0.08];
      chestRot = [0.09 + breath * 0.032, 0, zSway * 0.3 + zTwitch * 0.06];
      neckRot = [-0.04, 0, 0.09 + zTwitch * 0.14];
      headRot = [-0.09, zTwitch * 0.12, 0.20 + zSway + zTwitch * 0.22];
      lArm = [0.22 + Math.sin(t * 1.55) * 0.05, 0.07 + breath01 * 0.04, 1.32, 0.03];
      rArm = [0.22 - Math.sin(t * 1.55) * 0.05, 0.07 + breath01 * 0.04, 1.32, 0.03];
      lFore = [0.26 + Math.sin(t * 2.1) * 0.07, 0];
      rFore = [0.26 - Math.sin(t * 2.1) * 0.07, 0];
      lHand = [0.58 + Math.sin(t * 2.4) * 0.12, 0.06, 0];
      rHand = [0.58 - Math.sin(t * 2.4) * 0.12, 0.06, 0];
      lFingerGesture = 'zombie';
      rFingerGesture = 'zombie';
      lLeg = [0.05, 0.03, -0.06];
      rLeg = [-0.04, 0.03, -0.06];
      lKnee = 0.09;
      rKnee = 0.09;
    } else if (this.mindset === 'shy') {
      // === BASHFUL SHY STANCE (双手胸前轻绞 + 内八轻晃!) ===
      const fidget = Math.sin(t * 3.1) * 0.04;
      hipsLat = sway * 0.016 * hipsScale;
      hipsRot = [0.02, 0.05 + sway * 0.022, 0.025 + sway * 0.015];
      spineRot = [0.08 + breath01 * 0.03, 0, -0.015 - sway * 0.01];
      chestRot = [0.04 + breath * 0.03, 0, 0];
      neckRot = [0.06, 0, 0.045];
      headRot = [0.10, microSway * 0.04, 0.11 + sway * 0.03];
      lShoulder = [0.025 + breath01 * 0.035, 0.10];
      rShoulder = [0.025 + breath01 * 0.035, 0.10];
      lArm = [1.06, 0.44 + fidget * 0.5, 0.18, 0.86];
      rArm = [1.06, 0.44 - fidget * 0.5, 0.18, 0.86];
      lFore = [1.38 + fidget, 0];
      rFore = [1.38 - fidget, 0];
      lHand = [0.14 + fidget, 0.18, 0];
      rHand = [0.14 - fidget, 0.18, 0];
      lFingerGesture = 'clasp';
      rFingerGesture = 'clasp';
      lLeg = [0.03, -0.01, -0.095];
      rLeg = [0.03, -0.01, -0.095];
      lKnee = 0.065;
      rKnee = 0.065;
    } else if (this.mindset === 'tsundere') {
      // === HAUGHTY TSUNDERE STANCE (傲娇抱臂 · 叉腰轻哼偏头!) ===
      hipsLat = -0.02 * hipsScale;
      hipsRot = [0.0, -0.19, 0.045 + sway * 0.012];
      spineRot = [-0.02, 0.10, -0.028];
      chestRot = [-0.02 + breath * 0.025, 0.05, -0.016];
      neckRot = [-0.02, 0.08, -0.02];
      headRot = [-0.045, 0.18 + microSway * 0.03, -0.065];
      lArm = [1.00, 0.56, 0.22, 1.04];
      rArm = [1.04, 0.64, 0.24, 1.06];
      lFore = [1.72 + breath01 * 0.04, 0];
      rFore = [1.76 + breath01 * 0.04, 0];
      lHand = [0.12, 0.12, 0];
      rHand = [0.12, 0.12, 0];
      lFingerGesture = 'clasp';
      rFingerGesture = 'clasp';
    }

    // --- 5C. ADDITIVE CONTROL-STATE LIVING OVERLAYS + PSYCHIC OBEDIENCE JOLT! ---
    if (obeyJolt > 0.01 && !isActionPose) {
      // Visceral chest-heave & delicate shoulder shiver the instant Master commands her!
      chestRot[0] -= obeyJolt * 0.09;
      spineRot[0] += obeyJolt * 0.05;
      neckRot[0] -= obeyJolt * 0.06;
      headRot[2] += obeyJolt * Math.sin(t * 26) * 0.06;
      lShoulder[0] += obeyJolt * 0.08;
      rShoulder[0] += obeyJolt * 0.08;
    }

    if (!isActionPose) {
      if (this.controlState === 'hypno' || this.mindset === 'trance') {
        const hSway = Math.sin(t * 1.15);
        const hRoll = Math.sin(t * 0.85 + 0.7);
        headRot[1] += hSway * 0.11;
        headRot[2] += hRoll * 0.12;
        chestRot[0] += breath * 0.026;
        lHand[0] += 0.18;
        rHand[0] += 0.18;
      } else if (this.controlState === 'tendril') {
        const tug = Math.sin(t * 2.6);
        chestRot[0] -= 0.04 + Math.abs(tug) * 0.04;
        chestRot[1] += tug * 0.065;
        chestRot[2] += Math.cos(t * 2.2) * 0.055;
        lShoulder[0] += tug * 0.055;
        rShoulder[0] -= tug * 0.055;
      } else if (this.controlState === 'parasite') {
        const bioPulse = Math.pow(Math.max(0, Math.sin(t * 1.75 + this.vesselIndex)), 8);
        neckRot[2] += bioPulse * Math.sin(t * 28) * 0.11;
        chestRot[0] -= bioPulse * 0.07;
        headRot[0] -= bioPulse * 0.09;
        lShoulder[0] += bioPulse * 0.08;
        rShoulder[0] += bioPulse * 0.08;
      }
    }

    // 6. Smooth Gaze Tracking + Immersive First-Person Body & Leg Awareness Framing!
    if (isFirstPersonSelf) {
      const fpDownT = THREE.MathUtils.clamp((-fpPitch - 0.18) / 1.25, 0, 1);

      const pitch = THREE.MathUtils.clamp(-fpPitch * 0.30, -0.34, 0.36);
      neckRot[0] = pitch * 0.35;
      headRot[0] = pitch * 0.65;
      neckRot[1] = 0;
      headRot[1] = 0;
      this._lookAtTarget.position.set(0, 1.48 + Math.sin(fpPitch) * 1.5, 2.5);
      this._lookAtTarget.updateMatrixWorld(true);

      if (this._walkBlend < 0.15 && pose === 'idle' && this.controlState !== 'zombie') {
        spineRot[0] -= fpDownT * 0.06;
        chestRot[0] -= fpDownT * 0.085;

        if (this.mindset !== 'shy' && this.mindset !== 'tsundere') {
          lArm = [1.08, 0.14 + fpDownT * 0.14, 0.08 + fpDownT * 0.09, 0.36 + fpDownT * 0.18];
          rArm = [1.08, 0.14 + fpDownT * 0.14, 0.08 + fpDownT * 0.09, 0.36 + fpDownT * 0.18];
          lFore = [0.40 + fpDownT * 0.20, 0.0];
          rFore = [0.40 + fpDownT * 0.20, 0.0];
        }

        rLeg = [0.18 + fpDownT * 0.16, 0.04, 0.08];
        rKnee = 0.14 + fpDownT * 0.06;
        rFoot = [0.04, 0];
        lLeg = [-0.04, 0.03, 0.04];
        lKnee = 0.04;
      }
    } else if (this.gazeEnabled && this.gazeWorldTarget && !snapImmediate) {
      const headWorld = this.getEyeWorldPosition(_tmpVec);
      const dx = this.gazeWorldTarget.x - headWorld.x;
      const dy = this.gazeWorldTarget.y - headWorld.y;
      const dz = this.gazeWorldTarget.z - headWorld.z;
      const worldAngle = Math.atan2(dx, dz);
      const localYaw = Math.atan2(Math.sin(worldAngle - this.root.rotation.y), Math.cos(worldAngle - this.root.rotation.y));
      const horiz = Math.hypot(dx, dz) || 1;
      const localPitch = -Math.atan2(dy, horiz);

      if (Math.abs(localYaw) < 1.35 && !isActionPose) {
        const clampedYaw = THREE.MathUtils.clamp(localYaw * 0.62, -0.62, 0.62);
        const clampedPitch = THREE.MathUtils.clamp(localPitch * 0.45, -0.35, 0.35);
        neckRot[1] += clampedYaw * 0.35;
        headRot[1] += clampedYaw * 0.65;
        neckRot[0] += clampedPitch * 0.30;
        headRot[0] += clampedPitch * 0.70;
      }

      // During all 5 capture process poses, keep her live eye lookAt magnetically locked onto Master!
      if ((this.controlState === 'hypno' || this.mindset === 'trance') && !isCapturePose) {
        this._lookAtTarget.position.set(0, 1.65, 2.5);
      } else if (Math.abs(localYaw) < 1.55) {
        this._lookAtTarget.position.copy(this.gazeWorldTarget);
        this.root.worldToLocal(this._lookAtTarget.position);
      } else {
        this._lookAtTarget.position.set(0, 1.50, 2.5);
      }
      this._lookAtTarget.updateMatrixWorld(true);
    }

    // 7. Hierarchical 3-Tier Follow-Through Damping + Continuous 3-Bone Spine S-Curve!
    //    Core leads -> Chest/UpperArms follow -> Forearms/Wrists/Head trail silkily!
    const dampCore = snapImmediate ? 1.0 : expDamp(isActionPose ? 18.0 : 10.8, dt);
    const dampMid = snapImmediate ? 1.0 : expDamp(isActionPose ? 15.0 : 8.6, dt);
    const dampTip = snapImmediate ? 1.0 : expDamp(isActionPose ? 13.0 : 6.8, dt);

    const q = this._tmpQuat;
    this._slerpBoneQuat('hips', makeTorsoQuat(hipsRot[0], hipsRot[1], hipsRot[2], q), hipsDirectSpin ? 1.0 : dampCore);
    this._slerpBoneQuat('spine', makeTorsoQuat(spineRot[0], spineRot[1], spineRot[2], q), dampCore);
    if (this._hasUpperChest) {
      // Smooth continuous S-curve split across chest (55%) + upperChest (45%)!
      this._slerpBoneQuat('chest', makeTorsoQuat(chestRot[0] * 0.55, chestRot[1] * 0.55, chestRot[2] * 0.55, q), dampMid);
      this._slerpBoneQuat('upperChest', makeTorsoQuat(chestRot[0] * 0.45, chestRot[1] * 0.45, chestRot[2] * 0.45, q), dampMid);
    } else {
      this._slerpBoneQuat('chest', makeTorsoQuat(chestRot[0], chestRot[1], chestRot[2], q), dampMid);
    }
    this._slerpBoneQuat('neck', makeTorsoQuat(neckRot[0], neckRot[1], neckRot[2], q), dampTip);
    this._slerpBoneQuat('head', makeTorsoQuat(headRot[0], headRot[1], headRot[2], q), dampTip);

    this._slerpBoneQuat('leftShoulder', makeShoulderQuat(1, lShoulder[0], lShoulder[1], q), dampMid);
    this._slerpBoneQuat('rightShoulder', makeShoulderQuat(-1, rShoulder[0], rShoulder[1], q), dampMid);
    this._slerpBoneQuat('leftUpperArm', makeUpperArmQuat(1, lArm[0], lArm[1], lArm[2], lArm[3], q), dampMid);
    this._slerpBoneQuat('rightUpperArm', makeUpperArmQuat(-1, rArm[0], rArm[1], rArm[2], rArm[3], q), dampMid);
    this._slerpBoneQuat('leftLowerArm', makeLowerArmQuat(1, lFore[0], lFore[1], q), dampTip);
    this._slerpBoneQuat('rightLowerArm', makeLowerArmQuat(-1, rFore[0], rFore[1], q), dampTip);
    this._slerpBoneQuat('leftHand', makeHandQuat(1, lHand[0], lHand[1], lHand[2], q), dampTip);
    this._slerpBoneQuat('rightHand', makeHandQuat(-1, rHand[0], rHand[1], rHand[2], q), dampTip);

    this._slerpBoneQuat('leftUpperLeg', makeUpperLegQuat(1, lLeg[0], lLeg[1], lLeg[2], q), dampCore);
    this._slerpBoneQuat('rightUpperLeg', makeUpperLegQuat(-1, rLeg[0], rLeg[1], rLeg[2], q), dampCore);
    this._slerpBoneQuat('leftLowerLeg', makeKneeQuat(lKnee, q), dampCore);
    this._slerpBoneQuat('rightLowerLeg', makeKneeQuat(rKnee, q), dampCore);
    this._slerpBoneQuat('leftFoot', makeFootQuat(lFoot[0], lFoot[1], q), dampMid);
    this._slerpBoneQuat('rightFoot', makeFootQuat(rFoot[0], rFoot[1], q), dampMid);

    // Expressive Feminine Finger Gestures!
    this._applyHandFingers(1, lFingerGesture, fingerDamp);
    this._applyHandFingers(-1, rFingerGesture, fingerDamp);

    // Smooth vertical hip drop, lateral weight-shift & balanced center-of-gravity shift
    const hipsNorm = vrm.humanoid?.getNormalizedBoneNode('hips');
    if (hipsNorm) {
      const targetX = this._baseHipsX + (this.isVrm0 ? -hipsLat : hipsLat);
      const targetY = this._baseHipsY - hipsDrop;
      const targetZ = this._baseHipsZ + (this.isVrm0 ? hipsBack : -hipsBack);
      hipsNorm.position.x = snapImmediate ? targetX : THREE.MathUtils.lerp(hipsNorm.position.x, targetX, dampCore);
      hipsNorm.position.y = snapImmediate ? targetY : THREE.MathUtils.lerp(hipsNorm.position.y, targetY, dampCore);
      hipsNorm.position.z = snapImmediate ? targetZ : THREE.MathUtils.lerp(hipsNorm.position.z, targetZ, dampCore);
    }

    // Update VRM humanoid transfer + expressions + live eye lookAt + REAL SpringBone hair & skirt physics!
    vrm.update(dt);
    this.root.updateMatrixWorld(false);
  }
}
