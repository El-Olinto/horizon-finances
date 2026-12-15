'use client';

import { useState } from 'react';
import { Shield, Lock, Unlock, KeyRound, LogOut, X } from 'lucide-react';
import {
  hashPin,
  getStoredPinHash,
  saveStoredPinHash,
  removeStoredPinHash,
} from '../lib/security';

interface SecuritySettingsModalProps {
  userId: string;
  isOpen: boolean;
  onClose: () => void;
  onLockNow: () => void;
  onPinUpdated: (hasPin: boolean) => void;
}

export function SecuritySettingsModal({
  userId,
  isOpen,
  onClose,
  onLockNow,
  onPinUpdated,
}: SecuritySettingsModalProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const hasPin = Boolean(getStoredPinHash(userId));

  if (!isOpen) return null;

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');

    if (!/^\d{4,6}$/.test(pin)) {
      setError('O PIN deve conter de 4 a 6 dígitos numéricos.');
      return;
    }
    if (pin !== confirmPin) {
      setError('Os PINs digitados não coincidem.');
      return;
    }

    const digest = await hashPin(pin, userId);
    saveStoredPinHash(userId, digest);
    setPin('');
    setConfirmPin('');
    setSavedMsg('PIN de segurança ativado com sucesso!');
    onPinUpdated(true);
  };

  const handleRemovePin = () => {
    removeStoredPinHash(userId);
    setError('');
    setSavedMsg('PIN removido. O bloqueio por inatividade encerrará a sessão.');
    onPinUpdated(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md animate-fade-in"
      style={{ backgroundColor: 'var(--modal-overlay)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md p-6 rounded-3xl bg-[var(--bg-card)] border border-[var(--border-subtle)] shadow-2xl space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-main)] bg-[var(--bg-page)]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-black text-[var(--text-main)]">
              Central de Segurança
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Proteção de tela, PIN criptografado (SHA-256) e auto-bloqueio (15 min).
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[var(--bg-page)] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-bold text-[var(--text-main)]">
              Status do PIN: {hasPin ? 'Ativo' : 'Não configurado'}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">
              {hasPin
                ? 'Após 15 min sem atividade, a tela será bloqueada.'
                : 'Configure um PIN de 4–6 dígitos para bloquear a tela sem sair.'}
            </p>
          </div>
          {hasPin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLockNow();
              }}
              className="px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 flex-shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Bloquear Agora</span>
            </button>
          )}
        </div>

        {error && (
          <p className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs font-medium text-center">
            {error}
          </p>
        )}
        {savedMsg && (
          <p className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-xs font-medium text-center">
            {savedMsg}
          </p>
        )}

        <form onSubmit={handleSavePin} className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
              {hasPin ? 'Novo PIN (4 a 6 dígitos)' : 'Criar PIN (4 a 6 dígitos)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
              Confirmar PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="••••"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-page)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{hasPin ? 'Atualizar PIN' : 'Ativar PIN'}</span>
            </button>
            {hasPin && (
              <button
                type="button"
                onClick={handleRemovePin}
                className="px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-500 font-bold text-xs hover:bg-rose-500/20 transition-colors"
              >
                Remover PIN
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

interface SecurityLockScreenProps {
  userId: string;
  onUnlock: () => void;
  onLogout: () => void;
}

export function SecurityLockScreen({
  userId,
  onUnlock,
  onLogout,
}: SecurityLockScreenProps) {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState('');
  const [attempts, setAttempts] = useState(0);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const stored = getStoredPinHash(userId);
    if (!stored) {
      onUnlock();
      return;
    }

    const inputHash = await hashPin(pinInput, userId);
    if (inputHash === stored) {
      setPinInput('');
      setError('');
      setAttempts(0);
      onUnlock();
    } else {
      const next = attempts + 1;
      setAttempts(next);
      setPinInput('');
      if (next >= 5) {
        onLogout();
        return;
      }
      setError(`PIN incorreto (${next}/5 tentativas).`);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#080f24]/95 backdrop-blur-2xl">
      <div className="w-full max-w-xs p-6 rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl space-y-5 text-center">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-lg font-black text-white">Painel Bloqueado</h2>
          <p className="text-[11px] text-slate-400 mt-1">
            Digite seu PIN de segurança para desbloquear seus dados financeiros.
          </p>
        </div>

        {error && (
          <p className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-medium">
            {error}
          </p>
        )}

        <form onSubmit={handleUnlock} className="space-y-3">
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoFocus
            placeholder="••••"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
            className="w-full text-center tracking-[0.5em] text-lg font-black px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Desbloquear</span>
          </button>
        </form>

        <button
          type="button"
          onClick={onLogout}
          className="w-full py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white flex items-center justify-center gap-1.5 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sair da conta</span>
        </button>
      </div>
    </div>
  );
}
