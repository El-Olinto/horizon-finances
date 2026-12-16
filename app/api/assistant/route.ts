import { NextRequest, NextResponse } from 'next/server';
import type { AssistantAction, FinancialContextSnapshot } from '../../lib/financialAiEngine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ChatMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

interface ParsedAiResponse {
  reply: string;
  actions: AssistantAction[];
}

// Controle simples em memória de cota diária por usuário na nuvem
const dailyUsageMap = new Map<string, { date: string; count: number }>();

function checkAndIncrementUserQuota(userId: string): { allowed: boolean; remaining: number } {
  const limit = Number(process.env.AI_DAILY_LIMIT_PER_USER || 25);
  const today = new Date().toISOString().slice(0, 10);
  const key = userId || 'anonymous';
  const entry = dailyUsageMap.get(key);

  if (!entry || entry.date !== today) {
    dailyUsageMap.set(key, { date: today, count: 1 });
    return { allowed: true, remaining: Math.max(0, limit - 1) };
  }

  if (entry.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  entry.count += 1;
  return { allowed: true, remaining: Math.max(0, limit - entry.count) };
}

function buildSystemPrompt(snapshot: FinancialContextSnapshot): string {
  return [
    'Você é o Assistente Financeiro IA oficial do Horizon Finances.',
    'Você tem acesso completo aos dados financeiros reais do usuário (JSON abaixo) e pode analisar, planejar e propor ações reais dentro do site.',
    'Responda sempre em português do Brasil, de forma clara, objetiva, amigável e prática, usando os números reais do usuário.',
    '',
    'FORMATO OBRIGATÓRIO DE RESPOSTA:',
    'Retorne APENAS um JSON válido (sem texto fora do JSON) neste formato:',
    '{',
    '  "reply": "sua resposta em markdown leve (use **negrito** e listas com •)",',
    '  "actions": [ ...lista opcional de ações para o usuário confirmar e executar no site... ]',
    '}',
    '',
    'TIPOS DE AÇÕES SUPORTADAS EM "actions":',
    '1. {"type":"create_goal","title":"Nome","target_amount":1000,"current_amount":0,"category":"Poupança","deadline":"YYYY-MM-DD ou null","account_name":"Nome do banco ou null","summary":"Descrição curta"}',
    '2. {"type":"update_goal_amount","goal_id":"id opcional","goal_title":"Nome da caixinha","delta_amount":200,"summary":"Guardar R$ 200 na caixinha X"} (delta negativo para resgatar)',
    '3. {"type":"create_transaction","title":"Descrição","amount":50,"tx_type":"expense ou income","category":"Alimentação e Moradia | Educação | Saúde e Higiene | Vestuário e Calçados | Lazer e Desenvolvimento | Geral | Trabalho | Investimentos | Caixinhas | Contas | Transporte","date":"YYYY-MM-DD","account_name":"Nome do banco ou null","summary":"Descrição curta"}',
    '4. {"type":"update_transaction","transaction_id":"id opcional","match_title":"título aproximado","new_title":"opcional","new_amount":100,"new_category":"opcional","summary":"Descrição curta"}',
    '5. {"type":"delete_transaction","transaction_id":"id opcional","match_title":"título da transação","summary":"Excluir transação X"}',
    '6. {"type":"create_bill","title":"Nome da conta","amount":120,"due_date":"YYYY-MM-DD","category":"Contas","account_name":"Nome do banco ou null","summary":"Descrição curta"}',
    '7. {"type":"pay_bill","bill_id":"id opcional","bill_title":"Nome da conta","summary":"Pagar conta X"}',
    '8. {"type":"create_fixed_income","title":"Salário","amount":2500,"expected_day":5,"account_name":"Nome do banco ou null","summary":"Descrição curta"}',
    '9. {"type":"create_predefined_expense","title":"Internet","amount":100,"category":"Alimentação e Moradia","account_name":"Nome do banco ou null","summary":"Descrição curta"}',
    '',
    'REGRAS IMPORTANTES:',
    '- Só inclua "actions" quando o usuário pedir para criar, editar, organizar, pagar ou excluir algo (ou quando sugerir um plano com ação concreta solicitada).',
    '- Para perguntas informativas, análises ou planejamentos sem pedido de alteração, retorne "actions": [].',
    '- Use os IDs reais do contexto quando referenciar transações, caixinhas ou contas existentes.',
    '',
    'DADOS FINANCEIROS DO USUÁRIO (SNAPSHOT ATUAL):',
    JSON.stringify(snapshot),
  ].join('\n');
}

function parseAiJson(raw: string): ParsedAiResponse | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    const parsed = JSON.parse(cleaned);
    if (typeof parsed?.reply === 'string') {
      return {
        reply: parsed.reply,
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      };
    }
  } catch {
    // Tenta extrair o primeiro bloco {...}
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    if (objMatch) {
      try {
        const parsed = JSON.parse(objMatch[0]);
        if (typeof parsed?.reply === 'string') {
          return {
            reply: parsed.reply,
            actions: Array.isArray(parsed.actions) ? parsed.actions : [],
          };
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function callOpenAICompatible(params: {
  url: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ChatMessageInput[];
  message: string;
  extraHeaders?: Record<string, string>;
}): Promise<ParsedAiResponse | null> {
  const { url, apiKey, model, systemPrompt, history, message, extraHeaders } = params;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-8).map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: message },
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      ...(extraHeaders || {}),
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.3,
      max_tokens: 1200,
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const json = await res.json();
  const content: string = json?.choices?.[0]?.message?.content || '';
  const parsed = parseAiJson(content);
  if (parsed) return parsed;
  if (content.trim()) return { reply: content.trim(), actions: [] };
  return null;
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  history: ChatMessageInput[];
  message: string;
}): Promise<ParsedAiResponse | null> {
  const { apiKey, model, systemPrompt, history, message } = params;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const contents = [
    ...history.slice(-8).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [{ text: message }],
    },
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 1200,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  const json = await res.json();
  const content: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = parseAiJson(content);
  if (parsed) return parsed;
  if (content.trim()) return { reply: content.trim(), actions: [] };
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const message = String(body?.message || '').trim();
    const userId = String(body?.userId || 'anonymous');
    const history: ChatMessageInput[] = Array.isArray(body?.history) ? body.history : [];
    const context: FinancialContextSnapshot | undefined = body?.context;

    if (!message || !context) {
      return NextResponse.json({ error: 'Dados insuficientes.' }, { status: 400 });
    }

    const groqKey = process.env.GROQ_API_KEY;
    const openRouterKey = process.env.OPENROUTER_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (!groqKey && !openRouterKey && !geminiKey) {
      return NextResponse.json({ fallbackToLocal: true, reason: 'no_keys' });
    }

    const quota = checkAndIncrementUserQuota(userId);
    if (!quota.allowed) {
      return NextResponse.json({ fallbackToLocal: true, reason: 'daily_quota_reached' });
    }

    const systemPrompt = buildSystemPrompt(context);

    // 1. Cascata Groq (rápido e cota diária generosa)
    if (groqKey) {
      for (const model of ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']) {
        try {
          const out = await callOpenAICompatible({
            url: 'https://api.groq.com/openai/v1/chat/completions',
            apiKey: groqKey,
            model,
            systemPrompt,
            history,
            message,
          });
          if (out) {
            return NextResponse.json({ ...out, provider: `Groq (${model})` });
          }
        } catch {
          // Tenta próximo modelo/provedor
        }
      }
    }

    // 2. Cascata OpenRouter (:free models)
    if (openRouterKey) {
      for (const model of ['meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-3-27b-it:free']) {
        try {
          const out = await callOpenAICompatible({
            url: 'https://openrouter.ai/api/v1/chat/completions',
            apiKey: openRouterKey,
            model,
            systemPrompt,
            history,
            message,
            extraHeaders: {
              'HTTP-Referer': 'https://usehorizon.onrender.com',
              'X-Title': 'Horizon Finances',
            },
          });
          if (out) {
            return NextResponse.json({ ...out, provider: `OpenRouter` });
          }
        } catch {
          // Tenta próximo modelo/provedor
        }
      }
    }

    // 3. Cascata Google Gemini
    if (geminiKey) {
      for (const model of ['gemini-2.5-flash-lite', 'gemini-2.5-flash']) {
        try {
          const out = await callGemini({
            apiKey: geminiKey,
            model,
            systemPrompt,
            history,
            message,
          });
          if (out) {
            return NextResponse.json({ ...out, provider: `Gemini (${model})` });
          }
        } catch {
          // Tenta próximo modelo
        }
      }
    }

    return NextResponse.json({ fallbackToLocal: true, reason: 'all_providers_failed' });
  } catch {
    return NextResponse.json({ fallbackToLocal: true, reason: 'server_error' });
  }
}
