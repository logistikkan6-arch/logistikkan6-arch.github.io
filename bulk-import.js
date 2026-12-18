const FIELD_ALIASES = {
  sku: ['sku', 'kodeitem', 'kodebarang', 'kode', 'barcode', 'itemcode', 'kodesku', 'partnumber', 'nomorbarang', '商品编码', '商品代码', '物料编码', '货号', '条码'],
  name: ['namaitem', 'namabarang', 'nama', 'name', 'itemname', 'namaproduk', 'produk', 'productname', 'deskripsi', 'description', 'item', '商品名称', '货品名称', '产品名称'],
  nameZh: ['namachina', 'namamandarin', 'chinesename', 'namezh', 'namacina', '中文名称', '中文名', '商品中文名称'],
  category: ['kategori', 'category', 'grup', 'group', 'kelompok', 'jenis', '类别', '分类'],
  unit: ['satuan', 'uom', 'unit', 'unitsatuan', 'kemasan', '单位'],
  containerCode: ['kodekontainer', 'kontainer', 'container', 'containercode', 'kodelokasi', 'lokasi', 'rak', 'bin', '集装箱', '容器编码'],
  currentStock: ['stokawal', 'stockawal', 'stok', 'stock', 'stokawalmasuk', 'quantity', 'qty', 'jumlah', 'stokmasuk', '库存', '当前库存', '初始库存', '数量'],
  minStock: ['safetystock', 'stokminimum', 'stockminimum', 'stokmin', 'minstock', 'minimumstock', 'stokminimal', 'batasminimal', '最低库存', '安全库存'],
  leadTimeDays: ['leadtimehari', 'leadtime', 'waktutunggu', 'leadtimeorder', 'lamapemesanan', '交货天数'],
  buyPrice: ['hargabeli', 'harga', 'hargamodal', 'buyprice', 'price', 'hargasatuan', 'hargaperunit', '采购价', '购买价格'],
  supplier: ['supplierutama', 'supplier', 'pemasok', 'vendor', '供应商'],
  expiryDate: ['tanggalkadaluarsa', 'tanggalexpired', 'kadaluarsa', 'kedaluwarsa', 'expiredate', 'expiry', 'exp', 'expdate', 'tglkadaluarsa', 'tanggalkedaluwarsa', 'expired', '到期日期', '有效期'],
};

const HEADER_FIELDS = new Map();
for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
  for (const alias of aliases) HEADER_FIELDS.set(alias, field);
}

const MAX_INT = 2147483647;
const DEFAULT_CONTAINER = 'TANPA KONTAINER';
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);

export function normalizeText(value) {
  if (value == null) return '';
  return String(value)
    .replace(/^\uFEFF/, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeHeader(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^\p{L}0-9]+/gu, '');
}

export function parseImportNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (value == null) return null;
  let raw = normalizeText(value);
  if (!raw) return null;
  raw = raw.replace(/^rp\.?\s*/i, '').replace(/[^0-9.,-]/g, '');
  if (!raw || raw === '-' || raw === '.' || raw === ',') return null;

  const comma = raw.lastIndexOf(',');
  const dot = raw.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    if (comma > dot) raw = raw.replace(/\./g, '').replace(',', '.');
    else raw = raw.replace(/,/g, '');
  } else if (comma >= 0) {
    if (/^\d{1,3}(,\d{3})+$/.test(raw)) raw = raw.replace(/,/g, '');
    else raw = raw.replace(',', '.');
  } else if (dot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(raw)) {
    raw = raw.replace(/\./g, '');
  }

  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function isoFromParts(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

function isoFromExcelSerial(serial) {
  if (!Number.isFinite(serial) || serial < 1) return null;
  const ms = EXCEL_EPOCH_UTC + Math.round(serial) * 86400000;
  if (ms < Date.UTC(1970, 0, 1) || ms > Date.UTC(2100, 0, 1)) return null;
  return new Date(ms).toISOString().slice(0, 10);
}

export function parseExpiryValue(value) {
  if (value == null) return { ok: true, value: '' };
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return { ok: true, value: value.toISOString().slice(0, 10) };
  }
  if (typeof value === 'number') {
    const iso = isoFromExcelSerial(value);
    return iso ? { ok: true, value: iso } : { ok: false, value: '' };
  }
  const raw = normalizeText(value);
  if (!raw || raw === '-') return { ok: true, value: '' };

  const isoMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const iso = isoFromParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    return iso ? { ok: true, value: iso } : { ok: false, value: '' };
  }

  const localMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (localMatch) {
    let first = Number(localMatch[1]);
    let second = Number(localMatch[2]);
    let year = Number(localMatch[3]);
    if (year < 100) year += year < 70 ? 2000 : 1900;
    if (first > 12 && second <= 12) {
      // DD/MM/YYYY
    } else if (second > 12 && first <= 12) {
      [first, second] = [second, first];
    }
    const iso = isoFromParts(year, second, first);
    return iso ? { ok: true, value: iso } : { ok: false, value: '' };
  }

  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    const iso = new Date(parsed).toISOString().slice(0, 10);
    return { ok: true, value: iso };
  }
  return { ok: false, value: '' };
}

function resolveHeaderMap(row) {
  const map = {};
  if (!Array.isArray(row)) return map;
  for (let index = 0; index < row.length; index += 1) {
    const field = HEADER_FIELDS.get(normalizeHeader(row[index]));
    if (field && map[field] === undefined) map[field] = index;
  }
  return map;
}

function headerScore(map) {
  const found = Object.values(map);
  return found.length + (map.sku !== undefined ? 2 : 0) + (map.name !== undefined ? 1 : 0);
}

export function findHeaderRow(matrix) {
  if (!Array.isArray(matrix)) return null;
  let best = null;
  const limit = Math.min(matrix.length, 20);
  for (let index = 0; index < limit; index += 1) {
    const map = resolveHeaderMap(matrix[index]);
    if (map.sku === undefined || map.name === undefined) continue;
    const score = headerScore(map);
    if (!best || score > best.score) best = { index, map, score };
  }
  return best;
}

function isBlankRow(row) {
  return !Array.isArray(row) || row.every(cell => normalizeText(cell) === '');
}

function readText(cell, maxLength, fallback = '') {
  const text = normalizeText(cell) || fallback;
  return text.length > maxLength ? null : text;
}

function readInteger(cell, fallback) {
  if (normalizeText(cell) === '') return { ok: true, value: fallback };
  const parsed = parseImportNumber(cell);
  if (parsed == null || !Number.isSafeInteger(parsed) || parsed < 0 || parsed > MAX_INT) {
    return { ok: false, value: fallback };
  }
  return { ok: true, value: parsed };
}

export function parseSheetMatrix(matrix) {
  const header = findHeaderRow(matrix);
  if (!header) return { rows: [], headerRow: -1, columns: {}, reason: 'header_not_found' };

  const rows = [];
  const seenPairs = new Set();
  for (let index = header.index + 1; index < matrix.length; index += 1) {
    const raw = matrix[index];
    if (isBlankRow(raw)) continue;
    const cell = field => header.map[field] === undefined ? '' : raw[header.map[field]];

    const sku = normalizeText(cell('sku')).toUpperCase();
    const name = normalizeText(cell('name'));
    const nameZh = normalizeText(cell('nameZh'));
    const category = normalizeText(cell('category')) || 'Sembako Umum';
    const unit = normalizeText(cell('unit')).toUpperCase() || 'PCS';
    const containerCode = (normalizeText(cell('containerCode')) || DEFAULT_CONTAINER).toUpperCase();
    const supplier = normalizeText(cell('supplier'));

    const stock = readInteger(cell('currentStock'), 0);
    const minStock = readInteger(cell('minStock'), 10);
    const leadTimeDays = readInteger(cell('leadTimeDays'), 2);
    const buyPrice = readInteger(cell('buyPrice'), 0);
    const expiry = parseExpiryValue(cell('expiryDate'));

    const errors = [];
    if (!sku) errors.push('SKU kosong');
    else if (sku.length > 64) errors.push('SKU lebih dari 64 karakter');
    if (!name) errors.push('nama barang kosong');
    else if (name.length > 200) errors.push('nama barang lebih dari 200 karakter');
    if (nameZh.length > 120) errors.push('nama China lebih dari 120 karakter');
    if (category.length > 100) errors.push('kategori lebih dari 100 karakter');
    if (unit.length > 24) errors.push('satuan lebih dari 24 karakter');
    if (containerCode.length > 64) errors.push('kode kontainer lebih dari 64 karakter');
    if (supplier.length > 200) errors.push('supplier lebih dari 200 karakter');
    if (!stock.ok) errors.push('stok awal harus bilangan bulat 0 atau lebih');
    if (!minStock.ok) errors.push('safety stock harus bilangan bulat 0 atau lebih');
    if (!leadTimeDays.ok) errors.push('lead time harus bilangan bulat 0 atau lebih');
    if (!buyPrice.ok) errors.push('harga beli harus bilangan bulat 0 atau lebih');
    if (!expiry.ok) errors.push('tanggal kadaluarsa tidak valid');

    const pairKey = `${sku}\u0000${containerCode}`;
    if (sku && seenPairs.has(pairKey)) errors.push('SKU duplikat di kontainer yang sama pada file');
    seenPairs.add(pairKey);

    rows.push({
      sku,
      name,
      nameZh,
      category,
      unit,
      containerCode,
      currentStock: stock.value,
      minStock: minStock.value,
      leadTimeDays: leadTimeDays.value,
      buyPrice: buyPrice.value,
      supplier,
      expiryDate: expiry.value,
      _row: index + 1,
      _error: errors.join(', '),
    });
  }

  return {
    rows,
    headerRow: header.index,
    columns: header.map,
    reason: rows.length ? 'ok' : 'no_rows',
  };
}

export function parseWorkbookSheets(sheets) {
  let best = null;
  for (const sheet of sheets) {
    const result = parseSheetMatrix(sheet.matrix);
    const candidate = { ...result, sheetName: sheet.name };
    if (!best
      || (result.reason === 'ok' && best.reason !== 'ok')
      || (result.reason === best.reason && result.rows.length > best.rows.length)) {
      best = candidate;
    }
  }
  return best || { rows: [], headerRow: -1, columns: {}, reason: 'empty', sheetName: '' };
}

if (typeof window !== 'undefined') {
  window.GudangBulkImport = {
    parseSheetMatrix,
    parseWorkbookSheets,
    parseImportNumber,
    parseExpiryValue,
    normalizeHeader,
    findHeaderRow,
  };
}
