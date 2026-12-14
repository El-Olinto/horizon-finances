import ExcelJS from 'exceljs';
import { EXPENSE_PILLARS } from './categories';

export interface ExportTransaction {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  account_id?: string | null;
}

export interface ExportAccount {
  id: string;
  name: string;
}

interface ExportOptions {
  transactions: ExportTransaction[];
  accounts: ExportAccount[];
  filterLabel?: string;
}

const CURRENCY_FORMAT = '"R$" #,##0.00';
const PERCENT_FORMAT = '0.0%';

export async function exportTransactionsToXlsx({
  transactions,
  accounts,
  filterLabel = 'Todos os registros',
}: ExportOptions): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Horizon Finances';
  workbook.created = new Date();

  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));

  // =========================================================================
  // 1. ABA: LANÇAMENTOS (Dados brutos estruturados para fórmulas dinâmicas)
  // =========================================================================
  const txSheet = workbook.addWorksheet('Lançamentos', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  txSheet.mergeCells('A1:F1');
  const txTitle = txSheet.getCell('A1');
  txTitle.value = 'HORIZON FINANCES — LANÇAMENTOS DETALHADOS';
  txTitle.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  txTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  txTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  txSheet.getRow(1).height = 30;

  txSheet.mergeCells('A2:F2');
  const txSub = txSheet.getCell('A2');
  txSub.value = `Filtro aplicado: ${filterLabel}  |  Exportado em: ${new Date().toLocaleDateString('pt-BR')}`;
  txSub.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  txSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  txSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  txSheet.getRow(2).height = 20;

  txSheet.getRow(3).height = 8;

  const headerRowIndex = 4;
  const headers = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor (R$)', 'Conta'];
  const headerRow = txSheet.getRow(headerRowIndex);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FF334155' } },
    };
  });

  const sortedTx = [...transactions].sort((a, b) => b.date.localeCompare(a.date));
  const firstDataRow = headerRowIndex + 1;

  sortedTx.forEach((tx, idx) => {
    const rowIdx = firstDataRow + idx;
    const row = txSheet.getRow(rowIdx);
    const isIncome = tx.type === 'income';
    const accountName = tx.account_id ? accountMap.get(tx.account_id) || 'Conta removida' : 'Sem conta';
    const dateParts = tx.date.split('-');
    const formattedDate =
      dateParts.length === 3
        ? new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2]))
        : tx.date;

    row.values = [
      formattedDate,
      tx.title,
      tx.category || 'Geral',
      isIncome ? 'Receita' : 'Despesa',
      Number(tx.amount),
      accountName,
    ];
    row.height = 20;

    const bgArgb = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10.5, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (colNumber === 1) {
        cell.numFmt = 'dd/mm/yyyy';
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 4) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.font = {
          name: 'Calibri',
          size: 10.5,
          bold: true,
          color: { argb: isIncome ? 'FF059669' : 'FFE11D48' },
        };
      } else if (colNumber === 5) {
        cell.numFmt = CURRENCY_FORMAT;
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.font = {
          name: 'Calibri',
          size: 10.5,
          bold: true,
          color: { argb: isIncome ? 'FF059669' : 'FF0F172A' },
        };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });
  });

  const lastDataRow = Math.max(firstDataRow, firstDataRow + sortedTx.length - 1);

  if (sortedTx.length > 0) {
    const totalRowIdx = lastDataRow + 1;
    const totalRow = txSheet.getRow(totalRowIdx);
    totalRow.values = [
      '',
      'TOTAL FILTRADO (SUBTOTAL)',
      '',
      '',
      { formula: `SUBTOTAL(9,E${firstDataRow}:E${lastDataRow})` },
      '',
    ];
    totalRow.height = 24;
    totalRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'double', color: { argb: 'FF475569' } },
      };
      if (colNumber === 5) {
        cell.numFmt = CURRENCY_FORMAT;
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
      }
    });

    txSheet.autoFilter = {
      from: { row: headerRowIndex, column: 1 },
      to: { row: lastDataRow, column: 6 },
    };
  }

  txSheet.columns = [
    { width: 14 },
    { width: 38 },
    { width: 26 },
    { width: 14 },
    { width: 18 },
    { width: 22 },
  ];

  // =========================================================================
  // 2. ABA: RESUMO EXECUTIVO (Com fórmulas dinâmicas ligadas à aba Lançamentos)
  // =========================================================================
  const summarySheet = workbook.addWorksheet('Resumo Executivo', {
    views: [{ showGridLines: true }],
  });

  summarySheet.mergeCells('A1:D1');
  const sumTitle = summarySheet.getCell('A1');
  sumTitle.value = 'HORIZON FINANCES — RESUMO EXECUTIVO';
  sumTitle.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  sumTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  sumTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summarySheet.getRow(1).height = 34;

  summarySheet.mergeCells('A2:D2');
  const sumSub = summarySheet.getCell('A2');
  sumSub.value = `Escopo: ${filterLabel}  |  Gerado em: ${new Date().toLocaleString('pt-BR')}`;
  sumSub.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  sumSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  sumSub.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  summarySheet.getRow(2).height = 20;

  // Bloco KPIs
  summarySheet.getCell('A4').value = 'INDICADORES GERAIS';
  summarySheet.getCell('A4').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };

  const kpiHeaders = summarySheet.getRow(5);
  kpiHeaders.values = ['Indicador', 'Valor (R$)', 'Observação'];
  kpiHeaders.height = 22;
  kpiHeaders.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  const typeRange = `'Lançamentos'!$D$${firstDataRow}:$D$${lastDataRow}`;
  const valRange = `'Lançamentos'!$E$${firstDataRow}:$E$${lastDataRow}`;
  const catRange = `'Lançamentos'!$C$${firstDataRow}:$C$${lastDataRow}`;

  const kpiRows: Array<[string, { formula: string } | number, string, string]> = [
    [
      'Total de Receitas',
      sortedTx.length > 0 ? { formula: `SUMIF(${typeRange},"Receita",${valRange})` } : 0,
      'Entradas registradas no período',
      'FF059669',
    ],
    [
      'Total de Despesas',
      sortedTx.length > 0 ? { formula: `SUMIF(${typeRange},"Despesa",${valRange})` } : 0,
      'Saídas registradas no período',
      'FFE11D48',
    ],
    [
      'Saldo Líquido',
      { formula: 'B6-B7' },
      'Receitas menos Despesas',
      'FF0F172A',
    ],
  ];

  kpiRows.forEach(([label, val, note, colorArgb], i) => {
    const r = summarySheet.getRow(6 + i);
    r.values = [label, val, note];
    r.height = 22;
    r.getCell(1).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
    r.getCell(2).numFmt = CURRENCY_FORMAT;
    r.getCell(2).font = { name: 'Calibri', size: 11, bold: true, color: { argb: colorArgb } };
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(3).font = { name: 'Calibri', size: 10, color: { argb: 'FF64748B' } };
    r.eachCell((c) => {
      c.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });
  });

  // Bloco Despesas por Pilar
  summarySheet.getCell('A10').value = 'DESPESAS POR CATEGORIA (5 PILARES PRINCIPAIS)';
  summarySheet.getCell('A10').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };

  const catHeaderRow = summarySheet.getRow(11);
  catHeaderRow.values = ['Categoria', 'Total Gasto (R$)', '% das Despesas', 'Escopo'];
  catHeaderRow.height = 22;
  catHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  });

  const catStartRow = 12;
  const catEndRow = catStartRow + EXPENSE_PILLARS.length - 1;
  const catTotalRowIdx = catEndRow + 1;

  EXPENSE_PILLARS.forEach((pillar, idx) => {
    const rIdx = catStartRow + idx;
    const r = summarySheet.getRow(rIdx);
    const totalFormula =
      sortedTx.length > 0
        ? { formula: `SUMIFS(${valRange},${catRange},A${rIdx},${typeRange},"Despesa")` }
        : 0;

    r.values = [
      pillar.name,
      totalFormula,
      { formula: `IF($B$${catTotalRowIdx}>0, B${rIdx}/$B$${catTotalRowIdx}, 0)` },
      pillar.description,
    ];
    r.height = 24;
    r.getCell(1).font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF0F172A' } };
    r.getCell(2).numFmt = CURRENCY_FORMAT;
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(3).numFmt = PERCENT_FORMAT;
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(4).font = { name: 'Calibri', size: 9.5, color: { argb: 'FF475569' } };
    r.getCell(4).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };

    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    r.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      c.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });
  });

  const catTotalRow = summarySheet.getRow(catTotalRowIdx);
  catTotalRow.values = [
    'TOTAL DOS 5 PILARES',
    { formula: `SUM(B${catStartRow}:B${catEndRow})` },
    { formula: `SUM(C${catStartRow}:C${catEndRow})` },
    '',
  ];
  catTotalRow.height = 24;
  catTotalRow.eachCell((c, col) => {
    c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    c.border = {
      top: { style: 'medium', color: { argb: 'FF94A3B8' } },
      bottom: { style: 'double', color: { argb: 'FF475569' } },
    };
    if (col === 2) {
      c.numFmt = CURRENCY_FORMAT;
      c.alignment = { vertical: 'middle', horizontal: 'right' };
    } else if (col === 3) {
      c.numFmt = PERCENT_FORMAT;
      c.alignment = { vertical: 'middle', horizontal: 'right' };
    }
  });

  summarySheet.columns = [
    { width: 28 },
    { width: 20 },
    { width: 18 },
    { width: 65 },
  ];

  // =========================================================================
  // 3. ABA: GUIA DE CATEGORIAS
  // =========================================================================
  const guideSheet = workbook.addWorksheet('Guia de Categorias');
  guideSheet.mergeCells('A1:C1');
  const guideTitle = guideSheet.getCell('A1');
  guideTitle.value = 'GUIA DE ORGANIZAÇÃO — 5 PILARES DE DESPESAS';
  guideTitle.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  guideTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  guideTitle.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  guideSheet.getRow(1).height = 30;

  const guideHeader = guideSheet.getRow(3);
  guideHeader.values = ['Ícone', 'Pilar / Categoria', 'Itens Incluídos'];
  guideHeader.height = 22;
  guideHeader.eachCell((c) => {
    c.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  });

  EXPENSE_PILLARS.forEach((p, idx) => {
    const r = guideSheet.getRow(4 + idx);
    r.values = [p.emoji, p.name, p.description];
    r.height = 34;
    r.getCell(1).alignment = { vertical: 'middle', horizontal: 'center' };
    r.getCell(2).font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'left' };
    r.getCell(3).font = { name: 'Calibri', size: 10.5, color: { argb: 'FF334155' } };
    r.getCell(3).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    r.eachCell((c) => {
      c.border = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } };
    });
  });

  guideSheet.columns = [{ width: 10 }, { width: 28 }, { width: 75 }];

  // =========================================================================
  // DOWNLOAD NO NAVEGADOR
  // =========================================================================
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const today = new Date().toISOString().split('T')[0];
  link.href = url;
  link.download = `horizon-finances-${today}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
