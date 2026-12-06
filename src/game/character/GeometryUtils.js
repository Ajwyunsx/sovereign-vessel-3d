import * as THREE from 'three';

/**
 * Builds an organically sculpted lofted 3D mesh from horizontal anatomical slices.
 * Sweeps theta in [-PI, +PI] so theta=0 (u=0.5) faces dead-center +Z (front)
 * and the UV seam is cleanly hidden at -Z (back).
 *
 * Each slice: { y, rx, rz, xOff?, zOff?, frontBulge?, backBulge?, pinchX?, flatBack?, v? }
 */
export function buildLoftedGeometry(slices, radialSegments = 36, options = {}) {
  const { closeBottom = false, closeTop = false, uvScaleV = 1.0 } = options;
  const ringCount = slices.length;
  const cols = radialSegments + 1;

  const yMin = slices[0].y;
  const yMax = slices[ringCount - 1].y;
  const ySpan = Math.max(0.0001, yMax - yMin);

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i < ringCount; i++) {
    const s = slices[i];
    const xOff = s.xOff || 0;
    const zOff = s.zOff || 0;
    const frontBulge = s.frontBulge || 0;
    const backBulge = s.backBulge || 0;
    const pinchX = s.pinchX || 0;
    const v = s.v !== undefined ? s.v : ((s.y - yMin) / ySpan) * uvScaleV;

    for (let j = 0; j < cols; j++) {
      const t = j / radialSegments;
      const theta = (t - 0.5) * Math.PI * 2; // -PI -> 0 (+Z) -> +PI
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Gentle anatomical front/back contour modulation
      const frontMask = Math.max(0, cosT);
      const backMask = Math.max(0, -cosT);
      let extraZ = frontBulge * Math.pow(frontMask, 1.5) - backBulge * Math.pow(backMask, 1.5);
      if (s.bustSplit) {
        const twin = Math.pow(Math.max(0, cosT), 1.6) * (0.55 + 0.45 * Math.sin(Math.min(1, Math.abs(sinT) * 1.9) * Math.PI));
        extraZ += s.bustSplit * twin;
      }
      // Ultra-delicate 3D anime nose contour strictly along front center (theta ≈ 0)
      if (s.noseBump) {
        const noseGaussian = Math.exp(-Math.pow(theta / 0.14, 2.0));
        extraZ += s.noseBump * noseGaussian;
      }

      const rxMod = s.rx * (1.0 - pinchX * Math.pow(Math.abs(cosT), 2.0));
      const x = xOff + sinT * rxMod;
      const z = zOff + cosT * s.rz + extraZ;

      positions.push(x, s.y, z);
      uvs.push(t, v);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * cols + j;
      const b = i * cols + (j + 1);
      const c = (i + 1) * cols + j;
      const d = (i + 1) * cols + (j + 1);
      // Outward CCW winding
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  // Optional bottom/top center caps
  if (closeBottom) {
    const first = slices[0];
    const centerIdx = positions.length / 3;
    positions.push(first.xOff || 0, first.y, first.zOff || 0);
    uvs.push(0.5, 0);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(centerIdx, j + 1, j);
    }
  }
  if (closeTop) {
    const last = slices[ringCount - 1];
    const centerIdx = positions.length / 3;
    const baseRing = (ringCount - 1) * cols;
    positions.push(last.xOff || 0, last.y, last.zOff || 0);
    uvs.push(0.5, uvScaleV);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(centerIdx, baseRing + j, baseRing + j + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Stitch seam normals at j=0 and j=radialSegments for silky smooth lighting around back
  const norm = geo.attributes.normal;
  for (let i = 0; i < ringCount; i++) {
    const i0 = i * cols;
    const i1 = i * cols + radialSegments;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;

  return geo;
}

/**
 * Builds an authentic 3D-pleated anime skirt (JK pleated skirt / flared Maid skirt / Nurse skirt).
 * Origin y=0 is waist top, extending downward to y=-height.
 */
export function buildPleatedSkirtGeometry(options = {}) {
  const {
    topRx = 0.112,
    topRz = 0.088,
    bottomRx = 0.255,
    bottomRz = 0.235,
    height = 0.34,
    pleats = 24,
    pleatDepth = 0.017,
    sharpKnife = false,
    hemWave = 0.0,
    radialSegments = 144,
    heightSegments = 10,
    arcStart = -Math.PI,
    arcEnd = Math.PI
  } = options;

  const cols = radialSegments + 1;
  const rows = heightSegments + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let r = 0; r < rows; r++) {
    const vFrac = r / heightSegments; // 0 = waist top, 1 = bottom hem
    const flare = Math.pow(vFrac, 1.08);
    const rx = THREE.MathUtils.lerp(topRx, bottomRx, flare);
    const rz = THREE.MathUtils.lerp(topRz, bottomRz, flare);
    const baseY = -vFrac * height;
    const depth = pleatDepth * (0.18 + 0.82 * Math.pow(vFrac, 0.85));

    for (let c = 0; c < cols; c++) {
      const uFrac = c / radialSegments;
      const theta = THREE.MathUtils.lerp(arcStart, arcEnd, uFrac);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Knife-pleat sawtooth-blended wave or soft Victorian ruffle wave
      const phase = theta * pleats;
      let pleatWave;
      if (sharpKnife) {
        // Crisp folded JK knife pleats
        const saw = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
        pleatWave = (saw < 0.72 ? (saw / 0.72) : (1.0 - (saw - 0.72) / 0.28)) * 2.0 - 1.0;
      } else {
        pleatWave = Math.sin(phase);
      }

      const radOffset = pleatWave * depth;
      const x = sinT * (rx + radOffset);
      const z = cosT * (rz + radOffset) - 0.006 * vFrac; // subtle feminine hip drape
      const y = baseY + Math.sin(phase) * hemWave * vFrac;

      positions.push(x, y, z);
      uvs.push(uFrac, 1.0 - vFrac);
    }
  }

  for (let r = 0; r < heightSegments; r++) {
    for (let c = 0; c < radialSegments; c++) {
      const a = r * cols + c;
      const b = r * cols + (c + 1);
      const d = (r + 1) * cols + (c + 1);
      const e = (r + 1) * cols + c;
      // Since r increases downward (-Y), swap winding so outer face normal points outward
      indices.push(a, d, b);
      indices.push(a, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sculpted 3D anime hair lock (diamond/curved cross-section ribbon) along a CatmullRomCurve3.
 * Produces crisp anime silhouettes and clean shading for bangs, side locks, and flowing back hair.
 */
export function buildHairStrandGeometry(points, options = {}) {
  const {
    width = 0.036,
    thickness = 0.015,
    segments = 16,
    taperStart = 0.55,
    taperEnd = 0.04,
    roll = 0.0
  } = options;

  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))));
  const frames = curve.computeFrenetFrames(segments, false);

  // Smooth 8-sided curved crescent-almond cross-section (silky VRoid/Genshin hair smoothness!)
  const profile = [
    [-1.0, -0.18],
    [-0.72, 0.52],
    [-0.30, 0.92],
    [0.0, 1.0],
    [0.30, 0.92],
    [0.72, 0.52],
    [1.0, -0.18],
    [0.0, -0.58]
  ];
  const pCount = profile.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  const upHint = new THREE.Vector3(0, 1, 0);
  const centerDir = new THREE.Vector3();
  const sideAxis = new THREE.Vector3();
  const outAxis = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const pt = curve.getPoint(t);
    const tangent = frames.tangents[i];

    // Orient ribbon flat face radially outward from head center (0, 0.02, 0)
    centerDir.set(pt.x, 0, pt.z);
    if (centerDir.lengthSq() < 0.0001) {
      centerDir.set(0, 0, 1);
    } else {
      centerDir.normalize();
    }

    sideAxis.crossVectors(tangent, centerDir);
    if (sideAxis.lengthSq() < 0.0001) {
      sideAxis.crossVectors(tangent, upHint);
    }
    sideAxis.normalize();
    outAxis.crossVectors(sideAxis, tangent).normalize();

    if (roll !== 0) {
      sideAxis.applyAxisAngle(tangent, roll);
      outAxis.applyAxisAngle(tangent, roll);
    }

    // Smooth anime hair width profile (full mid-body, graceful pointed tip)
    let wScale;
    if (t < 0.25) {
      wScale = THREE.MathUtils.lerp(taperStart, 1.0, t / 0.25);
    } else {
      const k = (t - 0.25) / 0.75;
      wScale = THREE.MathUtils.lerp(1.0, taperEnd, Math.pow(k, 1.35));
    }
    const curW = width * wScale;
    const curT = thickness * (0.25 + 0.75 * wScale);

    for (let k = 0; k < pCount; k++) {
      const px = profile[k][0] * curW;
      const pz = profile[k][1] * curT;
      const vx = pt.x + sideAxis.x * px + outAxis.x * pz;
      const vy = pt.y + sideAxis.y * px + outAxis.y * pz;
      const vz = pt.z + sideAxis.z * px + outAxis.z * pz;
      positions.push(vx, vy, vz);
      uvs.push(k / pCount, 1.0 - t);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let k = 0; k < pCount; k++) {
      const kn = (k + 1) % pCount;
      const a = i * pCount + k;
      const b = i * pCount + kn;
      const c = (i + 1) * pCount + k;
      const d = (i + 1) * pCount + kn;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a sleek, crisp folded anime silk ribbon bow (tailored loops + neat square knot + clean tails).
 */
export function buildRibbonBowMesh(material, scale = 1.0, tailLength = 0.14) {
  const group = new THREE.Group();

  // Neat sculpted center ribbon knot
  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.026 * scale, 0.022 * scale, 0.016 * scale), material);
  group.add(knot);

  // Sleek folded anime ribbon wings (clean triangular-rounded cloth loops, never pretzel-like!)
  for (const side of [-1, 1]) {
    const wingShape = new THREE.Shape();
    const w = 0.068 * scale;
    const h = 0.036 * scale;
    wingShape.moveTo(0, 0.008 * scale);
    wingShape.quadraticCurveTo(side * w * 0.55, h * 1.05, side * w, h * 0.62);
    wingShape.quadraticCurveTo(side * w * 1.06, 0, side * w, -h * 0.62);
    wingShape.quadraticCurveTo(side * w * 0.55, -h * 1.05, 0, -0.008 * scale);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.008 * scale,
      bevelEnabled: true,
      bevelThickness: 0.003 * scale,
      bevelSize: 0.002 * scale,
      bevelSegments: 2
    });
    wingGeo.translate(0, 0, -0.004 * scale);
    const wing = new THREE.Mesh(wingGeo, material);
    wing.rotation.y = -side * 0.24;
    wing.position.z = 0.004 * scale;
    group.add(wing);

    if (tailLength > 0.01) {
      const tailShape = new THREE.Shape();
      const tw = 0.020 * scale;
      const tl = tailLength * scale;
      tailShape.moveTo(-tw * 0.42, 0);
      tailShape.lineTo(tw * 0.42, 0);
      tailShape.lineTo(tw * 0.78, -tl);
      tailShape.lineTo(0, -tl * 0.84);
      tailShape.lineTo(-tw * 0.78, -tl);
      tailShape.closePath();

      const tailGeo = new THREE.ExtrudeGeometry(tailShape, { depth: 0.004 * scale, bevelEnabled: false });
      const tail = new THREE.Mesh(tailGeo, material);
      tail.position.set(side * 0.012 * scale, -0.008 * scale, 0.002 * scale);
      tail.rotation.z = side * 0.26;
      tail.rotation.x = 0.08;
      group.add(tail);
    }
  }

  return group;
}

/**
 * Builds a delicate sculpted anime hand with palm, slender thumb, and graceful tapered fingers.
 */
export function buildSculptedHandMesh(skinMat, side = 1) {
  const hand = new THREE.Group();

  // Slender palm
  const palmGeo = new THREE.SphereGeometry(0.020, 12, 10);
  palmGeo.scale(0.95, 1.25, 0.56);
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(0, -0.018, 0);
  hand.add(palm);

  // Delicate thumb
  const thumbGeo = new THREE.CapsuleGeometry(0.0055, 0.018, 5, 8);
  const thumb = new THREE.Mesh(thumbGeo, skinMat);
  thumb.position.set(-side * 0.018, -0.024, 0.008);
  thumb.rotation.set(0.18, 0, side * 0.52);
  hand.add(thumb);

  // 4 dainty gently curved fingers
  const fingerOffsets = [-0.011, -0.0038, 0.0038, 0.011];
  const fingerLens = [0.022, 0.026, 0.024, 0.019];
  for (let i = 0; i < 4; i++) {
    const fGeo = new THREE.CapsuleGeometry(0.0044, fingerLens[i], 5, 8);
    const finger = new THREE.Mesh(fGeo, skinMat);
    finger.position.set(fingerOffsets[i] * side, -0.044 - (fingerLens[i] - 0.022) * 0.5, 0.003);
    finger.rotation.x = 0.16;
    hand.add(finger);
  }

  return hand;
}

/**
 * Builds an organic tapered 3D curved shadow tendril along a CatmullRomCurve3.
 */
export function buildTaperedTendrilGeometry(points, radiusBase = 0.032, radiusTip = 0.004, tubularSegs = 22, radialSegs = 8) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const p = curve.getPoint(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = THREE.MathUtils.lerp(radiusBase, radiusTip, Math.pow(t, 0.85));

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const vx = p.x + r * (cosA * N.x + sinA * B.x);
      const vy = p.y + r * (cosA * N.y + sinA * B.y);
      const vz = p.z + r * (cosA * N.z + sinA * B.z);
      positions.push(vx, vy, vz);
      uvs.push(j / radialSegs, t);
    }
  }

  const cols = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = (i + 1) * cols + j;
      const d = (i + 1) * cols + j + 1;
      indices.push(a, c, d);
      indices.push(a, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a delicate 3D ruffled lace shoulder-strap / ribbon curving smoothly along a 3D spline!
 */
export function buildRuffleRibbonGeometry(points, width = 0.036, ruffleAmp = 0.008, waves = 10, segs = 28) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))));
  const frames = curve.computeFrenetFrames(segs, false);
  const positions = [];
  const uvs = [];
  const indices = [];

  const sideVec = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = curve.getPoint(t);
    const tangent = frames.tangents[i];
    // Push ribbon normal outward from torso center (0, pt.y, 0)
    const out = new THREE.Vector3(pt.x, 0.15, pt.z).normalize();
    sideVec.crossVectors(tangent, out).normalize();

    const wave = Math.sin(t * Math.PI * 2 * waves) * ruffleAmp * Math.sin(t * Math.PI);
    const halfW = width * (0.35 + 0.65 * Math.sin(t * Math.PI));

    // Inner edge (cleanly hugging cloth) & outer ruffled lace edge
    positions.push(pt.x - sideVec.x * halfW * 0.4, pt.y - sideVec.y * halfW * 0.4, pt.z - sideVec.z * halfW * 0.4);
    uvs.push(t * 2, 1.0);

    positions.push(
      pt.x + sideVec.x * halfW + out.x * wave,
      pt.y + sideVec.y * halfW + out.y * wave,
      pt.z + sideVec.z * halfW + out.z * wave
    );
    uvs.push(t * 2, 0.0);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, b, d);
    indices.push(a, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
