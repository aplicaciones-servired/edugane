import { inflateRawSync } from 'node:zlib';
import type { UserRole } from '../types/lms.js';
import { normalizeCedula, normalizeUpperText } from './auth.js';

export const MAX_EXCEL_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ZIP_ENTRIES = 200;
const MAX_ENTRY_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_SPREADSHEET_ROWS = 2000;

export interface ParsedSpreadsheetUserRow {
  rowNumber: number;
  name: string;
  cedula: string;
  department: string;
  email: string;
  role: UserRole;
  generatedPassword: string;
}

export function generateDefaultPasswordFromCedula(rawCedula: string): string {
  const normalized = normalizeCedula(rawCedula);
  const digits = normalized.replace(/\D/g, '') || normalized;
  const lastThree = digits.slice(-3);
  return `CV${lastThree}`;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_m, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10))
    )
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeHeaderName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeNumericCellString(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^\d+\.0+$/.test(trimmed)) {
    return trimmed.split('.')[0];
  }
  if (/^\d+(?:\.\d+)?[eE][+-]?\d+$/.test(trimmed)) {
    const num = Number(trimmed);
    if (Number.isFinite(num) && Number.isSafeInteger(Math.round(num))) {
      return String(Math.round(num));
    }
  }
  return trimmed;
}

function columnLettersToIndex(letters: string): number {
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    const code = letters.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      col = col * 26 + (code - 64);
    } else if (code >= 97 && code <= 122) {
      col = col * 26 + (code - 96);
    }
  }
  return Math.max(0, col - 1);
}

function extractZipEntries(buffer: Buffer): Map<string, Buffer> {
  if (buffer.length < 22) {
    throw new Error('El archivo está vacío o no es un Excel (.xlsx) válido.');
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  ) {
    throw new Error(
      'El archivo tiene formato Excel antiguo (.xls). Guárdalo como Libro de Excel (.xlsx) o CSV (UTF-8) e intenta nuevamente.'
    );
  }

  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('El archivo no es un libro de Excel (.xlsx) válido.');
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error('El archivo contiene demasiadas entradas internas.');
  }
  if (centralDirOffset + centralDirSize > buffer.length) {
    throw new Error('El archivo Excel (.xlsx) está dañado o incompleto.');
  }

  const entries = new Map<string, Buffer>();
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > buffer.length || buffer.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error('Estructura interna inválida en el archivo Excel (.xlsx).');
    }

    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const fileNameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);

    const fileNameStart = cursor + 46;
    const entryName = buffer
      .subarray(fileNameStart, fileNameStart + fileNameLen)
      .toString('utf8')
      .replace(/^\/+/, '');

    cursor = fileNameStart + fileNameLen + extraLen + commentLen;

    if (entryName.endsWith('/')) continue;
    if (uncompressedSize > MAX_ENTRY_BYTES || compressedSize > MAX_EXCEL_BYTES) {
      throw new Error('Una hoja del archivo Excel excede el tamaño seguro permitido.');
    }
    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('No se pudo leer una entrada del archivo Excel (.xlsx).');
    }

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) {
      throw new Error('Archivo Excel (.xlsx) truncado.');
    }

    const compressedData = buffer.subarray(dataStart, dataEnd);
    let content: Buffer;
    if (compressionMethod === 0) {
      content = Buffer.from(compressedData);
    } else if (compressionMethod === 8) {
      content = inflateRawSync(compressedData, { maxOutputLength: MAX_ENTRY_BYTES });
    } else {
      throw new Error(`Método de compresión no soportado en Excel (${compressionMethod}).`);
    }

    entries.set(entryName, content);
  }

  return entries;
}

function getAttribute(attrs: string, name: string): string | undefined {
  const regex = new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`, 'i');
  const match = attrs.match(regex);
  return match ? decodeXmlEntities(match[1]) : undefined;
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/gi;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const inner = siMatch[1];
    const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
    let combined = '';
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function findFirstWorksheetPath(entries: Map<string, Buffer>): string {
  const workbookBuf = entries.get('xl/workbook.xml');
  const relsBuf = entries.get('xl/_rels/workbook.xml.rels');

  if (workbookBuf && relsBuf) {
    const workbookXml = workbookBuf.toString('utf8');
    const relsXml = relsBuf.toString('utf8');
    const sheetMatch = workbookXml.match(/<sheet\b([^>]*)\/?>/i);
    const rId = sheetMatch ? getAttribute(sheetMatch[1], 'r:id') : undefined;

    if (rId) {
      const relRegex = /<Relationship\b([^>]*)\/?>/gi;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const id = getAttribute(relMatch[1], 'Id');
        const target = getAttribute(relMatch[1], 'Target');
        if (id === rId && target) {
          const cleanTarget = target.replace(/^\/+/, '');
          const resolved = cleanTarget.startsWith('xl/') ? cleanTarget : `xl/${cleanTarget}`;
          if (entries.has(resolved)) return resolved;
        }
      }
    }
  }

  if (entries.has('xl/worksheets/sheet1.xml')) {
    return 'xl/worksheets/sheet1.xml';
  }

  for (const key of entries.keys()) {
    if (/^xl\/worksheets\/sheet\d+\.xml$/i.test(key)) {
      return key;
    }
  }

  throw new Error('El archivo Excel no contiene hojas de cálculo.');
}

function parseXlsxRows(buffer: Buffer): string[][] {
  const entries = extractZipEntries(buffer);
  const sharedStringsBuf = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedStringsBuf ? parseSharedStrings(sharedStringsBuf.toString('utf8')) : [];
  const sheetPath = findFirstWorksheetPath(entries);
  const sheetXml = entries.get(sheetPath)!.toString('utf8');

  const rows: string[][] = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/gi;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    if (rows.length >= MAX_SPREADSHEET_ROWS) break;

    const rowBody = rowMatch[2];
    const rowValues: string[] = [];
    const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/gi;
    let cellMatch: RegExpExecArray | null;
    let nextColIndex = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = cellMatch[1];
      const cellInner = cellMatch[2] || '';
      const cellRef = getAttribute(attrs, 'r');
      const cellType = getAttribute(attrs, 't') || '';

      let colIdx = nextColIndex;
      if (cellRef) {
        const refMatch = cellRef.match(/^([A-Za-z]+)\d+$/);
        if (refMatch) {
          colIdx = columnLettersToIndex(refMatch[1]);
        }
      }
      nextColIndex = colIdx + 1;

      while (rowValues.length <= colIdx) rowValues.push('');

      let value = '';
      if (cellType === 'inlineStr') {
        const tRegex = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/gi;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(cellInner)) !== null) {
          value += decodeXmlEntities(tMatch[1]);
        }
      } else {
        const vMatch = cellInner.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/i);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const idx = Number.parseInt(rawV, 10);
          value = Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        } else if (cellType === 'str' || cellType === 'e') {
          value = rawV;
        } else if (cellType === 'b') {
          value = rawV === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = normalizeNumericCellString(rawV);
        }
      }

      rowValues[colIdx] = value.trim();
    }

    if (rowValues.some((cell) => cell !== '')) {
      rows.push(rowValues);
    }
  }

  return rows;
}

function parseCsvRows(buffer: Buffer): string[][] {
  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const semicolons = (firstLine.match(/;/g) || []).length;
  const commas = (firstLine.match(/,/g) || []).length;
  const tabs = (firstLine.match(/\t/g) || []).length;
  const delimiter = tabs > commas && tabs > semicolons ? '\t' : semicolons > commas ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field.trim());
      field = '';
      if (row.some((cell) => cell !== '')) {
        rows.push(row);
        if (rows.length >= MAX_SPREADSHEET_ROWS) break;
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

function parseRoleCell(rawRole: string): UserRole {
  const norm = normalizeHeaderName(rawRole);
  if (!norm) return 'student';
  if (norm === 'docente' || norm === 'instructor' || norm === 'profesor') {
    return 'instructor';
  }
  if (norm === 'admin' || norm === 'administrador' || norm === 'administrator') {
    return 'admin';
  }
  return 'student';
}

export function parseUsersSpreadsheet(buffer: Buffer, fileName: string): ParsedSpreadsheetUserRow[] {
  const lowerName = fileName.toLowerCase();
  const isZipMagic = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  const rawRows =
    lowerName.endsWith('.csv') && !isZipMagic ? parseCsvRows(buffer) : parseXlsxRows(buffer);

  if (rawRows.length < 2) {
    throw new Error('El archivo debe incluir una fila de encabezados y al menos un usuario.');
  }

  const headers = rawRows[0].map(normalizeHeaderName);
  const findCol = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.some((alias) => h === alias || h.startsWith(`${alias} `)));

  const nameCol = findCol([
    'nombre completo',
    'nombres y apellidos',
    'nombre',
    'nombres',
    'usuario',
    'estudiante',
    'colaborador',
    'empleado',
    'full name',
    'name'
  ]);
  const lastNameCol = findCol(['apellido', 'apellidos', 'last name']);
  const cedulaCol = findCol([
    'cedula',
    'numero de cedula',
    'nro cedula',
    'no cedula',
    'documento',
    'numero de documento',
    'identificacion',
    'cc',
    'dni',
    'id'
  ]);
  const deptCol = findCol([
    'area',
    'departamento',
    'dependencia',
    'sucursal',
    'sede',
    'proceso',
    'cargo',
    'department'
  ]);
  const emailCol = findCol(['correo electronico', 'correo', 'email', 'e mail', 'mail']);
  const roleCol = findCol(['rol', 'perfil', 'tipo', 'role']);

  if (nameCol === -1 || cedulaCol === -1) {
    throw new Error(
      'El archivo debe tener al menos las columnas "Nombre" (o "Nombre completo") y "Cédula". Descarga la plantilla para ver el formato exacto.'
    );
  }

  const parsedRows: ParsedSpreadsheetUserRow[] = [];
  for (let i = 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    const firstPart = (row[nameCol] || '').trim();
    const lastPart =
      lastNameCol !== -1 && lastNameCol !== nameCol ? (row[lastNameCol] || '').trim() : '';
    const fullName = normalizeUpperText([firstPart, lastPart].filter(Boolean).join(' '));
    const rawCedula = (row[cedulaCol] || '').trim();
    const cleanCedula = normalizeCedula(normalizeNumericCellString(rawCedula));
    const department =
      deptCol !== -1 && row[deptCol]?.trim()
        ? normalizeUpperText(row[deptCol]).slice(0, 100)
        : 'GENERAL';
    const email = emailCol !== -1 && row[emailCol]?.trim() ? row[emailCol].trim().toLowerCase() : '';
    const role = roleCol !== -1 && row[roleCol]?.trim() ? parseRoleCell(row[roleCol]) : 'student';

    if (!fullName && !cleanCedula && !email) continue;

    parsedRows.push({
      rowNumber: i + 1,
      name: fullName,
      cedula: cleanCedula,
      department,
      email,
      role,
      generatedPassword: generateDefaultPasswordFromCedula(cleanCedula)
    });
  }

  if (parsedRows.length === 0) {
    throw new Error('No se encontraron filas con datos de usuarios en el archivo.');
  }

  return parsedRows;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(files: Array<{ name: string; data: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.from(file.data, 'utf8');
    const sum = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(sum, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(sum, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += 30 + nameBuf.length + dataBuf.length;
  }

  const centralBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuffer, eocd]);
}

function indexToColumnLetters(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export function buildUsersTemplateXlsx(): Buffer {
  const sampleRows = [
    ['Nombre completo', 'Cedula', 'Area', 'Correo', 'Rol'],
    ['ANA MARIA PEREZ', '1020304050', 'OPERACIONES', 'ana.perez@empresa.com', 'Estudiante'],
    ['CARLOS ANDRES GOMEZ', '1098765432', 'COMERCIAL', '', 'Estudiante']
  ];

  const rowsXml = sampleRows
    .map((cells, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = cells
        .map((val, cIdx) => {
          const ref = `${indexToColumnLetters(cIdx)}${rowNum}`;
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="28" customWidth="1"/>
    <col min="2" max="2" width="18" customWidth="1"/>
    <col min="3" max="3" width="20" customWidth="1"/>
    <col min="4" max="4" width="28" customWidth="1"/>
    <col min="5" max="5" width="16" customWidth="1"/>
  </cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Usuarios EduGane" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  return buildStoredZip([
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheetXml }
  ]);
}
