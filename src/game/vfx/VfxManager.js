import * as THREE from 'three';

/**
 * Manages all juicy anime combat & domination VFX:
 * - Shimmering Sovereign Puppet Strings descending onto the heroines
 * - Glowing Sovereign Phantom Orb (Spirit Mode / Possession Soul Leap)
 * - Huge sweeping anime weapon slash crescents
 * - Possession lightning tether beams
 * - Dimension Iaido slashes, Nurse bio-plasma lances, Maid orbiting phantom daggers
 * - Shockwave rings & hit sparks
 */
export class VfxManager {
  constructor(scene) {
    this.scene = scene;
    this.effects = [];
    this.puppetLines = [];

    this._buildSovereignSpiritOrb();
    this._buildPuppetStringPool(28);
  }

  _buildSovereignSpiritOrb() {
    this.spiritOrb = new THREE.Group();
    this.spiritOrb.visible = false;

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ff42d8',
      transparent: true,
      opacity: 0.95
    });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 1), coreMat);
    this.spiritOrb.add(core);

    const eyeRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.025, 8, 32),
      new THREE.MeshBasicMaterial({
        color: '#ffd666',
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending
      })
    );
    this.spiritOrb.add(eyeRing);

    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.018, 8, 36),
      new THREE.MeshBasicMaterial({
        color: '#c940ff',
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending
      })
    );
    outerRing.rotation.x = Math.PI / 3;
    this.spiritOrb.add(outerRing);

    this.spiritCore = core;
    this.spiritRingA = eyeRing;
    this.spiritRingB = outerRing;
    this.scene.add(this.spiritOrb);
  }

  _buildPuppetStringPool(count) {
    for (let i = 0; i < count; i++) {
      const pts = new Array(16).fill(0).map(() => new THREE.Vector3());
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: '#f054ff',
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      this.scene.add(line);
      this.puppetLines.push({ line, geo, mat });
    }
  }

  /**
   * Updates shimmering Sovereign Puppet Strings arcing from the overhead Sovereign Node
   * (or Spirit Orb in Free Spirit Mode) down to each heroine's halo & wrists.
   */
  updatePuppetStrings(time, vessels, sourceWorldPos, isFreeSpirit, isThroneMode) {
    let idx = 0;
    for (const v of vessels) {
      const dom = v.rig.dominationLevel;
      const showStrings = dom > 0.15 && v.rig.root.visible;
      if (!showStrings) continue;

      const anchors = v.rig.getStringAnchorWorldPositions();
      const baseAlpha = isThroneMode ? dom * 0.65 : v.isPossessed ? 0.56 : dom * 0.38;

      for (let a = 0; a < anchors.length && idx < this.puppetLines.length; a++) {
        const entry = this.puppetLines[idx++];
        const target = anchors[a];
        const start = isFreeSpirit
          ? sourceWorldPos.clone()
          : new THREE.Vector3(
              target.x + Math.sin(time * 0.9 + a * 2.1) * 0.25,
              target.y + (isThroneMode ? 3.4 : 6.2),
              target.z + Math.cos(time * 0.8 + a * 1.7) * 0.25
            );

        const mid = start.clone().lerp(target, 0.5);
        mid.x += Math.sin(time * 2.6 + idx * 1.3) * 0.16;
        mid.z += Math.cos(time * 2.2 + idx * 0.9) * 0.16;

        const posAttr = entry.geo.attributes.position;
        const segs = posAttr.count - 1;
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const inv = 1 - t;
          const x = inv * inv * start.x + 2 * inv * t * mid.x + t * t * target.x;
          const y = inv * inv * start.y + 2 * inv * t * mid.y + t * t * target.y;
          const z = inv * inv * start.z + 2 * inv * t * mid.z + t * t * target.z;
          posAttr.setXYZ(s, x, y, z);
        }
        posAttr.needsUpdate = true;

        entry.mat.color.set(a === 2 ? '#ffd56b' : v.rig.config.dominationColor);
        entry.mat.opacity = baseAlpha * (0.78 + 0.22 * Math.sin(time * 5.0 + idx));
        entry.line.visible = true;
      }
    }

    for (let i = idx; i < this.puppetLines.length; i++) {
      this.puppetLines[i].line.visible = false;
    }
  }

  spawnSlashArc(origin, yaw, options = {}) {
    const {
      color = '#e056ff',
      radius = 2.4,
      thickness = 0.65,
      tiltZ = 0.28,
      duration = 0.24,
      sweepAngle = Math.PI * 1.15
    } = options;

    const geo = new THREE.RingGeometry(radius - thickness, radius, 28, 1, -sweepAngle * 0.5, sweepAngle);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.position.y += 1.05;
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw - Math.PI * 0.5;
    mesh.rotation.x = Math.PI * 0.5;
    mesh.rotation.z = tiltZ;

    this.scene.add(mesh);
    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        mesh.rotation.z += dt * 4.5;
        mesh.scale.setScalar(0.85 + p * 0.42);
        mat.opacity = (1 - p) * (1 - p) * 0.95;
      }
    });
  }

  spawnPossessionBeam(fromPos, toPos, color = '#ff38e4', duration = 0.45) {
    const segs = 18;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(fromPos, toPos, t);
      const jitter = Math.sin(t * Math.PI) * 0.48;
      p.x += (Math.random() - 0.5) * jitter;
      p.y += Math.sin(t * Math.PI) * 0.9 + (Math.random() - 0.5) * jitter * 0.6;
      p.z += (Math.random() - 0.5) * jitter;
      pts.push(p);
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.085, 6, false);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(tubeGeo, mat);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        mat.opacity = (1 - p) * 0.95;
        mesh.scale.set(1, 1 + p * 0.2, 1);
      }
    });
  }

  spawnShockwave(pos, color = '#e040fb', maxRadius = 6.0, duration = 0.42) {
    const geo = new THREE.RingGeometry(0.65, 1.0, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.08, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        const ease = 1 - Math.pow(1 - p, 3);
        mesh.scale.setScalar(0.35 + ease * maxRadius);
        mat.opacity = (1 - p) * 0.9;
      }
    });
  }

  spawnPiercingBeam(startPos, endPos, color = '#ff5ca8', radius = 0.14, duration = 0.32) {
    const dir = new THREE.Vector3().subVectors(endPos, startPos);
    const len = Math.max(0.1, dir.length());
    const geo = new THREE.CylinderGeometry(radius, radius * 0.5, len, 10);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(startPos).addScaledVector(dir, 0.5);
    mesh.lookAt(endPos);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        const shrink = 1 - p * 0.85;
        mesh.scale.set(shrink, shrink, 1);
        mat.opacity = (1 - p) * 0.95;
      }
    });
  }

  spawnDimensionCut(centerPos, color = '#ff2457', length = 7.5, duration = 0.48) {
    const geo = new THREE.PlaneGeometry(length, 0.09);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(centerPos);
    mesh.position.y += 0.6 + Math.random() * 1.4;
    mesh.rotation.set((Math.random() - 0.5) * 1.4, Math.random() * Math.PI, (Math.random() - 0.5) * 1.4);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        const stretch = p < 0.25 ? p / 0.25 : 1.0;
        const thin = p > 0.4 ? 1 - (p - 0.4) / 0.6 : 1.0;
        mesh.scale.set(0.3 + stretch * 1.25, Math.max(0.02, thin * 2.2), 1);
        mat.opacity = 1 - p;
      }
    });
  }

  spawnHitSparks(pos, color = '#ff85e4', count = 12) {
    const group = new THREE.Group();
    group.position.copy(pos);
    const velocities = [];
    const geo = new THREE.OctahedronGeometry(0.075, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      group.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.8 + Math.random() * 6.5;
      velocities.push(new THREE.Vector3(Math.cos(ang) * spd, 1.5 + Math.random() * 4.5, Math.sin(ang) * spd));
    }
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      age: 0,
      duration: 0.36,
      sharedGeo: geo,
      sharedMat: mat,
      update: (dt, p) => {
        for (let i = 0; i < group.children.length; i++) {
          const child = group.children[i];
          const v = velocities[i];
          child.position.addScaledVector(v, dt);
          v.y -= 9.5 * dt;
          child.scale.setScalar(Math.max(0.01, 1 - p));
          child.rotation.x += dt * 10;
        }
        mat.opacity = 1 - p;
      }
    });
  }

  spawnSovereignPillar(pos, color = '#e040fb', radius = 1.6, duration = 0.65) {
    const geo = new THREE.CylinderGeometry(radius * 0.6, radius, 15, 24, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 7.5, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        mesh.rotation.y += dt * 3.0;
        const s = 1.0 + p * 0.7;
        mesh.scale.set(s, 1, s);
        mat.opacity = (1 - p) * 0.65;
      }
    });
  }

  /**
   * Spawns a traveling glowing concentric Hypnosis Ring gliding from Controller -> Girl's eyes!
   */
  spawnHypnoWave(fromPos, toPos, color = '#ff66e0', duration = 0.55) {
    const geo = new THREE.RingGeometry(0.14, 0.21, 36);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(fromPos);
    mesh.lookAt(toPos);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        mesh.position.lerpVectors(fromPos, toPos, p);
        mesh.rotation.z += dt * 6.5;
        mesh.scale.setScalar(0.55 + Math.sin(p * Math.PI) * 1.15);
        mat.opacity = (1 - p) * 0.9;
      }
    });
  }

  /**
   * Spawns a floating Daughter Parasite / Bio-Spore darting toward a target girl!
   */
  spawnParasiteDart(fromPos, toPos, onArrive = null, duration = 0.55) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 1),
      new THREE.MeshBasicMaterial({ color: '#22eeff', transparent: true, opacity: 0.95 })
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.015, 6, 20),
      new THREE.MeshBasicMaterial({ color: '#ff3ce0', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    group.add(core);
    group.add(halo);
    group.position.copy(fromPos);
    this.scene.add(group);

    let arrived = false;
    this.effects.push({
      mesh: group,
      age: 0,
      duration,
      update: (dt, p) => {
        const mid = fromPos.clone().lerp(toPos, 0.5);
        mid.y += 0.55;
        const inv = 1 - p;
        group.position.set(
          inv * inv * fromPos.x + 2 * inv * p * mid.x + p * p * toPos.x,
          inv * inv * fromPos.y + 2 * inv * p * mid.y + p * p * toPos.y,
          inv * inv * fromPos.z + 2 * inv * p * mid.z + p * p * toPos.z
        );
        core.rotation.y += dt * 10;
        halo.rotation.x += dt * 8;
        if (p >= 0.98 && !arrived) {
          arrived = true;
          if (onArrive) onArrive();
        }
      }
    });
  }

  /**
   * Luminous ascending or descending transformation aura ring gliding smoothly along a heroine's silhouette!
   */
  spawnAscendAuraRing(pos, color = '#ff58e6', duration = 0.85, startY = 0.12, endY = 1.58, radius = 0.56) {
    const geo = new THREE.TorusGeometry(radius, 0.022, 10, 42);
    geo.rotateX(Math.PI * 0.5);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, startY, pos.z);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        const ease = 1 - Math.pow(1 - p, 2);
        mesh.position.set(pos.x, THREE.MathUtils.lerp(startY, endY, ease), pos.z);
        mesh.rotation.y += dt * 4.8;
        const pulse = 1.0 - Math.sin(p * Math.PI) * 0.22 + p * 0.14;
        mesh.scale.set(pulse, 1, pulse);
        mat.opacity = Math.sin(p * Math.PI) * 0.95;
      }
    });
  }

  /**
   * Curving luminous 3D shadow-tendril whip shooting from Controller -> Target waist/ribs and coiling tight!
   */
  spawnTendrilLash(fromPos, toPos, color = '#a83dff', duration = 0.95) {
    const segs = 20;
    const pts = [];
    const arcX = (Math.random() - 0.5) * 1.1;
    const arcY = (Math.random() - 0.35) * 0.65;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(fromPos, toPos, t);
      const wave = Math.sin(t * Math.PI);
      const spiral = Math.sin(t * Math.PI * 3.0) * 0.14 * wave;
      p.x += arcX * wave + spiral;
      p.y += arcY * wave + Math.cos(t * Math.PI * 3.0) * 0.10 * wave;
      p.z += spiral * 0.5;
      pts.push(p);
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 26, 0.036, 8, false);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    this.scene.add(mesh);

    this.effects.push({
      mesh,
      age: 0,
      duration,
      update: (dt, p) => {
        const tighten = p < 0.25 ? p / 0.25 : 1.0;
        const fade = p > 0.65 ? 1 - (p - 0.65) / 0.35 : 1.0;
        mesh.scale.set(1, 0.75 + tighten * 0.35, 1);
        mat.opacity = fade * (0.78 + Math.sin(p * Math.PI * 6) * 0.20);
      }
    });
  }

  /**
   * Concentric hypnotic spiral rings blooming outward around a heroine's gaze during Hypnosis Capture!
   */
  spawnSpiralRingBurst(centerPos, color = '#ff66e0', count = 3) {
    const group = new THREE.Group();
    group.position.copy(centerPos);
    const geo = new THREE.RingGeometry(0.18, 0.23, 40);
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const rings = [];
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.set((i - 1) * 0.35, i * 0.9, i * 0.7);
      group.add(m);
      rings.push(m);
    }
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      age: 0,
      duration: 0.88,
      sharedGeo: geo,
      sharedMat: mat,
      update: (dt, p) => {
        const ease = 1 - Math.pow(1 - p, 2);
        rings.forEach((r, idx) => {
          r.rotation.z += dt * (4.5 + idx * 1.8) * (idx % 2 === 0 ? 1 : -1);
          r.rotation.y += dt * 1.6;
          r.scale.setScalar(0.55 + ease * (1.8 + idx * 0.45));
        });
        mat.opacity = Math.sin(p * Math.PI) * 0.90;
      }
    });
  }

  /**
   * Radiant floating rose-pink & gold hearts bursting gently around a heroine at Control Completion (Pain -> Happy!)
   * or during high-desire glamour poses!
   */
  _getHeartTexture() {
    if (this._heartTex) return this._heartTex;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    const grad = ctx.createRadialGradient(32, 30, 4, 32, 34, 28);
    grad.addColorStop(0, '#fff2fb');
    grad.addColorStop(0.45, '#ff52b8');
    grad.addColorStop(1, 'rgba(255, 64, 175, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(32, 52);
    ctx.bezierCurveTo(6, 36, 6, 14, 20, 14);
    ctx.bezierCurveTo(27, 14, 32, 20, 32, 24);
    ctx.bezierCurveTo(32, 20, 37, 14, 44, 14);
    ctx.bezierCurveTo(58, 14, 58, 36, 32, 52);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    this._heartTex = tex;
    return tex;
  }

  spawnDesireHearts(pos, count = 12) {
    const tex = this._getHeartTexture();
    const group = new THREE.Group();
    group.position.set(pos.x, pos.y + 1.05, pos.z);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const meta = [];
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const rad = 0.24 + Math.random() * 0.42;
      const baseScale = 0.14 + Math.random() * 0.12;
      sp.position.set(Math.cos(ang) * rad, (Math.random() - 0.35) * 0.55, Math.sin(ang) * rad);
      sp.scale.setScalar(baseScale);
      group.add(sp);
      meta.push({
        sp,
        ang,
        rad,
        baseScale,
        vy: 0.55 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2
      });
    }
    this.scene.add(group);

    this.effects.push({
      mesh: group,
      age: 0,
      duration: 1.35,
      sharedMat: mat,
      update: (dt, p) => {
        for (const m of meta) {
          m.sp.position.y += m.vy * dt;
          m.sp.position.x = Math.cos(m.ang + p * 1.4) * (m.rad + p * 0.32) + Math.sin(p * 8 + m.phase) * 0.04;
          m.sp.position.z = Math.sin(m.ang + p * 1.4) * (m.rad + p * 0.32);
          const pop = p < 0.22 ? p / 0.22 : 1.0 - Math.max(0, (p - 0.55) / 0.45) * 0.45;
          m.sp.scale.setScalar(Math.max(0.01, m.baseScale * pop));
        }
        mat.opacity = Math.sin(p * Math.PI) * 0.95;
      }
    });
  }

  update(dt, time) {
    if (this.spiritOrb.visible) {
      this.spiritCore.rotation.y += dt * 3.2;
      this.spiritRingA.rotation.z -= dt * 2.8;
      this.spiritRingA.rotation.x = Math.sin(time * 2.2) * 0.45;
      this.spiritRingB.rotation.y += dt * 2.1;
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.duration);
      fx.update(dt, p);

      if (fx.age >= fx.duration) {
        this.scene.remove(fx.mesh);
        if (fx.sharedGeo) fx.sharedGeo.dispose();
        if (fx.sharedMat) fx.sharedMat.dispose();
        if (fx.mesh.geometry) fx.mesh.geometry.dispose();
        if (fx.mesh.material) fx.mesh.material.dispose();
        this.effects.splice(i, 1);
      }
    }
  }
}
