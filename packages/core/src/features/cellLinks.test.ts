import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountGrid } from '../test/mountGrid.js';
import type { GridOptions } from '../types/gridOptions.js';
import type { ColDef } from '../types/colDef.js';
import type { ExcelSheetPayload } from '../types/api.js';
import { buildMultiSheetWorkbook, buildSheetData } from './excel/excelExport.js';
import { StyleTable } from './excel/ooxml.js';

interface Row { id: string; name: string | null; url?: string | null; v: number; g?: string }
const rows = (): Row[] => [
  { id: 'a', name: 'Ada', url: 'https://x.test/c/1?a=1&b=2#top', v: 3, g: 'p' },
  { id: 'b', name: 'Bo', url: null, v: 1, g: 'p' },
  { id: 'c', name: 'Cy', url: 'https://x.test/c/3', v: 2, g: 'q' },
];
const mounted: { grid: { destroy(): void }; host: HTMLElement }[] = [];
afterEach(() => {
  for (const m of mounted.splice(0)) { m.grid.destroy(); m.host.remove(); }
  vi.restoreAllMocks();
});
function mount(name: ColDef<Row> = {}, options: GridOptions<Row> = {}) {
  const m = mountGrid<Row>({
    columnDefs: [{ field: 'name', link: (p) => p.data.url, ...name }, { field: 'v' }],
    rowData: rows(),
    getRowId: ({ data }) => data.id,
    ...options,
  });
  mounted.push(m);
  return m;
}
const anchor = (m: ReturnType<typeof mount>, row: number) => m.cell(row, 'name').querySelector('a');

/** The parts of an .xlsx by name. The writer stores them uncompressed or deflated. */
async function unzip(bytes: Uint8Array): Promise<Record<string, string>> {
  const { inflateRawSync } = await import('node:zlib');
  const b = Buffer.from(bytes);
  const out: Record<string, string> = {};
  let at = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  const count = b.readUInt16LE(at + 10);
  at = b.readUInt32LE(at + 16);
  for (let i = 0; i < count; i++) {
    const [method, size, nameLen, extra, comment, start] = [
      b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42),
    ];
    const name = b.toString('utf8', at + 46, at + 46 + nameLen);
    const from = start + 30 + b.readUInt16LE(start + 26) + b.readUInt16LE(start + 28);
    const data = b.subarray(from, from + size);
    out[name] = (method === 0 ? data : inflateRawSync(data)).toString('utf8');
    at += 46 + nameLen + extra + comment;
  }
  return out;
}
/** Cell reference to address, as a reader of the file sees it. */
function linksIn(parts: Record<string, string>, sheet = 1): Record<string, string> {
  const rels = parts[`xl/worksheets/_rels/sheet${sheet}.xml.rels`] ?? '';
  const targets = Object.fromEntries([...rels.matchAll(/Id="(\w+)"[^>]*Target="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  return Object.fromEntries(
    [...parts[`xl/worksheets/sheet${sheet}.xml`]!.matchAll(/<hyperlink ref="(\w+)" r:id="(\w+)"(?: location="([^"]*)")?/g)].map((m) => [
      m[1], targets[m[2]!] + (m[3] ? `#${m[3]}` : ''),
    ]),
  );
}
const sheet = (cells: ExcelSheetPayload['sheet']['rows'], more = {}): ExcelSheetPayload => ({
  styleSpecs: [{}],
  sheet: { name: 'S', rows: cells, ...more },
});

describe('link in the grid', () => {
  it('draws the formatted value as a link, and other rows as text', () => {
    const m = mount({ valueFormatter: (p) => `* ${p.value}` });
    expect(anchor(m, 0)).toMatchObject({ href: 'https://x.test/c/1?a=1&b=2#top', textContent: '* Ada', target: '' });
    expect(anchor(m, 1)).toBeNull();
    expect(m.text(1, 'name')).toBe('* Bo');
  });

  it('takes a tooltip and a target', () => {
    const m = mount({ link: () => ({ url: '/clients/7', tooltip: 'Open', target: '_blank' }) });
    expect(anchor(m, 0)).toMatchObject({ href: new URL('/clients/7', document.baseURI).href, title: 'Open', target: '_blank', rel: 'noopener' });
  });

  it.each(['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', 'file:///c:/x', 'vbscript:x', ''])(
    'draws text for %j',
    (url) => {
      const m = mount({ link: () => url });
      expect(anchor(m, 0)).toBeNull();
      expect(m.text(0, 'name')).toBe('Ada');
    },
  );

  it('follows the row, its data, and a sort', () => {
    const m = mount();
    m.api.applyTransaction({ update: [{ ...rows()[1]!, url: 'https://x.test/new' }, { ...rows()[0]!, url: null }] });
    m.paint();
    expect(anchor(m, 0)).toBeNull();
    expect(anchor(m, 1)!.href).toBe('https://x.test/new');
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'asc' }] });
    m.paint();
    expect([0, 1, 2].map((r) => [m.text(r, 'name'), anchor(m, r)?.href])).toEqual([
      ['Bo', 'https://x.test/new'], ['Cy', 'https://x.test/c/3'], ['Ada', undefined],
    ]);
  });

  it('leaves a column with its own renderer alone, and blank cells', () => {
    const m = mount({ cellRenderer: () => 'mine' });
    expect(anchor(m, 0)).toBeNull();
    const blank = mount({}, { rowData: [{ ...rows()[0]!, name: null }] });
    expect(anchor(blank, 0)).toBeNull();
  });

  it('is not asked about group rows and total rows', () => {
    const link = vi.fn((p: { data: Row }) => p.data.url);
    const m = mount({ link }, {
      columnDefs: [{ field: 'g', rowGroup: true }, { field: 'name', link }, { field: 'v', aggFunc: 'sum' }],
      groupDefaultExpanded: -1, grandTotalRow: 'bottom',
    });
    expect(link).toHaveBeenCalled();
    expect(link.mock.calls.every(([p]) => p.data)).toBe(true);
    expect(m.host.querySelectorAll('.au-cell-link')).toHaveLength(2);
  });

  it('opens with Alt+Enter, and leaves Enter as it is', () => {
    const open = vi.fn((e: Event) => e.preventDefault());
    const read = mount();
    read.host.addEventListener('click', open);
    read.api.setFocusedCell(0, 'name');
    read.key(read.ctx.rootEl, 'Enter', { altKey: true });
    expect(open).toHaveBeenCalledTimes(1);
    expect(read.api.getFocusedCell()!.rowIndex).toBe(0);
    read.key(read.ctx.rootEl, 'Enter');
    expect(read.api.getFocusedCell()!.rowIndex).toBe(1);

    const write = mount({ editable: true });
    write.host.addEventListener('click', open);
    write.api.setFocusedCell(0, 'name');
    write.key(write.ctx.rootEl, 'Enter', { altKey: true });
    expect(open).toHaveBeenCalledTimes(2);
    expect(write.api.getEditingCells()).toHaveLength(0);
    write.key(write.ctx.rootEl, 'Enter');
    expect(open).toHaveBeenCalledTimes(2);
    expect(write.api.getEditingCells()).toHaveLength(1);
  });

  it('lets the application take the click, and Shift extend a range', () => {
    const m = mount({ editable: true, singleClickEdit: true }, { cellSelection: true, onCellClicked: (e) => { if (!(e.event as MouseEvent).shiftKey) e.event!.preventDefault(); } });
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    anchor(m, 0)!.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(m.api.getEditingCells()).toHaveLength(0);
    const shift = new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true });
    anchor(m, 2)!.dispatchEvent(shift);
    expect(shift.defaultPrevented).toBe(true);
  });
});

describe('links in Excel', () => {
  it('exports the links of a column, on the right rows after a sort, and keeps the values', async () => {
    const m = mount({}, { columnDefs: [{ field: 'name', cellRenderer: () => 'mine', link: (p) => p.data.url }, { field: 'v', link: () => 'https://x.test/v' }] });
    m.api.applyColumnState({ state: [{ colId: 'v', sort: 'asc' }] });
    const parts = await unzip(await m.api.getDataAsExcel());
    expect(linksIn(parts)).toEqual({
      B2: 'https://x.test/v', A3: 'https://x.test/c/3', B3: 'https://x.test/v', A4: 'https://x.test/c/1?a=1&amp;b=2#top', B4: 'https://x.test/v',
    });
    expect(parts['xl/worksheets/sheet1.xml']).toMatch(/<c r="B2" s="\d+"><v>1<\/v>/); // still a number
    expect(parts['xl/worksheets/sheet1.xml']).toMatch(/<\/sheetData><autoFilter[^>]*\/><hyperlinks>/); // the order Excel needs
  });

  it('takes a link from processCellForExcel, which can also remove one', async () => {
    const m = mount();
    const parts = await unzip(await m.api.getDataAsExcel({
      processCellForExcel: ({ value, node, colId }) =>
        colId === 'v' ? { value: 9, link: { url: 'https://x.test/9' } }
        : node.id === 'a' ? { value: 'none', link: null }
        : (value as string),
    }));
    expect(linksIn(parts)).toEqual({ B2: 'https://x.test/9', B3: 'https://x.test/9', A4: 'https://x.test/c/3', B4: 'https://x.test/9' });
  });

  it('writes links on each sheet of a workbook, for repeated addresses too', async () => {
    const link = { url: 'https://x.test/same', tooltip: 'A "tip" & more' };
    const m = mount();
    const parts = await unzip(await buildMultiSheetWorkbook([sheet([[{ value: 'x' }], [{ value: 1, link }], [{ value: 2, link }]]), sheet([[{ value: 'plain' }]]), m.api.getSheetDataForExcel()]));
    expect(linksIn(parts, 1)).toEqual({ A2: 'https://x.test/same', A3: 'https://x.test/same' });
    expect(parts['xl/worksheets/sheet1.xml']).toContain('tooltip="A &quot;tip&quot; &amp; more"');
    expect(parts['xl/worksheets/_rels/sheet2.xml.rels']).toBeUndefined();
    expect(Object.keys(linksIn(parts, 3))).toEqual(['A2', 'A4']);
  });

  it('writes only addresses that Excel accepts', async () => {
    const cell = (url: string) => [{ value: 'x', link: { url } }];
    const parts = await unzip(await buildMultiSheetWorkbook([sheet([
      cell('https://x.test/a b?q=100%&r={z}|#one#two'), cell('mailto:a@x.test?subject=Hi there'),
      cell('javascript:alert(1)'), cell('file:///c:/x'), cell(`https://x.test/${'y'.repeat(2100)}`), [{ value: null, link: { url: 'https://x.test' } }],
    ])]));
    expect(linksIn(parts)).toEqual({ A1: 'https://x.test/a%20b?q=100%25&amp;r=%7Bz%7D%7C#one%23two', A2: 'mailto:a@x.test?subject=Hi%20there' });
  });

  it('stops at the number of links Excel allows, and says so', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const parts = await unzip(await buildMultiSheetWorkbook([sheet(Array.from({ length: 65_532 }, (_, i) => [{ value: i, link: { url: 'https://x.test' } }]))]));
    expect(parts['xl/worksheets/sheet1.xml']!.match(/<hyperlink /g)).toHaveLength(65_530);
    expect(warn.mock.calls[0]![0]).toContain('2 cells');
  });

  it('is blue and underlined on top of the cell style, unless told not to', async () => {
    const cells = [[{ value: 'x', styleId: 1, link: { url: 'https://x.test' } }]];
    const styleSpecs = [{}, { bold: true, verticalAlign: 'middle' as const, wrapText: true }];
    const on = await unzip(await buildMultiSheetWorkbook([{ ...sheet(cells), styleSpecs }]));
    expect(on['xl/styles.xml']).toContain('<font><b/><u/><sz val="11"/><color rgb="FF0563C1"/><name val="Calibri"/></font>');
    expect(on['xl/styles.xml']).toMatch(/<xf [^>]*fontId="2"[^>]*><alignment vertical="center" wrapText="1"\/>/);
    const off = await unzip(await buildMultiSheetWorkbook([{ ...sheet(cells, { suppressLinkStyle: true }), styleSpecs }]));
    expect(off['xl/styles.xml']).not.toContain('<u/>');
    expect(linksIn(off)).toEqual({ A1: 'https://x.test/' });
    const m = mount();
    expect((await unzip(await m.api.getDataAsExcel({ suppressLinkStyle: true })))['xl/styles.xml']).not.toContain('<u/>');
  });

  it('wraps the columns that wrap in the grid, and aligns all cells to the top beside them', () => {
    const wrapped = mount({ wrapText: true });
    const { sheet: s, styles } = buildSheetData(wrapped.ctx, {}, new StyleTable());
    const specs = s.rows[1]!.map((c) => styles.specList()[c.styleId ?? 0]);
    expect(specs).toEqual([{ wrapText: true, verticalAlign: 'top' }, { verticalAlign: 'top' }]);
    const plain = buildSheetData(mount().ctx);
    expect(plain.sheet.rows[1]![1]!.styleId).toBeUndefined();
  });
});
