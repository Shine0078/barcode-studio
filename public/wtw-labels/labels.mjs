const pageWidth = 576;
const pageHeight = 288;
const countryPattern = /^(?:[a-z]{2,3}|N\/A)$/i;
const lpPattern = /^[A-Za-z0-9._/-]+$/;

export function parseRows(input) {
  const rows = [];
  for (const [index, line] of input.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;

    // Keep empty clipboard cells in place so a blank COO never consumes an LP.
    const separator = line.includes('\t') ? '\t' : line.includes(',') ? ',' : /\s+/;
    const fields = line.trimEnd().split(separator).map(value => value.trim());
    if (typeof separator !== 'string' && fields[0] === '') fields.shift();

    if (rows.length === 0 && /^item\s+(qty|quantity)\s+coo(?:\s+lp)?$/i.test(fields.join(' '))) continue;
    const [item, quantity, country = '', lp = ''] = fields;
    if (fields.length < 2 || fields.length > 4 || !/^[A-Za-z0-9._/-]+$/.test(item) ||
        !/^\d+$/.test(quantity) || !Number.isSafeInteger(Number(quantity)) ||
        (country && !countryPattern.test(country))) {
      throw Error('Check row ' + (index + 1) + '. Use Item, whole-number Quantity, COO and optional LP.');
    }
    if (lp && !lpPattern.test(lp)) {
      throw Error('Check the LP on row ' + (index + 1) + '. Use letters, numbers, periods, underscores, slashes or hyphens.');
    }
    rows.push({ item, quantity, country: country.toUpperCase() || 'N/A', lp });
  }
  return rows;
}

export function parseDestination(input) {
  const lines = input.normalize('NFC').split(/\r\n?|\n/).map(line => line.trim().replace(/\t+/g, ' ')).filter(Boolean);
  if (!lines.length) throw Error('Enter the destination address.');
  if (lines.length > 4) throw Error('Use up to four lines for the destination address.');
  return lines;
}

const left = 23;
const right = pageWidth - left;

function drawLpBarcode(page, barcode, lp) {
  const [{ sbs: widths }] = barcode.raw({ bcid: 'code128', text: lp });
  const moduleCount = widths.reduce((sum, width) => sum + width, 0);
  const pointPerDot = 72 / 203;
  const dots = Math.min(5, Math.max(3, Math.floor(225 / ((moduleCount + 20) * pointPerDot))));
  const moduleWidth = dots * pointPerDot;

  // Long LPs can extend leftward. Preserve the quiet zones and minimum module width.
  if ((moduleCount + 20) * moduleWidth > 520) {
    throw Error('LP ' + lp + ' is too long for a readable barcode on an 8 x 4 inch label.');
  }
  let x = right - moduleCount * moduleWidth;
  for (const [index, width] of widths.entries()) {
    const size = width * moduleWidth;
    if (index % 2 === 0) page.drawRectangle({ x, y: 33, width: size, height: 35, borderWidth: 0 });
    x += size;
  }
}

function fitText(font, value, size, maxWidth) {
  const width = font.widthOfTextAtSize(value, size);
  return Math.min(size, size * maxWidth / width);
}

export async function makePdf(pdfLib, po, rows, barcode, destination) {
  const doc = await pdfLib.PDFDocument.create();
  doc.setTitle('WTW Labels - PO ' + po);
  doc.catalog.getOrCreateViewerPreferences().setPrintScaling(pdfLib.PrintScaling.None);
  const bold = await doc.embedFont(pdfLib.StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(pdfLib.StandardFonts.Helvetica);
  const addressSize = destination.length === 4 ? 14 : 16;
  const addressSpacing = destination.length === 4 ? 14 : 19;
  const addressLines = destination.map(line => {
    let size;
    try {
      size = fitText(regular, line, addressSize, 320);
    } catch {
      throw Error('The destination address contains a character the PDF font cannot print.');
    }
    if (size < 10) throw Error('Shorten the destination address lines so they fit on the label.');
    return { line, size };
  });

  for (const row of rows) {
    const page = doc.addPage([pageWidth, pageHeight]);
    function text(value, x, y, size, maxWidth, rightAligned = false) {
      const fitted = fitText(bold, value, size, maxWidth);
      const start = rightAligned ? x - bold.widthOfTextAtSize(value, fitted) : x;
      page.drawText(value, { x: start, y, size: fitted, font: bold });
    }
    function rule(x1, y1, x2, y2) {
      page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 1.15 });
    }

    text('TO ADDRESS', left, 260, 14, 320);
    addressLines.forEach(({ line, size }, index) => {
      page.drawText(line, { x: left, y: 239 - index * addressSpacing, size, font: regular });
    });
    text('PO', right, 260, 13, 190, true);
    text(po, right, 232, 27, 190, true);
    rule(left, 188, right, 188);

    text('ITEM', left, 149, 14, 80);
    text(row.item, 108, 132, 61, right - 108);
    rule(left, 120, right, 120);

    text('QTY', left, 94, 14, 78);
    text(row.quantity, 108, 87, 33, 164);
    rule(288, 89, 288, 108);
    text('COO', 315, 94, 14, 74);
    text(row.country, 395, 87, 33, right - 395);
    rule(left, 77, right, 77);

    if (row.lp) {
      drawLpBarcode(page, barcode, row.lp);
      text('LP ' + row.lp, right, 15, 13, 220, true);
    }
  }
  return doc.save();
}
