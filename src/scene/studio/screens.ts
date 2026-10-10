import { canvasFont, palette } from '../../config/tokens';
import { projects } from '../../data/projects';
import { categoryLabels, skills } from '../../data/skills';
import { ltr, roundRect, rtl, wrapText } from '../../lib/canvas';
import { categoryColors } from '../SkillsBoard';

/** محتوى الشاشة الوسطى عند المرور على مهارة في لوحة المهارات (أو محرر كود توضيحي بلا مهارة). */
const { forest, wheat, charcoal, umber } = palette;

export function drawSkillScreen(ctx: CanvasRenderingContext2D, w: number, h: number, skillId: string | null) {
  ctx.fillStyle = charcoal.deep;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = forest.deep;
  ctx.globalAlpha = 0.55;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(237,235,224,0.06)';
  ctx.fillRect(0, 0, w, 56);
  [umber.light, wheat.base, forest.light].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(34 + i * 30, 28, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  const skill = skills.find((s) => s.id === skillId);
  if (!skill) {
    // محرر كود توضيحي
    ltr(ctx);
    ctx.font = canvasFont(500, 24);
    ctx.fillStyle = 'rgba(237,235,224,0.5)';
    ctx.fillText('portfolio.tsx', 140, 37);
    const colors = [forest.light, wheat.base, wheat.light, umber.light, 'rgba(237,235,224,0.35)'];
    let k = 7;
    for (let line = 0; line < 12; line++) {
      const indent = [0, 1, 2, 2, 3, 3, 2, 1, 1, 2, 1, 0][line] * 46;
      ctx.fillStyle = 'rgba(237,235,224,0.25)';
      ctx.fillText(String(line + 1).padStart(2, ' '), 30, 112 + line * 38);
      let x = 90 + indent;
      for (let seg = 0; seg < 2 + (line % 3); seg++) {
        k = (k * 31 + 17) % 97;
        const len = 50 + (k % 5) * 34;
        ctx.fillStyle = colors[(k + seg) % colors.length];
        roundRect(ctx, x, 96 + line * 38, len, 16, 8);
        ctx.fill();
        x += len + 16;
      }
    }
    rtl(ctx);
    ctx.fillStyle = wheat.base;
    ctx.font = canvasFont(700, 40);
    ctx.fillText('مرّر فوق أي مهارة على اللوحة', w - 44, h - 78);
    ctx.fillStyle = 'rgba(237,235,224,0.6)';
    ctx.font = canvasFont(400, 28);
    ctx.fillText('لعرض تفاصيلها والمشاريع التي استُخدمت فيها', w - 44, h - 34);
    return;
  }

  ctx.fillStyle = categoryColors[skill.category];
  ctx.fillRect(0, 56, 14, h - 56);
  rtl(ctx);
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 30);
  ctx.fillText(categoryLabels[skill.category], w - 50, 122);
  ltr(ctx);
  ctx.textAlign = 'right';
  ctx.fillStyle = charcoal.white;
  ctx.font = canvasFont(700, 108);
  ctx.fillText(skill.name, w - 50, 240, w - 320);
  ctx.textAlign = 'left';
  ctx.fillStyle = wheat.light;
  ctx.font = canvasFont(700, 92);
  ctx.fillText(`${skill.level}%`, 56, 236);

  ctx.fillStyle = 'rgba(237,235,224,0.14)';
  roundRect(ctx, 56, 282, w - 106, 16, 8);
  ctx.fill();
  ctx.fillStyle = wheat.base;
  // الشريط يمتلئ من اليمين كما في الواجهات العربية
  const bar = ((w - 106) * skill.level) / 100;
  roundRect(ctx, w - 50 - bar, 282, bar, 16, 8);
  ctx.fill();

  rtl(ctx);
  ctx.fillStyle = 'rgba(237,235,224,0.88)';
  ctx.font = canvasFont(400, 36);
  const y = wrapText(ctx, skill.note, w - 50, 378, w - 110, 54, 2);
  const used = projects.filter((p) => p.tech.includes(skill.name));
  ctx.fillStyle = wheat.base;
  ctx.font = canvasFont(500, 28);
  ctx.fillText(used.length ? 'مستخدمة في' : 'مهارة داعمة في معظم المشاريع', w - 50, y + 46);
  let cx = w - 50;
  ctx.font = canvasFont(500, 28);
  used.slice(0, 4).forEach((p) => {
    const cw = ctx.measureText(p.name).width + 44;
    if (cx - cw < 40) return;
    ctx.fillStyle = 'rgba(66,129,119,0.35)';
    roundRect(ctx, cx - cw, y + 70, cw, 56, 28);
    ctx.fill();
    ctx.fillStyle = wheat.light;
    ctx.fillText(p.name, cx - 22, y + 108);
    cx -= cw + 14;
  });
}

/** صفوف لوحة المفاتيح كما في build_studio.py: [العرض بوحدة المفتاح، الرمز اللاتيني، الحرف العربي]. */
type Key = [number, string, string?];
const keyRows: Key[][] = [
  [[1, 'Esc'], [1, '1', '١'], [1, '2', '٢'], [1, '3', '٣'], [1, '4', '٤'], [1, '5', '٥'], [1, '6', '٦'], [1, '7', '٧'], [1, '8', '٨'], [1, '9', '٩'], [1, '0', '٠'], [1, '-'], [1, '='], [1, '⌫'], [1, 'Del']],
  [[1.5, 'Tab'], [1, 'Q', 'ض'], [1, 'W', 'ص'], [1, 'E', 'ث'], [1, 'R', 'ق'], [1, 'T', 'ف'], [1, 'Y', 'غ'], [1, 'U', 'ع'], [1, 'I', 'ه'], [1, 'O', 'خ'], [1, 'P', 'ح'], [1, '[', 'ج'], [1, ']', 'د'], [1.5, '|']],
  [[1.75, 'Caps'], [1, 'A', 'ش'], [1, 'S', 'س'], [1, 'D', 'ي'], [1, 'F', 'ب'], [1, 'G', 'ل'], [1, 'H', 'ا'], [1, 'J', 'ت'], [1, 'K', 'ن'], [1, 'L', 'م'], [1, ';', 'ك'], [1, "'", 'ط'], [2.25, 'Enter']],
  [[2.25, 'Shift'], [1, 'Z', 'ئ'], [1, 'X', 'ء'], [1, 'C', 'ؤ'], [1, 'V', 'ر'], [1, 'B', 'لا'], [1, 'N', 'ى'], [1, 'M', 'ة'], [1, ',', 'و'], [1, '.', 'ز'], [1, '/', 'ظ'], [2.75, 'Shift']],
  [[1.25, 'Ctrl'], [1.25, 'Win'], [1.25, 'Alt'], [6.25, ''], [1.25, 'Alt'], [1.25, 'Fn'], [1.25, '☰'], [1.25, 'Ctrl']],
];

/** نقوش المفاتيح على خلفية شفافة: لوحة واحدة تغطي أغطية المفاتيح كلها (15 × 5 وحدات). */
export function drawKeyLegends(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const u = w / 15;
  ctx.clearRect(0, 0, w, h);
  ctx.textBaseline = 'middle';
  keyRows.forEach((row, r) => {
    let x = 0;
    row.forEach(([width, latin, arabic], c) => {
      const accent = (r === 0 && c === 0) || (r === 2 && c === row.length - 1);
      const dark = !accent && width !== 1 && width < 6;
      ctx.fillStyle = dark ? wheat.light : charcoal.deep;
      const cx = x + (width * u) / 2;
      const cy = (r + 0.5) * (h / 5);
      ltr(ctx);
      if (arabic) {
        ctx.textAlign = 'left';
        ctx.font = canvasFont(700, u * 0.33);
        ctx.fillText(latin, cx - u * 0.32, cy - u * 0.14);
        ctx.textAlign = 'right';
        ctx.font = canvasFont(700, u * 0.32);
        ctx.fillText(arabic, cx + u * 0.32, cy + u * 0.15);
      } else {
        ctx.textAlign = 'center';
        ctx.font = canvasFont(700, u * (latin.length > 1 ? 0.23 : 0.34));
        ctx.fillText(latin, cx, cy);
      }
      x += width * u;
    });
  });
}
