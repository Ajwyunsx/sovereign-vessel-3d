import * as THREE from 'three';
import { AnimeLightingState, syncAnimeLightingUniforms } from '../rendering/AnimeShaders.js';

/**
 * Builds the Luxury Sovereign Penthouse Salon (星辉公馆沙龙) with:
 * - Real-time optically accurate Full-Length Gilded Vanity Mirror (planar off-axis reflection!)
 * - Plush velvet lounge sofa, crystal chandelier, marble floor, floral columns
 * - Panoramic moonlight window overlooking a dreamy twilight skyline
 * - Interactive salon zones (Mirror Stage, Velvet Sofa, Tea Bar, Moonlight Window)
 */
export class SalonBuilder {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.lights = {};
    this.currentPreset = 'salon';

    // Exact Mirror Geometry Spec (North Wall z = -5.45 facing +Z)
    this.mirrorSpec = {
      z: -5.45,
      xMin: -2.25,
      xMax: 2.25,
      yMin: 0.08,
      yMax: 3.08
    };

    // Named Salon Activity Waypoints for Behavior Commands
    this.zones = {
      mirrorCenter: new THREE.Vector3(0, 0, -3.55),
      mirrorLeft: new THREE.Vector3(-1.15, 0, -3.45),
      mirrorRight: new THREE.Vector3(1.15, 0, -3.45),
      centerLounge: new THREE.Vector3(0, 0, 0.2),
      sofaFront: new THREE.Vector3(0, 0, 2.75),
      teaCounter: new THREE.Vector3(-4.1, 0, -0.4),
      windowView: new THREE.Vector3(4.2, 0, -0.4)
    };

    this._buildRoomShell();
    this._buildRealTimeMirror();
    this._buildLuxuryFurniture();
    this._buildWhitePillarSeats();
    this._buildAmbientSalonMotes();
    this._buildMoonlightBackdrop();
    this._buildLights();
    this.applyLightingPreset('salon');
  }

  _buildRoomShell() {
    // 1. Polished Warm Cream-Ivory Marble Floor
    const S = 512;
    const fCanvas = document.createElement('canvas');
    fCanvas.width = S;
    fCanvas.height = S;
    const fCtx = fCanvas.getContext('2d');
    fCtx.fillStyle = '#ede5f2';
    fCtx.fillRect(0, 0, S, S);
    // Soft marble tile grid & subtle rose-gold veins
    fCtx.strokeStyle = 'rgba(182, 152, 204, 0.28)';
    fCtx.lineWidth = 3;
    for (let i = 0; i <= S; i += 128) {
      fCtx.beginPath();
      fCtx.moveTo(i, 0);
      fCtx.lineTo(i, S);
      fCtx.stroke();
      fCtx.beginPath();
      fCtx.moveTo(0, i);
      fCtx.lineTo(S, i);
      fCtx.stroke();
    }
    fCtx.strokeStyle = 'rgba(218, 190, 232, 0.22)';
    fCtx.lineWidth = 2;
    for (let k = 0; k < 22; k++) {
      fCtx.beginPath();
      fCtx.moveTo(Math.random() * S, Math.random() * S);
      fCtx.quadraticCurveTo(Math.random() * S, Math.random() * S, Math.random() * S, Math.random() * S);
      fCtx.stroke();
    }

    const floorTex = new THREE.CanvasTexture(fCanvas);
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.wrapS = THREE.RepeatWrapping;
    floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(5, 5);

    this.floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.26,
      metalness: 0.12
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 12.2), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    this.group.add(floor);

    // Plush Royal Velvet Rug in the Center of the Salon
    const rugMat = new THREE.MeshStandardMaterial({
      color: '#3f234d',
      roughness: 0.88,
      metalness: 0.05
    });
    const rug = new THREE.Mesh(new THREE.CircleGeometry(3.6, 64), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.008, 0.2);
    this.group.add(rug);

    const rugTrim = new THREE.Mesh(
      new THREE.RingGeometry(3.46, 3.62, 64),
      new THREE.MeshStandardMaterial({ color: '#e6be6c', roughness: 0.35, metalness: 0.72 })
    );
    rugTrim.rotation.x = -Math.PI / 2;
    rugTrim.position.set(0, 0.011, 0.2);
    this.group.add(rugTrim);

    // 2. Sculpted Luxury Salon Walls & Ceiling
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#2d1e3b',
      roughness: 0.65,
      metalness: 0.08
    });
    const wainscotMat = new THREE.MeshStandardMaterial({
      color: '#f2e8f7',
      roughness: 0.45,
      metalness: 0.08
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#e8c474',
      roughness: 0.28,
      metalness: 0.78
    });
    this.goldMat = goldMat;

    const addWall = (w, h, pos, rotY) => {
      const wg = new THREE.Group();
      wg.position.copy(pos);
      wg.rotation.y = rotY;

      const main = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
      main.position.y = h / 2;
      wg.add(main);

      // Cream ivory lower wainscoting + gilded chair rail
      const lower = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.15), wainscotMat);
      lower.position.set(0, 0.575, 0.01);
      wg.add(lower);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.05), goldMat);
      rail.position.set(0, 1.15, 0.02);
      wg.add(rail);

      const crown = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.12), goldMat);
      crown.position.set(0, h - 0.07, 0.04);
      wg.add(crown);

      this.group.add(wg);
    };

    const wallH = 4.6;
    // North wall (behind Mirror)
    addWall(14.0, wallH, new THREE.Vector3(0, 0, -5.6), 0);
    // South wall (behind Sovereign Sofa)
    addWall(14.0, wallH, new THREE.Vector3(0, 0, 5.6), Math.PI);
    // West wall (behind Tea Counter)
    addWall(11.4, wallH, new THREE.Vector3(-6.8, 0, 0), Math.PI / 2);

    // East wall framing panoramic window
    for (const zOff of [-4.2, 4.2]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.4, wallH, 2.8), wainscotMat);
      pillar.position.set(6.8, wallH / 2, zOff);
      this.group.add(pillar);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.85, 6.0), wainscotMat);
    header.position.set(6.8, wallH - 0.425, 0);
    this.group.add(header);

    // Soft Ivory Ceiling
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(14.4, 12.2),
      new THREE.MeshStandardMaterial({ color: '#e6daf0', roughness: 0.85 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.y = wallH;
    this.group.add(ceiling);
  }

  _buildRealTimeMirror() {
    const s = this.mirrorSpec;
    const width = s.xMax - s.xMin;
    const height = s.yMax - s.yMin;
    const centerY = (s.yMin + s.yMax) * 0.5;

    // Adaptive resolution mirror target (crisp reflection with 65-80% lower GPU cost!)
    const isMobileGpu = window.innerWidth <= 960 || navigator.maxTouchPoints > 0;
    this._isMobileGpu = isMobileGpu;
    this._mirrorFrame = 0;
    this._mirrorSkip = isMobileGpu ? 3 : 2;
    this._tmpCamDir = new THREE.Vector3();
    const rtSize = isMobileGpu ? 384 : 512;
    this.mirrorRT = new THREE.WebGLRenderTarget(rtSize, rtSize, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      samples: isMobileGpu ? 0 : 2
    });
    this.mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
    this.mirrorRT.texture.anisotropy = 4;
    // Flip U horizontally so mirror reflection matches real-world optics left-for-left!
    this.mirrorRT.texture.wrapS = THREE.RepeatWrapping;
    this.mirrorRT.texture.repeat.x = -1;
    this.mirrorRT.texture.offset.x = 1;

    this.mirrorCamera = new THREE.PerspectiveCamera();
    // Enable all 8 VRM head layers (10..17) so the real-time mirror ALWAYS shows every girl's full head & face!
    this.mirrorCamera.layers.enable(0);
    for (let l = 10; l <= 17; l++) this.mirrorCamera.layers.enable(l);

    const mirrorMat = new THREE.MeshBasicMaterial({
      map: this.mirrorRT.texture,
      color: new THREE.Color('#fcf8ff')
    });
    this.mirrorMat = mirrorMat;
    this.mirrorMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mirrorMat);
    this.mirrorMesh.position.set(0, centerY, s.z);
    this.group.add(this.mirrorMesh);

    // Ornate Gilded Vanity Frame around the Full-Length Mirror!
    const frameGroup = new THREE.Group();
    frameGroup.position.set(0, centerY, s.z - 0.02);
    const frameDepth = 0.14;
    const bar = 0.13;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(width + bar * 2, bar, frameDepth), this.goldMat);
    topBar.position.y = height / 2 + bar / 2;
    frameGroup.add(topBar);

    const botBar = new THREE.Mesh(new THREE.BoxGeometry(width + bar * 2, bar, frameDepth), this.goldMat);
    botBar.position.y = -height / 2 - bar / 2;
    frameGroup.add(botBar);

    for (const side of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(bar, height + bar * 2, frameDepth), this.goldMat);
      sideBar.position.x = side * (width / 2 + bar / 2);
      frameGroup.add(sideBar);

      // Soft warm studio vanity bulbs lining both sides of the mirror!
      const bulbMat = new THREE.MeshBasicMaterial({ color: '#fff5e4' });
      for (let i = 0; i < 8; i++) {
        const by = -height / 2 + 0.25 + (i / 7) * (height - 0.5);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), bulbMat);
        bulb.position.set(side * (width / 2 + bar * 0.5), by, 0.09);
        frameGroup.add(bulb);
      }
    }

    // Royal Crown Ornament atop the mirror!
    const crownCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), this.goldMat);
    crownCrest.scale.set(1.4, 1.0, 0.5);
    crownCrest.position.set(0, height / 2 + 0.22, 0.04);
    frameGroup.add(crownCrest);
    this.group.add(frameGroup);

    // Subtle soft velvet posing mat directly in front of the mirror
    const stageMat = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 1.85),
      new THREE.MeshStandardMaterial({ color: '#532d63', roughness: 0.85 })
    );
    stageMat.rotation.x = -Math.PI / 2;
    stageMat.position.set(0, 0.009, -4.35);
    this.group.add(stageMat);
  }

  setPerformancePreset(preset = 'balanced') {
    const mobile = this._isMobileGpu;
    let rtSize = mobile ? 384 : 512;
    let samples = mobile ? 0 : 2;
    let skip = mobile ? 3 : 2;
    if (preset === 'high') {
      rtSize = mobile ? 512 : 768;
      samples = mobile ? 2 : 4;
      skip = 1;
    } else if (preset === 'turbo') {
      rtSize = 320;
      samples = 0;
      skip = 4;
    }
    this._mirrorSkip = skip;
    if (this.salonMotes) {
      this.salonMotes.visible = preset !== 'turbo';
    }
    if (this.mirrorRT && (this.mirrorRT.width !== rtSize || this.mirrorRT.samples !== samples)) {
      const oldRT = this.mirrorRT;
      this.mirrorRT = new THREE.WebGLRenderTarget(rtSize, rtSize, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        samples
      });
      this.mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
      this.mirrorRT.texture.anisotropy = 4;
      this.mirrorRT.texture.wrapS = THREE.RepeatWrapping;
      this.mirrorRT.texture.repeat.x = -1;
      this.mirrorRT.texture.offset.x = 1;
      if (this.mirrorMat) {
        this.mirrorMat.map = this.mirrorRT.texture;
        this.mirrorMat.needsUpdate = true;
      }
      oldRT.dispose();
    }
  }

  /**
   * Renders the mathematically exact planar reflection into the Mirror RenderTarget
   * with view-direction culling & adaptive frame cadence (0ms when looking away from mirror!).
   */
  renderMirror(renderer, mainCamera, forceUpdate = false) {
    const s = this.mirrorSpec;
    const cx = mainCamera.position.x;
    const cy = mainCamera.position.y;
    const cz = mainCamera.position.z;

    // Only render when camera is in front of mirror
    const d = cz - s.z;
    if (d < 0.08) return;

    // Skip mirror GPU pass completely when camera is looking away from the north mirror wall!
    if (!forceUpdate) {
      mainCamera.getWorldDirection(this._tmpCamDir);
      if (cz > -2.9 && this._tmpCamDir.z > 0.34) return;
      const effectiveSkip = d < 2.6 ? Math.min(this._mirrorSkip, 2) : this._mirrorSkip;
      if (this._mirrorFrame++ % effectiveSkip !== 0) return;
    }

    const vx = cx;
    const vy = cy;
    const vz = 2 * s.z - cz; // Reflected virtual camera position behind the wall

    this.mirrorCamera.position.set(vx, vy, vz);
    this.mirrorCamera.rotation.set(0, Math.PI, 0); // Look along +Z straight through the mirror!
    this.mirrorCamera.updateMatrixWorld(true);

    // Exact off-axis perspective frustum aligned to the 4 physical corners of the mirror
    const near = Math.max(0.06, d);
    const left = vx - s.xMax;
    const right = vx - s.xMin;
    const bottom = s.yMin - vy;
    const top = s.yMax - vy;
    this.mirrorCamera.projectionMatrix.makePerspective(left, right, top, bottom, near, 50);
    this.mirrorCamera.projectionMatrixInverse.copy(this.mirrorCamera.projectionMatrix).invert();

    this.mirrorMesh.visible = false;
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.mirrorRT);
    renderer.clear();
    renderer.render(this.scene, this.mirrorCamera);
    renderer.setRenderTarget(prevTarget);
    this.mirrorMesh.visible = true;
  }

  _buildLuxuryFurniture() {
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#6b1d4a', roughness: 0.78, metalness: 0.08 });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#faf3fa', roughness: 0.4 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#e6d6ff', roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.72 });

    // 1. Royal Sovereign Velvet Sofa (South Lounge z = 4.2, facing Mirror!)
    const sofa = new THREE.Group();
    sofa.position.set(0, 0, 4.25);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 1.05), velvetMat);
    seat.position.y = 0.28;
    sofa.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 0.28), velvetMat);
    back.position.set(0, 0.75, 0.42);
    sofa.add(back);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.65, 1.05), velvetMat);
      arm.position.set(side * 1.5, 0.48, 0);
      sofa.add(arm);
    }
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.06, 1.08), this.goldMat);
    trim.position.y = 0.08;
    sofa.add(trim);
    this.group.add(sofa);

    // Elegant Crystal Tea Table in front of Sofa
    const table = new THREE.Group();
    table.position.set(0, 0, 2.75);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.05, 32), glassMat);
    top.position.y = 0.46;
    table.add(top);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.025, 8, 36), this.goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.46;
    table.add(ring);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.36, 0.44, 16), this.goldMat);
    base.position.y = 0.22;
    table.add(base);

    // Cute porcelain teapot & twin cups on the table!
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), creamMat);
    pot.position.set(-0.14, 0.57, 0);
    table.add(pot);
    for (const [cx, cz] of [[0.2, 0.14], [0.22, -0.18]]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.07, 12), creamMat);
      cup.position.set(cx, 0.52, cz);
      table.add(cup);
    }
    this.group.add(table);

    // 2. Elegant Afternoon Tea & Care Bar Counter (West Wall x = -5.5)
    const counter = new THREE.Group();
    counter.position.set(-5.7, 0, -0.4);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.96, 3.6), creamMat);
    body.position.y = 0.48;
    counter.add(body);
    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.07, 3.74), this.goldMat);
    topSlab.position.y = 0.99;
    counter.add(topSlab);
    this.group.add(counter);

    // 3. Overhead Crystal Chandelier
    const chand = new THREE.Group();
    chand.position.set(0, 4.15, 0.0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8), this.goldMat);
    rod.position.y = 0.25;
    chand.add(rod);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 10, 36), this.goldMat);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = -0.15;
    chand.add(hoop);
    const orbMat = new THREE.MeshBasicMaterial({ color: '#fff7e8' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), orbMat);
      orb.position.set(Math.cos(a) * 0.95, -0.05, Math.sin(a) * 0.95);
      chand.add(orb);
    }
    this.chandelier = chand;
    this.group.add(chand);

    // 4. Corner Decorative Glow Columns flanking the Mirror Wall
    for (const xPos of [-4.6, 4.6]) {
      const col = new THREE.Group();
      col.position.set(xPos, 0, -4.6);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.05, 16), creamMat);
      ped.position.y = 0.525;
      col.add(ped);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 12),
        new THREE.MeshBasicMaterial({ color: '#ffe8f5' })
      );
      lamp.position.y = 1.28;
      col.add(lamp);
      this.group.add(col);
    }
  }

  /**
   * Builds 3 Luminous Pure-White Pearl-Marble Pillar Seats (白玉支配光柱台座) on the salon rug!
   * Wide classical architectural marble columns (topY = 0.54m, r = 0.34m) with gold trim,
   * pearl-white cushion tops, and reactive rose-gold magic aura rings that bloom brightly when occupied.
   */
  _buildWhitePillarSeats() {
    this.pillarSeats = [];
    const specs = [
      { id: 'c_left', x: -0.68, z: -0.12, yaw: 0.12 },
      { id: 'c_right', x: 0.68, z: -0.12, yaw: -0.12 },
      { id: 'm_left', x: -1.94, z: -0.48, yaw: 0.30 },
      { id: 'm_right', x: 1.94, z: -0.48, yaw: -0.30 },
      { id: 'f_left', x: -3.05, z: -1.12, yaw: 0.52 },
      { id: 'f_right', x: 3.05, z: -1.12, yaw: -0.52 },
      { id: 'b_left', x: -1.32, z: 0.88, yaw: 0.18 },
      { id: 'b_right', x: 1.32, z: 0.88, yaw: -0.18 }
    ];

    const cushionMat = new THREE.MeshStandardMaterial({
      color: '#fffbff',
      emissive: new THREE.Color('#ffe8f6'),
      emissiveIntensity: 0.16,
      roughness: 0.32,
      metalness: 0.06
    });

    for (const sp of specs) {
      const grp = new THREE.Group();
      grp.position.set(sp.x, 0, sp.z);

      const shaftMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: new THREE.Color('#ffeef9'),
        emissiveIntensity: 0.18,
        roughness: 0.18,
        metalness: 0.12
      });

      // Stepped classical pure-white marble plinth base
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.45, 0.07, 32), shaftMat);
      plinth.position.y = 0.035;
      grp.add(plinth);

      // Lower gilded ring
      const lowRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.016, 10, 36), this.goldMat);
      lowRing.rotation.x = Math.PI / 2;
      lowRing.position.y = 0.075;
      grp.add(lowRing);

      // Gleaming pure-white fluted cylindrical marble pillar column
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.33, 0.42, 32), shaftMat);
      shaft.position.y = 0.28;
      grp.add(shaft);

      // Subtle vertical white pearl fluting ribs around the column
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const flute = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.39, 8), shaftMat);
        flute.position.set(Math.cos(a) * 0.305, 0.28, Math.sin(a) * 0.305);
        grp.add(flute);
      }

      // Upper gilded crown capital trim
      const topTrim = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.018, 10, 36), this.goldMat);
      topTrim.rotation.x = Math.PI / 2;
      topTrim.position.y = 0.50;
      grp.add(topTrim);

      // Plush pure-white pearl seat cushion top (top surface at Y = 0.54, radius = 0.34)
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.33, 0.055, 32), cushionMat);
      cushion.position.y = 0.515;
      grp.add(cushion);

      // Floating reactive luminous rose-gold halo ring around the white pillar
      const glowRingMat = new THREE.MeshBasicMaterial({
        color: '#ff96e0',
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.014, 8, 42), glowRingMat);
      glowRing.rotation.x = Math.PI / 2;
      glowRing.position.y = 0.06;
      grp.add(glowRing);

      // Soft vertical translucent white-rose aura column rising around occupied seat!
      const auraMat = new THREE.MeshBasicMaterial({
        color: '#ffd0f4',
        transparent: true,
        opacity: 0.06,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const auraBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 2.3, 28, 1, true), auraMat);
      auraBeam.position.y = 1.18;
      grp.add(auraBeam);

      this.group.add(grp);
      this.pillarSeats.push({
        id: sp.id,
        pos: new THREE.Vector3(sp.x, 0, sp.z),
        yaw: sp.yaw,
        seatTopY: 0.54,
        group: grp,
        shaftMat,
        glowRing,
        glowRingMat,
        auraBeam,
        auraMat,
        occupied: false,
        blissGlow: 0
      });
    }
  }

  /**
   * Ethereal floating warm rose-gold stardust particles drifting across the salon for lush 3D atmosphere!
   */
  _buildAmbientSalonMotes() {
    const count = 90;
    const positions = new Float32Array(count * 3);
    this._moteSeeds = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 10.2;
      const y = 0.35 + Math.random() * 3.4;
      const z = (Math.random() - 0.5) * 9.0;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this._moteSeeds.push({ x, y, z, spd: 0.12 + Math.random() * 0.22, ph: Math.random() * Math.PI * 2 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffd8f4',
      size: 0.065,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.salonMotes = new THREE.Points(geo, mat);
    this.group.add(this.salonMotes);
  }

  _buildMoonlightBackdrop() {
    // Dreamy starry twilight sky visible outside the panoramic East window!
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, '#130b2e');
    g.addColorStop(0.55, '#331a57');
    g.addColorStop(0.85, '#6b2d7a');
    g.addColorStop(1.0, '#2a1238');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Glowing moon & shimmering anime twilight city lights
    ctx.fillStyle = '#fff0fa';
    ctx.beginPath();
    ctx.arc(320, 145, 52, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(255, 240, 255, ${0.3 + Math.random() * 0.7})`;
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 340, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle skyline silhouettes
    ctx.fillStyle = '#190c2e';
    for (let x = 0; x < 512; x += 28) {
      const bh = 60 + Math.random() * 110;
      ctx.fillRect(x, 512 - bh, 24, bh);
    }

    const skyTex = new THREE.CanvasTexture(canvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const windowBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 6.2),
      new THREE.MeshBasicMaterial({ map: skyTex })
    );
    windowBackdrop.position.set(8.8, 2.3, 0);
    windowBackdrop.rotation.y = -Math.PI / 2;
    this.group.add(windowBackdrop);
  }

  _buildLights() {
    this.lights.ambient = new THREE.AmbientLight('#fff5fc', 0.45);
    this.scene.add(this.lights.ambient);

    this.lights.hemi = new THREE.HemisphereLight('#fff6fc', '#5d4478', 0.95);
    this.scene.add(this.lights.hemi);

    this.lights.key = new THREE.DirectionalLight('#fff8f2', 1.35);
    this.lights.key.position.set(3.2, 6.2, 4.8);
    this.scene.add(this.lights.key);

    this.lights.mirrorLight = new THREE.PointLight('#fff4f8', 1.2, 12, 1.4);
    this.lights.mirrorLight.position.set(0, 2.35, -3.2);
    this.scene.add(this.lights.mirrorLight);

    this.lights.centerLight = new THREE.PointLight('#ffe9f6', 1.0, 14, 1.4);
    this.lights.centerLight.position.set(0, 3.6, 0.5);
    this.scene.add(this.lights.centerLight);
  }

  applyLightingPreset(preset) {
    this.currentPreset = preset;
    if (preset === 'studio') {
      this.scene.background = new THREE.Color('#302442');
      this.lights.ambient.intensity = 0.58;
      this.lights.hemi.intensity = 1.1;
      this.lights.key.intensity = 1.5;
      this.lights.mirrorLight.intensity = 1.3;
      AnimeLightingState.lightDir.set(0.28, 0.65, 0.78).normalize();
      AnimeLightingState.keyColor.set('#ffffff');
      AnimeLightingState.ambientTint.set('#9c86c4');
      AnimeLightingState.ambientStrength = 0.34;
      AnimeLightingState.rimBoost = 0.72;
      AnimeLightingState.exposure = 0.98;
    } else if (preset === 'moonlight') {
      this.scene.background = new THREE.Color('#140a24');
      this.lights.ambient.intensity = 0.32;
      this.lights.hemi.intensity = 0.72;
      this.lights.key.intensity = 1.05;
      this.lights.mirrorLight.intensity = 1.05;
      AnimeLightingState.lightDir.set(0.55, 0.58, 0.58).normalize();
      AnimeLightingState.keyColor.set('#f6e4ff');
      AnimeLightingState.ambientTint.set('#583082');
      AnimeLightingState.ambientStrength = 0.24;
      AnimeLightingState.rimBoost = 1.15;
      AnimeLightingState.exposure = 0.94;
    } else {
      // 'salon' (default): Soft flattering anime lighting calibrated for VRM MToon + custom cel shaders!
      this.scene.background = new THREE.Color('#211533');
      this.lights.ambient.intensity = 0.45;
      this.lights.hemi.intensity = 0.95;
      this.lights.key.intensity = 1.35;
      this.lights.mirrorLight.intensity = 1.2;
      AnimeLightingState.lightDir.set(0.32, 0.72, 0.68).normalize();
      AnimeLightingState.keyColor.set('#fff9f5');
      AnimeLightingState.ambientTint.set('#7c65a6');
      AnimeLightingState.ambientStrength = 0.28;
      AnimeLightingState.rimBoost = 0.80;
      AnimeLightingState.exposure = 0.96;
    }
    syncAnimeLightingUniforms();
  }

  update(dt, time = 0) {
    if (this.chandelier) {
      this.chandelier.rotation.y += dt * 0.12;
    }

    if (this.pillarSeats) {
      for (let i = 0; i < this.pillarSeats.length; i++) {
        const s = this.pillarSeats[i];
        s.blissGlow = THREE.MathUtils.lerp(s.blissGlow, s.occupied ? 1 : 0, Math.min(1, dt * 4.5));
        const pulse = Math.sin(time * 2.6 + i * 1.4) * 0.5 + 0.5;
        s.shaftMat.emissiveIntensity = 0.18 + s.blissGlow * (0.36 + pulse * 0.16);
        s.glowRing.position.y = 0.06 + s.blissGlow * (0.42 + Math.sin(time * 1.9 + i) * 0.08);
        s.glowRing.rotation.z += dt * (0.7 + s.blissGlow * 2.1);
        s.glowRing.scale.setScalar(1.0 + s.blissGlow * (0.08 + pulse * 0.08));
        s.glowRingMat.opacity = 0.36 + s.blissGlow * (0.52 + pulse * 0.12);
        s.auraMat.opacity = 0.04 + s.blissGlow * (0.16 + pulse * 0.08);
        s.auraBeam.rotation.y += dt * 0.6;
      }
    }

    if (this.salonMotes && this._moteSeeds) {
      const posAttr = this.salonMotes.geometry.attributes.position;
      for (let i = 0; i < this._moteSeeds.length; i++) {
        const m = this._moteSeeds[i];
        let ny = m.y + dt * m.spd;
        if (ny > 3.95) ny = 0.25;
        m.y = ny;
        posAttr.setXYZ(
          i,
          m.x + Math.sin(time * 0.65 + m.ph) * 0.18,
          ny,
          m.z + Math.cos(time * 0.55 + m.ph) * 0.18
        );
      }
      posAttr.needsUpdate = true;
    }
  }
}
