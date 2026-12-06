import * as THREE from 'three';

/**
 * High-Craft Genshin / Blue Archive Inspired 2048x1024 Anime Face Painter:
 * - Soft forehead hair-shadow gradient & warm porcelain skin tone
 * - Rosy cheek + nose-bridge blush + delicate glossy aegyo-sal (卧蚕) lower eyelid tint
 * - Multi-layered jewel irises with radial light-spokes, complementary rim sparkle, & feathered lashes
 * - Soft translucent rose-pink glossy lips (never harsh heavy strokes!)
 */
export function createAnimeFaceTextures(config) {
  return {
    normal: renderFaceCanvas(config, 'normal'),
    dominated: renderFaceCanvas(config, 'hypno'),
    infected: renderFaceCanvas(config, 'infected'),
    blink: renderFaceCanvas(config, 'blink')
  };
}

function renderFaceCanvas(config, variant) {
  const W = 2048;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const {
    skinBase = '#ffede4',
    skinShadow = '#f3c6b6',
    eyeTop = '#280a52',
    eyeMid = '#853ef0',
    eyeBottom = '#f0b8ff',
    eyeSparkleTint = '#fff0b8',
    lashColor = '#1c0f26',
    browColor = '#5d4980',
    blushColor = 'rgba(255, 118, 152, 0.38)',
    lipColor = '#f485a3',
    beautyMark = false,
    expression = 'gentle'
  } = config;

  const isHypno = variant === 'hypno';
  const isInfected = variant === 'infected';
  const isBlink = variant === 'blink';

  // 1. Warm Porcelain Anime Skin Gradient + Subtle Forehead Hair Shadow
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0.0, isInfected ? '#dfe0e8' : '#f2d3cb');
  bgGrad.addColorStop(0.42, isInfected ? '#eceaf0' : skinBase);
  bgGrad.addColorStop(0.80, isInfected ? '#e9e6ee' : skinBase);
  bgGrad.addColorStop(1.0, isInfected ? '#d1cada' : skinShadow);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const cx = W * 0.5;
  const eyeY = H * 0.562;
  const eyeOffsetX = 106;

  // Soft luminous center-face beauty glow
  const centerGlow = ctx.createRadialGradient(cx, eyeY + 40, 20, cx, eyeY + 40, 290);
  centerGlow.addColorStop(0, 'rgba(255, 252, 248, 0.34)');
  centerGlow.addColorStop(1, 'rgba(255, 240, 232, 0.0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, W, H);

  // 2. Soft Airbrushed Cheek Blush + Delicate Under-Eye Rose Tint (卧蚕腮红)
  for (const side of [-1, 1]) {
    const bx = cx + side * (eyeOffsetX + 26);
    const by = eyeY + 92;
    const blushGrad = ctx.createRadialGradient(bx, by, 6, bx, by, 86);
    if (isInfected) {
      blushGrad.addColorStop(0, 'rgba(130, 215, 200, 0.25)');
      blushGrad.addColorStop(1, 'rgba(130, 215, 200, 0.0)');
    } else {
      blushGrad.addColorStop(0, isHypno ? 'rgba(255, 86, 152, 0.56)' : blushColor);
      blushGrad.addColorStop(0.5, isHypno ? 'rgba(255, 114, 170, 0.28)' : 'rgba(255, 134, 166, 0.18)');
      blushGrad.addColorStop(1, 'rgba(255, 134, 166, 0.0)');
    }
    ctx.fillStyle = blushGrad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 86, 46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute soft pink eyeshadow glow right above upper lid!
    if (!isInfected) {
      const shadowGlow = ctx.createRadialGradient(cx + side * eyeOffsetX, eyeY - 46, 8, cx + side * eyeOffsetX, eyeY - 46, 68);
      shadowGlow.addColorStop(0, 'rgba(255, 128, 162, 0.28)');
      shadowGlow.addColorStop(1, 'rgba(255, 128, 162, 0.0)');
      ctx.fillStyle = shadowGlow;
      ctx.beginPath();
      ctx.ellipse(cx + side * eyeOffsetX, eyeY - 46, 72, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny rosy specular blush dot on cheek (classic modern anime beauty detail!)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.ellipse(bx + side * 12, by - 8, 10, 5, -0.2 * side, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle rosy bridge blush across nose center
  if (!isInfected) {
    const bridge = ctx.createRadialGradient(cx, eyeY + 72, 4, cx, eyeY + 72, 68);
    bridge.addColorStop(0, 'rgba(255, 135, 160, 0.20)');
    bridge.addColorStop(1, 'rgba(255, 135, 160, 0.0)');
    ctx.fillStyle = bridge;
    ctx.fillRect(cx - 80, eyeY + 20, 160, 100);
  }

  // 3. Draw Sparkling High-Craft Jewel Anime Eyes
  for (const side of [-1, 1]) {
    if (isBlink) {
      drawClosedAnimeEye(ctx, cx + side * eyeOffsetX, eyeY, side, lashColor, browColor);
    } else {
      drawAnimeEye(ctx, {
        ex: cx + side * eyeOffsetX,
        ey: eyeY,
        side,
        eyeTop: isHypno ? '#5e0066' : isInfected ? '#0b3b36' : eyeTop,
        eyeMid: isHypno ? '#ff24c8' : isInfected ? '#2de8b8' : eyeMid,
        eyeBottom: isHypno ? '#ffe082' : isInfected ? '#d9fff2' : eyeBottom,
        eyeSparkleTint,
        lashColor,
        browColor,
        expression,
        variant
      });
    }
  }

  // Charm beauty mark (Maid Lilith)
  if (beautyMark) {
    ctx.fillStyle = '#4a2436';
    ctx.beginPath();
    ctx.arc(cx + eyeOffsetX + 42, eyeY + 74, 4.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Ultra-Delicate Anime Nose Shadow & Tip Highlight
  const noseY = eyeY + 96;
  ctx.fillStyle = 'rgba(186, 118, 106, 0.45)';
  ctx.beginPath();
  ctx.moveTo(cx - 2, noseY - 5);
  ctx.lineTo(cx + 5, noseY + 4);
  ctx.lineTo(cx - 1, noseY + 7);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx - 3, noseY - 10, 3.5, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. Delicate Glossy Rose-Pink Anime Lips (Soft & Sweet — zero harsh dark lines!)
  const mouthY = eyeY + 156;
  ctx.save();
  const lipTint = ctx.createRadialGradient(cx, mouthY + 9, 2, cx, mouthY + 9, 36);
  lipTint.addColorStop(0, isInfected ? 'rgba(195, 130, 168, 0.65)' : 'rgba(248, 118, 152, 0.78)');
  lipTint.addColorStop(0.55, isInfected ? 'rgba(180, 120, 160, 0.25)' : 'rgba(252, 140, 170, 0.30)');
  lipTint.addColorStop(1, 'rgba(252, 140, 170, 0.0)');
  ctx.fillStyle = lipTint;
  ctx.beginPath();
  ctx.ellipse(cx, mouthY + 9, 36, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = isInfected ? '#784c66' : '#a84f67';
  ctx.lineWidth = 3.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (isHypno || isInfected) {
    // Dreamy softly parted rose lips
    ctx.fillStyle = isInfected ? '#cc82a4' : lipColor;
    ctx.moveTo(cx - 26, mouthY);
    ctx.quadraticCurveTo(cx, mouthY - 4, cx + 26, mouthY);
    ctx.quadraticCurveTo(cx, mouthY + 21, cx - 26, mouthY);
    ctx.fill();
    ctx.stroke();
  } else if (expression === 'cool') {
    ctx.moveTo(cx - 26, mouthY + 2);
    ctx.quadraticCurveTo(cx, mouthY + 8, cx + 26, mouthY + 1);
    ctx.stroke();
  } else {
    // Sweet anime smile with delicate upturned corners
    ctx.moveTo(cx - 29, mouthY - 2);
    ctx.quadraticCurveTo(cx, mouthY + 16, cx + 29, mouthY - 2);
    ctx.stroke();
  }

  // Glossy lip wet-shine highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.ellipse(cx + 8, mouthY + 11, 9, 3.6, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx - 9, mouthY + 11, 4.5, 2.2, 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function drawClosedAnimeEye(ctx, ex, ey, side, lashColor, browColor) {
  ctx.save();
  ctx.translate(ex, ey);
  ctx.scale(side, 1);

  ctx.strokeStyle = lashColor;
  ctx.lineWidth = 9.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-56, 8);
  ctx.quadraticCurveTo(4, 28, 64, 0);
  ctx.stroke();

  ctx.lineWidth = 5.0;
  ctx.beginPath();
  ctx.moveTo(56, 5);
  ctx.lineTo(74, -8);
  ctx.moveTo(46, 12);
  ctx.lineTo(62, 6);
  ctx.stroke();

  ctx.strokeStyle = browColor;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-50, -76);
  ctx.quadraticCurveTo(4, -92, 56, -74);
  ctx.stroke();

  ctx.restore();
}

function drawAnimeEye(ctx, opts) {
  const { ex, ey, side, eyeTop, eyeMid, eyeBottom, eyeSparkleTint, lashColor, browColor, expression, variant } = opts;
  const isHypno = variant === 'hypno';
  const isInfected = variant === 'infected';

  ctx.save();
  ctx.translate(ex, ey);
  ctx.scale(side, 1);

  const eyeW = 66;
  const eyeH = expression === 'cool' ? 60 : 70;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-eyeW * 0.90, 8);
  ctx.bezierCurveTo(-eyeW * 0.62, -eyeH * 1.02, eyeW * 0.64, -eyeH * 1.05, eyeW * 1.02, -4);
  ctx.bezierCurveTo(eyeW * 0.72, eyeH * 0.94, -eyeW * 0.64, eyeH * 0.96, -eyeW * 0.90, 8);
  ctx.closePath();

  const scleraGrad = ctx.createLinearGradient(0, -eyeH, 0, eyeH);
  scleraGrad.addColorStop(0.0, isInfected ? '#b6c2ca' : '#d2cbe2');
  scleraGrad.addColorStop(0.26, '#fcfcff');
  scleraGrad.addColorStop(1.0, '#ffffff');
  ctx.fillStyle = scleraGrad;
  ctx.fill();
  ctx.clip();

  const irisRx = 45;
  const irisRy = eyeH * 0.87;
  const irisY = 4;

  // Multi-stop translucent anime jewel iris
  const irisGrad = ctx.createLinearGradient(0, irisY - irisRy, 0, irisY + irisRy);
  irisGrad.addColorStop(0.0, eyeTop);
  irisGrad.addColorStop(0.40, eyeMid);
  irisGrad.addColorStop(0.78, eyeBottom);
  irisGrad.addColorStop(1.0, '#ffffff');

  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.ellipse(2, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.fill();

  // Radial crystalline iris light spokes (adds huge anime eye brilliance!)
  ctx.save();
  ctx.translate(2, irisY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 3.0;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 18, Math.sin(a) * 22);
    ctx.lineTo(Math.cos(a) * 38, Math.sin(a) * 48);
    ctx.stroke();
  }
  ctx.restore();

  // Rich outer limbal iris border
  ctx.strokeStyle = eyeTop;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.ellipse(2, irisY, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Deep upper eyelash cast shadow over upper third of iris
  const shadowGrad = ctx.createLinearGradient(0, -eyeH, 0, 4);
  shadowGrad.addColorStop(0, 'rgba(18, 6, 36, 0.78)');
  shadowGrad.addColorStop(1, 'rgba(18, 6, 36, 0.0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(-eyeW - 12, -eyeH - 12, eyeW * 2 + 24, eyeH + 20);

  // Glowing bottom jewel crescent + complementary sparkle ring
  const crescentGrad = ctx.createRadialGradient(2, irisY + irisRy * 0.44, 3, 2, irisY + irisRy * 0.44, irisRx * 0.90);
  crescentGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  crescentGrad.addColorStop(0.50, isHypno ? 'rgba(255, 214, 110, 0.70)' : 'rgba(255, 240, 255, 0.48)');
  crescentGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = crescentGrad;
  ctx.beginPath();
  ctx.ellipse(2, irisY + irisRy * 0.36, irisRx * 0.82, irisRy * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isHypno) {
    ctx.strokeStyle = '#ffeb85';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 6.5; a += 0.12) {
      const r = 3 + (a / (Math.PI * 6.5)) * 35;
      const sx = 2 + Math.cos(a) * r;
      const sy = irisY + 2 + Math.sin(a) * r * 1.15;
      if (a === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    ctx.fillStyle = '#fff5c0';
    drawFourPointStar(ctx, 2, irisY + 2, 13, 4.5);
  } else if (isInfected) {
    ctx.fillStyle = '#081f1e';
    ctx.beginPath();
    ctx.ellipse(2, irisY + 3, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a6ffec';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(2, irisY + 3, 28, 33, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#d4ff8a';
    ctx.beginPath();
    ctx.arc(2, irisY + 3, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#140824';
    ctx.beginPath();
    ctx.ellipse(2, irisY + 2, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Subtle luminous inner pupil rim
    ctx.strokeStyle = eyeSparkleTint;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(2, irisY + 2, 22, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }

  // Sparkling Anime Multi-Catchlights (large upper diamond-oval + secondary side gem + tiny accent!)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-19 * side, irisY - 22, isInfected ? 9 : 14, isInfected ? 10 : 16, -0.22 * side, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(21 * side, irisY + 21, 7.5, 0, Math.PI * 2);
  ctx.fill();
  if (!isInfected) {
    ctx.fillStyle = eyeSparkleTint;
    drawFourPointStar(ctx, -6 * side, irisY - 35, 7, 2.4);
  }

  ctx.restore();

  // Elegant Sculpted Upper Eyelash Arch with Soft Rose Eyeliner Hint & Feathered Wing Lashes!
  ctx.fillStyle = lashColor;
  ctx.beginPath();
  ctx.moveTo(-eyeW * 0.96, 6);
  ctx.bezierCurveTo(-eyeW * 0.62, -eyeH * 1.22, eyeW * 0.68, -eyeH * 1.24, eyeW * 1.18, -16);
  ctx.lineTo(eyeW * 1.30, -28);
  ctx.bezierCurveTo(eyeW * 1.02, 4, eyeW * 0.88, 10, eyeW * 0.98, 5);
  ctx.bezierCurveTo(eyeW * 0.60, -eyeH * 0.84, -eyeW * 0.56, -eyeH * 0.84, -eyeW * 0.88, 11);
  ctx.closePath();
  ctx.fill();

  // Delicate individual feathered outer eyelashes
  ctx.strokeStyle = lashColor;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(eyeW * 0.96, -15);
  ctx.lineTo(eyeW * 1.22, -30);
  ctx.moveTo(eyeW * 1.00, -3);
  ctx.lineTo(eyeW * 1.20, -10);
  ctx.moveTo(eyeW * 0.94, 8);
  ctx.lineTo(eyeW * 1.10, 8);
  ctx.stroke();

  // Delicate lower lash + glossy aegyo-sal under-eye highlight line!
  ctx.strokeStyle = 'rgba(72, 34, 62, 0.72)';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(-eyeW * 0.42, eyeH * 0.88);
  ctx.quadraticCurveTo(8, eyeH * 1.00, eyeW * 0.70, eyeH * 0.70);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 240, 245, 0.52)';
  ctx.lineWidth = 5.0;
  ctx.beginPath();
  ctx.moveTo(-eyeW * 0.25, eyeH * 1.08);
  ctx.quadraticCurveTo(6, eyeH * 1.18, eyeW * 0.48, eyeH * 1.02);
  ctx.stroke();

  // Double-eyelid fold
  ctx.strokeStyle = 'rgba(156, 94, 90, 0.62)';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-eyeW * 0.62, -eyeH * 1.02);
  ctx.quadraticCurveTo(0, -eyeH * 1.36, eyeW * 0.78, -eyeH * 0.86);
  ctx.stroke();

  // Graceful Tapered Eyebrow
  ctx.strokeStyle = browColor;
  ctx.lineWidth = 6.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (expression === 'cool' && !isHypno) {
    ctx.moveTo(-eyeW * 0.84, -eyeH * 1.32);
    ctx.quadraticCurveTo(0, -eyeH * 1.52, eyeW * 0.94, -eyeH * 1.54);
  } else {
    ctx.moveTo(-eyeW * 0.82, -eyeH * 1.42);
    ctx.quadraticCurveTo(4, -eyeH * 1.66, eyeW * 0.92, -eyeH * 1.38);
  }
  ctx.stroke();

  ctx.restore();
}

function drawFourPointStar(ctx, x, y, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function createLaceTexture() {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#faf7fe';
  ctx.fillRect(0, 0, W, H * 0.48);

  const count = 10;
  const step = W / count;
  for (let i = 0; i < count; i++) {
    const cx = (i + 0.5) * step;
    const cy = H * 0.48;
    ctx.fillStyle = '#faf7fe';
    ctx.beginPath();
    ctx.arc(cx, cy, step * 0.49, 0, Math.PI);
    ctx.fill();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy + step * 0.16, step * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.strokeStyle = '#d8cae9';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy + step * 0.16, step * 0.25, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

/**
 * High-res 1024x1024 Silk Stocking Texture with floral lace garter cuff & delicate sheen!
 */
export function createStockingTexture(variant = 'nurse_white') {
  const W = 1024;
  const H = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  if (variant === 'nurse_white') {
    // Pearlescent silky white stockings with delicate floral lace band + crimson satin ribbon!
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.12, '#faf8fe');
    grad.addColorStop(0.5, '#f2effa');
    grad.addColorStop(1.0, '#eae5f5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle woven silk vertical luster lines
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    for (let x = 0; x < W; x += 16) {
      ctx.fillRect(x, 0, 4, H);
    }

    // Intricate white lace garter cuff at top
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, 84);
    ctx.strokeStyle = '#d3bede';
    ctx.lineWidth = 5;
    for (let x = 0; x < W; x += 40) {
      ctx.beginPath();
      ctx.arc(x + 20, 72, 17, 0, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 20, 46, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Crisp crimson satin ribbon stripe woven into the white-stockings garter top!
    ctx.fillStyle = '#e02d58';
    ctx.fillRect(0, 22, W, 14);
    ctx.fillStyle = 'rgba(255, 220, 232, 0.6)';
    ctx.fillRect(0, 24, W, 3);
  } else if (variant === 'maid_dark') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0.0, '#31273d');
    grad.addColorStop(0.18, '#241c2f');
    grad.addColorStop(1.0, '#14101c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Delicate white Victorian lace garter top on Maid's sheer dark thigh-highs
    ctx.fillStyle = '#faf7ff';
    ctx.fillRect(0, 0, W, 76);
    ctx.strokeStyle = '#c4b1dc';
    ctx.lineWidth = 4;
    for (let x = 0; x < W; x += 36) {
      ctx.beginPath();
      ctx.arc(x + 18, 70, 15, 0, Math.PI);
      ctx.stroke();
    }
    ctx.fillStyle = '#c9264e';
    ctx.fillRect(0, 24, W, 10);
  } else {
    // Sleek matte obsidian Black JK over-the-knee socks with double ivory-white top stripes
    ctx.fillStyle = '#181521';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f2f0fa';
    ctx.fillRect(0, 26, W, 13);
    ctx.fillRect(0, 54, W, 13);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Tailored Victorian Maid Bodice Texture with princess seams & center front lace-up corset detail!
 */
export function createMaidBodiceTexture() {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1c1826';
  ctx.fillRect(0, 0, W, H);

  // Subtle velvet sheen & vertical princess tailoring seams
  ctx.strokeStyle = 'rgba(120, 102, 155, 0.35)';
  ctx.lineWidth = 3;
  for (const x of [W * 0.38, W * 0.44, W * 0.56, W * 0.62]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Front-center corset white eyelet panel + delicate crimson criss-cross ribbon lacing!
  const cx = W * 0.5;
  ctx.fillStyle = '#f6f3fc';
  ctx.fillRect(cx - 28, H * 0.15, 56, H * 0.68);
  ctx.strokeStyle = '#d9224e';
  ctx.lineWidth = 4;
  for (let y = H * 0.25; y < H * 0.78; y += 34) {
    ctx.beginPath();
    ctx.moveTo(cx - 20, y);
    ctx.lineTo(cx + 20, y + 26);
    ctx.moveTo(cx + 20, y);
    ctx.lineTo(cx - 20, y + 26);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tailored White Nurse Dress Texture with crisp princess seams & crimson piping!
 */
export function createNurseDressTexture() {
  const W = 512;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f7f4fc';
  ctx.fillRect(0, 0, W, H);

  // Tailored seam shading
  ctx.strokeStyle = 'rgba(182, 166, 206, 0.45)';
  ctx.lineWidth = 3;
  for (const x of [W * 0.38, W * 0.62]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Front placket subtle crimson edge piping
  const cx = W * 0.5;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx - 18, 0, 36, H);
  ctx.strokeStyle = 'rgba(220, 40, 82, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 18, 0, 36, H);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSailorCollarTexture() {
  const W = 512;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b1725';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#f4f2fc';
  ctx.fillRect(0, H - 46, W, 10);
  ctx.fillRect(0, H - 24, W, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createPleatedSkirtTexture(pleats = 28) {
  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1e1a2a';
  ctx.fillRect(0, 0, W, H);

  const step = W / pleats;
  for (let i = 0; i < pleats; i++) {
    const x = i * step;
    const g = ctx.createLinearGradient(x, 0, x + step, 0);
    g.addColorStop(0.0, '#0d0a15');
    g.addColorStop(0.24, '#2a243a');
    g.addColorStop(0.76, '#1c1828');
    g.addColorStop(1.0, '#090710');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, step + 1, H);
  }

  // Subtle classic crimson-gold academic hem accent
  ctx.fillStyle = '#dc1e48';
  ctx.fillRect(0, H - 22, W, 6);
  ctx.fillStyle = 'rgba(255, 232, 168, 0.38)';
  ctx.fillRect(0, H - 30, W, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createHypnoSpiralTexture() {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const c = S * 0.5;

  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(c, c);

  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 240);
  glow.addColorStop(0, 'rgba(255, 232, 130, 0.85)');
  glow.addColorStop(0.45, 'rgba(255, 52, 200, 0.55)');
  glow.addColorStop(0.85, 'rgba(180, 40, 255, 0.22)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 245, 0, Math.PI * 2);
  ctx.fill();

  for (let arm = 0; arm < 2; arm++) {
    ctx.strokeStyle = arm === 0 ? '#ffe580' : '#ff47d4';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 7.5; a += 0.1) {
      const r = (a / (Math.PI * 7.5)) * 228;
      const ang = a + arm * Math.PI;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMagicCircleTexture(primaryHex = '#e040fb', accentHex = '#ffd54f') {
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const c = S * 0.5;

  ctx.clearRect(0, 0, S, S);
  ctx.save();
  ctx.translate(c, c);

  const glow = ctx.createRadialGradient(0, 0, 40, 0, 0, 480);
  glow.addColorStop(0.0, 'rgba(224, 64, 251, 0.20)');
  glow.addColorStop(0.6, 'rgba(140, 40, 220, 0.12)');
  glow.addColorStop(0.9, 'rgba(224, 64, 251, 0.18)');
  glow.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 490, 0, Math.PI * 2);
  ctx.fill();

  const drawRing = (r, lw, color, dashed = false) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dashed ? [18, 12] : []);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  drawRing(465, 7, primaryHex);
  drawRing(442, 3, accentHex);
  drawRing(385, 5, primaryHex);
  drawRing(365, 3, accentHex, true);
  drawRing(245, 5, primaryHex);

  ctx.strokeStyle = primaryHex;
  ctx.lineWidth = 4;
  for (let k = 0; k < 2; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 4);
    const s = 385 / Math.SQRT2;
    ctx.strokeRect(-s, -s, s * 2, s * 2);
    ctx.restore();
  }

  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
