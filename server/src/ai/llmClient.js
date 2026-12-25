import { config } from '../config.js';

/**
 * Unified multi-provider LLM client supporting:
 *   - gemini (Google Generative Language API)
 *   - openai / groq / openrouter (OpenAI-compatible chat completions)
 * Returns null gracefully if no API key is configured or on timeout/error.
 */
export function isLlmConfigured() {
  return Boolean(config.llm.apiKey && config.llm.apiKey.trim().length > 0);
}

export async function generateText({ systemPrompt, userPrompt, temperature = 0.3, maxTokens = 220 }) {
  if (!isLlmConfigured()) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.llm.timeoutMs);

  try {
    const provider = config.llm.provider;

    if (provider === 'gemini') {
      const model = config.llm.model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.llm.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: systemPrompt ? { parts: [{ text: systemPrompt }] } : undefined,
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
          },
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      return typeof text === 'string' && text.trim() ? text.trim() : null;
    }

    // OpenAI-compatible providers (openai, groq, openrouter)
    const defaultUrls = {
      openai: 'https://api.openai.com/v1/chat/completions',
      groq: 'https://api.groq.com/openai/v1/chat/completions',
      openrouter: 'https://openrouter.ai/api/v1/chat/completions',
    };
    const defaultModels = {
      openai: 'gpt-4o-mini',
      groq: 'llama-3.1-8b-instant',
      openrouter: 'google/gemini-2.0-flash-001',
    };
    const url = config.llm.baseUrl || defaultUrls[provider] || defaultUrls.openai;
    const model = config.llm.model || defaultModels[provider] || defaultModels.openai;

    const messages = [];
    if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
    messages.push({ role: 'user', content: userPrompt });

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llm.apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content;
    return typeof text === 'string' && text.trim() ? text.trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
