import * as THREE from 'three';
import { createHypnoSpiralTexture } from '../character/FaceTextureFactory.js';
import { buildTaperedTendrilGeometry } from '../character/GeometryUtils.js';

/**
 * First-Person 3D Controller Viewmodels attached directly to the camera so the player
 * visually TRANSFORMS into each Controller Entity before controlling the girls:
 * - 'hypnotist': Glowing spinning Golden-Magenta Hypno Pendulum & Spiral Disc
 * - 'tendril':   4 Living 3D Writhing Shadow Tendrils framing the FPS viewport
 * - 'zombie':    Swirling Spectral Emerald-Violet Infection Miasma Orbs & Runes
 * - 'parasite':  Bioluminescent Crystal Symbiote Feelers & Pulsing Bio-Filaments
 * - 'soul':      Clean Sovereign Spirit mode (unobstructed)
 */
export class FirstPersonControllerRig {
  constructor(camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.camera.add(this.root);

    this.mode = 'soul';
    this.channeling = 0; // 0..1 when actively projecting control onto a girl
    this.lungeTimer = 0;
    this.processChannelTimer = 0;

    this.groups = {};
    this._buildHypnotistProp();
    this._buildTendrilViewmodel();
    this._buildZombieViewmodel();
    this._buildParasiteViewmodel();

    this.setMode('soul');
  }

  _buildHypnotistProp() {
    const g = new THREE.Group();
    const spiralTex = createHypnoSpiralTexture();

    // Ornate swinging golden-magenta hypno pendulum disc!
    const pivot = new THREE.Group();
    pivot.position.set(0.24, -0.18, -0.58);
    g.add(pivot);

    const chain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.003, 0.003, 0.24, 6),
      new THREE.MeshBasicMaterial({ color: '#ffd978' })
    );
    chain.position.y = 0.12;
    pivot.add(chain);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.011, 10, 32),
      new THREE.MeshBasicMaterial({ color: '#ffd978' })
    );
    pivot.add(rim);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.105, 32),
      new THREE.MeshBasicMaterial({
        map: spiralTex,
        transparent: true,
        opacity: 0.94,
        side: THREE.DoubleSide
      })
    );
    pivot.add(disc);

    // Outer arcane floating halo when channeling hypnosis
    const outerSpiral = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.42),
      new THREE.MeshBasicMaterial({
        map: spiralTex,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    outerSpiral.position.z = -0.02;
    pivot.add(outerSpiral);

    this.hypnoPivot = pivot;
    this.hypnoDisc = disc;
    this.hypnoOuter = outerSpiral;
    this.groups.hypnotist = g;
    this.root.add(g);
  }

  _buildTendrilViewmodel() {
    const g = new THREE.Group();
    const tendrilMat = new THREE.MeshStandardMaterial({
      color: '#1b0d2c',
      emissive: new THREE.Color('#8e1ee8'),
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.65
    });
    const veinMat = new THREE.MeshBasicMaterial({
      color: '#ff42e2',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending
    });

    this.fpTendrils = [];
    const specs = [
      { side: -1, yOff: -0.26, xOff: -0.36, scale: 1.0, phase: 0.0 },
      { side: 1, yOff: -0.26, xOff: 0.36, scale: 1.0, phase: 1.7 },
      { side: -1, yOff: -0.10, xOff: -0.44, scale: 0.78, phase: 3.1 },
      { side: 1, yOff: -0.10, xOff: 0.44, scale: 0.78, phase: 4.5 }
    ];

    for (const s of specs) {
      const holder = new THREE.Group();
      holder.position.set(s.xOff, s.yOff, -0.32);

      const pts = [
        new THREE.Vector3(0, -0.12, 0.15),
        new THREE.Vector3(-s.side * 0.06, 0.02, -0.12),
        new THREE.Vector3(-s.side * 0.14, 0.10, -0.34),
        new THREE.Vector3(-s.side * 0.18, 0.06, -0.56)
      ];
      const geo = buildTaperedTendrilGeometry(pts, 0.042 * s.scale, 0.008 * s.scale, 20, 8);
      const mesh = new THREE.Mesh(geo, tendrilMat);
      holder.add(mesh);

      // Luminous violet-magenta pulsing rings along tendril
      for (const k of [0.35, 0.68]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.032 * s.scale * (1 - k * 0.45), 0.005, 6, 16), veinMat);
        ring.position.set(-s.side * 0.14 * k, 0.08 * k, -0.45 * k);
        holder.add(ring);
      }

      g.add(holder);
      this.fpTendrils.push({ holder, spec: s });
    }

    this.groups.tendril = g;
    this.root.add(g);
  }

  _buildZombieViewmodel() {
    const g = new THREE.Group();
    const orbMat = new THREE.MeshBasicMaterial({
      color: '#34f5b8',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.zombieOrbs = [];
    for (const side of [-1, 1]) {
      const holder = new THREE.Group();
      holder.position.set(side * 0.34, -0.22, -0.56);

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 1), orbMat);
      holder.add(core);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.007, 8, 24), ringMat);
      holder.add(halo);

      // Floating mini talisman seal strip
      const seal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.045, 0.11),
        new THREE.MeshBasicMaterial({ color: '#c4ff9e', transparent: true, opacity: 0.65, side: THREE.DoubleSide })
      );
      seal.position.set(-side * 0.06, 0.04, 0.02);
      holder.add(seal);

      g.add(holder);
      this.zombieOrbs.push({ holder, halo, core, side });
    }

    this.groups.zombie = g;
    this.root.add(g);
  }

  _buildParasiteViewmodel() {
    const g = new THREE.Group();
    const bioMat = new THREE.MeshStandardMaterial({
      color: '#17e8ff',
      emissive: new THREE.Color('#ff2fd8'),
      emissiveIntensity: 0.62,
      roughness: 0.16,
      metalness: 0.4
    });
    const crystalMat = new THREE.MeshBasicMaterial({
      color: '#7ef9ff',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending
    });

    this.parasiteFeelers = [];
    for (const side of [-1, 1]) {
      for (const tier of [0, 1]) {
        const holder = new THREE.Group();
        holder.position.set(side * (0.30 + tier * 0.08), -0.24 + tier * 0.14, -0.40);

        const pts = [
          new THREE.Vector3(0, 0, 0.10),
          new THREE.Vector3(-side * 0.08, 0.04, -0.10),
          new THREE.Vector3(-side * 0.16, 0.02 - tier * 0.04, -0.28),
          new THREE.Vector3(-side * 0.11, -0.02, -0.44)
        ];
        const geo = buildTaperedTendrilGeometry(pts, 0.018, 0.003, 16, 6);
        const mesh = new THREE.Mesh(geo, bioMat);
        holder.add(mesh);

        // Glowing bio-sensor crystal node at tip
        const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.014, 0), crystalMat);
        node.position.copy(pts[pts.length - 1]);
        holder.add(node);

        g.add(holder);
        this.parasiteFeelers.push({ holder, side, tier });
      }
    }

    this.groups.parasite = g;
    this.root.add(g);
  }

  setMode(mode, showViewmodel = true) {
    this.mode = mode;
    for (const [k, grp] of Object.entries(this.groups)) {
      grp.visible = showViewmodel && k === mode;
    }
  }

  triggerLunge() {
    this.lungeTimer = 0.42;
  }

  triggerProcessChannel(duration = 1.65) {
    this.processChannelTimer = Math.max(this.processChannelTimer, duration);
  }

  update(dt, time, isChanneling = false, showViewmodel = true) {
    if (this.processChannelTimer > 0) this.processChannelTimer = Math.max(0, this.processChannelTimer - dt);
    const activeChannel = isChanneling || this.processChannelTimer > 0;
    this.channeling = THREE.MathUtils.lerp(this.channeling, activeChannel ? 1 : 0, Math.min(1, dt * 8));
    if (this.lungeTimer > 0) this.lungeTimer = Math.max(0, this.lungeTimer - dt);
    const lunge = this.lungeTimer > 0 ? Math.sin((this.lungeTimer / 0.42) * Math.PI) : 0;

    for (const [k, grp] of Object.entries(this.groups)) {
      grp.visible = showViewmodel && k === this.mode;
    }
    if (!showViewmodel) return;

    // Gentle living breathing rhythm on all First-Person controller props
    const breathY = Math.sin(time * 2.2) * 0.010;

    if (this.mode === 'hypnotist') {
      const targetX = THREE.MathUtils.lerp(0.24, 0.0, this.channeling);
      const targetY = THREE.MathUtils.lerp(-0.18, -0.04, this.channeling) + breathY;
      const targetZ = THREE.MathUtils.lerp(-0.58, -0.48, this.channeling);
      this.hypnoPivot.position.set(targetX + Math.sin(time * 2.6) * (0.04 * (1 - this.channeling * 0.6)), targetY, targetZ);
      this.hypnoPivot.rotation.z = Math.sin(time * 2.6) * 0.14 * (1 - this.channeling * 0.7);
      this.hypnoDisc.rotation.z -= dt * (2.8 + this.channeling * 8.5);
      this.hypnoOuter.rotation.z += dt * (4.2 + this.channeling * 6.5);
      this.hypnoOuter.material.opacity = this.channeling * 0.75;
      this.hypnoOuter.scale.setScalar(0.8 + this.channeling * 0.65);
    } else if (this.mode === 'tendril') {
      for (const item of this.fpTendrils) {
        const s = item.spec;
        const writhe = Math.sin(time * 3.4 + s.phase) * 0.08;
        const writheY = Math.cos(time * 2.8 + s.phase) * 0.06;
        item.holder.position.set(
          s.xOff * (1 - (lunge + this.channeling * 0.4) * 0.38),
          s.yOff + breathY + writheY * 0.3,
          -0.32 - (lunge * 0.28 + this.channeling * 0.16)
        );
        item.holder.rotation.set(writheY + lunge * 0.22, writhe - s.side * lunge * 0.25, writhe * 0.6);
      }
    } else if (this.mode === 'zombie') {
      for (const o of this.zombieOrbs) {
        o.holder.position.set(
          o.side * (0.34 - (lunge + this.channeling * 0.4) * 0.14),
          -0.22 + breathY + Math.sin(time * 2.5 + o.side) * 0.025,
          -0.56 - lunge * 0.24
        );
        o.halo.rotation.z += dt * (2.6 + this.channeling * 5.0);
        o.halo.rotation.x = Math.sin(time * 2.0) * 0.5;
        o.core.rotation.y += dt * 3.0;
      }
    } else if (this.mode === 'parasite') {
      for (const f of this.parasiteFeelers) {
        const pulse = Math.sin(time * 5.5 + f.tier * 1.4 + f.side) * 0.07;
        f.holder.position.set(
          f.side * (0.30 + f.tier * 0.08 - (lunge + this.channeling * 0.35) * 0.12),
          -0.24 + f.tier * 0.14 + breathY + pulse * 0.25,
          -0.40 - lunge * 0.25
        );
        f.holder.rotation.set(pulse * 0.8, f.side * (pulse - lunge * 0.35), pulse * 0.5);
      }
    }
  }
}
