import { ReactNode } from 'react';

/**
 * AiAssistantPanel — redesigned with clean card layout
 * Inspiration: Linear's AI helper, Vercel's chat patterns
 * Features: consistent padding, focus states, responsive typography
 */
export function AiAssistantPanel({
  isOpen,
  onToggle,
  onSend,
  messages,
}: {
  isOpen: boolean;
  onToggle: () => void;
  onSend: (content: string) => void;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}) {
  const [input, setInput] = useState('');

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput('');
    onSend(trimmed);
  };

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-50 bg-black/50 px-4 sm:px-6 py-4"
      role="dialog"
      aria-modal="true"
    >
      {isOpen && (
        <div className="fixed inset-0 flex items-end justify-center p-4">
          <div
            className="bg-card border border-border w-full max-w-lg rounded-xl shadow-lg max-h-[80vh] overflow-y-auto"
            role="document"
          >
            <div className="p-6 space-y-4">
              {/* Messages */}
              <div className="h-48 overflow-y-auto space-y-3">
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-md max-w-md ${msg.role === 'user' ? 'items-end' : 'items-start'} ${msg.role === 'user' ? 'bg-primary/10 text-primary' : 'bg-subtle text-ink'}`}
                  >
                    <p className="text-sm line-clamp-4">{msg.content}</p>
                  </div>
                ))}
              </div>

              {/* Input */}
              <div className="flex gap-2">
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                  placeholder="Ask about sprint goals, blockers, or anything..."
                  aria-label="Send message to AI assistant"
                />
                <button onClick={handleSend} className="px-4 py-2 rounded-md bg-primary text-primary-foreground">
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}