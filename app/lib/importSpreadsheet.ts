import ExcelJS from 'exceljs';
import { CATEGORY_NAMES } from './categories';

export interface ParsedTransaction {
  tempId: string;
  date: string; // YYYY-MM-DD
  title: string;
  category: string;
  type: 'income' | 'expense';
  amount: number;
  selected: boolean;
}

export const AI_STATEMENT_PROMPT = `Você é um assistente financeiro especialista. Vou te enviar um extrato bancário (em PDF, planilha ou texto).
Converta TODAS as movimentações desse extrato em uma planilha (.xlsx ou .csv) exatamente com as 5 colunas abaixo, na primeira linha (cabeçalho):

Data,Descrição,Categoria,Tipo,Valor

Regras obrigatórias:
1. Data: formato YYYY-MM-DD (ex: 2026-12-15).
2. Descrição: nome curto e limpo do lançamento (sem códigos bancários gigantes).
3. Categoria: escolha OBRIGATORIAMENTE uma destas opções exatas:
   - Educação (mensalidade escolar, material escolar, livros, fardamento, cursos extracurriculares, transporte escolar)
   - Alimentação e Moradia (supermercado, feira, açougue, energia elétrica, água, internet, aluguel/casa)
   - Saúde e Higiene (plano de saúde, consultas médicas/odontológicas, medicamentos, óculos/aparelho, higiene pessoal)
   - Vestuário e Calçados (roupas e calçados)
   - Lazer e Desenvolvimento (esportes, cultura, lazer básico)
   - Trabalho (salário, recebimentos profissionais, pix recebido de trabalho)
   - Investimentos (aplicações, rendimentos, resgates)
   - Contas (boletos, tarifas bancárias, impostos diversos)
   - Transporte (combustível, aplicativo, ônibus, passagem)
   - Geral (quando não se encaixar claramente nas anteriores)
4. Tipo: escreva apenas "Receita" (entradas/créditos) ou "Despesa" (saídas/débitos).
5. Valor: número positivo com ponto decimal, sem "R$" (ex: 150.50).

Gere o arquivo pronto para download em .xlsx (ou .csv separado por vírgula). Não inclua linhas de saldo total ou cabeçalhos extras.`;

function normalizeCategory(raw: string): string {
  const clean = raw.trim().toLowerCase();
  const exact = CATEGORY_NAMES.find((c) => c.toLowerCase() === clean);
  if (exact) return exact;

  if (clean.includes('educa') || clean.includes('escola') || clean.includes('curso') || clean.includes('livro')) {
    return 'Educação';
  }
  if (clean.includes('aliment') || clean.includes('moradia') || clean.includes('mercado') || clean.includes('casa')) {
    return 'Alimentação e Moradia';
  }
  if (clean.includes('saúd') || clean.includes('saud') || clean.includes('higiene') || clean.includes('farm') || clean.includes('médic')) {
    return 'Saúde e Higiene';
  }
  if (clean.includes('vestu') || clean.includes('roupa') || clean.includes('calçad') || clean.includes('calcad')) {
    return 'Vestuário e Calçados';
  }
  if (clean.includes('lazer') || clean.includes('esport') || clean.includes('cultur')) {
    return 'Lazer e Desenvolvimento';
  }
  if (clean.includes('trabalh') || clean.includes('salár') || clean.includes('salar')) {
    return 'Trabalho';
  }
  if (clean.includes('invest')) {
    return 'Investimentos';
  }
  if (clean.includes('conta') || clean.includes('tarif')) {
    return 'Contas';
  }
  if (clean.includes('transp') || clean.includes('uber') || clean.includes('combust')) {
    return 'Transporte';
  }
  return 'Geral';
}

function parseDateValue(val: unknown): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().split('T')[0];
  }
  const str = String(val ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const brMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (brMatch) {
    const [, d, m, y] = brMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return new Date().toISOString().split('T')[0];
}

function parseAmountValue(val: unknown): number {
  if (typeof val === 'number') {
    return Math.abs(val);
  }
  let str = String(val ?? '').replace(/R\$|\s/g, '').trim();
  if (!str) return 0;

  // Se tiver vírgula e ponto (ex: 1.234,56), remove pontos de milhar e troca vírgula por ponto
  if (str.includes(',') && str.includes('.')) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (str.includes(',')) {
    str = str.replace(',', '.');
  }

  const num = Number(str);
  return Number.isFinite(num) ? Math.abs(num) : 0;
}

function parseTypeValue(rawType: unknown, rawAmount?: unknown): 'income' | 'expense' {
  const str = String(rawType ?? '').trim().toLowerCase();
  if (
    str.includes('receita') ||
    str.includes('entrada') ||
    str.includes('crédit') ||
    str.includes('credit') ||
    str === 'income' ||
    str === '+'
  ) {
    return 'income';
  }
  if (
    str.includes('despesa') ||
    str.includes('saída') ||
    str.includes('saida') ||
    str.includes('débit') ||
    str.includes('debit') ||
    str === 'expense' ||
    str === '-'
  ) {
    return 'expense';
  }
  if (typeof rawAmount === 'number' && rawAmount > 0) return 'income';
  if (typeof rawAmount === 'string' && rawAmount.trim().startsWith('-')) return 'expense';
  return 'expense';
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function mapRowsToTransactions(rows: unknown[][]): ParsedTransaction[] {
  if (rows.length === 0) return [];

  // Encontra linha de cabeçalho (procura por 'data' e ('valor' ou 'descri'))
  let headerIdx = 0;
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const joined = rows[i].map((c) => String(c ?? '').toLowerCase()).join(' ');
    if (joined.includes('data') && (joined.includes('valor') || joined.includes('descri'))) {
      headerIdx = i;
      break;
    }
  }

  const headers = rows[headerIdx].map((h) => String(h ?? '').trim().toLowerCase());
  const findCol = (keywords: string[], fallback: number) => {
    const idx = headers.findIndex((h) => keywords.some((k) => h.includes(k)));
    return idx >= 0 ? idx : fallback;
  };

  const colDate = findCol(['data', 'date'], 0);
  const colTitle = findCol(['descri', 'título', 'titulo', 'hist', 'title'], 1);
  const colCat = findCol(['categ'], 2);
  const colType = findCol(['tipo', 'type'], 3);
  const colAmount = findCol(['valor', 'amount', 'quantia'], 4);

  const parsed: ParsedTransaction[] = [];

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => String(cell ?? '').trim() === '')) continue;

    const title = String(row[colTitle] ?? '').trim();
    const rawAmount = row[colAmount];
    const amount = parseAmountValue(rawAmount);

    if (!title || amount <= 0) continue;
    if (title.toLowerCase().includes('total filtrado') || title.toLowerCase() === 'total') continue;

    parsed.push({
      tempId: `imp-${i}-${Math.random().toString(36).slice(2, 7)}`,
      date: parseDateValue(row[colDate]),
      title,
      category: normalizeCategory(String(row[colCat] ?? 'Geral')),
      type: parseTypeValue(row[colType], rawAmount),
      amount,
      selected: true,
    });
  }

  return parsed;
}

export async function parseStatementFile(file: File): Promise<ParsedTransaction[]> {
  const name = file.name.toLowerCase();

  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];

    const firstLine = lines[0];
    const delimiter =
      (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : ',';
    const rows = lines.map((line) => splitCsvLine(line, delimiter));
    return mapRowsToTransactions(rows);
  }

  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  // Prefere aba 'Lançamentos' se existir (compatível até com a planilha exportada pelo próprio Horizon!)
  const sheet =
    workbook.getWorksheet('Lançamentos') || workbook.worksheets[0];
  if (!sheet) return [];

  const rows: unknown[][] = [];
  sheet.eachRow((row) => {
    const values = (row.values as unknown[]).slice(1); // ExcelJS é 1-indexed
    const normalized = values.map((v) => {
      if (v && typeof v === 'object' && 'result' in (v as Record<string, unknown>)) {
        return (v as { result: unknown }).result;
      }
      if (v && typeof v === 'object' && 'text' in (v as Record<string, unknown>)) {
        return (v as { text: unknown }).text;
      }
      return v;
    });
    rows.push(normalized);
  });

  return mapRowsToTransactions(rows);
}
