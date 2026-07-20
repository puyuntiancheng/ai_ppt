import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const outputDir = path.join(process.cwd(), 'public', 'template-assets');
const artworks = [
  ['business', 'business-report.png'],
  ['product', 'product-proposal.png'],
  ['education', 'education-course.png']
] as const;

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });

try {
  for (const [kind, file] of artworks) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
    await page.setContent('<canvas width="1200" height="1200"></canvas>');
    await page.addScriptTag({ content: 'globalThis.__name = (target) => target;' });
    await page.evaluate((artworkKind) => {
      const canvas = document.querySelector('canvas')!;
      const ctx = canvas.getContext('2d')!;

      function roundRect(x: number, y: number, w: number, h: number, radius: number) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, radius);
      }

      function fillRoundRect(
        x: number,
        y: number,
        w: number,
        h: number,
        radius: number,
        fill: string
      ) {
        roundRect(x, y, w, h, radius);
        ctx.fillStyle = fill;
        ctx.fill();
      }

      function line(x1: number, y1: number, x2: number, y2: number, color: string, width = 4) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }

      function shadow(color: string, blur: number, x = 0, y = 0) {
        ctx.shadowColor = color;
        ctx.shadowBlur = blur;
        ctx.shadowOffsetX = x;
        ctx.shadowOffsetY = y;
      }

      function clearShadow() {
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
      }

      if (artworkKind === 'business') {
        ctx.fillStyle = '#0b1530';
        ctx.fillRect(0, 0, 1200, 1200);
        const glow = ctx.createRadialGradient(970, 150, 10, 970, 150, 520);
        glow.addColorStop(0, '#2563ebaa');
        glow.addColorStop(1, '#2563eb00');
        ctx.fillStyle = glow;
        ctx.fillRect(400, 0, 800, 700);

        for (let i = 0; i < 18; i += 1) {
          line(0, i * 72, 1200, i * 72, '#60a5fa18', 2);
          line(i * 72, 0, i * 72, 1200, '#60a5fa18', 2);
        }

        ctx.save();
        ctx.translate(115, 205);
        ctx.rotate(-0.055);
        shadow('#020617aa', 70, 0, 35);
        fillRoundRect(0, 0, 850, 690, 34, '#13254b');
        clearShadow();
        line(0, 105, 850, 105, '#93c5fd44', 3);
        ['#60a5fa', '#22d3ee', '#dbeafe'].forEach((color, index) => {
          ctx.beginPath();
          ctx.arc(48 + index * 35, 53, 10, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
        });
        fillRoundRect(600, 42, 185, 20, 10, '#dbeafe33');
        [0, 1, 2].forEach((index) => {
          fillRoundRect(45 + index * 250, 145, 215, 95, 18, '#1e3a68');
          fillRoundRect(68 + index * 250, 170, 112, 14, 7, '#93c5fd55');
          fillRoundRect(68 + index * 250, 202, 75, 22, 8, '#60a5fa');
        });
        fillRoundRect(45, 275, 760, 355, 24, '#0e1e3d');
        for (let i = 1; i < 5; i += 1) {
          line(45, 275 + i * 70, 805, 275 + i * 70, '#93c5fd18', 2);
        }
        const heights = [90, 150, 120, 220, 185, 280];
        heights.forEach((height, index) => {
          const barGradient = ctx.createLinearGradient(0, 570 - height, 0, 590);
          barGradient.addColorStop(0, '#67e8f9');
          barGradient.addColorStop(1, '#2563eb');
          fillRoundRect(90 + index * 72, 590 - height, 42, height, 12, barGradient as unknown as string);
        });
        const points = [[560, 540], [610, 490], [660, 505], [715, 400], [770, 350]];
        ctx.beginPath();
        points.forEach(([x, y], index) => (index ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 10;
        ctx.stroke();
        points.forEach(([x, y]) => {
          ctx.beginPath();
          ctx.arc(x, y, 12, 0, Math.PI * 2);
          ctx.fillStyle = '#dbeafe';
          ctx.fill();
        });
        ctx.restore();

        shadow('#020617aa', 45, 0, 25);
        ctx.beginPath();
        ctx.arc(1000, 215, 130, 0, Math.PI * 2);
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = 42;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(1000, 215, 130, -1.2, 0.55);
        ctx.strokeStyle = '#67e8f9';
        ctx.lineWidth = 42;
        ctx.stroke();
        clearShadow();
        fillRoundRect(820, 925, 310, 155, 24, '#164e63dd');
        [50, 82, 108].forEach((height, index) =>
          fillRoundRect(855 + index * 88, 1045 - height, 58, height, 10, '#67e8f9')
        );
      } else if (artworkKind === 'product') {
        ctx.fillStyle = '#e8fbff';
        ctx.fillRect(0, 0, 1200, 1200);
        for (let i = 0; i < 20; i += 1) {
          line(0, i * 64, 1200, i * 64, '#0891b210', 2);
          line(i * 64, 0, i * 64, 1200, '#0891b210', 2);
        }
        ctx.beginPath();
        ctx.arc(1050, 120, 420, 0, Math.PI * 2);
        ctx.fillStyle = '#cffafe';
        ctx.fill();

        ctx.save();
        ctx.translate(315, 95);
        ctx.rotate(0.11);
        shadow('#0e749055', 75, 0, 50);
        fillRoundRect(0, 0, 555, 1000, 78, '#0f172a');
        clearShadow();
        fillRoundRect(25, 25, 505, 950, 58, '#f8fafc');
        fillRoundRect(220, 40, 120, 30, 18, '#020617');
        fillRoundRect(65, 115, 66, 66, 20, '#0891b2');
        fillRoundRect(155, 137, 220, 22, 12, '#164e6330');
        const heroGradient = ctx.createLinearGradient(65, 220, 460, 510);
        heroGradient.addColorStop(0, '#0891b2');
        heroGradient.addColorStop(1, '#22d3ee');
        roundRect(65, 220, 425, 310, 32);
        ctx.fillStyle = heroGradient;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(410, 385, 105, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff66';
        ctx.lineWidth = 35;
        ctx.stroke();
        [0, 1, 2].forEach((index) =>
          fillRoundRect(65 + index * 145, 565, 130, 125, 20, index === 1 ? '#a5f3fc' : '#cffafe')
        );
        [0, 1, 2].forEach((index) =>
          fillRoundRect(65, 750 + index * 58, 390 - index * 75, 20, 10, '#0e749028')
        );
        ctx.restore();

        shadow('#0e749033', 55, 0, 25);
        ctx.save();
        ctx.translate(65, 190);
        ctx.rotate(-0.13);
        fillRoundRect(0, 0, 365, 275, 32, '#ffffffee');
        fillRoundRect(38, 38, 88, 88, 24, '#0891b2');
        [0, 1, 2].forEach((index) =>
          fillRoundRect(38, 165 + index * 28, 250 - index * 45, 16, 8, '#164e6330')
        );
        ctx.restore();
        clearShadow();
        ctx.save();
        ctx.translate(820, 855);
        ctx.rotate(0.12);
        fillRoundRect(0, 0, 315, 250, 30, '#ffffffee');
        ctx.beginPath();
        ctx.arc(158, 145, 72, 0, Math.PI * 2);
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 30;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(158, 145, 72, -1.3, 0.5);
        ctx.strokeStyle = '#0e7490';
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = '#f3fff7';
        ctx.fillRect(0, 0, 1200, 1200);
        for (let y = 24; y < 1200; y += 48) {
          for (let x = 24; x < 1200; x += 48) {
            ctx.beginPath();
            ctx.arc(x, y, 2, 0, Math.PI * 2);
            ctx.fillStyle = '#16a34a22';
            ctx.fill();
          }
        }
        ctx.beginPath();
        ctx.arc(1050, 95, 360, 0, Math.PI * 2);
        ctx.fillStyle = '#dcfce7';
        ctx.fill();
        shadow('#14532d44', 70, 0, 45);
        fillRoundRect(65, 875, 1070, 220, 52, '#14532d');
        clearShadow();

        ctx.save();
        ctx.translate(125, 325);
        ctx.rotate(-0.045);
        shadow('#14532d33', 50, 0, 35);
        fillRoundRect(0, 0, 450, 520, 36, '#ffffff');
        fillRoundRect(450, 0, 450, 520, 36, '#ffffff');
        clearShadow();
        line(450, 22, 450, 495, '#86efac', 10);
        [0, 1, 2].forEach((index) => {
          fillRoundRect(55, 75 + index * 45, 285 - index * 42, 18, 9, '#16653425');
          fillRoundRect(505, 75 + index * 45, 285 - index * 42, 18, 9, '#16653425');
        });
        const tileGradient = ctx.createLinearGradient(0, 0, 240, 180);
        tileGradient.addColorStop(0, '#16a34a');
        tileGradient.addColorStop(1, '#4ade80');
        roundRect(55, 255, 240, 175, 25);
        ctx.fillStyle = tileGradient;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(695, 345, 88, 0, Math.PI * 2);
        ctx.strokeStyle = '#86efac';
        ctx.lineWidth = 32;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(695, 345, 88, -1.4, 0.35);
        ctx.strokeStyle = '#16a34a';
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(845, 175);
        ctx.rotate(0.12);
        shadow('#14532d28', 45, 0, 25);
        fillRoundRect(0, 0, 300, 285, 32, '#ffffffee');
        clearShadow();
        ctx.beginPath();
        ctx.arc(68, 70, 45, 0, Math.PI * 2);
        ctx.fillStyle = '#16a34a';
        ctx.fill();
        [0, 1, 2].forEach((index) =>
          fillRoundRect(40, 155 + index * 34, 210 - index * 42, 17, 9, '#16653428')
        );
        ctx.restore();
        ctx.beginPath();
        ctx.arc(1010, 925, 120, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(1010, 925, 92, 0, Math.PI * 2);
        ctx.strokeStyle = '#bbf7d0';
        ctx.lineWidth = 38;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(1010, 925, 92, -1.5, 0.7);
        ctx.strokeStyle = '#16a34a';
        ctx.stroke();
      }
    }, kind);
    await page.locator('canvas').screenshot({ path: path.join(outputDir, file) });
    await page.close();
  }
} finally {
  await browser.close();
}
