import * as THREE from 'three';

/**
 * Metadata for all live-switchable costume styles.
 */
export const OUTFIT_META = {
  maid: {
    id: 'maid',
    label: '黑白女仆',
    shortLabel: '女仆',
    icon: '🎀',
    accent: '#ff70a8'
  },
  nurse: {
    id: 'nurse',
    label: '白丝护士',
    shortLabel: '护士',
    icon: '🩺',
    accent: '#ff608a'
  },
  jk_black: {
    id: 'jk_black',
    label: '黑色JK',
    shortLabel: '黑JK',
    icon: '🖤',
    accent: '#b078ff'
  },
  jk_white: {
    id: 'jk_white',
    label: '白丝JK',
    shortLabel: '白丝JK',
    icon: '🤍',
    accent: '#7cd8ff'
  },
  original: {
    id: 'original',
    label: '原版造型',
    shortLabel: '原版',
    icon: '✨',
    accent: '#ffd28c'
  }
};

/**
 * Per-Pixel Barycentric 3D-Coordinate-Guided VRoid VRM Outfit & Silk-Stocking Styler.
 *
 * Non-destructive & cached per VRM:
 * - First call snapshots each clothing/body material's original texture, color & alpha state
 *   onto `mat.userData.__origOutfitState` and caches mesh bounds on `vrm.userData.__outfitMeta`.
 * - Subsequent real-time costume switches always rasterize from the untouched original textures
 *   (or instantly swap from `vrm.userData.__outfitTexCache` in <1ms) — zero quality degradation!
 * - Supports 5 modes on any VRoid VRM (both split Tops+Bottoms and merged Onepiece/Tops meshes):
 *   1. 'maid'     — Jet-Black Victorian Maid Dress + Scalloped Snow-White Apron & Lace + Black Lace Stockings
 *   2. 'nurse'    — Crisp Snow-White Short-Sleeve Nurse Mini-Dress + Red Cross & Belt + Pearl-White Silk Stockings (绝美白丝)
 *   3. 'jk_black' — Obsidian-Black Sailor JK Uniform + Double White Stripes + Crimson Bow + Black Over-the-Knee Socks
 *   4. 'jk_white' — Pure White Summer Sailor Blouse + Midnight-Navy Collar & Pleated Mini-Skirt + Pearl-White Silk Stockings (白丝JK)
 *   5. 'original' — Instant lossless restore of the model's native VRoid outfit & textures
 */
export function applyVrmOutfitStyle(vrm, styleId, isVrm0 = true) {
  if (!vrm || !vrm.scene) return;

  const style = styleId === 'jk' ? 'jk_black' : styleId || 'original';
  const fz = isVrm0 ? -1 : 1; // Bind-pose front Z direction (VRM0 faces -Z before rotateVRM0)

  // Inspect & snapshot geometry/materials once per VRM so live outfit switching is lossless and fast!
  const sceneUserData = (vrm.scene.userData = vrm.scene.userData || {});
  let meta = sceneUserData.__outfitMeta;
  if (!meta) {
    const matPrims = new Map();
    let modelMinY = Infinity;
    let modelMaxY = -Infinity;

    vrm.scene.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      const geo = obj.geometry;
      const pos = geo?.attributes?.position;
      const uv = geo?.attributes?.uv;
      if (!pos || !uv) return;

      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < modelMinY) modelMinY = y;
        if (y > modelMaxY) modelMaxY = y;
      }

      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      const groups =
        geo.groups && geo.groups.length > 0
          ? geo.groups
          : [{ start: 0, count: geo.index ? geo.index.count : pos.count, materialIndex: 0 }];

      for (const grp of groups) {
        const mat = materials[grp.materialIndex];
        if (!mat) continue;
        const name = mat.name || '';
        // Only re-style Body/Stockings, Tops/Dress, Bottoms/Skirt, Accessory/Tie/Ribbon, Shoes — NEVER Face/Eyes/Hair!
        if (!/Body|Tops|Bottoms|Onepiece|Dress|Skirt|Shoes|Neck|Tie|Ribbon|Accessory|Socks|Leg/i.test(name)) continue;
        if (/Face|Eye|Hair|Brow|Lash|Mouth/i.test(name)) continue;

        mat.userData = mat.userData || {};
        if (!mat.userData.__origOutfitState) {
          mat.userData.__origOutfitState = {
            map: mat.map || null,
            shadeMultiplyTexture: mat.shadeMultiplyTexture || null,
            colorHex: mat.color ? mat.color.getHex() : null,
            shadeHex: mat.shadeColorFactor ? mat.shadeColorFactor.getHex() : null,
            alphaTest: mat.alphaTest,
            transparent: mat.transparent
          };
        }

        if (!matPrims.has(mat)) {
          matPrims.set(mat, { mat, name, role: classifyMaterialRole(name), entries: [], armMaxAbsX: 0.30 });
        }
        matPrims.get(mat).entries.push({ geo, start: grp.start, count: grp.count });
      }
    });

    const H = Math.max(1.0, modelMaxY - modelMinY);

    // Measure true sleeve extent (armMaxAbsX) per tops/bottoms material so cuffs sit right at each model's true sleeve hem!
    for (const item of matPrims.values()) {
      if (item.role !== 'tops' && item.role !== 'bottoms') continue;
      let maxArmX = 0.22;
      for (const { geo, start, count } of item.entries) {
        const pos = geo.attributes.position;
        const index = geo.index;
        for (let k = start; k < start + count; k++) {
          const vi = index ? index.getX(k) : k;
          const ny = (pos.getY(vi) - modelMinY) / H;
          if (ny > 0.66) {
            const ax = Math.abs(pos.getX(vi));
            if (ax > maxArmX) maxArmX = ax;
          }
        }
      }
      item.armMaxAbsX = maxArmX;
    }

    meta = { matPrims: Array.from(matPrims.values()), modelMinY, H };
    sceneUserData.__outfitMeta = meta;
  }

  if (!sceneUserData.__outfitTexCache) {
    sceneUserData.__outfitTexCache = new Map();
  }
  const texCache = sceneUserData.__outfitTexCache;

  // Instant lossless restore for 'original'
  if (style === 'original') {
    for (const { mat } of meta.matPrims) {
      const orig = mat.userData.__origOutfitState;
      if (!orig) continue;
      mat.map = orig.map;
      if ('shadeMultiplyTexture' in mat) {
        mat.shadeMultiplyTexture = orig.shadeMultiplyTexture;
      }
      if (mat.color && orig.colorHex !== null) {
        mat.color.setHex(orig.colorHex);
      }
      if (mat.shadeColorFactor && orig.shadeHex !== null) {
        mat.shadeColorFactor.setHex(orig.shadeHex);
      }
      mat.alphaTest = orig.alphaTest;
      mat.transparent = orig.transparent;
      mat.needsUpdate = true;
    }
    return;
  }

  for (const { mat, role, entries, armMaxAbsX } of meta.matPrims) {
    if (!role) continue;
    const orig = mat.userData.__origOutfitState;
    if (!orig) continue;

    const cacheKey = `${style}:${mat.uuid}`;
    const cached = texCache.get(cacheKey);
    if (cached) {
      applyStyledResultToMaterial(mat, orig, role, style, cached.tex, cached.appliedCutout);
      continue;
    }

    const result = repaintMaterialPerPixel(mat, orig, role, style, entries, meta.modelMinY, meta.H, fz, armMaxAbsX);
    if (result) {
      texCache.set(cacheKey, result);
      applyStyledResultToMaterial(mat, orig, role, style, result.tex, result.appliedCutout);
    }
  }
}

function applyStyledResultToMaterial(mat, orig, role, styleId, newTex, appliedCutout) {
  mat.map = newTex;
  if ('shadeMultiplyTexture' in mat && orig.shadeMultiplyTexture) {
    mat.shadeMultiplyTexture = newTex;
  }
  // Keep fair VRoid skin tint on body; reset clothing base tint to pure white so Snow-White & Obsidian-Black stay vivid!
  if (role === 'body') {
    if (mat.color && orig.colorHex !== null) mat.color.setHex(orig.colorHex);
    if (mat.shadeColorFactor && orig.shadeHex !== null) mat.shadeColorFactor.setHex(orig.shadeHex);
  } else {
    if (mat.color) mat.color.set('#ffffff');
    if (mat.shadeColorFactor) {
      if (styleId === 'nurse') {
        mat.shadeColorFactor.set(role === 'shoes' ? '#cec6dc' : '#d8cfe8');
      } else if (styleId === 'jk_white') {
        if (role === 'tie') mat.shadeColorFactor.set('#981438');
        else if (role === 'shoes') mat.shadeColorFactor.set('#462624');
        else if (role === 'bottoms') mat.shadeColorFactor.set('#30385e');
        else mat.shadeColorFactor.set('#c4cae2');
      } else if (styleId === 'jk_black') {
        if (role === 'tie') mat.shadeColorFactor.set('#981234');
        else if (role === 'shoes') mat.shadeColorFactor.set('#2c2438');
        else mat.shadeColorFactor.set('#58506e');
      } else if (styleId === 'maid') {
        mat.shadeColorFactor.set(role === 'shoes' ? '#2c2438' : '#9c90b4');
      }
    }
  }

  if (appliedCutout) {
    mat.alphaTest = 0.5;
    mat.transparent = false;
  } else {
    mat.alphaTest = orig.alphaTest;
    mat.transparent = orig.transparent;
  }
  mat.needsUpdate = true;
}

function classifyMaterialRole(matName) {
  if (/Body/i.test(matName)) return 'body';
  if (/Tops|Onepiece|Dress/i.test(matName)) return 'tops';
  if (/Bottoms|Skirt/i.test(matName)) return 'bottoms';
  if (/Neck|Tie|Ribbon|Accessory/i.test(matName)) return 'tie';
  if (/Shoes/i.test(matName)) return 'shoes';
  return null;
}

/**
 * Per-pixel barycentric UV rasterizer with 1px UV-island seam dilation and normalized fold-AO preservation!
 */
function repaintMaterialPerPixel(mat, orig, role, styleId, entries, minY, H, fz, armMaxAbsX) {
  const origTex = orig.map;
  const srcImg = origTex?.image;
  const isMobile = typeof window !== 'undefined' && (window.innerWidth <= 960 || navigator.maxTouchPoints > 0);
  const res =
    role === 'tie' || role === 'shoes'
      ? 256
      : role === 'tops'
        ? isMobile ? 512 : 768
        : 512;
  const W = res;
  const Ht = res;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = Ht;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  if (srcImg) {
    ctx.drawImage(srcImg, 0, 0, W, Ht);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, Ht);
  }

  const imgData = ctx.getImageData(0, 0, W, Ht);
  const srcPx = imgData.data;

  // Measure average opaque luminance of original fabric so wrinkle-AO normalizes cleanly for both dark & light source maps!
  let lumaSum = 0;
  let lumaCount = 0;
  if (role !== 'body') {
    for (let i = 0; i < srcPx.length; i += 16) {
      if (srcPx[i + 3] > 128) {
        lumaSum += (srcPx[i] * 0.299 + srcPx[i + 1] * 0.587 + srcPx[i + 2] * 0.114) / 255;
        lumaCount++;
      }
    }
  }
  const avgLuma = Math.max(0.14, lumaCount > 0 ? lumaSum / lumaCount : 0.75);

  const outPx = new Uint8ClampedArray(srcPx);
  // 0 = untouched, 1 = seam-bleed written, 2 = exact interior triangle pixel written
  const writeMask = new Uint8Array(W * Ht);

  const flipY = origTex ? origTex.flipY !== false : false;
  const keepFabricFold = role !== 'body';
  let appliedCutout = false;
  const pxOut = [0, 0, 0, 0, 0]; // [r, g, b, alpha(0..1), cutout(0|1)]

  for (const { geo, start, count } of entries) {
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const index = geo.index;

    for (let k = start; k < start + count; k += 3) {
      const i0 = index ? index.getX(k) : k;
      const i1 = index ? index.getX(k + 1) : k + 1;
      const i2 = index ? index.getX(k + 2) : k + 2;

      const u0 = uv.getX(i0) * W;
      const v0 = (flipY ? 1 - uv.getY(i0) : uv.getY(i0)) * Ht;
      const u1 = uv.getX(i1) * W;
      const v1 = (flipY ? 1 - uv.getY(i1) : uv.getY(i1)) * Ht;
      const u2 = uv.getX(i2) * W;
      const v2 = (flipY ? 1 - uv.getY(i2) : uv.getY(i2)) * Ht;

      const area = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
      if (Math.abs(area) < 1e-4) continue;
      const invArea = 1 / area;

      const x0 = pos.getX(i0), y0 = pos.getY(i0), z0 = pos.getZ(i0);
      const x1 = pos.getX(i1), y1 = pos.getY(i1), z1 = pos.getZ(i1);
      const x2 = pos.getX(i2), y2 = pos.getY(i2), z2 = pos.getZ(i2);

      // Fast reject for body triangles completely outside leg stocking zone
      if (role === 'body') {
        const triMinY = Math.min(y0, y1, y2);
        const triMinAbsX = Math.min(Math.abs(x0), Math.abs(x1), Math.abs(x2));
        if ((triMinY - minY) / H > 0.44 || triMinAbsX > 0.24) continue;
      }

      const minPx = Math.max(0, Math.floor(Math.min(u0, u1, u2)) - 1);
      const maxPx = Math.min(W - 1, Math.ceil(Math.max(u0, u1, u2)) + 1);
      const minPy = Math.max(0, Math.floor(Math.min(v0, v1, v2)) - 1);
      const maxPy = Math.min(Ht - 1, Math.ceil(Math.max(v0, v1, v2)) + 1);

      for (let py = minPy; py <= maxPy; py++) {
        const cy = py + 0.5;
        const rowBase = py * W;
        for (let px = minPx; px <= maxPx; px++) {
          const cx = px + 0.5;
          const w0 = ((u1 - cx) * (v2 - cy) - (u2 - cx) * (v1 - cy)) * invArea;
          const w1 = ((u2 - cx) * (v0 - cy) - (u0 - cx) * (v2 - cy)) * invArea;
          const w2 = 1 - w0 - w1;

          const isExact = w0 >= 0 && w1 >= 0 && w2 >= 0;
          if (!isExact && (w0 < -0.075 || w1 < -0.075 || w2 < -0.075)) continue;

          const pIdx = rowBase + px;
          const prevMask = writeMask[pIdx];
          if (!isExact && prevMask >= 1) continue;
          if (isExact && prevMask === 2) continue;

          // Clamp weights for clean seam extrapolation
          let cw0 = w0 < 0 ? 0 : w0 > 1 ? 1 : w0;
          let cw1 = w1 < 0 ? 0 : w1 > 1 ? 1 : w1;
          let cw2 = w2 < 0 ? 0 : w2 > 1 ? 1 : w2;
          const wSum = cw0 + cw1 + cw2 || 1;
          cw0 /= wSum; cw1 /= wSum; cw2 /= wSum;

          const wx = cw0 * x0 + cw1 * x1 + cw2 * x2;
          const wy = cw0 * y0 + cw1 * y1 + cw2 * y2;
          const wz = cw0 * z0 + cw1 * z1 + cw2 * z2;

          const ny = (wy - minY) / H;
          const front = wz * fz;
          const absX = Math.abs(wx);

          const hit = evaluateGarmentPixel(styleId, role, wx, ny, front, absX, armMaxAbsX, pxOut);
          if (!hit) continue;

          writeMask[pIdx] = isExact ? 2 : 1;
          const o = pIdx * 4;

          if (pxOut[4] === 1) {
            outPx[o + 3] = 0;
            appliedCutout = true;
            continue;
          }

          const pa = pxOut[3];
          const sr = srcPx[o];
          const sg = srcPx[o + 1];
          const sb = srcPx[o + 2];

          if (keepFabricFold) {
            const origLuma = (sr * 0.299 + sg * 0.587 + sb * 0.114) / 255;
            // Pure relative wrinkle-AO factor centered around 1.0 (0.84..1.08) so whites stay snowy & blacks stay velvet-deep!
            const rel = Math.max(0.55, Math.min(1.25, origLuma / avgLuma));
            const shade = 0.85 + rel * 0.17;
            const nr = Math.min(255, pxOut[0] * shade);
            const ng = Math.min(255, pxOut[1] * shade);
            const nb = Math.min(255, pxOut[2] * shade);
            outPx[o] = sr * (1 - pa) + nr * pa;
            outPx[o + 1] = sg * (1 - pa) + ng * pa;
            outPx[o + 2] = sb * (1 - pa) + nb * pa;
            // Preserve original alpha mask on dress edges
            outPx[o + 3] = srcPx[o + 3];
          } else {
            // Sheer translucent silk stockings blended smoothly over real VRoid skin!
            outPx[o] = sr * (1 - pa) + pxOut[0] * pa;
            outPx[o + 1] = sg * (1 - pa) + pxOut[1] * pa;
            outPx[o + 2] = sb * (1 - pa) + pxOut[2] * pa;
            outPx[o + 3] = srcPx[o + 3];
          }
        }
      }
    }
  }

  imgData.data.set(outPx);
  ctx.putImageData(imgData, 0, 0);

  const newTex = new THREE.CanvasTexture(canvas);
  newTex.colorSpace = THREE.SRGBColorSpace;
  newTex.flipY = flipY;
  newTex.anisotropy = 4;
  newTex.needsUpdate = true;

  return { tex: newTex, appliedCutout };
}

function setPx(out, r, g, b, a, cutout = 0) {
  out[0] = r;
  out[1] = g;
  out[2] = b;
  out[3] = a;
  out[4] = cutout;
  return true;
}

/**
 * Exact per-pixel 3D-space anime costume design rules for all live-switchable wardrobes!
 */
function evaluateGarmentPixel(styleId, role, wx, ny, front, absX, armMaxAbsX, out) {
  // =========================================================================
  // 1. MAID (黑白女仆)
  //    Jet-Black Victorian Maid Dress + Scalloped Crisp White Front Apron,
  //    Sweetheart Bib, Waist Sash, Adaptive Ruffled Cuffs, Lace Petticoat Hem,
  //    Crimson Collar Bow + Sheer Black Thigh-High Stockings with White Lace!
  // =========================================================================
  if (styleId === 'maid') {
    if (role === 'body') {
      // Leave bare thigh Zettai Ryouiki (>0.398), torso, arms, hands 100% untouched fair peach skin!
      const laceTop = 0.394 + 0.004 * Math.sin(wx * 135);
      if (ny > laceTop || absX > 0.22) return false;
      // Crisp white Victorian scalloped lace garter top cuff!
      if (ny > 0.376) return setPx(out, 252, 249, 255, 0.96);
      // Dainty crimson garter ribbon line
      if (ny > 0.368) return setPx(out, 224, 32, 76, 0.95);
      // Sheer silky charcoal-black thigh-high stockings (soft front sheen!)
      const sheen = front > 0.01 ? 0.80 : 0.88;
      return setPx(out, 22, 18, 32, sheen);
    }
    if (role === 'tie') {
      return setPx(out, 224, 28, 74, 0.99);
    }
    if (role === 'tops' || role === 'bottoms') {
      // Trim overly long gowns cleanly above knee so Zettai Ryouiki & lace garters always shine!
      if (ny < 0.418) {
        return setPx(out, 0, 0, 0, 0, 1);
      }
      // Crisp scalloped snow-white Victorian petticoat lace hem along bottom of flared skirt!
      const hemWave = 0.448 + 0.006 * Math.sin(wx * 95);
      if (ny < hemWave) {
        if (ny > hemWave - 0.007) return setPx(out, 228, 220, 244, 0.98);
        return setPx(out, 252, 250, 255, 0.99);
      }

      // Adaptive sleeve cuffs (works cleanly for both short puff sleeves AND long Victorian sleeves!)
      if (ny > 0.66 && absX > 0.16) {
        const cuffEnd = Math.max(0.24, armMaxAbsX);
        if (absX > cuffEnd - 0.024) return setPx(out, 252, 250, 255, 0.99);
        if (absX > cuffEnd - 0.036) return setPx(out, 220, 30, 74, 0.98);
        return setPx(out, 22, 18, 32, 0.98);
      }

      // Crisp snow-white Victorian waist apron sash wrapping all around waist!
      if (ny >= 0.588 && ny <= 0.622) {
        if (ny < 0.594 || ny > 0.616) return setPx(out, 232, 226, 246, 0.99);
        return setPx(out, 253, 251, 255, 0.99);
      }

      // Iconic Curved Snow-White Scalloped Front Maid Apron over the jet-black flared skirt!
      if (front > 0.008 && ny >= 0.464 && ny < 0.588) {
        const apronHalfW = 0.115 + (0.588 - ny) * 0.68;
        const apronBottom = 0.468 + 0.005 * Math.sin(wx * 115);
        if (ny >= apronBottom && absX < apronHalfW) {
          const distSide = apronHalfW - absX;
          const distBot = ny - apronBottom;
          if (distSide < 0.014 || distBot < 0.011) {
            return setPx(out, 234, 228, 248, 0.99);
          }
          return setPx(out, 253, 251, 255, 0.99);
        }
      }

      // Crisp snow-white Victorian sweetheart chest bib + ruffled straps + crimson bow!
      if (front > 0.020 && ny > 0.622 && ny <= 0.812) {
        const bibHalfW = 0.078 + Math.max(0, (ny - 0.70) * 0.22);
        if (absX < bibHalfW) {
          if (ny > 0.768 && ny < 0.800 && absX < 0.044) {
            return setPx(out, 222, 28, 74, 0.99);
          }
          if (ny > 0.725 && ny <= 0.768 && Math.abs(absX - 0.016) < 0.008) {
            return setPx(out, 212, 24, 68, 0.98);
          }
          if (bibHalfW - absX < 0.012) return setPx(out, 234, 228, 248, 0.99);
          return setPx(out, 253, 251, 255, 0.99);
        }
      }

      // Crisp snow-white Victorian upturned lace collar encircling neck!
      if (ny > 0.808 && absX < 0.125) {
        return setPx(out, 253, 251, 255, 0.99);
      }

      // Rich velvet obsidian-black Victorian Maid dress body!
      return setPx(out, 22, 18, 32, 0.98);
    }
    if (role === 'shoes') {
      if (ny > 0.068 && ny < 0.080) return setPx(out, 248, 245, 255, 0.98);
      return setPx(out, 20, 16, 28, 0.98);
    }
    return false;
  }

  // =========================================================================
  // 2. WHITE-STOCKINGS NURSE (白丝护士)
  //    Pure Snow-White Short-Sleeve Tailored Nurse Mini-Dress + Crimson Belt
  //    & Gold Buckle + Red Cross Emblem + LUMINOUS PEARL-WHITE SILK STOCKINGS (绝美白丝)!
  // =========================================================================
  if (styleId === 'nurse') {
    if (role === 'body') {
      const laceTop = 0.396 + 0.004 * Math.sin(wx * 135);
      if (ny > laceTop || absX > 0.22) return false;
      if (ny > 0.382) return setPx(out, 255, 255, 255, 0.98);
      if (ny > 0.373) return setPx(out, 228, 32, 76, 0.97);
      const silkAlpha = front > 0.01 ? 0.90 : 0.83;
      return setPx(out, 253, 251, 255, silkAlpha);
    }
    if (role === 'tie') {
      return setPx(out, 226, 28, 72, 0.99);
    }
    if (role === 'tops' || role === 'bottoms') {
      if (ny > 0.66 && absX > 0.295) {
        return setPx(out, 0, 0, 0, 0, 1);
      }
      if (ny < 0.430) {
        return setPx(out, 0, 0, 0, 0, 1);
      }

      // Crisp crimson piping along short nurse sleeve cuffs (adaptive to shorter sleeves too!)
      const sleeveEnd = Math.min(armMaxAbsX, 0.295);
      if (ny > 0.66 && absX > Math.max(0.20, sleeveEnd - 0.017)) {
        return setPx(out, 224, 30, 74, 0.99);
      }
      if (ny < 0.443) {
        return setPx(out, 224, 30, 74, 0.99);
      }

      // Tailored Crimson Nurse Waist Belt + Gold Center Buckle!
      if (ny >= 0.584 && ny <= 0.618) {
        if (front > 0.02 && absX < 0.025) {
          return setPx(out, 255, 214, 104, 0.99);
        }
        return setPx(out, 224, 30, 74, 0.99);
      }

      // Crisp crimson sailor/V-collar trim encircling neck & front lapel!
      if (ny > 0.798 && absX < 0.135) {
        return setPx(out, 224, 30, 74, 0.99);
      }
      if (front > 0.02 && ny > 0.755 && ny <= 0.805) {
        const vEdge = 0.755 + absX * 0.62;
        if (Math.abs(ny - vEdge) < 0.0075 && absX < 0.10) {
          return setPx(out, 224, 30, 74, 0.99);
        }
      }

      // Razor-sharp Embroidered Crimson Medical Cross Emblem on wearer's left chest!
      if (front > 0.02 && wx < -0.028 && wx > -0.084 && ny > 0.708 && ny < 0.762) {
        const dx = Math.abs(wx - (-0.056));
        const dy = Math.abs(ny - 0.735);
        if ((dx < 0.0075 && dy < 0.021) || (dy < 0.0072 && dx < 0.021)) {
          return setPx(out, 232, 26, 70, 0.99);
        }
      }

      // Subtle rose-gold nurse buttons down front placket!
      if (front > 0.02 && absX < 0.009 && ny > 0.630 && ny < 0.750) {
        const btnPhase = ((ny - 0.630) % 0.032) - 0.016;
        if (Math.abs(btnPhase) < 0.0055) {
          return setPx(out, 252, 206, 112, 0.99);
        }
      }

      return setPx(out, 252, 250, 255, 0.99);
    }
    if (role === 'shoes') {
      if (ny > 0.058 && ny < 0.072) return setPx(out, 226, 34, 78, 0.98);
      return setPx(out, 252, 250, 255, 0.98);
    }
    return false;
  }

  // =========================================================================
  // 3. BLACK JK (黑色JK — 曜黑水手服 + 黑丝过膝袜)
  //    Works on BOTH split Tops+Bottoms AND merged Onepiece/Tops VRMs!
  //    Obsidian-Black Sailor JK Uniform Top + Crisp Double Snow-White V-Collar
  //    & Back Square Sailor Flap + Vivid Crimson Bow + Obsidian Pleated Mini-Skirt
  //    + Matte-Black Over-the-Knee JK Socks with Double White Stripes!
  // =========================================================================
  if (styleId === 'jk_black') {
    if (role === 'body') {
      if (ny > 0.408 || absX > 0.22) return false;
      if (ny > 0.400) return setPx(out, 20, 17, 29, 0.96);
      if (ny > 0.391) return setPx(out, 250, 248, 255, 0.98);
      if (ny > 0.383) return setPx(out, 20, 17, 29, 0.96);
      if (ny > 0.375) return setPx(out, 250, 248, 255, 0.98);
      const sheen = front > 0.01 ? 0.90 : 0.95;
      return setPx(out, 20, 17, 29, sheen);
    }
    if (role === 'tie') {
      return setPx(out, 226, 26, 70, 0.99);
    }
    if (role === 'tops' || role === 'bottoms') {
      // Short-sleeve summer/autumn JK cut + authentic pleated mini-skirt length!
      if (ny > 0.66 && absX > 0.305) {
        return setPx(out, 0, 0, 0, 0, 1);
      }
      if (ny < 0.432) {
        return setPx(out, 0, 0, 0, 0, 1);
      }

      // SKIRT ZONE (bottoms material OR merged dress lower half ny < 0.568)
      if (role === 'bottoms' || ny < 0.568) {
        if (ny > 0.450 && ny < 0.458) return setPx(out, 244, 242, 252, 0.98); // snow-white hem stripe
        if (ny > 0.463 && ny < 0.469) return setPx(out, 224, 28, 72, 0.96); // crimson school accent
        // Crisp pleated waistband shadow
        if (ny >= 0.556 && ny < 0.568) return setPx(out, 14, 11, 22, 0.99);
        // Subtle vertical knife-pleat shading across obsidian skirt
        const pleat = Math.sin(wx * 96) > 0 ? 5 : 0;
        return setPx(out, 18 + pleat, 15 + pleat, 27 + pleat, 0.99);
      }

      // SAILOR BLOUSE ZONE (ny >= 0.568)
      const sleeveEnd = Math.min(armMaxAbsX, 0.305);
      if (ny > 0.67 && absX > Math.max(0.20, sleeveEnd - 0.044)) {
        const dEnd = sleeveEnd - absX;
        if ((dEnd > 0.008 && dEnd < 0.016) || (dEnd > 0.024 && dEnd < 0.032)) {
          return setPx(out, 250, 249, 255, 0.99);
        }
      }

      // Painted Vivid Crimson Sailor Silk Bow & Dangling Tails at Center Chest (for models without 3D tie mesh!)
      if (front > 0.016 && ny > 0.698 && ny < 0.766) {
        // Center bow knot & flared wings
        if (ny > 0.734 && ny < 0.764 && absX < 0.046) {
          const wingPinch = 0.012 + Math.abs(absX) * 0.32;
          if (Math.abs(ny - 0.749) < wingPinch) {
            return setPx(out, 228, 28, 74, 0.99);
          }
        }
        // Twin angled ribbon tails
        if (ny > 0.698 && ny <= 0.738 && Math.abs(absX - (0.012 + (0.738 - ny) * 0.25)) < 0.010) {
          return setPx(out, 214, 24, 68, 0.98);
        }
      }

      // Front V-shaped double snow-white sailor collar stripes!
      if (front > 0.012 && ny > 0.735 && ny < 0.845 && absX < 0.145) {
        const vLine = 0.738 + absX * 0.82;
        if (Math.abs(ny - vLine) < 0.0054 || Math.abs(ny - (vLine + 0.0135)) < 0.0050) {
          return setPx(out, 250, 249, 255, 0.99);
        }
      }

      // Classic Back Square Sailor Collar Flap double snow-white border stripes!
      if (front < -0.010 && ny > 0.678 && ny < 0.838 && absX < 0.142) {
        const onBot1 = ny > 0.684 && ny < 0.692 && absX < 0.132;
        const onBot2 = ny > 0.699 && ny < 0.706 && absX < 0.118;
        const onSide1 = absX > 0.124 && absX < 0.132 && ny >= 0.684;
        const onSide2 = absX > 0.110 && absX < 0.118 && ny >= 0.699;
        if (onBot1 || onBot2 || onSide1 || onSide2) {
          return setPx(out, 250, 249, 255, 0.99);
        }
      }

      // Crisp white sailor blouse bottom waist trim!
      if (ny < 0.577) return setPx(out, 246, 244, 252, 0.98);
      // Sleek Obsidian-Black Sailor JK Top!
      return setPx(out, 21, 18, 31, 0.98);
    }
    if (role === 'shoes') {
      return setPx(out, 22, 18, 28, 0.98);
    }
    return false;
  }

  // =========================================================================
  // 4. WHITE-STOCKINGS JK (白丝JK — 纯白夏装水手服 + 藏青百褶短裙 + 绝美白丝过膝袜)
  //    Pure Crisp Snow-White Summer Sailor Blouse + Deep Midnight-Navy Collar &
  //    Back Flap with Double White Stripes + Crimson Bow + Midnight-Navy Pleated
  //    Mini-Skirt + ULTRA-LUMINOUS PEARL-WHITE SILK OVER-THE-KNEE STOCKINGS!
  // =========================================================================
  if (styleId === 'jk_white') {
    if (role === 'body') {
      // Leave fair anime peach thighs (Zettai Ryouiki > 0.408) untouched!
      if (ny > 0.408 || absX > 0.22) return false;
      // Crisp white thigh cuff + classy midnight-navy & crimson JK top stripes!
      if (ny > 0.400) return setPx(out, 255, 254, 255, 0.98);
      if (ny > 0.391) return setPx(out, 28, 38, 78, 0.97); // midnight-navy stripe 1
      if (ny > 0.383) return setPx(out, 255, 254, 255, 0.98);
      if (ny > 0.376) return setPx(out, 228, 34, 78, 0.96); // crimson accent stripe 2
      // ULTRA-LUMINOUS PEARL-WHITE SILK JK STOCKINGS (绝美白丝!)
      const silkAlpha = front > 0.01 ? 0.91 : 0.84;
      return setPx(out, 253, 251, 255, silkAlpha);
    }
    if (role === 'tie') {
      return setPx(out, 228, 28, 74, 0.99);
    }
    if (role === 'tops' || role === 'bottoms') {
      if (ny > 0.66 && absX > 0.305) {
        return setPx(out, 0, 0, 0, 0, 1);
      }
      if (ny < 0.432) {
        return setPx(out, 0, 0, 0, 0, 1);
      }

      // SKIRT ZONE: Deep Japanese Academy Midnight-Navy Pleated Mini-Skirt!
      if (role === 'bottoms' || ny < 0.568) {
        if (ny > 0.448 && ny < 0.456) return setPx(out, 252, 251, 255, 0.99); // snow-white school hem 1
        if (ny > 0.461 && ny < 0.467) return setPx(out, 252, 251, 255, 0.97); // snow-white school hem 2
        if (ny > 0.471 && ny < 0.475) return setPx(out, 226, 32, 76, 0.95); // dainty crimson line
        if (ny >= 0.556 && ny < 0.568) return setPx(out, 18, 25, 54, 0.99); // crisp waistband
        const pleat = Math.sin(wx * 96) > 0 ? 7 : 0;
        return setPx(out, 24 + pleat, 32 + pleat, 66 + pleat, 0.99);
      }

      // SAILOR BLOUSE ZONE: Crisp Snow-White Summer Sailor Top + Midnight-Navy Collar & Cuffs!
      const sleeveEnd = Math.min(armMaxAbsX, 0.305);
      if (ny > 0.67 && absX > Math.max(0.20, sleeveEnd - 0.044)) {
        const dEnd = sleeveEnd - absX;
        if ((dEnd > 0.008 && dEnd < 0.015) || (dEnd > 0.022 && dEnd < 0.029)) {
          return setPx(out, 252, 251, 255, 0.99); // twin white cuff stripes
        }
        return setPx(out, 26, 35, 72, 0.99); // midnight-navy sailor cuff band!
      }

      // Vivid Crimson Silk Sailor Bow & Tails at Center Chest!
      if (front > 0.016 && ny > 0.698 && ny < 0.766) {
        if (ny > 0.734 && ny < 0.764 && absX < 0.046) {
          const wingPinch = 0.012 + Math.abs(absX) * 0.32;
          if (Math.abs(ny - 0.749) < wingPinch) {
            return setPx(out, 228, 28, 74, 0.99);
          }
        }
        if (ny > 0.698 && ny <= 0.738 && Math.abs(absX - (0.012 + (0.738 - ny) * 0.25)) < 0.010) {
          return setPx(out, 214, 24, 68, 0.98);
        }
      }

      // Iconic Deep Midnight-Navy Front Sailor V-Collar with Crisp Double White Stripes!
      if (front > 0.010 && ny > 0.730 && absX < 0.148) {
        const vEdge = 0.734 + absX * 0.80;
        if (ny >= vEdge) {
          if (Math.abs(ny - (vEdge + 0.008)) < 0.0046 || Math.abs(ny - (vEdge + 0.020)) < 0.0042) {
            return setPx(out, 252, 251, 255, 0.99);
          }
          return setPx(out, 26, 35, 72, 0.99);
        }
      }

      // Classic Deep Midnight-Navy Back Square Sailor Flap with Crisp Double White Border Stripes!
      if (front < -0.010 && ny > 0.676 && ny < 0.844 && absX < 0.145) {
        const onBot1 = ny > 0.684 && ny < 0.691 && absX < 0.135;
        const onBot2 = ny > 0.698 && ny < 0.705 && absX < 0.121;
        const onSide1 = absX > 0.127 && absX < 0.135 && ny >= 0.684;
        const onSide2 = absX > 0.113 && absX < 0.121 && ny >= 0.698;
        if (onBot1 || onBot2 || onSide1 || onSide2) {
          return setPx(out, 252, 251, 255, 0.99);
        }
        return setPx(out, 26, 35, 72, 0.99);
      }

      // Subtle navy chest pocket trim on left chest!
      if (front > 0.02 && wx < -0.036 && wx > -0.080 && ny > 0.674 && ny < 0.682) {
        return setPx(out, 26, 35, 72, 0.98);
      }

      // Crisp navy hairline along summer sailor blouse waist edge!
      if (ny < 0.574) return setPx(out, 26, 35, 72, 0.98);

      // Pure Snow-White Summer Sailor JK Blouse!
      return setPx(out, 252, 251, 255, 0.99);
    }
    if (role === 'shoes') {
      // Polished classic espresso-brown Japanese JK school loafers!
      return setPx(out, 58, 32, 30, 0.98);
    }
    return false;
  }

  return false;
}
