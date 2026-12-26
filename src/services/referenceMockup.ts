import {
  CD_SLOTS,
  getEffectiveSlotDims,
  type SlotId,
} from '../config/slots';
import type { PersistedSettings } from '../store/useMockupStore';

export interface GeneratedReferenceSlot {
  slotId: SlotId;
  blob: Blob;
  fileName: string;
  width: number;
  height: number;
}

export const REFERENCE_GUIDE_SETTINGS: Omit<PersistedSettings, 'transforms'> = {
  lidOpen: 0,
  discLift: 0,
  bookletSlide: 0,
  paperStock: 'silk',
  discInk: 'metallic',
  trayColor: 'clear',
  obiVariant: '15_105_30',
  roomPreset: 'studio',
  lightBrightness: 1.0,
  lightAngle: 0,
  autoRotate: false,
  exportScale: 2,
  activeSlot: 'front_cover',
};

const FONT_STACK = 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const BLEED_MAGENTA = '#ff2a85';
const OVERDRAW_PX = 1.5;

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode reference mockup canvas to PNG'));
      }
    }, 'image/png');
  });
}

function drawCropHairlines(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tx: number,
  ty: number,
  tw: number,
  th: number
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.5;
  const inset = 4;
  const len = Math.max(8, Math.min(tx, ty) - inset);

  // Top-left
  ctx.beginPath();
  ctx.moveTo(tx, Math.max(0, ty - inset - len));
  ctx.lineTo(tx, Math.max(0, ty - inset));
  ctx.moveTo(Math.max(0, tx - inset - len), ty);
  ctx.lineTo(Math.max(0, tx - inset), ty);
  // Top-right
  ctx.moveTo(tx + tw, Math.max(0, ty - inset - len));
  ctx.lineTo(tx + tw, Math.max(0, ty - inset));
  ctx.moveTo(Math.min(w, tx + tw + inset), ty);
  ctx.lineTo(Math.min(w, tx + tw + inset + len), ty);
  // Bottom-left
  ctx.moveTo(tx, Math.min(h, ty + th + inset));
  ctx.lineTo(tx, Math.min(h, ty + th + inset + len));
  ctx.moveTo(Math.max(0, tx - inset - len), ty + th);
  ctx.lineTo(Math.max(0, tx - inset), ty + th);
  // Bottom-right
  ctx.moveTo(tx + tw, Math.min(h, ty + th + inset));
  ctx.lineTo(tx + tw, Math.min(h, ty + th + inset + len));
  ctx.moveTo(Math.min(w, tx + tw + inset), ty + th);
  ctx.lineTo(Math.min(w, tx + tw + inset + len), ty + th);
  ctx.stroke();
  ctx.restore();
}

function drawSafeCornerMarks(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  tw: number,
  th: number,
  color: string,
  pad = 26,
  len = 16
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // TL
  ctx.moveTo(tx + pad, ty + pad + len);
  ctx.lineTo(tx + pad, ty + pad);
  ctx.lineTo(tx + pad + len, ty + pad);
  // TR
  ctx.moveTo(tx + tw - pad - len, ty + pad);
  ctx.lineTo(tx + tw - pad, ty + pad);
  ctx.lineTo(tx + tw - pad, ty + pad + len);
  // BL
  ctx.moveTo(tx + pad, ty + th - pad - len);
  ctx.lineTo(tx + pad, ty + th - pad);
  ctx.lineTo(tx + pad + len, ty + th - pad);
  // BR
  ctx.moveTo(tx + tw - pad - len, ty + th - pad);
  ctx.lineTo(tx + tw - pad, ty + th - pad);
  ctx.lineTo(tx + tw - pad, ty + th - pad - len);
  ctx.stroke();
  ctx.restore();
}

function makeSlotCanvas(
  slotId: SlotId,
  width: number,
  height: number,
  baseBg: string,
  drawFn: (
    ctx: CanvasRenderingContext2D,
    tx: number,
    ty: number,
    tw: number,
    th: number
  ) => void
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D context for reference mockup');
  }

  const dims = getEffectiveSlotDims(slotId, '15_105_30');
  const [trimW, trimH] = dims.trimMm;
  const bx = dims.bleedMm > 0 ? width * (dims.bleedMm / (trimW + dims.bleedMm * 2)) : 0;
  const by = dims.bleedMm > 0 ? height * (dims.bleedMm / (trimH + dims.bleedMm * 2)) : 0;
  const tw = width - bx * 2;
  const th = height - by * 2;

  if (dims.bleedMm > 0) {
    ctx.fillStyle = BLEED_MAGENTA;
    ctx.fillRect(0, 0, width, height);
    drawCropHairlines(ctx, width, height, bx, by, tw, th);
    // Overdraw base trim background by 1.5 px so linear filtering never pulls a magenta edge halo
    ctx.fillStyle = baseBg;
    ctx.fillRect(bx - OVERDRAW_PX, by - OVERDRAW_PX, tw + OVERDRAW_PX * 2, th + OVERDRAW_PX * 2);
  } else {
    ctx.fillStyle = baseBg;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  if (dims.bleedMm > 0) {
    ctx.beginPath();
    ctx.rect(bx - OVERDRAW_PX, by - OVERDRAW_PX, tw + OVERDRAW_PX * 2, th + OVERDRAW_PX * 2);
    ctx.clip();
  }
  drawFn(ctx, bx, by, tw, th);
  ctx.restore();

  return canvas;
}

function drawFrontCover(): HTMLCanvasElement {
  return makeSlotCanvas('front_cover', 1167, 1153, '#0c1220', (ctx, tx, ty, tw, th) => {
    const grad = ctx.createLinearGradient(
      tx - OVERDRAW_PX,
      ty - OVERDRAW_PX,
      tx + tw + OVERDRAW_PX,
      ty + th + OVERDRAW_PX
    );
    grad.addColorStop(0, '#0c1220');
    grad.addColorStop(0.5, '#1e325c');
    grad.addColorStop(1, '#c94326');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - OVERDRAW_PX, ty - OVERDRAW_PX, tw + OVERDRAW_PX * 2, th + OVERDRAW_PX * 2);

    // Subtle geometric center disc motif
    const cx = tx + tw * 0.52;
    const cy = ty + th * 0.54;
    const r = tw * 0.285;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.11)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Inner subtle hairline ring
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    drawSafeCornerMarks(ctx, tx, ty, tw, th, 'rgba(255, 255, 255, 0.38)', 30, 18);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Top micro spec line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = `600 21px ${FONT_STACK}`;
    ctx.fillText('FRONT COVER · 121 × 119.5 MM · 3MM BLEED', tx + tw * 0.5, ty + 62);

    // Primary display mark
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 124px ${FONT_STACK}`;
    ctx.fillText('SHIN SEKAI', tx + tw * 0.5, ty + th * 0.44);

    // Edition line
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.font = `600 32px ${FONT_STACK}`;
    ctx.fillText('SSN-003 · REFERENCE PROOF', tx + tw * 0.5, ty + th * 0.815);

    // Compact action footer
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.font = `600 19px ${FONT_STACK}`;
    ctx.fillText('CLICK SURFACE + CTRL+V  ·  OR DROP ARTWORK', tx + tw * 0.5, ty + th - 60);
  });
}

function drawFrontInside(): HTMLCanvasElement {
  return makeSlotCanvas('front_inside', 1167, 1153, '#f2ede4', (ctx, tx, ty, tw, th) => {
    drawSafeCornerMarks(ctx, tx, ty, tw, th, 'rgba(24, 29, 38, 0.25)', 30, 18);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(24, 29, 38, 0.56)';
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText('INSIDE COVER (2P) · 121 × 119.5 MM', tx + tw * 0.5, ty + 78);

    ctx.fillStyle = '#181d26';
    ctx.font = `800 108px ${FONT_STACK}`;
    ctx.fillText('INSIDE LID', tx + tw * 0.5, ty + th * 0.34);

    // Crisp terracotta rule
    ctx.fillStyle = '#c94326';
    ctx.fillRect(tx + tw * 0.14, ty + th * 0.45, tw * 0.72, 10);

    // Liner-note shortcut guide
    ctx.fillStyle = 'rgba(24, 29, 38, 0.52)';
    ctx.font = `700 20px ${FONT_STACK}`;
    ctx.fillText('KEYBOARD SHORTCUTS', tx + tw * 0.5, ty + th * 0.545);

    const shortcuts = [
      'SPACE — OPEN / CLOSE CASE',
      '1–5 — CAMERA PRESETS  ·  R — RESET',
      'H / TAB — TOGGLE CONTROLS  ·  A — SPIN',
      'CTRL+V — PASTE SLOT  ·  CTRL+S — SAVE PNG',
    ];
    ctx.fillStyle = '#181d26';
    ctx.font = `600 27px ${FONT_STACK}`;
    shortcuts.forEach((line, idx) => {
      ctx.fillText(line, tx + tw * 0.5, ty + th * (0.635 + idx * 0.072));
    });

    ctx.fillStyle = 'rgba(24, 29, 38, 0.42)';
    ctx.font = `600 19px ${FONT_STACK}`;
    ctx.fillText('SSN-003 · QUICK REFERENCE GUIDE', tx + tw * 0.5, ty + th - 60);
  });
}

function drawBookletInner(): HTMLCanvasElement {
  return makeSlotCanvas('booklet_inner', 2278, 1153, '#efe9dc', (ctx, tx, ty, tw, th) => {
    const midX = tx + tw * 0.5;

    // Left page (deep slate)
    ctx.fillStyle = '#1d293a';
    ctx.fillRect(tx - OVERDRAW_PX, ty - OVERDRAW_PX, tw * 0.5 + OVERDRAW_PX, th + OVERDRAW_PX * 2);

    // Right page (warm cream)
    ctx.fillStyle = '#efe9dc';
    ctx.fillRect(midX, ty - OVERDRAW_PX, tw * 0.5 + OVERDRAW_PX, th + OVERDRAW_PX * 2);

    drawSafeCornerMarks(ctx, tx, ty, tw, th, 'rgba(201, 67, 38, 0.45)', 30, 18);

    // Terracotta center fold rule
    ctx.save();
    ctx.strokeStyle = '#c94326';
    ctx.setLineDash([18, 12]);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(midX, ty - OVERDRAW_PX);
    ctx.lineTo(midX, ty + th + OVERDRAW_PX);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Left page P2
    const lx = tx + tw * 0.25;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText('INNER SPREAD · LEFT', lx, ty + 78);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 176px ${FONT_STACK}`;
    ctx.fillText('P2', lx, ty + th * 0.44);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.font = `700 40px ${FONT_STACK}`;
    ctx.fillText('LEFT PAGE · 121 MM', lx, ty + th * 0.625);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillText('SLIDE BOOKLET TO INSPECT', lx, ty + th * 0.725);

    // Right page P3
    const rx = tx + tw * 0.75;
    ctx.fillStyle = 'rgba(24, 29, 38, 0.52)';
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText('INNER SPREAD · RIGHT', rx, ty + 78);

    ctx.fillStyle = '#181d26';
    ctx.font = `800 176px ${FONT_STACK}`;
    ctx.fillText('P3', rx, ty + th * 0.44);

    ctx.fillStyle = '#181d26';
    ctx.font = `700 40px ${FONT_STACK}`;
    ctx.fillText('RIGHT PAGE · 121 MM', rx, ty + th * 0.625);

    ctx.fillStyle = 'rgba(24, 29, 38, 0.58)';
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillText('BOOKLET SPREAD · 242 × 119.5 MM', rx, ty + th * 0.725);
  });
}

function drawBackInlay(): HTMLCanvasElement {
  return makeSlotCanvas('back_inlay', 1433, 1135, '#10141c', (ctx, tx, ty, tw, th) => {
    const spineW = tw * (6 / 150);

    // Terracotta 6 mm spine strips (oversized outward to prevent bleed hairline)
    ctx.fillStyle = '#c94326';
    ctx.fillRect(tx - OVERDRAW_PX, ty - OVERDRAW_PX, spineW + OVERDRAW_PX, th + OVERDRAW_PX * 2);
    ctx.fillRect(tx + tw - spineW, ty - OVERDRAW_PX, spineW + OVERDRAW_PX, th + OVERDRAW_PX * 2);

    // Subtle dashed fold guides along both 6 mm spine boundaries
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.setLineDash([12, 10]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx + spineW, ty - OVERDRAW_PX);
    ctx.lineTo(tx + spineW, ty + th + OVERDRAW_PX);
    ctx.moveTo(tx + tw - spineW, ty - OVERDRAW_PX);
    ctx.lineTo(tx + tw - spineW, ty + th + OVERDRAW_PX);
    ctx.stroke();
    ctx.restore();

    // Rotated spine typography matching jewel-case.glb UV orientation
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 26px ${FONT_STACK}`;

    ctx.save();
    ctx.translate(tx + spineW * 0.5, ty + th * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('SSN-003   RIGHT SPINE   6MM', 0, 0);
    ctx.restore();

    ctx.save();
    ctx.translate(tx + tw - spineW * 0.5, ty + th * 0.5);
    ctx.rotate(Math.PI / 2);
    ctx.fillText('SSN-003   LEFT SPINE   6MM', 0, 0);
    ctx.restore();

    // Main back panel header & spec guide tracklist
    const cx = tx + tw * 0.5;
    ctx.fillStyle = 'rgba(230, 232, 238, 0.58)';
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText('BACK INLAY + SPINES · 6 + 138 + 6 × 117.5 MM', cx, ty + 84);

    ctx.fillStyle = '#f4f5f8';
    ctx.font = `800 94px ${FONT_STACK}`;
    ctx.fillText('TRACK LIST', cx, ty + th * 0.27);

    ctx.fillStyle = '#c94326';
    ctx.fillRect(cx - 190, ty + th * 0.355, 380, 5);

    const tracks = [
      '01  FRONT COVER — 121 × 119.5 MM',
      '02  BOOKLET SPREAD — 242 × 119.5 MM',
      '03  BACK & TRAY — 150 × 117.5 MM',
      '04  DISC LABEL — Ø120 MM (PRINT Ø42–118)',
      '05  OBI STRIP — 15/15 · 15/30 · 30/30',
    ];
    ctx.textAlign = 'left';
    ctx.font = `600 31px ${FONT_STACK}`;
    const startX = tx + tw * 0.16;
    tracks.forEach((line, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#f0f2f7' : 'rgba(240, 242, 247, 0.78)';
      ctx.fillText(line, startX, ty + th * (0.455 + idx * 0.088));
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(230, 232, 238, 0.44)';
    ctx.font = `600 20px ${FONT_STACK}`;
    ctx.fillText('SHIN SEKAI  ·  SSN-003  ·  3MM BLEED AUTO-TRIMMED', cx, ty + th - 64);
  });
}

function drawTrayInsert(): HTMLCanvasElement {
  return makeSlotCanvas('tray_insert', 1433, 1135, '#154346', (ctx, tx, ty, tw, th) => {
    const hubX = tx + tw * 0.557;
    const hubY = ty + th * 0.5;

    // Concentric ripple rings aligned behind the offset CD spindle hub
    ctx.strokeStyle = 'rgba(244, 237, 226, 0.30)';
    ctx.lineWidth = 6;
    for (let r = 95; r <= 560; r += 72) {
      ctx.beginPath();
      ctx.arc(hubX, hubY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(244, 237, 226, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(hubX, hubY, 155, 0, Math.PI * 2);
    ctx.stroke();

    drawSafeCornerMarks(ctx, tx, ty, tw, th, 'rgba(244, 237, 226, 0.36)', 30, 18);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(244, 237, 226, 0.68)';
    ctx.font = `600 22px ${FONT_STACK}`;
    ctx.fillText('TRAY INSERT · 150 × 117.5 MM', tx + tw * 0.5, ty + 84);

    ctx.fillStyle = '#f4ede2';
    ctx.font = `800 88px ${FONT_STACK}`;
    ctx.fillText('UNDER-DISC ART', tx + tw * 0.5, ty + th * 0.36);

    ctx.fillStyle = 'rgba(244, 237, 226, 0.85)';
    ctx.font = `600 28px ${FONT_STACK}`;
    ctx.fillText('VISIBLE THROUGH CLEAR TRAY · LIFT DISC', tx + tw * 0.5, ty + th * 0.72);
  });
}

function drawCdDisc(): HTMLCanvasElement {
  return makeSlotCanvas('cd_disc', 1100, 1100, '#14171f', (ctx, _tx, _ty, tw, th) => {
    const cx = tw * 0.5;
    const cy = th * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, tw * 0.16, cx, cy, tw * 0.5);
    grad.addColorStop(0, '#eef2f7');
    grad.addColorStop(0.32, '#dce3ec');
    grad.addColorStop(0.55, '#192130');
    grad.addColorStop(1, '#c94326');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, tw * 0.498, 0, Math.PI * 2);
    ctx.fill();

    // Bright printable band for dramatic White vs Metal ink toggle contrast
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx, cy, tw * 0.36, 0, Math.PI * 2);
    ctx.arc(cx, cy, tw * 0.25, 0, Math.PI * 2, true);
    ctx.fill();

    // Delicate Ø42 mm & Ø118 mm printable zone guide rings
    ctx.save();
    ctx.strokeStyle = 'rgba(24, 29, 38, 0.32)';
    ctx.setLineDash([8, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, tw * (42 / 120) * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.beginPath();
    ctx.arc(cx, cy, tw * (118 / 120) * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#11141c';
    ctx.font = `800 56px ${FONT_STACK}`;
    ctx.fillText('SHIN SEKAI', cx, cy - tw * 0.305);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 38px ${FONT_STACK}`;
    ctx.fillText('COMPACT DISC', cx, cy + tw * 0.41);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText('Ø120 MM · PRINT Ø42–118', cx, cy + tw * 0.452);
  });
}

function drawObiStrip(): HTMLCanvasElement {
  return makeSlotCanvas('obi_strip', 565, 1157, '#f9f6f0', (ctx, tx, ty, tw, th) => {
    const bw = tw * (15 / 55.5);
    const sw = tw * (10.5 / 55.5);
    const fw = tw * (30 / 55.5);

    // Back flap (15 mm)
    ctx.fillStyle = '#eae4d6';
    ctx.fillRect(tx - OVERDRAW_PX, ty - OVERDRAW_PX, bw + OVERDRAW_PX, th + OVERDRAW_PX * 2);

    // Spine wrap (10.5 mm)
    ctx.fillStyle = '#c94326';
    ctx.fillRect(tx + bw, ty - OVERDRAW_PX, sw, th + OVERDRAW_PX * 2);

    // Front flap (30 mm)
    ctx.fillStyle = '#f9f6f0';
    ctx.fillRect(tx + bw + sw, ty - OVERDRAW_PX, fw + OVERDRAW_PX, th + OVERDRAW_PX * 2);

    // Subtle fold hairlines
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 20, 28, 0.22)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx + bw, ty - OVERDRAW_PX);
    ctx.lineTo(tx + bw, ty + th + OVERDRAW_PX);
    ctx.moveTo(tx + bw + sw, ty - OVERDRAW_PX);
    ctx.lineTo(tx + bw + sw, ty + th + OVERDRAW_PX);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Back flap text
    ctx.fillStyle = '#10141c';
    ctx.font = `800 30px ${FONT_STACK}`;
    ctx.fillText('BACK', tx + bw * 0.5, ty + 96);
    ctx.fillStyle = 'rgba(16, 20, 28, 0.55)';
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText('15MM', tx + bw * 0.5, ty + 132);

    // Spine text
    ctx.save();
    ctx.translate(tx + bw + sw * 0.5, ty + th * 0.5);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 38px ${FONT_STACK}`;
    ctx.fillText('SSN-003   OBI SPINE', 0, 0);
    ctx.restore();

    // Front flap typography
    const frontCx = tx + bw + sw + fw * 0.5;
    ctx.fillStyle = '#10141c';
    ctx.font = `800 50px ${FONT_STACK}`;
    ctx.fillText('SHIN', frontCx, ty + 138);
    ctx.fillText('SEKAI', frontCx, ty + 194);

    ctx.fillStyle = 'rgba(16, 20, 28, 0.50)';
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText('OBI 15/30', frontCx, ty + 244);

    ctx.fillStyle = 'rgba(16, 20, 28, 0.14)';
    ctx.fillRect(frontCx - fw * 0.30, ty + 286, fw * 0.60, 2);

    ctx.fillStyle = '#c94326';
    ctx.font = `700 36px ${FONT_STACK}`;
    ctx.fillText('¥2,800', frontCx, ty + th - 98);

    ctx.fillStyle = 'rgba(16, 20, 28, 0.45)';
    ctx.font = `600 15px ${FONT_STACK}`;
    ctx.fillText('REFERENCE STRIP', frontCx, ty + th - 58);
  });
}

const SLOT_GENERATORS: Array<{
  slotId: SlotId;
  fileName: string;
  draw: () => HTMLCanvasElement;
}> = [
  { slotId: 'front_cover', fileName: '01_front_cover.png', draw: drawFrontCover },
  { slotId: 'front_inside', fileName: '02_inside_lid.png', draw: drawFrontInside },
  { slotId: 'booklet_inner', fileName: '03_booklet_spread.png', draw: drawBookletInner },
  { slotId: 'back_inlay', fileName: '04_back_inlay.png', draw: drawBackInlay },
  { slotId: 'tray_insert', fileName: '05_tray_insert.png', draw: drawTrayInsert },
  { slotId: 'cd_disc', fileName: '06_cd_disc.png', draw: drawCdDisc },
  { slotId: 'obi_strip', fileName: '07_obi_15_30.png', draw: drawObiStrip },
];

export async function generateReferenceGuideSlots(): Promise<GeneratedReferenceSlot[]> {
  const results = await Promise.all(
    SLOT_GENERATORS.map(async ({ slotId, fileName, draw }) => {
      const canvas = draw();
      const blob = await canvasToPngBlob(canvas);
      return {
        slotId,
        blob,
        fileName,
        width: canvas.width,
        height: canvas.height,
      };
    })
  );

  // Preserve canonical slot order
  return CD_SLOTS.map((spec) => results.find((r) => r.slotId === spec.id)!);
}
