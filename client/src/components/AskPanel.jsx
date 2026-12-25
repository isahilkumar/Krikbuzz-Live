import { useState, useRef, useEffect } from 'react';
import { Sparkles, Send, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';

const SUGGESTED = [
  'Analyze current match',
  'Top performer',
  'Who is the top scorer?',
  'Who is the best bowler?',
  'What is the winning probability?',
  'Compare both teams',
  'Current match situation',
  'How many sixes so far?',
  'What was the last ball?',
];

function formatSourceLabel(source, refused) {
  if (refused) return 'out of scope';
  if (source === 'llm') return 'AI • Verified';
  return 'Live Data';
}

export function AskPanel({ onAsk, initialQuestion, onInitialConsumed }) {
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceError, setVoiceError] = useState(null);
  const [history, setHistory] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Ask Krikbuzz AI anything about this live match — top scorer, best bowler, win probability, team comparison, wickets, or player stats. Every answer comes strictly from stored match data!',
      source: 'grounded',
      refused: false,
    },
  ]);

  const listRef = useRef(null);
  const recognitionRef = useRef(null);
  const speechSupported =
    typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [history.length, asking]);

  const speak = (text) => {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS failure
    }
  };

  const askQuestion = async (rawQ) => {
    const clean = String(rawQ || '').trim();
    if (!clean || asking) return;
    setAsking(true);
    setVoiceError(null);
    setHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean }]);
    setQuestion('');

    try {
      const resp = await onAsk(clean);
      setHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: resp.answer,
          source: resp.source,
          refused: resp.refused,
        },
      ]);
      speak(resp.answer);
    } catch (err) {
      setHistory((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err.message || 'Could not answer right now.',
          refused: true,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim()) {
      const q = initialQuestion.trim();
      onInitialConsumed?.();
      askQuestion(q);
    }
  }, [initialQuestion]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleVoice = () => {
    if (!speechSupported) {
      setVoiceError('Voice input is not supported in this browser.');
      return;
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    try {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => {
        setListening(true);
        setVoiceError(null);
      };
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setQuestion(transcript);
          askQuestion(transcript);
        }
      };
      rec.onerror = () => {
        setListening(false);
        setVoiceError('Could not hear clearly. Try again or type your question.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
      setVoiceError('Microphone access failed.');
    }
  };

  return (
    <div className="panel-body">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <div style={{ fontWeight: 700, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: 6 }}>
          <Sparkles size={16} color="var(--accent)" aria-hidden="true" />
          Ask Krikbuzz AI
        </div>
        <button
          type="button"
          className={`icon-btn ${speakReplies ? 'active' : ''}`}
          style={{ height: 28, fontSize: '0.72rem' }}
          onClick={() => setSpeakReplies((v) => !v)}
          aria-pressed={speakReplies}
          title="Read AI answers aloud"
        >
          {speakReplies ? <Volume2 size={13} aria-hidden="true" /> : <VolumeX size={13} aria-hidden="true" />}
          Voice reply
        </button>
      </div>

      <div className="quick-chips" aria-label="Suggested questions">
        {SUGGESTED.map((s) => (
          <button key={s} type="button" className="chip-btn" onClick={() => askQuestion(s)} disabled={asking}>
            {s}
          </button>
        ))}
      </div>

      <div ref={listRef} className="chat-messages" role="log" aria-live="polite" aria-label="AI Q&A history">
        {history.map((item) => (
          <div
            key={item.id}
            className={`chat-bubble ${
              item.role === 'user' ? 'mine' : item.refused ? 'refused' : 'assistant'
            }`}
          >
            <div className="chat-meta">
              <strong>{item.role === 'user' ? 'You' : 'Krikbuzz AI Analyst'}</strong>
              {item.role === 'assistant' && <span>{formatSourceLabel(item.source, item.refused)}</span>}
            </div>
            <div>{item.text}</div>
          </div>
        ))}
        {asking && (
          <div className="chat-bubble assistant">
            <span className="seq-tag">Calculating from stored match data...</span>
          </div>
        )}
      </div>

      {voiceError && (
        <div className="feedback-msg info" role="alert">
          {voiceError}
        </div>
      )}

      <form
        className="composer-form"
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(question);
        }}
      >
        <label htmlFor="ask-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-input"
          className="text-input"
          placeholder="Ask about score, top scorer, win probability..."
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <button
          type="button"
          className={`icon-btn ${listening ? 'active' : ''}`}
          style={{ height: 39, minWidth: 39 }}
          onClick={toggleVoice}
          title={listening ? 'Stop listening' : 'Voice Ask the Match'}
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          aria-pressed={listening}
        >
          {listening ? <MicOff size={16} color="var(--wicket)" aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
        </button>
        <button type="submit" className="btn-primary" disabled={asking || !question.trim()} aria-label="Ask">
          <Send size={15} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}
