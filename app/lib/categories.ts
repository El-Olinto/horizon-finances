export interface CategoryInfo {
  name: string;
  emoji: string;
  colorClass: string;
  hexColor: string;
  description: string;
  isPrimaryPillar?: boolean;
}

export const EXPENSE_PILLARS: CategoryInfo[] = [
  {
    name: 'Educação',
    emoji: '🎓',
    colorClass: 'bg-indigo-500',
    hexColor: '#6366F1',
    description:
      'Mensalidade escolar, material escolar, livros, fardamento, cursos extracurriculares (idiomas, informática, preparatório ENEM/IFRN) e transporte escolar.',
    isPrimaryPillar: true,
  },
  {
    name: 'Alimentação e Moradia',
    emoji: '🏠',
    colorClass: 'bg-amber-500',
    hexColor: '#F59E0B',
    description:
      'Quota-parte das despesas da casa (supermercado, feira, açougue, energia elétrica, água e internet — essenciais inclusive para os estudos).',
    isPrimaryPillar: true,
  },
  {
    name: 'Saúde e Higiene',
    emoji: '🩺',
    colorClass: 'bg-rose-500',
    hexColor: '#F43F5E',
    description:
      'Plano de saúde, consultas médicas ou odontológicas, medicamentos de uso contínuo ou eventual, óculos/aparelho ortodôntico e itens de higiene pessoal.',
    isPrimaryPillar: true,
  },
  {
    name: 'Vestuário e Calçados',
    emoji: '👕',
    colorClass: 'bg-cyan-500',
    hexColor: '#06B6D4',
    description:
      'Roupas e calçados compatíveis com a fase de crescimento rápido aos 16 anos.',
    isPrimaryPillar: true,
  },
  {
    name: 'Lazer e Desenvolvimento',
    emoji: '⚽',
    colorClass: 'bg-purple-500',
    hexColor: '#A855F7',
    description:
      'Atividades esportivas, culturais ou de lazer básico.',
    isPrimaryPillar: true,
  },
];

export const OTHER_CATEGORIES: CategoryInfo[] = [
  {
    name: 'Geral',
    emoji: '📌',
    colorClass: 'bg-slate-500',
    hexColor: '#64748B',
    description: 'Despesas ou receitas gerais não classificadas nos pilares principais.',
  },
  {
    name: 'Trabalho',
    emoji: '💼',
    colorClass: 'bg-emerald-500',
    hexColor: '#10B981',
    description: 'Rendimentos de trabalho, salários e honorários.',
  },
  {
    name: 'Investimentos',
    emoji: '📈',
    colorClass: 'bg-teal-500',
    hexColor: '#14B8A6',
    description: 'Aportes, rendimentos e reservas financeiras.',
  },
  {
    name: 'Caixinhas',
    emoji: '🐷',
    colorClass: 'bg-pink-500',
    hexColor: '#EC4899',
    description: 'Movimentações para metas e caixinhas.',
  },
  {
    name: 'Contas',
    emoji: '🧾',
    colorClass: 'bg-orange-500',
    hexColor: '#F97316',
    description: 'Contas e tarifas diversas.',
  },
  {
    name: 'Transporte',
    emoji: '🚌',
    colorClass: 'bg-blue-500',
    hexColor: '#3B82F6',
    description: 'Deslocamentos urbanos e transporte geral.',
  },
  {
    name: 'Outros',
    emoji: '📦',
    colorClass: 'bg-zinc-500',
    hexColor: '#71717A',
    description: 'Outras movimentações.',
  },
];

export const ALL_CATEGORIES: CategoryInfo[] = [
  ...EXPENSE_PILLARS,
  ...OTHER_CATEGORIES,
];

export const CATEGORY_NAMES: string[] = ALL_CATEGORIES.map((c) => c.name);

export const CATEGORY_COLOR_MAP: Record<string, string> = Object.fromEntries(
  ALL_CATEGORIES.map((c) => [c.name, c.colorClass])
);

export function getCategoryInfo(name: string): CategoryInfo | undefined {
  return ALL_CATEGORIES.find((c) => c.name === name);
}
