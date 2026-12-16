'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { supabase } from './lib/supabase';
import Auth from './components/Auth';
import Logo from './components/Logo';
import ProfileModal from './components/ProfileModal';
import NewTransactionModal from './components/NewTransactionModal';
import EditTransactionModal from './components/EditTransactionModal';
import NewGoalModal from './components/NewGoalModal';
import EditGoalModal from './components/EditGoalModal';
import ManageGoalMoneyModal from './components/ManageGoalMoneyModal';
import CategoryChart from './components/CategoryChart';
import TimeChart from './components/TimeChart';
import ConfirmModal from './components/ConfirmModal';
import AppleEmoji from './components/AppleEmoji';
import ResetPasswordModal from './components/ResetPasswordModal';
import ManageAccountsModal, { AccountItem } from './components/ManageAccountsModal';
import { ALL_CATEGORIES, EXPENSE_PILLARS } from './lib/categories';
import { exportTransactionsToXlsx } from './lib/exportSpreadsheet';
import { FileSpreadsheet, Shield, Lock, FileUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { SecuritySettingsModal, SecurityLockScreen } from './components/SecurityModal';
import ImportStatementModal from './components/ImportStatementModal';
import SharedGoalsView from './components/SharedGoalsView';
import FinancialAssistantView from './components/FinancialAssistantView';
import { getStoredPinHash } from './lib/security';
import { getGoalAccountId } from './lib/goalBankStore';

interface Transaction {
  id: string;
  title: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  date: string;
  account_id?: string;
}

interface Goal {
  id: string;
  title: string;
  target_amount: number;
  current_amount: number;
  deadline?: string;
  category: string;
  account_id?: string | null;
}

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [checkingProfile, setCheckingProfile] = useState(false);
  const [theme, setTheme] = useState('interestelar');

  // Modo Privado (Ocultar Valores)
  const [isPrivateMode, setIsPrivateMode] = useState(false);

  // Navegação
  const [currentNavTab, setCurrentNavTab] = useState<'inicio' | 'transacoes' | 'metas' | 'analises'>('inicio');
  const [activeSidebarView, setActiveSidebarView] = useState<'dashboard' | 'shared_goals' | 'assistant'>('dashboard');

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const metasSectionRef = useRef<HTMLElement>(null);
  const transacoesSectionRef = useRef<HTMLElement>(null);
  const analisesSectionRef = useRef<HTMLElement>(null);

  // Modais de Controle
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [isAccountsModalOpen, setIsAccountsModalOpen] = useState(false);

  // Carteiras e Bancos
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [filterAccount, setFilterAccount] = useState<string>('all');

  // Transações
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(false);
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [isScreenLocked, setIsScreenLocked] = useState(false);
  const [hasSecurityPin, setHasSecurityPin] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  // Minimização de Secções
  const [isChartsMinimized, setIsChartsMinimized] = useState(false);
  const [isGoalsMinimized, setIsGoalsMinimized] = useState(false);
  const [isTransactionsMinimized, setIsTransactionsMinimized] = useState(false);

  // Filtros e Ordenação
  const [sortOrder, setSortOrder] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [filterPeriod, setFilterPeriod] = useState<'all' | 'week' | 'month'>('all');
  const [filterType, setFilterType] = useState<'all' | 'income' | 'expense'>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Período específico para Entradas e Saídas do painel principal
  const [summaryPeriod, setSummaryPeriod] = useState<'all' | 'year' | 'month' | 'week' | 'day'>('all');
  const [summaryPeriodOffset, setSummaryPeriodOffset] = useState<number>(0);

  // Caixinhas / Metas
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loadingGoals, setLoadingGoals] = useState(false);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [openDropdownGoalId, setOpenDropdownGoalId] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [managingGoal, setManagingGoal] = useState<Goal | null>(null);

  const [confirmDeleteConfig, setConfirmDeleteConfig] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    action: async () => {},
  });

  // Primeiro Acesso com Google OAuth
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);

  const isAnyModalOpen =
    isProfileModalOpen ||
    isResetPasswordOpen ||
    isAccountsModalOpen ||
    isTxModalOpen ||
    Boolean(editingTransaction) ||
    isGoalModalOpen ||
    Boolean(editingGoal) ||
    Boolean(managingGoal) ||
    confirmDeleteConfig.isOpen;

  const applyTheme = async (themeName: string) => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove('theme-day', 'theme-interestelar', 'theme-vintage_cute', 'theme-editorial');
      document.body.classList.add(`theme-${themeName}`);
    }
    setTheme(themeName);

    if (session?.user) {
      await supabase
        .from('profiles')
        .update({ theme_preference: themeName })
        .eq('id', session.user.id);
    }
  };

  useEffect(() => {
    if (!session?.user?.id) {
      setHasSecurityPin(false);
      setIsScreenLocked(false);
      return;
    }

    const pinExists = Boolean(getStoredPinHash(session.user.id));
    setHasSecurityPin(pinExists);

    const INACTIVITY_MS = 15 * 60 * 1000; // 15 minutos
    let inactivityTimer: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(() => {
        if (getStoredPinHash(session.user.id)) {
          setIsScreenLocked(true);
        } else {
          supabase.auth.signOut();
        }
      }, INACTIVITY_MS);
    };

    const events = ['mousemove', 'keydown', 'touchstart', 'click'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      clearTimeout(inactivityTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [session?.user?.id]);

  const fetchAccounts = async (userId: string) => {
    const { data } = await supabase
      .from('accounts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (data) setAccounts(data);
  };

  const fetchTransactions = async (userId: string) => {
    setLoadingTx(true);
    const { data } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });

    if (data) setTransactions(data);
    setLoadingTx(false);
  };

  const fetchGoals = async (userId: string) => {
    setLoadingGoals(true);
    const { data } = await supabase
      .from('goals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (data) setGoals(data);
    setLoadingGoals(false);
  };

  const reloadAfterChange = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  useEffect(() => {
    const handleChunkOrDeployError = (event: ErrorEvent | PromiseRejectionEvent) => {
      const msg =
        'message' in event
          ? String(event.message || '')
          : String((event as PromiseRejectionEvent).reason?.message || '');
      if (msg.includes('ChunkLoadError') || msg.includes('Loading chunk')) {
        const key = 'horizon_auto_reload_ts';
        const last = Number(sessionStorage.getItem(key) || 0);
        if (Date.now() - last > 10000) {
          sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
        }
      }
    };
    window.addEventListener('error', handleChunkOrDeployError);
    window.addEventListener('unhandledrejection', handleChunkOrDeployError);
    return () => {
      window.removeEventListener('error', handleChunkOrDeployError);
      window.removeEventListener('unhandledrejection', handleChunkOrDeployError);
    };
  }, []);

  const promptDeleteTransaction = (tx: Transaction) => {
    setConfirmDeleteConfig({
      isOpen: true,
      title: theme === 'vintage_cute' ? 'Eliminar Registo?' : 'Eliminar Movimentação',
      message: `Tem a certeza de que pretende eliminar "${tx.title}" no valor de R$ ${Number(tx.amount).toFixed(2)}?`,
      action: async () => {
        const { error } = await supabase.from('transactions').delete().eq('id', tx.id);
        if (!error && session?.user) {
          reloadAfterChange();
        }
      },
    });
  };

  const promptDeleteGoal = (goal: Goal) => {
    setOpenDropdownGoalId(null);
    setConfirmDeleteConfig({
      isOpen: true,
      title: theme === 'vintage_cute' ? 'Remover Caixinha?' : 'Eliminar Caixinha',
      message: `Pretende eliminar a caixinha "${goal.title}"? O valor guardado não volta automaticamente ao saldo se não resgatar antes.`,
      action: async () => {
        const { error } = await supabase.from('goals').delete().eq('id', goal.id);
        if (!error && session?.user) {
          reloadAfterChange();
        }
      },
    });
  };

  const handleExecuteConfirm = async () => {
    await confirmDeleteConfig.action();
    setConfirmDeleteConfig((prev) => ({ ...prev, isOpen: false }));
  };

  const refreshUser = async () => {
    setLoading(true);
    setCheckingProfile(true);

    try {
      const { data: { session: freshSession } } = await supabase.auth.getSession();
      setSession(freshSession);

      if (!freshSession?.user) {
        setProfile(null);
        applyTheme('interestelar');
        return;
      }

      let { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', freshSession.user.id)
        .maybeSingle();

      // Sincroniza metadados do cadastro OTP caso o registo na tabela ainda não tenha subido
      if (!data && freshSession.user.user_metadata?.username) {
        const meta = freshSession.user.user_metadata;
        const { data: createdProfile } = await supabase
          .from('profiles')
          .upsert([
            {
              id: freshSession.user.id,
              username: meta.username,
              full_name: meta.full_name || meta.username,
              email: freshSession.user.email?.toLowerCase(),
              theme_preference: 'day',
            },
          ])
          .select()
          .single();
        data = createdProfile;
      }

      if (data && data.username) {
        setProfile(data);
        applyTheme(data.theme_preference || 'day');
        await Promise.all([
          fetchAccounts(freshSession.user.id),
          fetchTransactions(freshSession.user.id),
          fetchGoals(freshSession.user.id),
        ]);
      } else {
        setProfile(null);
        applyTheme('interestelar');
      }
    } catch (e) {
      console.error('Erro ao sincronizar perfil:', e);
      setProfile(null);
    } finally {
      setCheckingProfile(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, currentSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setSession(currentSession);
        setIsResetPasswordOpen(true);
        setLoading(false);
        setCheckingProfile(false);
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        await refreshUser();
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
        setProfile(null);
        setTransactions([]);
        setGoals([]);
        setAccounts([]);
        applyTheme('interestelar');
        setCheckingProfile(false);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user) return;

    const cleanUsername = newUsername.trim().toLowerCase().replace(/^@/, '');
    if (cleanUsername.length < 3) {
      setUsernameError('O @username deve ter no mínimo 3 caracteres.');
      return;
    }

    if (newPassword.length < 6) {
      setUsernameError('A senha precisa ter no mínimo 6 caracteres.');
      return;
    }

    setSavingUsername(true);
    setUsernameError('');

    try {
      const { data: existing } = await supabase
        .from('profiles')
        .select('username')
        .eq('username', cleanUsername)
        .maybeSingle();

      if (existing) throw new Error('Este @username já está em uso.');

      const { error: passErr } = await supabase.auth.updateUser({ password: newPassword });
      if (passErr) throw passErr;

      const { data, error } = await supabase
        .from('profiles')
        .upsert([
          {
            id: session.user.id,
            username: cleanUsername,
            full_name: session.user.user_metadata?.full_name || cleanUsername,
            email: session.user.email?.toLowerCase(),
            avatar_url: session.user.user_metadata?.avatar_url || '',
            theme_preference: 'day',
          },
        ])
        .select()
        .single();

      if (error) throw error;

      await supabase.from('accounts').insert([
        { user_id: session.user.id, name: 'Nubank', icon: '🟣', color: '#8a05be' },
        { user_id: session.user.id, name: 'Inter', icon: '🟠', color: '#ff7a00' },
        { user_id: session.user.id, name: 'Dinheiro em Espécie', icon: '💵', color: '#10b981' },
      ]);

      setProfile(data);
      applyTheme('day');
    } catch (err: any) {
      setUsernameError(err.message || 'Erro ao registrar perfil');
    } finally {
      setSavingUsername(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setTransactions([]);
    setGoals([]);
    setAccounts([]);
    applyTheme('interestelar');
    setLoading(false);
  };

  const totalIncome = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const totalExpense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + Number(t.amount), 0);

  const currentBalance = totalIncome - totalExpense;
  const totalInGoals = goals.reduce((acc, g) => acc + Number(g.current_amount || 0), 0);

  const periodSummary = useMemo(() => {
    const now = new Date();
    let label = 'Geral';

    const matchesPeriod = (dateStr?: string) => {
      if (summaryPeriod === 'all') return true;
      const dateOnly = dateStr?.split('T')[0];
      if (!dateOnly) return false;
      const target = new Date(dateOnly + 'T00:00:00');
      if (Number.isNaN(target.getTime())) return false;

      if (summaryPeriod === 'year') {
        const targetYear = now.getFullYear() + summaryPeriodOffset;
        return target.getFullYear() === targetYear;
      }

      if (summaryPeriod === 'month') {
        const ref = new Date(now.getFullYear(), now.getMonth() + summaryPeriodOffset, 1);
        return target.getFullYear() === ref.getFullYear() && target.getMonth() === ref.getMonth();
      }

      if (summaryPeriod === 'week') {
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay() + summaryPeriodOffset * 7);
        startOfWeek.setHours(0, 0, 0, 0);

        const endOfWeek = new Date(startOfWeek);
        endOfWeek.setDate(startOfWeek.getDate() + 6);
        endOfWeek.setHours(23, 59, 59, 999);

        return target >= startOfWeek && target <= endOfWeek;
      }

      if (summaryPeriod === 'day') {
        const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() + summaryPeriodOffset);
        return (
          target.getFullYear() === ref.getFullYear() &&
          target.getMonth() === ref.getMonth() &&
          target.getDate() === ref.getDate()
        );
      }

      return true;
    };

    if (summaryPeriod === 'year') {
      const targetYear = now.getFullYear() + summaryPeriodOffset;
      label = summaryPeriodOffset === 0 ? `Ano (${targetYear})` : `${targetYear}`;
    } else if (summaryPeriod === 'month') {
      const ref = new Date(now.getFullYear(), now.getMonth() + summaryPeriodOffset, 1);
      const formatted = ref.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');
      label = formatted.charAt(0).toUpperCase() + formatted.slice(1);
    } else if (summaryPeriod === 'week') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay() + summaryPeriodOffset * 7);
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 6);
      const fmt = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      label = summaryPeriodOffset === 0 ? `Semana (${fmt(startOfWeek)} - ${fmt(endOfWeek)})` : `${fmt(startOfWeek)} - ${fmt(endOfWeek)}`;
    } else if (summaryPeriod === 'day') {
      const ref = new Date(now.getFullYear(), now.getMonth(), now.getDate() + summaryPeriodOffset);
      if (summaryPeriodOffset === 0) label = 'Hoje';
      else if (summaryPeriodOffset === -1) label = 'Ontem';
      else label = ref.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    let income = 0;
    let expense = 0;
    transactions.forEach((t) => {
      if (!matchesPeriod(t.date)) return;
      if (t.type === 'income') income += Number(t.amount);
      else if (t.type === 'expense') expense += Number(t.amount);
    });

    return { income, expense, label };
  }, [transactions, summaryPeriod, summaryPeriodOffset]);

  const accountMap = useMemo(() => {
    const map = new Map<string, AccountItem>();
    accounts.forEach((acc) => map.set(acc.id, acc));
    return map;
  }, [accounts]);

  const isDateInCurrentWeek = (dateStr: string) => {
    const target = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(startOfWeek);
    endOfWeek.setDate(startOfWeek.getDate() + 6);
    endOfWeek.setHours(23, 59, 59, 999);

    return target >= startOfWeek && target <= endOfWeek;
  };

  const isDateInCurrentMonth = (dateStr: string) => {
    const target = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    return target.getFullYear() === now.getFullYear() && target.getMonth() === now.getMonth();
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      const matchesType = filterType === 'all' || tx.type === filterType;
      const matchesCategory = filterCategory === 'all' || tx.category === filterCategory;
      const matchesAccount = filterAccount === 'all' || tx.account_id === filterAccount;
      const matchesSearch = tx.title.toLowerCase().includes(searchTerm.toLowerCase().trim());

      let matchesPeriod = true;
      if (filterPeriod === 'week') matchesPeriod = isDateInCurrentWeek(tx.date);
      if (filterPeriod === 'month') matchesPeriod = isDateInCurrentMonth(tx.date);

      return matchesType && matchesCategory && matchesAccount && matchesSearch && matchesPeriod;
    });
  }, [transactions, filterType, filterCategory, filterAccount, searchTerm, filterPeriod]);

  const groupedTransactionsByDay = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};

    filteredTransactions.forEach((tx) => {
      const dayKey = tx.date || 'Sem data';
      if (!groups[dayKey]) groups[dayKey] = [];
      groups[dayKey].push(tx);
    });

    Object.keys(groups).forEach((day) => {
      groups[day].sort((a, b) => {
        if (sortOrder === 'amount_desc') return Number(b.amount) - Number(a.amount);
        if (sortOrder === 'amount_asc') return Number(a.amount) - Number(b.amount);
        return 0;
      });
    });

    const sortedDays = Object.keys(groups).sort((a, b) => {
      if (sortOrder === 'date_asc') return new Date(a).getTime() - new Date(b).getTime();
      return new Date(b).getTime() - new Date(a).getTime();
    });

    return sortedDays.map((day) => ({
      date: day,
      items: groups[day],
    }));
  }, [filteredTransactions, sortOrder]);

  const formatMoney = (val: number, prefix: string = 'R$ ') => {
    if (isPrivateMode) return '••••••';
    return `${prefix}${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
  };

  const handleExportCSV = () => {
    const listToExport = filteredTransactions.length > 0 ? filteredTransactions : transactions;

    if (listToExport.length === 0) {
      alert('Não existem movimentações para exportar.');
      return;
    }

    const headers = ['ID', 'Data', 'Título da Movimentação', 'Tipo', 'Categoria', 'Instituição / Carteira', 'Valor (R$)'];

    let sumIncome = 0;
    let sumExpense = 0;

    const rows = listToExport.map((t, idx) => {
      const isInc = t.type === 'income';
      if (isInc) sumIncome += Number(t.amount);
      else sumExpense += Number(t.amount);

      const acc = t.account_id ? accountMap.get(t.account_id) : null;
      const accName = acc ? `${acc.icon || ''} ${acc.name}`.trim() : 'Geral';

      return [
        `#${idx + 1}`,
        t.date,
        `"${t.title.replace(/"/g, '""')}"`,
        isInc ? 'Entrada (+)' : 'Saída (-)',
        `"${t.category}"`,
        `"${accName.replace(/"/g, '""')}"`,
        Number(t.amount).toFixed(2).replace('.', ','),
      ];
    });

    const separator = ['---', '---', '---', '---', '---', '---', '---'];
    const rowTotalIncome = ['', '', 'TOTAL DE ENTRADAS', 'Entradas', '', '', sumIncome.toFixed(2).replace('.', ',')];
    const rowTotalExpense = ['', '', 'TOTAL DE SAÍDAS', 'Saídas', '', '', sumExpense.toFixed(2).replace('.', ',')];
    const rowBalance = ['', '', 'SALDO CONSOLIDADO', '', '', '', (sumIncome - sumExpense).toFixed(2).replace('.', ',')];

    const allContent = [
      headers.join(';'),
      ...rows.map((r) => r.join(';')),
      separator.join(';'),
      rowTotalIncome.join(';'),
      rowTotalExpense.join(';'),
      rowBalance.join(';'),
    ].join('\n');

    const blob = new Blob(['\uFEFF' + allContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.setAttribute('href', url);
    link.setAttribute('download', `horizon_extrato_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleNavClick = (tab: 'inicio' | 'transacoes' | 'metas' | 'analises') => {
    setCurrentNavTab(tab);
    setActiveSidebarView('dashboard');

    if (!scrollContainerRef.current) return;
    if (tab === 'inicio') scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    else if (tab === 'metas') metasSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    else if (tab === 'transacoes') transacoesSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
    else if (tab === 'analises') analisesSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  if (loading || checkingProfile) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--accent)]"></div>
          <span className="text-xs text-[var(--text-muted)] font-medium">A carregar Horizon Finances...</span>
        </div>
      </main>
    );
  }

  if (!session) {
    return <Auth onSuccess={refreshUser} />;
  }

  // Verifica se o utilizador autenticado veio pelo Google OAuth
  const isGoogleUser = session?.user?.app_metadata?.provider === 'google';

  if (!profile || !profile.username) {
    if (!isGoogleUser) {
      return (
        <main className="min-h-screen flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--accent)]"></div>
            <span className="text-xs text-[var(--text-muted)] font-medium">A sincronizar perfil...</span>
          </div>
        </main>
      );
    }

    return (
      <main className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-md p-6 sm:p-8 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl space-y-5 animate-fade-in">
          <div className="text-center">
            <h2 className="text-xl font-black text-[var(--accent)] flex items-center justify-center gap-2">
              <span>Primeiro acesso com a Google!</span>
              <AppleEmoji emoji="🎉" size={20} />
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1.5 leading-relaxed">
              Defina seu @username e uma palavra-passe para aceder via Google ou diretamente com o seu utilizador.
            </p>
          </div>

          {usernameError && (
            <p className="text-xs text-rose-500 text-center font-bold bg-rose-500/10 p-2 rounded-xl border border-rose-500/20">
              {usernameError}
            </p>
          )}

          <form onSubmit={handleCreateProfile} className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">Seu @username</label>
              <input
                type="text"
                required
                placeholder="ex: guilherme"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] select-text"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[var(--text-main)] mb-1">Definir uma palavra-passe</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] select-text"
              />
            </div>

            <button
              type="submit"
              disabled={savingUsername}
              className="w-full py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-bold text-xs transition-all shadow-md disabled:opacity-50"
            >
              {savingUsername ? 'A configurar...' : 'Concluir Registo'}
            </button>
          </form>

          <div className="pt-2 border-t border-[var(--border-subtle)] text-center">
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-[var(--text-muted)] hover:text-rose-500 transition-colors font-medium"
            >
              Cancelar e voltar
            </button>
          </div>
        </div>
      </main>
    );
  }

  const navTabs = [
    { id: 'inicio', label: 'Início', emoji: theme === 'vintage_cute' ? '🌸' : '🏠' },
    { id: 'transacoes', label: 'Transações', emoji: theme === 'vintage_cute' ? '✨' : '💳' },
    { id: 'metas', label: 'Metas', emoji: theme === 'vintage_cute' ? '🎀' : '📦' },
    { id: 'analises', label: 'Análises', emoji: theme === 'vintage_cute' ? '📊' : '📈' },
  ];

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden flex flex-col select-none">
      <div
        className={`flex-1 flex h-full w-full overflow-hidden transition-all duration-300 ${
          isAnyModalOpen ? 'blur-md pointer-events-none scale-[0.995]' : ''
        }`}
        onClick={() => setOpenDropdownGoalId(null)}
      >
        {/* Barra Lateral Desktop */}
        <aside className="hidden md:flex w-16 sm:w-20 h-full flex-shrink-0 flex-col items-center justify-between py-6 px-2 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] backdrop-blur-xl z-30 select-none">
          <div className="flex flex-col items-center gap-6 w-full">
            <button
              onClick={() => {
                setActiveSidebarView('dashboard');
                setCurrentNavTab('inicio');
                scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              title="Painel Principal"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                activeSidebarView === 'dashboard'
                  ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/30 scale-105'
                  : 'text-[var(--text-muted)] hover:bg-[var(--accent-light)] hover:text-[var(--text-main)]'
              }`}
            >
              <AppleEmoji emoji={theme === 'vintage_cute' ? '🏠' : '📊'} size={20} />
            </button>

            <button
              onClick={() => setActiveSidebarView('shared_goals')}
              title="Metas Partilhadas (Fase Teste)"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all relative ${
                activeSidebarView === 'shared_goals'
                  ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/30 scale-105'
                  : 'text-[var(--text-muted)] hover:bg-[var(--accent-light)] hover:text-[var(--text-main)]'
              }`}
            >
              <AppleEmoji emoji={theme === 'vintage_cute' ? '🎀' : '👥'} size={20} />
              <span className="absolute -top-1.5 -right-2 px-1 py-[1px] rounded-full bg-amber-400 text-slate-950 text-[7px] font-black uppercase tracking-tighter leading-none shadow-sm">
                BETA
              </span>
            </button>

            <button
              onClick={() => setActiveSidebarView('assistant')}
              title="Assistente Financeiro"
              className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                activeSidebarView === 'assistant'
                  ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/30 scale-105'
                  : 'text-[var(--text-muted)] hover:bg-[var(--accent-light)] hover:text-[var(--text-main)]'
              }`}
            >
              <AppleEmoji emoji="🤖" size={20} />
            </button>
          </div>

          <div className="flex flex-col items-center gap-2">
            {hasSecurityPin && (
              <button
                onClick={() => setIsScreenLocked(true)}
                title="Bloquear Tela Agora"
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-amber-400 hover:bg-amber-500/10 transition-all"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => setIsSecurityModalOpen(true)}
              title="Central de Segurança (PIN e Auto-Bloqueio)"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-emerald-400 hover:bg-emerald-500/10 transition-all"
            >
              <Shield className="w-4 h-4" />
            </button>

            <button
              onClick={() => setIsProfileModalOpen(true)}
              title="Definições de Perfil"
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-light)] hover:text-[var(--text-main)] transition-all"
            >
              <AppleEmoji emoji={theme === 'vintage_cute' ? '🌸' : '⚙️'} size={20} />
            </button>
          </div>
        </aside>

        {/* Painel Principal */}
        <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
          <header className="flex-shrink-0 w-full bg-[var(--bg-surface)]/85 backdrop-blur-2xl border-b border-[var(--border-subtle)] shadow-[0_8px_32px_0_rgba(0,0,0,0.18)] z-30 transition-all">
            <div className="px-3 sm:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Logo size={32} />
              </div>

              {/* Pílula Desktop */}
              <nav
                translate="no"
                className="notranslate hidden md:flex items-center p-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-inner"
              >
                {navTabs.map((tab) => (
                  <button
                    key={tab.id}
                    translate="no"
                    onClick={() => handleNavClick(tab.id as any)}
                    className={`notranslate flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-all ${
                      currentNavTab === tab.id && activeSidebarView === 'dashboard'
                        ? 'bg-[var(--accent)] text-white shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                    }`}
                  >
                    <AppleEmoji emoji={tab.emoji} size={14} />
                    <span>{tab.label}</span>
                  </button>
                ))}
              </nav>

              {/* Ações do Topo */}
              <div className="flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsPrivateMode(!isPrivateMode)}
                  title={isPrivateMode ? 'Exibir valores' : 'Ocultar valores'}
                  className={`w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-xs transition-all active:scale-95 ${
                    isPrivateMode
                      ? 'bg-amber-400 text-slate-950 font-black shadow-md'
                      : 'bg-[var(--bg-card)] text-[var(--text-muted)] hover:text-[var(--text-main)]'
                  }`}
                >
                  <AppleEmoji emoji={isPrivateMode ? '🙈' : '👁️'} size={14} />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSidebarView(activeSidebarView === 'assistant' ? 'dashboard' : 'assistant')}
                  className={`md:hidden relative w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-xs active:scale-95 ${
                    activeSidebarView === 'assistant'
                      ? 'bg-[var(--accent)] text-white'
                      : 'bg-[var(--bg-card)]'
                  }`}
                  title="Assistente Financeiro"
                >
                  <AppleEmoji emoji="🤖" size={14} />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSidebarView(activeSidebarView === 'shared_goals' ? 'dashboard' : 'shared_goals')}
                  className="md:hidden relative w-8 h-8 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-xs active:scale-95"
                  title="Metas Partilhadas (Fase Teste)"
                >
                  <AppleEmoji emoji="👥" size={14} />
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-amber-400 rounded-full animate-ping" />
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-amber-400 rounded-full" />
                </button>

                <button
                  onClick={() => setIsTxModalOpen(true)}
                  className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md active:scale-95"
                >
                  <AppleEmoji emoji={theme === 'vintage_cute' ? '✨' : '➕'} size={12} />
                  <span className="hidden sm:inline">Novo Lançamento</span>
                  <span className="sm:hidden">Novo</span>
                </button>

                <button
                  onClick={() => setIsProfileModalOpen(true)}
                  className="flex items-center gap-2 p-1 sm:px-3 sm:py-1.5 rounded-full bg-[var(--bg-card)] hover:border-[var(--accent)] border border-[var(--border-subtle)] transition-all shadow-sm active:scale-95"
                >
                  <div className="w-7 h-7 rounded-full bg-[var(--accent-light)] text-[var(--accent)] flex items-center justify-center font-black text-xs overflow-hidden">
                    {profile.avatar_url ? (
                      <img src={profile.avatar_url} alt={profile.username} className="w-full h-full object-cover" />
                    ) : (
                      profile.username?.charAt(0).toUpperCase()
                    )}
                  </div>
                  <div className="text-left hidden lg:block">
                    <p className="text-xs font-bold text-[var(--text-main)] leading-none">
                      {profile.full_name || `@${profile.username}`}
                    </p>
                    <span className="text-[10px] text-[var(--text-muted)]">Definições</span>
                  </div>
                </button>

                <button
                  onClick={handleLogout}
                  className="px-2.5 sm:px-3 py-1.5 rounded-full bg-rose-500/10 hover:bg-rose-500 hover:text-white text-rose-500 text-xs font-bold transition-all border border-rose-500/20 active:scale-95"
                >
                  Sair
                </button>
              </div>
            </div>
          </header>

          {/* Área com Deslocamento Interno */}
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-8 pb-12">
            <div className="max-w-7xl w-full mx-auto space-y-5 sm:space-y-6">
              {activeSidebarView === 'shared_goals' ? (
                <SharedGoalsView
                  user={{
                    id: session.user.id,
                    name: profile.full_name || `@${profile.username}`,
                    avatar_url: profile.avatar_url || null,
                  }}
                  isPrivateMode={isPrivateMode}
                  onBackToDashboard={() => setActiveSidebarView('dashboard')}
                />
              ) : activeSidebarView === 'assistant' ? (
                <FinancialAssistantView
                  userId={session.user.id}
                  accounts={accounts}
                  transactions={transactions}
                  goals={goals}
                  isPrivateMode={isPrivateMode}
                  onTransactionCreated={async () => {
                    await Promise.all([
                      fetchTransactions(session.user.id),
                      fetchGoals(session.user.id),
                    ]);
                  }}
                  onBackToDashboard={() => setActiveSidebarView('dashboard')}
                />
              ) : (
                /* Painel Principal */
                <>
                  <div className="px-1 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xl sm:text-2xl font-black text-[var(--text-main)] tracking-tight flex items-center gap-2">
                        <span>Olá, {profile.full_name?.split(' ')[0] || profile.username}!</span>
                        {theme === 'vintage_cute' && <AppleEmoji emoji="🌸" size={20} />}
                      </h2>
                      <div className="text-[11px] sm:text-xs font-semibold text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5">
                        <span>Painel Financeiro Unificado</span>
                        
                      </div>
                    </div>

                    <button
                      onClick={() => setIsAccountsModalOpen(true)}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--text-main)] hover:bg-[var(--accent-light)] transition-all shadow-sm"
                    >
                      <AppleEmoji emoji="🏦" size={14} />
                      <span>Gerir Carteiras ({accounts.length})</span>
                    </button>
                  </div>

                  {/* Filtro de Período para Entradas e Saídas */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-bold text-[var(--text-muted)]">
                      Período de Entradas e Saídas
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center p-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm">
                        {(
                          [
                            { id: 'all', label: 'Tudo' },
                            { id: 'year', label: 'Ano' },
                            { id: 'month', label: 'Mês' },
                            { id: 'week', label: 'Semana' },
                            { id: 'day', label: 'Dia' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setSummaryPeriod(opt.id);
                              setSummaryPeriodOffset(0);
                            }}
                            className={`px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-bold transition-all ${
                              summaryPeriod === opt.id
                                ? 'bg-[var(--accent)] text-white shadow-sm'
                                : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {summaryPeriod !== 'all' && (
                        <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm">
                          <button
                            type="button"
                            onClick={() => setSummaryPeriodOffset((prev) => prev - 1)}
                            className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)] transition-colors"
                            title="Período anterior"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSummaryPeriodOffset(0)}
                            className="px-1.5 text-[10px] sm:text-[11px] font-bold text-[var(--text-main)] whitespace-nowrap"
                            title="Voltar para o período atual"
                          >
                            {periodSummary.label}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSummaryPeriodOffset((prev) => prev + 1)}
                            className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-card)] transition-colors"
                            title="Próximo período"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Cartões de Métricas */}
                  <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <div className="p-4 sm:p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-1">
                      <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-[var(--text-muted)] flex items-center gap-1">
                        <AppleEmoji emoji="💰" size={12} />
                        <span>Saldo Total</span>
                      </span>
                      <p className={`text-lg sm:text-2xl font-black ${currentBalance >= 0 ? 'text-[var(--text-main)]' : 'text-rose-500'}`}>
                        {formatMoney(currentBalance)}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-1">
                      <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-[var(--accent)] flex items-center gap-1">
                        <AppleEmoji emoji="📦" size={12} />
                        <span>Em Caixinhas</span>
                      </span>
                      <p className="text-lg sm:text-2xl font-black text-[var(--accent)]">
                        {formatMoney(totalInGoals)}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-emerald-500 flex items-center gap-1">
                          <AppleEmoji emoji="📈" size={12} />
                          <span>Entradas</span>
                        </span>
                        <span className="text-[9px] font-semibold text-[var(--text-muted)] truncate max-w-[90px]" title={periodSummary.label}>
                          {periodSummary.label}
                        </span>
                      </div>
                      <p className="text-lg sm:text-2xl font-black text-emerald-500">
                        {isPrivateMode ? '••••••' : `+ ${formatMoney(periodSummary.income, 'R$ ')}`}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-rose-500 flex items-center gap-1">
                          <AppleEmoji emoji="📉" size={12} />
                          <span>Saídas</span>
                        </span>
                        <span className="text-[9px] font-semibold text-[var(--text-muted)] truncate max-w-[90px]" title={periodSummary.label}>
                          {periodSummary.label}
                        </span>
                      </div>
                      <p className="text-lg sm:text-2xl font-black text-rose-500">
                        {isPrivateMode ? '••••••' : `- ${formatMoney(periodSummary.expense, 'R$ ')}`}
                      </p>
                    </div>
                  </section>

                  {/* Seleção por Carteira / Banco */}
                  <section className="p-4 sm:p-5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                        <AppleEmoji emoji="🏦" size={16} />
                        <span>Onde está o dinheiro</span>
                      </span>
                      <button
                        onClick={() => setIsAccountsModalOpen(true)}
                        className="text-[11px] font-bold text-[var(--accent)] hover:underline"
                      >
                        + Configurar Bancos
                      </button>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                      <button
                        onClick={() => setFilterAccount('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1 flex-shrink-0 border ${
                          filterAccount === 'all'
                            ? 'bg-[var(--accent)] text-white border-transparent'
                            : 'bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                        }`}
                      >
                        <span>Todas as Carteiras</span>
                      </button>
                      {accounts.map((acc) => {
                        const accBalance = transactions
                          .filter((t) => t.account_id === acc.id)
                          .reduce((accTotal, t) => accTotal + (t.type === 'income' ? Number(t.amount) : -Number(t.amount)), 0);

                        return (
                          <button
                            key={acc.id}
                            onClick={() => setFilterAccount(filterAccount === acc.id ? 'all' : acc.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 flex-shrink-0 border ${
                              filterAccount === acc.id
                                ? 'bg-[var(--accent)] text-white border-transparent'
                                : 'bg-[var(--bg-card)] text-[var(--text-main)] border-[var(--border-subtle)]'
                            }`}
                          >
                            <span>{acc.icon}</span>
                            <span>{acc.name}</span>
                            <span className="opacity-75 font-normal">({formatMoney(accBalance)})</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Distribuição e Gráfico Temporal Divididos */}
                  <section ref={analisesSectionRef} className="p-4 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-1.5">
                          <AppleEmoji emoji="📊" size={16} />
                          <span>Análise de Despesas & Fluxo</span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => setIsChartsMinimized(!isChartsMinimized)}
                          className="px-2 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--text-main)]"
                        >
                          {isChartsMinimized ? 'Expandir' : 'Minimizar'}
                        </button>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)]">Métricas em tempo real</span>
                    </div>

                    {!isChartsMinimized && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-1">
                        <div className="space-y-2 p-4 rounded-2xl bg-[var(--bg-card)]/50 border border-[var(--border-subtle)]">
                          <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1">
                            <AppleEmoji emoji="🍕" size={14} />
                            <span>Por Categoria</span>
                          </span>
                          <CategoryChart transactions={transactions} />
                        </div>

                        <div className="space-y-2 p-4 rounded-2xl bg-[var(--bg-card)]/50 border border-[var(--border-subtle)]">
                          <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1">
                            <AppleEmoji emoji="📈" size={14} />
                            <span>Evolução Temporal</span>
                          </span>
                          <TimeChart transactions={transactions} />
                        </div>
                      </div>
                    )}

                    {/* 5 Pilares de Despesas */}
                    <div className="pt-2 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5">
                          <AppleEmoji emoji="📊" size={14} />
                          <span>Pilares de Organização Financeira</span>
                        </span>
                        {filterCategory !== 'all' && (
                          <button
                            onClick={() => setFilterCategory('all')}
                            className="text-[11px] font-semibold text-[var(--accent)] hover:underline"
                          >
                            Limpar filtro ({filterCategory})
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                        {EXPENSE_PILLARS.map((pillar) => {
                          const pillarTotal = transactions
                            .filter((t) => t.type === 'expense' && t.category === pillar.name)
                            .reduce((acc, t) => acc + Number(t.amount), 0);
                          const isSelected = filterCategory === pillar.name;
                          return (
                            <button
                              key={pillar.name}
                              type="button"
                              onClick={() => setFilterCategory(isSelected ? 'all' : pillar.name)}
                              title={pillar.description}
                              className={`text-left p-3 rounded-2xl border transition-all ${
                                isSelected
                                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 shadow-sm'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)]/60 hover:border-[var(--accent)]/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-xs font-bold text-[var(--text-main)] flex items-center gap-1.5 truncate">
                                  <AppleEmoji emoji={pillar.emoji} size={14} />
                                  <span className="truncate">{pillar.name}</span>
                                </span>
                              </div>
                              <p className="text-sm font-extrabold text-[var(--text-main)] tabular-nums">
                                {pillarTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                              </p>
                              <p className="text-[10px] text-[var(--text-muted)] line-clamp-2 mt-1 leading-tight">
                                {pillar.description}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Caixinhas com Minimização */}
                  <section ref={metasSectionRef} className="p-4 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-4 sm:space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-1.5">
                            <AppleEmoji emoji="📦" size={16} />
                            <span>Caixinhas e Objetivos</span>
                          </h2>
                          <button
                            type="button"
                            onClick={() => setIsGoalsMinimized(!isGoalsMinimized)}
                            className="px-2 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--text-main)]"
                          >
                            {isGoalsMinimized ? 'Expandir' : 'Minimizar'}
                          </button>
                        </div>
                        <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">O valor sai do saldo corrente e fica guardado</p>
                      </div>
                      <button
                        onClick={() => setIsGoalModalOpen(true)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-bold transition-all shadow-md active:scale-95"
                      >
                        <AppleEmoji emoji="➕" size={11} />
                        <span>Nova Caixinha</span>
                      </button>
                    </div>

                    {!isGoalsMinimized && (
                      <>
                        {loadingGoals ? (
                          <div className="py-6 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
                            <AppleEmoji emoji="⏳" size={16} />
                            <span>A carregar caixinhas...</span>
                          </div>
                        ) : goals.length === 0 ? (
                          <div className="py-8 text-center rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)]">
                            <p className="text-xs font-medium text-[var(--text-muted)]">Ainda não tem caixinhas criadas.</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                            {goals.map((g) => {
                              const current = Number(g.current_amount || 0);
                              const target = Number(g.target_amount || 1);
                              const progress = Math.min(Math.round((current / target) * 100), 100);
                              const isDropdownOpen = openDropdownGoalId === g.id;
                              const goalAccountId = getGoalAccountId(g);
                              const goalBank = goalAccountId
                                ? accounts.find((a) => a.id === goalAccountId)
                                : null;

                              return (
                                <div key={g.id} className="p-4 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] space-y-3 relative">
                                  <div className="flex items-center justify-between">
                                    <div>
                                      <h4 className="text-xs font-bold text-[var(--text-main)]">{g.title}</h4>
                                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                        <span className="text-[10px] text-[var(--text-muted)]">
                                          {g.category} {g.deadline ? `• até ${g.deadline}` : ''}
                                        </span>
                                        {goalBank && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10px] font-semibold text-[var(--text-muted)]">
                                            <AppleEmoji emoji={goalBank.icon || '🏦'} size={10} />
                                            <span>{goalBank.name}</span>
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-2 relative">
                                      <span className="text-xs font-black text-[var(--accent)]">{progress}%</span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setOpenDropdownGoalId(isDropdownOpen ? null : g.id);
                                        }}
                                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--accent-light)] text-sm font-bold"
                                      >
                                        ⋯
                                      </button>
                                      {isDropdownOpen && (
                                        <div
                                          className="absolute right-0 top-8 z-30 w-36 py-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-xl animate-fade-in"
                                          onClick={(e) => e.stopPropagation()}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditingGoal(g);
                                              setOpenDropdownGoalId(null);
                                            }}
                                            className="w-full text-left px-3 py-2 text-xs font-medium text-[var(--text-main)] hover:bg-[var(--accent-light)] flex items-center gap-2"
                                          >
                                            <AppleEmoji emoji="✏️" size={14} />
                                            <span>Editar</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => promptDeleteGoal(g)}
                                            className="w-full text-left px-3 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-2"
                                          >
                                            <AppleEmoji emoji="🗑️" size={14} />
                                            <span>Eliminar</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div className="w-full h-2.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden p-0.5">
                                    <div className="h-full bg-[var(--accent)] transition-all duration-500 rounded-full" style={{ width: `${progress}%` }}></div>
                                  </div>

                                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                    <p className="text-[11px] text-[var(--text-muted)] font-medium">
                                      {formatMoney(current)} de {formatMoney(target)}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setManagingGoal(g)}
                                      className="px-3 py-1.5 rounded-full bg-[var(--accent-light)] text-[var(--accent)] text-[11px] font-bold hover:opacity-80 transition-all shadow-sm"
                                    >
                                      Guardar / Resgatar
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </section>

                  {/* Extrato com Separação Diária e Períodos */}
                  <section ref={transacoesSectionRef} className="p-4 sm:p-6 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-sm space-y-4 sm:space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm sm:text-base font-bold text-[var(--text-main)] flex items-center gap-1.5">
                            <AppleEmoji emoji="💳" size={16} />
                            <span>Extrato de Movimentações</span>
                          </h2>
                          <button
                            type="button"
                            onClick={() => setIsTransactionsMinimized(!isTransactionsMinimized)}
                            className="px-2 py-0.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--text-main)]"
                          >
                            {isTransactionsMinimized ? 'Expandir' : 'Minimizar'}
                          </button>
                        </div>
                        <p className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                          {filteredTransactions.length} registo(s) encontrado(s)
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center p-0.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                          <button
                            onClick={() => setFilterPeriod('all')}
                            className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${
                              filterPeriod === 'all' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            Tudo
                          </button>
                          <button
                            onClick={() => setFilterPeriod('week')}
                            className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${
                              filterPeriod === 'week' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            Semana
                          </button>
                          <button
                            onClick={() => setFilterPeriod('month')}
                            className={`px-3 py-1 rounded-full text-[10px] font-bold transition-all ${
                              filterPeriod === 'month' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-muted)]'
                            }`}
                          >
                            Mês
                          </button>
                        </div>

                        <select
                          value={sortOrder}
                          onChange={(e: any) => setSortOrder(e.target.value)}
                          className="px-3 py-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none"
                        >
                          <option value="date_desc">Mais Recentes</option>
                          <option value="date_asc">Mais Antigas</option>
                          <option value="amount_desc">Maior Valor</option>
                          <option value="amount_asc">Menor Valor</option>
                        </select>

                        <button
                          onClick={handleExportCSV}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--bg-card)] hover:bg-[var(--accent-light)] text-[var(--text-main)] border border-[var(--border-subtle)] text-xs font-bold transition-all shadow-sm active:scale-95"
                          title="Exportar tabela completa"
                        >
                          <AppleEmoji emoji="📥" size={14} />
                          <span>CSV</span>
                        </button>
                      </div>
                    </div>

                    {!isTransactionsMinimized && (
                      <>
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                          <div className="flex-1">
                            <input
                              type="text"
                              placeholder="Pesquisar por título..."
                              value={searchTerm}
                              onChange={(e) => setSearchTerm(e.target.value)}
                              className="w-full px-4 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)] select-text"
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex items-center p-1 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)]">
                              <button
                                onClick={() => setFilterType('all')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                                  filterType === 'all' ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-muted)]'
                                }`}
                              >
                                Todas
                              </button>
                              <button
                                onClick={() => setFilterType('income')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                                  filterType === 'income' ? 'bg-emerald-500 text-white shadow-sm' : 'text-[var(--text-muted)]'
                                }`}
                              >
                                +
                              </button>
                              <button
                                onClick={() => setFilterType('expense')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${
                                  filterType === 'expense' ? 'bg-rose-500 text-white shadow-sm' : 'text-[var(--text-muted)]'
                                }`}
                              >
                                -
                              </button>
                            </div>

                            <select
                              value={filterCategory}
                              onChange={(e) => setFilterCategory(e.target.value)}
                              className="px-3 py-2 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none select-text"
                            >
                              <option value="all">Categorias</option>
                              {ALL_CATEGORIES.map((cat) => (
                                <option key={cat.name} value={cat.name}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => setIsImportModalOpen(true)}
                              title="Importar extrato via planilha (.xlsx ou .csv) com prompt de IA"
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold shadow-sm transition-all"
                            >
                              <FileUp className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Importar Extrato</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                exportTransactionsToXlsx({
                                  transactions: filteredTransactions,
                                  accounts,
                                  filterLabel:
                                    filterCategory === 'all'
                                      ? 'Todas as categorias'
                                      : `Categoria: ${filterCategory}`,
                                })
                              }
                              title="Exportar planilha profissional (.xlsx)"
                              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Exportar Planilha</span>
                            </button>
                          </div>
                        </div>

                        {loadingTx ? (
                          <div className="py-8 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
                            <AppleEmoji emoji="⏳" size={16} />
                            <span>A carregar movimentações...</span>
                          </div>
                        ) : groupedTransactionsByDay.length === 0 ? (
                          <div className="py-8 text-center rounded-3xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)]">
                            <p className="text-xs font-medium text-[var(--text-muted)]">Nenhuma transação encontrada com esses filtros.</p>
                          </div>
                        ) : (
                          <div className="space-y-4 pt-1">
                            {groupedTransactionsByDay.map((group) => {
                              const dayTotal = group.items.reduce(
                                (acc, tx) => acc + (tx.type === 'income' ? Number(tx.amount) : -Number(tx.amount)),
                                0
                              );

                              return (
                                <div key={group.date} className="space-y-2">
                                  <div className="flex items-center justify-between px-2 pt-2 border-b border-[var(--border-subtle)] pb-1">
                                    <span className="text-xs font-black text-[var(--text-main)] flex items-center gap-1.5">
                                      <AppleEmoji emoji="📅" size={13} />
                                      <span>{group.date.split('-').reverse().join('/')}</span>
                                    </span>
                                    <span className="text-[10px] font-bold text-[var(--text-muted)]">
                                      Balanço do dia:{' '}
                                      <strong className={dayTotal >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                                        {formatMoney(dayTotal)}
                                      </strong>
                                    </span>
                                  </div>

                                  <div className="space-y-1.5">
                                    {group.items.map((tx) => {
                                      const acc = tx.account_id ? accountMap.get(tx.account_id) : null;

                                      return (
                                        <div
                                          key={tx.id}
                                          className="flex items-center justify-between p-3 rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--accent)] transition-colors"
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <div
                                              className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 ${
                                                tx.type === 'income' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'
                                              }`}
                                            >
                                              {tx.type === 'income' ? '↓' : '↑'}
                                            </div>
                                            <div className="truncate">
                                              <p className="text-xs font-bold text-[var(--text-main)] truncate">{tx.title}</p>
                                              <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                                                <span>{tx.category}</span>
                                                {acc && (
                                                  <>
                                                    <span>•</span>
                                                    <span className="font-bold text-[var(--text-main)] flex items-center gap-0.5">
                                                      <span>{acc.icon}</span>
                                                      <span>{acc.name}</span>
                                                    </span>
                                                  </>
                                                )}
                                              </div>
                                            </div>
                                          </div>

                                          <div className="flex items-center gap-2 flex-shrink-0">
                                            <span className={`text-xs font-bold ${tx.type === 'income' ? 'text-emerald-500' : 'text-rose-500'}`}>
                                              {isPrivateMode
                                                ? '••••••'
                                                : `${tx.type === 'income' ? '+' : '-'} R$ ${Number(tx.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                                            </span>

                                            <button
                                              onClick={() => setEditingTransaction(tx)}
                                              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-[var(--accent)]"
                                            >
                                              <AppleEmoji emoji="✏️" size={12} />
                                            </button>

                                            <button
                                              onClick={() => promptDeleteTransaction(tx)}
                                              className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500"
                                            >
                                              ✕
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Janelas Modais */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        profile={profile}
        currentTheme={theme}
        totalBalance={currentBalance}
        totalGoals={totalInGoals}
        onClose={() => setIsProfileModalOpen(false)}
        onThemeChange={applyTheme}
        onProfileUpdated={reloadAfterChange}
        onAccountDeleted={handleLogout}
      />

      <ManageAccountsModal
        isOpen={isAccountsModalOpen}
        userId={session.user.id}
        accounts={accounts}
        onClose={() => setIsAccountsModalOpen(false)}
        onSuccess={reloadAfterChange}
      />

      <ResetPasswordModal
        isOpen={isResetPasswordOpen}
        onSuccess={() => setIsResetPasswordOpen(false)}
        onClose={() => setIsResetPasswordOpen(false)}
      />

      <NewTransactionModal
        userId={session.user.id}
        accounts={accounts}
        isOpen={isTxModalOpen}
        onClose={() => setIsTxModalOpen(false)}
        onSuccess={reloadAfterChange}
      />

      <EditTransactionModal
        transaction={editingTransaction}
        accounts={accounts}
        isOpen={Boolean(editingTransaction)}
        onClose={() => setEditingTransaction(null)}
        onSuccess={reloadAfterChange}
      />

      <NewGoalModal
        userId={session.user.id}
        accounts={accounts}
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        onSuccess={reloadAfterChange}
      />

      <EditGoalModal
        goal={editingGoal}
        accounts={accounts}
        isOpen={Boolean(editingGoal)}
        onClose={() => setEditingGoal(null)}
        onSuccess={reloadAfterChange}
      />

      <ManageGoalMoneyModal
        goal={managingGoal}
        userId={session.user.id}
        accounts={accounts}
        currentBalance={currentBalance}
        isOpen={Boolean(managingGoal)}
        onClose={() => setManagingGoal(null)}
        onSuccess={reloadAfterChange}
      />

      <ConfirmModal
        isOpen={confirmDeleteConfig.isOpen}
        title={confirmDeleteConfig.title}
        message={confirmDeleteConfig.message}
        confirmText="Sim, confirmar"
        cancelText="Voltar"
        isDestructive={true}
        onConfirm={handleExecuteConfirm}
        onCancel={() => setConfirmDeleteConfig((prev) => ({ ...prev, isOpen: false }))}
      />

      <SecuritySettingsModal
        userId={session.user.id}
        isOpen={isSecurityModalOpen}
        onClose={() => setIsSecurityModalOpen(false)}
        onLockNow={() => setIsScreenLocked(true)}
        onPinUpdated={(hasPin) => setHasSecurityPin(hasPin)}
      />

      <ImportStatementModal
        userId={session.user.id}
        accounts={accounts}
        goals={goals}
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onSuccess={reloadAfterChange}
      />

      {isScreenLocked && (
        <SecurityLockScreen
          userId={session.user.id}
          onUnlock={() => setIsScreenLocked(false)}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}