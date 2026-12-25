import { generateText, isLlmConfigured } from './llmClient.js';

// High-precision abuse, hate speech, harassment, threat & severe profanity patterns
const ABUSIVE_PATTERNS = [
  { reason: 'Harassment or abusive language', regex: /\b(idiot|moron|stupid\s+fool|loser|shut\s+up|bastard|bitch|asshole|dickhead|motherfucker|fucker|fuck\s+off|fucking\s+idiot|fuck|shithead|slut|whore|cunt|retard|scumbag|trash\s+human)\b/i },
  { reason: 'Violent threat or self-harm language', regex: /\b(kill\s+yourself|kys|i\s+will\s+kill|gonna\s+kill|murder\s+you|die\s+you|bomb\s+the|shoot\s+you|go\s+die)\b/i },
  { reason: 'Hate speech or slurs', regex: /\b(nigger|faggot|chink|paki|kike|spic|terrorist\s+scum)\b/i },
  { reason: 'Hindi/regional abusive slurs', regex: /\b(madarchod|behenchod|bhenchod|chutiya|bhosdike|harami|randi|gandu|kamina|kutte)\b/i },
  { reason: 'Spam or phishing link', regex: /(free\s+crypto|click\s+here\s+to\s+win|guaranteed\s+fix|match\s+fixing\s+tips|telegram\.me\/|bit\.ly\/)/i },
];

// Detect obfuscated profanity (e.g., "f*ck", "f.u.c.k", "b!tch", "sh*t")
const OBFUSCATED_PATTERNS = [
  /\bf[\W_]*[u*@#0-9][\W_]*c[\W_]*k\b/i,
  /\bb[\W_]*[i*!1@][\W_]*t[\W_]*c[\W_]*h\b/i,
  /\ba[\W_]*[s$*5][\W_]*[s$*5][\W_]*h[\W_]*[o*0][\W_]*l[\W_]*e\b/i,
  /\bs[\W_]*h[\W_]*[i*!1@][\W_]*t\b/i,
  /\bs[\W_]*l[\W_]*[u*@#][\W_]*t\b/i,
  /\bc[\W_]*[u*@#][\W_]*n[\W_]*t\b/i,
];

function checkDeterministicModeration(text) {
  const cleaned = text.trim();
  if (!cleaned) {
    return { allowed: false, reason: 'Message cannot be empty.', source: 'filter' };
  }

  for (const rule of ABUSIVE_PATTERNS) {
    if (rule.regex.test(cleaned)) {
      return { allowed: false, reason: rule.reason, source: 'filter' };
    }
  }

  for (const regex of OBFUSCATED_PATTERNS) {
    if (regex.test(cleaned)) {
      return { allowed: false, reason: 'Obfuscated abusive language detected.', source: 'filter' };
    }
  }

  // Excessive shouting / spam repetition (e.g. "aaaaaaaaaaaaa")
  if (/(.)\1{9,}/i.test(cleaned)) {
    return { allowed: false, reason: 'Spam or repeated character flood.', source: 'filter' };
  }

  return { allowed: true, reason: null, source: 'filter' };
}

/**
 * Moderates fan chat messages before persistence/broadcast.
 * Returns { allowed: boolean, reason: string | null, source: 'filter' | 'llm' }.
 */
export async function moderateChatMessage(text) {
  const det = checkDeterministicModeration(text);
  if (!det.allowed) return det;

  if (!isLlmConfigured()) {
    return { allowed: true, reason: null, source: 'filter' };
  }

  const llmResp = await generateText({
    systemPrompt:
      'You are a strict live sports chat moderator. Reply ONLY with a single JSON object: {"allowed": true|false, "reason": "short reason or null"}. Block insults, slurs, harassment, threats, hate speech, sexual abuse, scams, or severe toxicity. Allow normal cricket banter, cheering, emojis, and friendly rivalry (e.g., "What a shot!", "Bumrah is on fire!", "AUS need a wicket").',
    userPrompt: `Message: ${JSON.stringify(text)}`,
    temperature: 0,
    maxTokens: 60,
  });

  if (!llmResp) {
    return { allowed: true, reason: null, source: 'filter' };
  }

  try {
    const jsonMatch = llmResp.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.allowed === false) {
        return {
          allowed: false,
          reason: String(parsed.reason || 'Message flagged by AI moderation.'),
          source: 'llm',
        };
      }
      return { allowed: true, reason: null, source: 'llm' };
    }
  } catch {
    // Fall back to deterministic result
  }
  return { allowed: true, reason: null, source: 'filter' };
}
