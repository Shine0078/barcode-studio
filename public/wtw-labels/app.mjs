import { parseDestination, parseRows, makePdf } from './labels.mjs?v=address1';

const byId = id => document.getElementById(id);
const po = byId('po');
const address = byId('address');
const table = byId('rows');
const generate = byId('generate');
const status = byId('status');
const download = byId('download');
const print = byId('print');

let revision = 0;
let fileUrl = '';
let job;

function update() {
  revision++;
  if (fileUrl) URL.revokeObjectURL(fileUrl);
  fileUrl = '';
  download.hidden = print.hidden = true;
  generate.disabled = true;
  try {
    const poNumber = po.value.trim();
    if (!poNumber) throw Error('Enter the PO number.');
    if (!/^[A-Za-z0-9._/-]+$/.test(poNumber)) throw Error('Check the PO number.');
    const destination = parseDestination(address.value);
    const rows = parseRows(table.value);
    if (!rows.length) throw Error('Paste your item table.');
    job = { poNumber, destination, rows };
    status.textContent = rows.length + (rows.length === 1 ? ' label ready.' : ' labels ready.');
    generate.disabled = false;
  } catch (error) {
    status.textContent = error.message;
  }
}

for (const field of [po, address, table]) field.addEventListener('input', update);

generate.onclick = async () => {
  const current = revision;
  const { poNumber, destination, rows } = job;
  generate.disabled = true;
  try {
    const data = await makePdf(window.PDFLib, poNumber, rows, window.bwipjs, destination);
    if (current !== revision) return;
    fileUrl = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    download.href = print.href = fileUrl;
    download.download = 'WTW_ATC_PO' + poNumber.replace(/[^\w.-]/g, '_') + '_4x8_Labels.pdf';
    download.hidden = print.hidden = false;
    status.textContent = rows.length + (rows.length === 1 ? ' label generated. ' : ' labels generated. ') +
      'Print at actual size on 8 x 4 inch paper.';
    download.click();
  } catch (error) {
    if (current === revision) {
      status.textContent = error.message;
      generate.disabled = false;
    }
  }
};

update();
