/**
 * PlatyPi OS 1.1 — Publication-Grade PDF User Manual Builder
 *
 * Uses PDFKit to render a styled, searchable, printable US Letter PDF manual
 * with a dark Outback Chrome cover page, Firmware Crest artwork, real page-number
 * Table of Contents, chapter banner pages/headers, zebra-striped multi-page tables,
 * callout boxes, dark monospace code blocks, running headers/footers, and Page X of Y.
 */

import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import {
  MANUAL_CHAPTERS,
  MANUAL_SUBTITLE,
  MANUAL_TITLE,
  MANUAL_VERSION,
  type ManualBlock,
  type ManualChapter,
  type ManualTable,
} from './userManualContent.ts';

const PAGE_W = 612;
const PAGE_H = 792;
const MARGIN_X = 44;
const MARGIN_TOP = 54;
const MARGIN_BOTTOM = 48;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const MAX_Y = PAGE_H - MARGIN_BOTTOM;

const COLORS = {
  darkBg: '#0B1117',
  darkSurface: '#131C26',
  darkBorder: '#243447',
  ochre: '#D95326',
  teal: '#0D9488',
  tealBright: '#5EEAD4',
  ink: '#1E293B',
  inkStrong: '#0F172A',
  muted: '#64748B',
  border: '#CBD5E1',
  borderLight: '#E2E8F0',
  zebra: '#F8FAFC',
  tableHeader: '#0F172A',
  tipBg: '#ECFEFF',
  tipBorder: '#0D9488',
  cautionBg: '#FFF7ED',
  cautionBorder: '#D95326',
  safetyBg: '#F0FDF4',
  safetyBorder: '#15803D',
  codeBg: '#0F172A',
  codeText: '#E2E8F0',
  white: '#FFFFFF',
};

/**
 * Normalizes characters outside PDF built-in WinAnsi encoding (Helvetica / Courier)
 * so arrows, emojis, or special symbols never render as garbled glyphs.
 */
function cleanText(raw: string): string {
  return String(raw ?? '')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u2194/g, '<->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2248/g, '~')
    .replace(/\u00d7/g, 'x')
    .replace(/\u2011/g, '-')
    .replace(/\u2010/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA1-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '');
}

function resolveLogoPath(rootDir?: string): string | null {
  const base = rootDir || process.cwd();
  const candidates = [
    path.join(base, 'src', 'assets', 'images', 'platypi_firmware_logo_1796663874803.jpg'),
    path.join(base, 'public', 'pwa-512x512.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

export interface BuildUserManualPdfOptions {
  rootDir?: string;
  generatedDate?: string;
}

export async function buildUserManualPdfBuffer(
  options: BuildUserManualPdfOptions = {}
): Promise<Buffer> {
  const generatedDate =
    options.generatedDate ||
    new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  const logoPath = resolveLogoPath(options.rootDir);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margin: 0,
      bufferPages: true,
      autoFirstPage: true,
      info: {
        Title: `${MANUAL_TITLE} — ${MANUAL_SUBTITLE}`,
        Author: 'PlatyPi OS Project',
        Subject: 'Comprehensive User Manual covering all 6 workspaces, 20 views, 8 cyber companions, 64 tools, hardware drivers, and multi-platform installers.',
        Keywords: 'PlatyPi OS, cybersecurity, RF, SDR, BLE, Kali, Parrot, Windows USB, Raspberry Pi 5, Android APK, user manual',
        Creator: 'PlatyPi OS PDF Builder',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    // -----------------------------------------------------------------------
    // 1. COVER PAGE (Page index 0)
    // -----------------------------------------------------------------------
    drawCoverPage(doc, logoPath, generatedDate);

    // -----------------------------------------------------------------------
    // 2. RESERVE TOC PAGE(S) (Page index 1)
    // -----------------------------------------------------------------------
    const tocPageIndex = 1;
    doc.addPage({ size: 'LETTER', margin: 0 });
    // Placeholder — drawn in second pass once chapter page numbers are known.

    // -----------------------------------------------------------------------
    // 3. CONTENT CHAPTERS
    // -----------------------------------------------------------------------
    const chapterPageNumbers: Array<{ chapter: ManualChapter; pageNumber: number }> = [];
    const pageChapterTitles = new Map<number, string>();
    let currentY = MARGIN_TOP;
    let activeChapterLabel = 'Contents';

    const startNewContentPage = () => {
      doc.addPage({ size: 'LETTER', margin: 0 });
      const range = doc.bufferedPageRange();
      pageChapterTitles.set(range.start + range.count - 1, activeChapterLabel);
      currentY = MARGIN_TOP;
    };

    // Helper that starts a new page and records active chapter label for running headers.

    for (const chapter of MANUAL_CHAPTERS) {
      activeChapterLabel = `${chapter.number}  |  ${cleanText(chapter.title)}`;
      startNewContentPage();
      const range = doc.bufferedPageRange();
      const currentPageIdx = range.start + range.count - 1;
      chapterPageNumbers.push({ chapter, pageNumber: currentPageIdx + 1 });

      currentY = drawChapterBanner(doc, chapter, currentY);

      for (const block of chapter.blocks) {
        currentY = renderBlock(doc, block, currentY, () => {
          startNewContentPage();
          return currentY;
        });
      }
    }

    // -----------------------------------------------------------------------
    // 4. SECOND PASS: FILL IN TABLE OF CONTENTS
    // -----------------------------------------------------------------------
    doc.switchToPage(tocPageIndex);
    drawTableOfContents(doc, chapterPageNumbers, generatedDate);

    // -----------------------------------------------------------------------
    // 5. SECOND PASS: RUNNING HEADERS & FOOTERS ON ALL PAGES EXCEPT COVER
    // -----------------------------------------------------------------------
    const totalRange = doc.bufferedPageRange();
    const totalPages = totalRange.count;

    for (let i = 1; i < totalPages; i++) {
      doc.switchToPage(i);
      const isToc = i === tocPageIndex;
      const headerLabel = isToc
        ? 'Table of Contents'
        : pageChapterTitles.get(i) || MANUAL_TITLE;

      // Top rule + running header
      doc.save();
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor(COLORS.teal)
        .text(MANUAL_TITLE.toUpperCase(), MARGIN_X, 22, { lineBreak: false });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(COLORS.muted)
        .text(cleanText(headerLabel), MARGIN_X, 22, {
          width: CONTENT_W,
          align: 'right',
          lineBreak: false,
        });
      doc
        .moveTo(MARGIN_X, 34)
        .lineTo(PAGE_W - MARGIN_X, 34)
        .lineWidth(0.6)
        .strokeColor(COLORS.borderLight)
        .stroke();

      // Bottom rule + footer
      const footerY = PAGE_H - 30;
      doc
        .moveTo(MARGIN_X, footerY - 6)
        .lineTo(PAGE_W - MARGIN_X, footerY - 6)
        .lineWidth(0.6)
        .strokeColor(COLORS.borderLight)
        .stroke();
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(COLORS.muted)
        .text(
          cleanText(`${MANUAL_TITLE} Operator User Manual  ·  Receive-Only & Defensive Safety Edition`),
          MARGIN_X,
          footerY,
          { lineBreak: false }
        );
      doc
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .fillColor(COLORS.ink)
        .text(`Page ${i + 1} of ${totalPages}`, MARGIN_X, footerY, {
          width: CONTENT_W,
          align: 'right',
          lineBreak: false,
        });
      doc.restore();
    }

    doc.flushPages();
    doc.end();
  });
}

function drawCoverPage(doc: PDFKit.PDFDocument, logoPath: string | null, generatedDate: string) {
  doc.save();
  // Full-bleed dark slate background
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(COLORS.darkBg);

  // Subtle architectural grid accent on upper right
  doc.strokeColor('#16212E').lineWidth(0.5);
  for (let x = 320; x <= PAGE_W; x += 28) {
    doc.moveTo(x, 0).lineTo(x, 360).stroke();
  }
  for (let y = 0; y <= 360; y += 28) {
    doc.moveTo(320, y).lineTo(PAGE_W, y).stroke();
  }

  // Ochre top ribbon
  doc.rect(0, 0, PAGE_W, 8).fill(COLORS.ochre);
  doc.rect(0, 8, 180, 3).fill(COLORS.tealBright);

  // Top eyebrow
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.tealBright)
    .text('OFFICIAL OPERATOR DOCUMENTATION', 54, 62, { characterSpacing: 2.2 });

  // Firmware Crest Image
  if (logoPath) {
    try {
      doc.roundedRect(54, 102, 118, 118, 12).fill(COLORS.darkSurface);
      doc.image(logoPath, 58, 106, { width: 110, height: 110, fit: [110, 110] });
      doc
        .roundedRect(54, 102, 118, 118, 12)
        .lineWidth(1.5)
        .strokeColor(COLORS.teal)
        .stroke();
    } catch {
      // Skip image cleanly if unreadable
    }
  }

  // Title block
  doc
    .font('Helvetica-Bold')
    .fontSize(46)
    .fillColor(COLORS.white)
    .text(MANUAL_TITLE, 54, 260, { width: 504 });

  doc
    .rect(54, 322, 84, 4)
    .fill(COLORS.ochre);

  doc
    .font('Helvetica')
    .fontSize(20)
    .fillColor('#CBD5E1')
    .text(MANUAL_SUBTITLE, 54, 344, { width: 480, lineGap: 4 });

  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor('#94A3B8')
    .text(
      'Everything you need to run, train, monitor, build, and maintain PlatyPi OS across Windows 10/11 USB, Kali & Parrot Linux USB overlays, Raspberry Pi 5 standalone SSDs, and Android.',
      54,
      416,
      { width: 470, lineGap: 5 }
    );

  // Stats strip
  const stats = [
    { value: '6', label: 'WORKSPACES' },
    { value: '20', label: 'VIEWS & LABS' },
    { value: '8', label: 'GOTCHIS' },
    { value: '64', label: 'TOOLS' },
    { value: '26', label: 'DRIVERS' },
  ];
  const cardW = 94;
  const gap = 10;
  const stripY = 508;
  stats.forEach((stat, idx) => {
    const sx = 54 + idx * (cardW + gap);
    doc
      .roundedRect(sx, stripY, cardW, 64, 6)
      .fill(COLORS.darkSurface);
    doc
      .roundedRect(sx, stripY, cardW, 64, 6)
      .lineWidth(0.75)
      .strokeColor(COLORS.darkBorder)
      .stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor(idx % 2 === 0 ? COLORS.tealBright : COLORS.ochre)
      .text(stat.value, sx, stripY + 13, { width: cardW, align: 'center' });
    doc
      .font('Helvetica-Bold')
      .fontSize(7)
      .fillColor('#94A3B8')
      .text(stat.label, sx, stripY + 41, {
        width: cardW,
        align: 'center',
        characterSpacing: 0.8,
      });
  });

  // Platform chips (clean typographic row)
  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor('#64748B')
    .text('SUPPORTED PLATFORMS', 54, 610, { characterSpacing: 1.5 });
  doc
    .font('Helvetica')
    .fontSize(10.5)
    .fillColor('#E2E8F0')
    .text(
      'Windows 10/11 USB & EXE   ·   Kali & Parrot USB Overlay   ·   Raspberry Pi 5 SSD   ·   Android APK',
      54,
      628,
      { width: 504 }
    );

  // Bottom metadata bar
  doc
    .moveTo(54, 712)
    .lineTo(PAGE_W - 54, 712)
    .lineWidth(0.8)
    .strokeColor(COLORS.darkBorder)
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(COLORS.white)
    .text(`Release v${MANUAL_VERSION}`, 54, 728);
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor('#94A3B8')
    .text(cleanText(`Generated ${generatedDate}  ·  Receive-Only & Defensive Safety Edition`), 54, 728, {
      width: PAGE_W - 108,
      align: 'right',
    });

  doc.restore();
}

function drawTableOfContents(
  doc: PDFKit.PDFDocument,
  entries: Array<{ chapter: ManualChapter; pageNumber: number }>,
  generatedDate: string
) {
  doc.save();
  let y = MARGIN_TOP;

  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(COLORS.ochre)
    .text('CONTENTS & NAVIGATION', MARGIN_X, y, { characterSpacing: 1.6 });
  y += 16;

  doc
    .font('Helvetica-Bold')
    .fontSize(22)
    .fillColor(COLORS.inkStrong)
    .text('Table of Contents', MARGIN_X, y);
  y += 28;

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text(
      cleanText(`PlatyPi OS v${MANUAL_VERSION}  ·  Compiled ${generatedDate}  ·  Covers all features, tools, drivers, and setup guides.`),
      MARGIN_X,
      y,
      { width: CONTENT_W }
    );
  y += 20;

  doc
    .moveTo(MARGIN_X, y)
    .lineTo(PAGE_W - MARGIN_X, y)
    .lineWidth(1.5)
    .strokeColor(COLORS.teal)
    .stroke();
  y += 12;

  for (const entry of entries) {
    const ch = entry.chapter;
    const isAppendix = ch.number.length === 1 && /[A-Z]/.test(ch.number);
    const numLabel = isAppendix ? `APP ${ch.number}` : `CH ${ch.number}`;

    // Number tag
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(isAppendix ? COLORS.teal : COLORS.ochre)
      .text(numLabel, MARGIN_X, y + 1.5, { width: 46 });

    // Chapter title
    const titleX = MARGIN_X + 52;
    const pageNumStr = String(entry.pageNumber);
    doc
      .font('Helvetica-Bold')
      .fontSize(9.8)
      .fillColor(COLORS.inkStrong)
      .text(cleanText(ch.title), titleX, y, { width: CONTENT_W - 92 });

    // Page number right-aligned
    doc
      .font('Helvetica-Bold')
      .fontSize(9.8)
      .fillColor(COLORS.teal)
      .text(pageNumStr, MARGIN_X, y, { width: CONTENT_W, align: 'right' });

    // Subtle summary line
    doc
      .font('Helvetica')
      .fontSize(7.6)
      .fillColor(COLORS.muted)
      .text(cleanText(ch.summary), titleX, y + 12.5, { width: CONTENT_W - 86, lineGap: 1 });

    const summaryHeight = doc.heightOfString(cleanText(ch.summary), {
      width: CONTENT_W - 86,
      lineGap: 1,
    });
    const rowBottom = y + 12.5 + summaryHeight + 5.5;
    doc
      .moveTo(MARGIN_X, rowBottom)
      .lineTo(PAGE_W - MARGIN_X, rowBottom)
      .lineWidth(0.5)
      .strokeColor(COLORS.borderLight)
      .stroke();
    y = rowBottom + 6;
  }

  doc.restore();
}

function drawChapterBanner(doc: PDFKit.PDFDocument, chapter: ManualChapter, startY: number): number {
  const isAppendix = chapter.number.length === 1 && /[A-Z]/.test(chapter.number);
  const label = isAppendix ? `APPENDIX ${chapter.number}` : `CHAPTER ${chapter.number}`;

  doc.save();
  const titleText = cleanText(chapter.title);
  const summaryText = cleanText(chapter.summary);

  doc.font('Helvetica-Bold').fontSize(20);
  const titleH = doc.heightOfString(titleText, { width: CONTENT_W - 36 });
  doc.font('Helvetica').fontSize(9.5);
  const summaryH = doc.heightOfString(summaryText, { width: CONTENT_W - 36, lineGap: 2 });
  const bannerH = 26 + titleH + 6 + summaryH + 16;

  doc.roundedRect(MARGIN_X, startY, CONTENT_W, bannerH, 6).fill(COLORS.darkBg);
  doc.rect(MARGIN_X, startY, 5, bannerH).fill(isAppendix ? COLORS.tealBright : COLORS.ochre);

  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor(isAppendix ? COLORS.tealBright : '#FDBA74')
    .text(label, MARGIN_X + 18, startY + 12, { characterSpacing: 1.5 });

  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor(COLORS.white)
    .text(titleText, MARGIN_X + 18, startY + 26, { width: CONTENT_W - 36 });

  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor('#CBD5E1')
    .text(summaryText, MARGIN_X + 18, startY + 26 + titleH + 6, {
      width: CONTENT_W - 36,
      lineGap: 2,
    });

  doc.restore();
  return startY + bannerH + 16;
}

function renderBlock(
  doc: PDFKit.PDFDocument,
  block: ManualBlock,
  y: number,
  newPage: () => number
): number {
  switch (block.type) {
    case 'heading': {
      const text = cleanText(block.text);
      const isH2 = block.level === 2;
      doc.font('Helvetica-Bold').fontSize(isH2 ? 12.5 : 10.2);
      const textH = doc.heightOfString(text, { width: CONTENT_W });
      const minAfterHeading = isH2 ? 78 : 68;
      if (y + textH + minAfterHeading > MAX_Y) {
        y = newPage();
      }
      doc.save();
      if (isH2) {
        y += 6;
        doc
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .fillColor(COLORS.inkStrong)
          .text(text, MARGIN_X, y, { width: CONTENT_W });
        const lineY = y + textH + 3;
        doc
          .moveTo(MARGIN_X, lineY)
          .lineTo(MARGIN_X + 36, lineY)
          .lineWidth(2)
          .strokeColor(COLORS.ochre)
          .stroke();
        doc
          .moveTo(MARGIN_X + 36, lineY)
          .lineTo(PAGE_W - MARGIN_X, lineY)
          .lineWidth(0.5)
          .strokeColor(COLORS.borderLight)
          .stroke();
        doc.restore();
        return lineY + 10;
      } else {
        y += 4;
        doc
          .font('Helvetica-Bold')
          .fontSize(10.2)
          .fillColor(COLORS.teal)
          .text(text, MARGIN_X, y, { width: CONTENT_W });
        doc.restore();
        return y + textH + 6;
      }
    }

    case 'paragraph': {
      const text = cleanText(block.text);
      doc.font('Helvetica').fontSize(9.1);
      const h = doc.heightOfString(text, { width: CONTENT_W, lineGap: 2.5 });
      if (y + h > MAX_Y && h < MAX_Y - MARGIN_TOP) {
        y = newPage();
      }
      doc.save();
      doc
        .font('Helvetica')
        .fontSize(9.1)
        .fillColor(COLORS.ink)
        .text(text, MARGIN_X, y, { width: CONTENT_W, lineGap: 2.5 });
      doc.restore();
      return y + h + 9;
    }

    case 'bullets': {
      for (const item of block.items) {
        const prefix = item.label ? `${cleanText(item.label)}: ` : '';
        const body = cleanText(item.text);
        const full = prefix + body;
        doc.font('Helvetica').fontSize(8.9);
        const h = doc.heightOfString(full, { width: CONTENT_W - 14, lineGap: 2 });
        if (y + h + 5 > MAX_Y) {
          y = newPage();
        }
        doc.save();
        doc.circle(MARGIN_X + 4, y + 5, 2).fill(COLORS.teal);
        if (item.label) {
          doc
            .font('Helvetica-Bold')
            .fontSize(8.9)
            .fillColor(COLORS.inkStrong)
            .text(prefix, MARGIN_X + 13, y, {
              width: CONTENT_W - 13,
              lineGap: 2,
              continued: true,
            })
            .font('Helvetica')
            .fillColor(COLORS.ink)
            .text(body, { lineGap: 2 });
        } else {
          doc
            .font('Helvetica')
            .fontSize(8.9)
            .fillColor(COLORS.ink)
            .text(body, MARGIN_X + 13, y, { width: CONTENT_W - 13, lineGap: 2 });
        }
        doc.restore();
        y += h + 5.5;
      }
      return y + 5;
    }

    case 'steps': {
      for (let i = 0; i < block.items.length; i++) {
        const step = block.items[i];
        const title = cleanText(step.title);
        const body = cleanText(step.text);
        doc.font('Helvetica-Bold').fontSize(9.2);
        const titleH = doc.heightOfString(title, { width: CONTENT_W - 30 });
        doc.font('Helvetica').fontSize(8.7);
        const bodyH = doc.heightOfString(body, { width: CONTENT_W - 30, lineGap: 2 });
        const totalH = Math.max(20, titleH + bodyH + 4);
        if (y + totalH + 6 > MAX_Y) {
          y = newPage();
        }
        doc.save();
        doc.circle(MARGIN_X + 9, y + 9, 8.5).fill(COLORS.ochre);
        doc
          .font('Helvetica-Bold')
          .fontSize(8)
          .fillColor(COLORS.white)
          .text(String(i + 1), MARGIN_X, y + 5.5, { width: 18, align: 'center' });
        doc
          .font('Helvetica-Bold')
          .fontSize(9.2)
          .fillColor(COLORS.inkStrong)
          .text(title, MARGIN_X + 26, y, { width: CONTENT_W - 26 });
        doc
          .font('Helvetica')
          .fontSize(8.7)
          .fillColor(COLORS.ink)
          .text(body, MARGIN_X + 26, y + titleH + 2, { width: CONTENT_W - 26, lineGap: 2 });
        doc.restore();
        y += totalH + 7;
      }
      return y + 4;
    }

    case 'callout': {
      const palette =
        block.tone === 'safety'
          ? { bg: COLORS.safetyBg, border: COLORS.safetyBorder, label: 'SAFETY GUARANTEE' }
          : block.tone === 'caution'
            ? { bg: COLORS.cautionBg, border: COLORS.cautionBorder, label: 'IMPORTANT NOTE' }
            : { bg: COLORS.tipBg, border: COLORS.tipBorder, label: 'TIP' };
      const title = cleanText(block.title);
      const body = cleanText(block.text);
      doc.font('Helvetica').fontSize(8.7);
      const bodyH = doc.heightOfString(body, { width: CONTENT_W - 28, lineGap: 2 });
      const boxH = 12 + 12 + bodyH + 10;
      if (y + boxH + 6 > MAX_Y) {
        y = newPage();
      }
      doc.save();
      doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 4).fill(palette.bg);
      doc.rect(MARGIN_X, y, 3.5, boxH).fill(palette.border);
      doc
        .font('Helvetica-Bold')
        .fontSize(8.3)
        .fillColor(palette.border)
        .text(`${palette.label}  ·  ${title}`, MARGIN_X + 14, y + 8, { width: CONTENT_W - 28 });
      doc
        .font('Helvetica')
        .fontSize(8.7)
        .fillColor(COLORS.ink)
        .text(body, MARGIN_X + 14, y + 22, { width: CONTENT_W - 28, lineGap: 2 });
      doc.restore();
      return y + boxH + 11;
    }

    case 'code': {
      const codeText = cleanText(block.code);
      const title = block.title ? cleanText(block.title) : '';
      doc.font('Courier').fontSize(7.8);
      const codeH = doc.heightOfString(codeText, { width: CONTENT_W - 24, lineGap: 2 });
      const headerH = title ? 18 : 0;
      const boxH = headerH + codeH + 16;
      if (y + boxH + 6 > MAX_Y) {
        y = newPage();
      }
      doc.save();
      doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 4).fill(COLORS.codeBg);
      if (title) {
        doc
          .font('Helvetica-Bold')
          .fontSize(7.3)
          .fillColor(COLORS.tealBright)
          .text(title.toUpperCase(), MARGIN_X + 12, y + 6, { width: CONTENT_W - 24 });
        doc
          .moveTo(MARGIN_X + 12, y + 17)
          .lineTo(PAGE_W - MARGIN_X - 12, y + 17)
          .lineWidth(0.5)
          .strokeColor('#243447')
          .stroke();
      }
      doc
        .font('Courier')
        .fontSize(7.8)
        .fillColor(COLORS.codeText)
        .text(codeText, MARGIN_X + 12, y + headerH + 8, { width: CONTENT_W - 24, lineGap: 2 });
      doc.restore();
      return y + boxH + 11;
    }

    case 'table': {
      return renderTable(doc, block.table, y, newPage);
    }
  }
}

function renderTable(
  doc: PDFKit.PDFDocument,
  table: ManualTable,
  startY: number,
  newPage: () => number
): number {
  const numCols = table.headers.length;
  const weights = table.colWeights || Array(numCols).fill(1);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const colWidths = weights.map((w) => (w / weightSum) * CONTENT_W);
  const cellPadX = 6;
  const cellPadY = 4.5;
  const fontSize = numCols >= 5 ? 7.1 : 7.8;

  const drawHeader = (y: number): number => {
    doc.font('Helvetica-Bold').fontSize(7.2);
    let maxH = 14;
    table.headers.forEach((h, ci) => {
      const ch = doc.heightOfString(cleanText(h), { width: colWidths[ci] - cellPadX * 2 });
      if (ch > maxH) maxH = ch;
    });
    const rowH = maxH + cellPadY * 2;
    doc.save();
    doc.rect(MARGIN_X, y, CONTENT_W, rowH).fill(COLORS.tableHeader);
    let cx = MARGIN_X;
    table.headers.forEach((h, ci) => {
      doc
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .fillColor(COLORS.white)
        .text(cleanText(h).toUpperCase(), cx + cellPadX, y + cellPadY, {
          width: colWidths[ci] - cellPadX * 2,
        });
      cx += colWidths[ci];
    });
    doc.restore();
    return y + rowH;
  };

  let y = startY;
  // Ensure header + at least one row fit on current page
  if (y + 42 > MAX_Y) {
    y = newPage();
  }
  y = drawHeader(y);

  table.rows.forEach((row, ri) => {
    doc.font('Helvetica').fontSize(fontSize);
    let maxH = 9.5;
    row.forEach((cell, ci) => {
      const font = ci === 0 ? 'Helvetica-Bold' : 'Helvetica';
      doc.font(font).fontSize(fontSize);
      const ch = doc.heightOfString(cleanText(cell), {
        width: colWidths[ci] - cellPadX * 2,
        lineGap: 1.4,
      });
      if (ch > maxH) maxH = ch;
    });
    const rowH = maxH + cellPadY * 2;

    if (y + rowH > MAX_Y) {
      y = newPage();
      y = drawHeader(y);
    }

    doc.save();
    if (ri % 2 === 1) {
      doc.rect(MARGIN_X, y, CONTENT_W, rowH).fill(COLORS.zebra);
    }
    doc
      .moveTo(MARGIN_X, y + rowH)
      .lineTo(PAGE_W - MARGIN_X, y + rowH)
      .lineWidth(0.4)
      .strokeColor(COLORS.borderLight)
      .stroke();

    let cx = MARGIN_X;
    row.forEach((cell, ci) => {
      const text = cleanText(cell);
      doc
        .font(ci === 0 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(fontSize)
        .fillColor(ci === 0 ? COLORS.inkStrong : COLORS.ink)
        .text(text, cx + cellPadX, y + cellPadY, {
          width: colWidths[ci] - cellPadX * 2,
          lineGap: 1.4,
        });
      cx += colWidths[ci];
    });
    doc.restore();
    y += rowH;
  });

  return y + 10;
}
