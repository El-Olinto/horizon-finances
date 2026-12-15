'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ArrowRight, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';
import Logo from './Logo';
import {
  getAuthGuardState,
  recordFailedAuthAttempt,
  resetAuthAttempts,
} from '../lib/security';

interface AuthProps {
  onSuccess: () => void;
  initialMode?: 'signin' | 'signup';
}

export default function Auth({ onSuccess, initialMode = 'signin' }: AuthProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);

  // Campos de entrada
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    const syncLock = () => {
      const state = getAuthGuardState();
      if (state.lockedUntil > Date.now()) {
        setLockSeconds(Math.ceil((state.lockedUntil - Date.now()) / 1000));
      } else {
        setLockSeconds(0);
      }
    };
    syncLock();
    const timer = setInterval(syncLock, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove('theme-day', 'theme-vintage_cute', 'theme-editorial');
      document.body.classList.add('theme-interestelar');
    }
  }, []);

  const handleGoogleLogin = async () => {
    try {
      setGoogleLoading(true);
      setErrorMessage('');
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/` : undefined,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro ao conectar com Google');
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const guard = getAuthGuardState();
    if (guard.lockedUntil > Date.now()) {
      const secs = Math.ceil((guard.lockedUntil - Date.now()) / 1000);
      setLockSeconds(secs);
      setErrorMessage(`Muitas tentativas. Aguarde ${secs}s para tentar novamente.`);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    const cleanUsername = username.trim().toLowerCase().replace(/^@/, '');

    if (!/^[a-z0-9._-]{3,32}$/.test(cleanUsername)) {
      setErrorMessage('Use de 3 a 32 caracteres válidos (letras, números, ".", "_" ou "-").');
      setLoading(false);
      return;
    }

    // Domínio virtual para autenticação interna do Supabase sem envio de e-mails
    const internalEmail = `${cleanUsername}@horizon.local`;

    try {
      if (mode === 'signup') {
        if (!fullName.trim()) {
          throw new Error('Informe seu nome completo.');
        }

        if (password.length < 6) {
          throw new Error('A senha precisa ter no mínimo 6 caracteres.');
        }

        if (password !== confirmPassword) {
          throw new Error('As senhas digitadas não coincidem.');
        }

        // Verifica se o @username já existe na tabela de perfis
        const { data: existingUser } = await supabase
          .from('profiles')
          .select('username')
          .eq('username', cleanUsername)
          .maybeSingle();

        if (existingUser) {
          throw new Error('Este @username já está em uso.');
        }

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: internalEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              username: cleanUsername,
            },
          },
        });

        if (signUpError) throw signUpError;

        if (signUpData?.user) {
          await supabase.from('profiles').upsert([
            {
              id: signUpData.user.id,
              username: cleanUsername,
              full_name: fullName.trim(),
              email: internalEmail,
              theme_preference: 'day',
            },
          ]);

          await supabase.from('accounts').insert([
            { user_id: signUpData.user.id, name: 'Nubank', icon: '🟣', color: '#8a05be' },
            { user_id: signUpData.user.id, name: 'Inter', icon: '🟠', color: '#ff7a00' },
            { user_id: signUpData.user.id, name: 'Dinheiro em Espécie', icon: '💵', color: '#10b981' },
          ]);
        }

        onSuccess();
      } else {
        // Modo Login por Usuário e Senha
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: internalEmail,
          password,
        });

        if (signInError) {
          const nextGuard = recordFailedAuthAttempt();
          if (nextGuard.lockedUntil > Date.now()) {
            const secs = Math.ceil((nextGuard.lockedUntil - Date.now()) / 1000);
            setLockSeconds(secs);
            throw new Error(`Muitas tentativas incorretas. Bloqueado por ${secs}s.`);
          }
          if (signInError.message.includes('Invalid login credentials')) {
            throw new Error(`Usuário ou senha incorretos (${nextGuard.attempts}/5 tentativas).`);
          }
          throw signInError;
        }

        resetAuthAttempts();
        onSuccess();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro ao processar autenticação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 relative overflow-x-hidden text-slate-100 bg-[#080f24]">
      <div className="w-full max-w-sm p-6 sm:p-8 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl space-y-5 relative select-none animate-fade-in">
        <div className="text-center space-y-2">
          <div className="flex justify-center pb-1">
            <Logo size={32} />
          </div>
          <h2 className="text-lg font-black text-white pt-1">
            {mode === 'signin' ? 'Acesse sua conta' : 'Crie sua conta'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {mode === 'signin' ? 'Entre com seu nome de usuário e senha' : 'Sem e-mails. Apenas usuário e senha.'}
              </p>
            </div>

            <div className="flex items-center p-1 rounded-xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage('');
                }}
                className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  mode === 'signin' ? 'bg-sky-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMessage('');
                }}
                className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  mode === 'signup' ? 'bg-sky-500 text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                }`}
              >
                Cadastrar
              </button>
            </div>

            {errorMessage && (
              <p className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-medium text-center">
                {errorMessage}
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Nome Completo</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Guilherme Silva"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Nome de Usuário (@)</label>
                <input
                  type="text"
                  required
                  placeholder="ex: guilherme"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>

              {mode === 'signup' && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 mb-1">Confirmar Senha</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || lockSeconds > 0}
                className="w-full py-2.5 rounded-xl bg-sky-400 text-slate-950 font-black text-xs hover:bg-sky-300 transition-colors mt-2 disabled:opacity-50"
              >
                {lockSeconds > 0
                  ? `Bloqueado (${lockSeconds}s)`
                  : loading
                  ? 'Processando...'
                  : mode === 'signin'
                  ? 'Acessar Painel'
                  : 'Criar Minha Conta'}
              </button>

              <div className="pt-2 border-t border-slate-800 mt-3">
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={googleLoading}
                  className="w-full py-2 rounded-xl border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
                >
                  {/* Logo oficial da Google */}
                  <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Entrar com Google</span>
                </button>
              </div>
            </form>

        {/* Prévia Pública: Metas Partilhadas */}
        <div className="mt-4 pt-4 border-t border-slate-800/80">
          <Link
            href="/previa"
            className="group flex items-center justify-between gap-3 w-full px-3.5 py-2.5 rounded-2xl bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/40 transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center flex-shrink-0 text-sky-400">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-200 group-hover:text-white truncate">
                    Testar Prévia: Metas Partilhadas
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-amber-400/15 text-amber-300 border border-amber-400/30 flex-shrink-0">
                    FASE TESTE
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate">
                  Experimente sem criar conta
                </p>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all flex-shrink-0" />
          </Link>
        </div>
      </div>
    </div>
  );
}