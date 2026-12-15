'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, LogIn, Sparkles } from 'lucide-react';
import Logo from '../components/Logo';
import SharedGoalsView from '../components/SharedGoalsView';
import { createDemoSharedGoal, fetchSharedGoals } from '../lib/sharedGoalsStore';

const GUEST_USER = {
  id: 'guest-preview',
  name: 'Visitante (Teste)',
  avatar_url: null,
};

const SEED_FLAG_KEY = 'horizon_previa_seeded_v1';

export default function PreviaPage() {
  const router = useRouter();
  const [isPrivateMode, setIsPrivateMode] = useState(false);
  const [seedReady, setSeedReady] = useState(false);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove(
        'theme-day',
        'theme-interestelar',
        'theme-vintage_cute',
        'theme-editorial'
      );
      document.body.classList.add('theme-interestelar');
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.body.classList.remove('theme-interestelar');
      }
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function ensureInitialDemo() {
      try {
        const { goals } = await fetchSharedGoals(GUEST_USER.id);
        const alreadySeeded =
          typeof window !== 'undefined' &&
          window.localStorage.getItem(SEED_FLAG_KEY) === '1';

        if (goals.length === 0 && !alreadySeeded) {
          await createDemoSharedGoal(GUEST_USER);
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(SEED_FLAG_KEY, '1');
          }
        }
      } catch {
        // Fallback silencioso caso o storage esteja bloqueado
      } finally {
        if (active) {
          setSeedReady(true);
        }
      }
    }

    ensureInitialDemo();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="theme-interestelar min-h-screen text-[var(--text-main,#f8fafc)] flex flex-col">
      {/* Barra Superior Pública */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle,rgba(56,189,248,0.3))] bg-[var(--bg-surface,rgba(11,20,44,0.85))]">
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="flex-shrink-0" title="Voltar ao Horizon">
              <Logo size={28} />
            </Link>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-400/15 text-amber-300 border border-amber-400/30">
              <Sparkles className="w-3 h-3" />
              FASE TESTE • PRÉVIA PÚBLICA
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsPrivateMode((prev) => !prev)}
              title={isPrivateMode ? 'Mostrar valores' : 'Ocultar valores'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-card,rgba(15,28,60,0.65))] hover:bg-[var(--accent-light,rgba(56,189,248,0.18))] border border-[var(--border-subtle,rgba(56,189,248,0.3))] text-xs font-bold text-[var(--text-main,#f8fafc)] transition-all active:scale-95"
            >
              {isPrivateMode ? (
                <EyeOff className="w-3.5 h-3.5 text-[var(--accent,#38bdf8)]" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-[var(--accent,#38bdf8)]" />
              )}
              <span className="hidden md:inline">
                {isPrivateMode ? 'Modo Privado' : 'Valores Visíveis'}
              </span>
            </button>

            <Link
              href="/"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent,#38bdf8)] hover:bg-[var(--accent-hover,#0ea5e9)] text-slate-950 text-xs font-black transition-all shadow-md active:scale-95"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Entrar / Criar Conta</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <div className="sm:hidden mb-4 flex justify-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-400/15 text-amber-300 border border-amber-400/30">
            <Sparkles className="w-3 h-3" />
            FASE TESTE • PRÉVIA PÚBLICA
          </span>
        </div>

        {seedReady ? (
          <SharedGoalsView
            user={GUEST_USER}
            isPrivateMode={isPrivateMode}
            backLabel="Ir para Login"
            onBackToDashboard={() => router.push('/')}
          />
        ) : (
          <div className="py-20 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-10 h-10 rounded-full border-4 border-[var(--accent-light,rgba(56,189,248,0.18))] border-t-[var(--accent,#38bdf8)] animate-spin" />
            <p className="text-xs font-bold text-[var(--text-muted,#8bb1db)]">
              Preparando ambiente de prévia pública...
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
