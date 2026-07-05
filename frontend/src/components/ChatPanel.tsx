import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, Sparkles } from 'lucide-react';
import type { ChatMessage, SourceCitation } from '../types';
import { streamQuery } from '../api/client';
import SourceCard from './SourceCard';

interface ChatPanelProps {
  companyId: string;
}

export default function ChatPanel({ companyId }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSend = async () => {
    const query = input.trim();
    if (!query || isStreaming) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: query,
      timestamp: new Date().toISOString(),
    };

    const assistantMsgId = crypto.randomUUID();
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput('');
    setIsStreaming(true);

    let accumulatedContent = '';
    let accumulatedSources: SourceCitation[] = [];
    let accumulatedThoughts: string[] = [];

    await streamQuery(companyId, query, {
      onToken: (token) => {
        accumulatedContent += token;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, content: accumulatedContent }
              : m
          )
        );
      },
      onThought: (thought) => {
        accumulatedThoughts = [...accumulatedThoughts, thought];
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, thoughts: accumulatedThoughts }
              : m
          )
        );
      },
      onSources: (sources) => {
        accumulatedSources = sources;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, sources: accumulatedSources }
              : m
          )
        );
      },
      onDone: () => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? { ...m, isStreaming: false }
              : m
          )
        );
        setIsStreaming(false);
      },
      onError: (error) => {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  content: `Sorry, something went wrong: ${error}`,
                  isStreaming: false,
                }
              : m
          )
        );
        setIsStreaming(false);
      },
    });
  };

  const suggestedQueries = [
    'What does this company do?',
    'Who are the founders?',
    'What is their latest funding round?',
    'Who are their main competitors?',
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6 scrollbar-thin">
        {messages.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center h-full text-center py-16"
          >
            <div className="w-16 h-16 rounded-2xl gradient-accent flex items-center justify-center mb-5 glow-accent">
              <Sparkles className="w-8 h-8 text-white" />
            </div>
            <h3 className="text-lg font-semibold text-text-primary mb-2">
              Ask anything about this company
            </h3>
            <p className="text-text-secondary text-sm max-w-md mb-8">
              Get AI-powered insights backed by real sources. Try one of these:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg w-full">
              {suggestedQueries.map((q) => (
                <button
                  key={q}
                  onClick={() => {
                    setInput(q);
                    inputRef.current?.focus();
                  }}
                  className="text-left text-sm px-4 py-3 rounded-xl glass hover:border-primary/40
                             text-text-secondary hover:text-text-primary transition-all duration-200"
                >
                  {q}
                </button>
              ))}
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'assistant' && (
                <div className="w-8 h-8 rounded-lg gradient-accent flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-4 h-4 text-white" />
                </div>
              )}

              <div
                className={`max-w-[80%] ${
                  msg.role === 'user'
                    ? 'gradient-primary rounded-2xl rounded-br-md px-4 py-3'
                    : 'glass-strong rounded-2xl rounded-bl-md px-4 py-3'
                }`}
              >
                {/* Thoughts Rendering */}
                {msg.thoughts && msg.thoughts.length > 0 && (
                  <div className="mb-3 space-y-1">
                    {msg.thoughts.map((thought, idx) => (
                      <motion.div 
                        key={idx} 
                        initial={{ opacity: 0, height: 0 }} 
                        animate={{ opacity: 1, height: 'auto' }} 
                        className="text-xs text-text-muted italic flex items-center gap-2"
                      >
                        <Sparkles className="w-3 h-3 text-accent" />
                        {thought}
                      </motion.div>
                    ))}
                  </div>
                )}

                <p className="text-sm leading-relaxed whitespace-pre-wrap text-text-primary">
                  {msg.content}
                  {msg.isStreaming && (
                    <span className="inline-block w-2 h-4 bg-accent ml-1 animate-pulse rounded-sm" />
                  )}
                </p>

                {/* Sources */}
                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-border-light/50 space-y-2">
                    <p className="text-xs font-medium text-text-muted uppercase tracking-wide">
                      Sources
                    </p>
                    {msg.sources.map((source, i) => (
                      <SourceCard key={i} source={source} />
                    ))}
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-lg bg-surface-lighter flex items-center justify-center shrink-0 mt-1">
                  <User className="w-4 h-4 text-text-secondary" />
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="p-4 border-t border-border-light/50">
        <div className="flex items-center gap-3">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Ask a question about this company…"
            disabled={isStreaming}
            className="flex-1 bg-surface-light/80 border border-border-light rounded-xl px-4 py-3
                       text-sm text-text-primary placeholder:text-text-muted
                       focus:outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20
                       disabled:opacity-50 transition-all duration-200"
          />
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={handleSend}
            disabled={!input.trim() || isStreaming}
            className="p-3 rounded-xl gradient-primary text-white disabled:opacity-40
                       hover:shadow-lg hover:shadow-primary/20 transition-all duration-200"
          >
            <Send className="w-4 h-4" />
          </motion.button>
        </div>
      </div>
    </div>
  );
}
