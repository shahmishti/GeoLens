import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Send, Loader2, HelpCircle, AlertCircle, RefreshCw, ChevronDown, Eye, Calendar, Layers, ShieldCheck, Activity } from 'lucide-react';
import { aiService, AIQuestionContext, Message, AssistantResponse } from '@/services/ai-service';
import { Button } from '../ui/button';
import { useTranslation } from '@/lib/i18n';

interface AIAssistantProps {
  context: AIQuestionContext;
  onSelectFindingById: (findingId: string) => void;
  title?: string;
  placeholder?: string;
}

function sanitizeClientText(text?: string): string {
  if (!text) return '';
  return text
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\bxmlns="[^"]*"/gi, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\|[^\n]+\|/g, '')
    .replace(/\*{3,}/g, '')
    .replace(/^\s*[-*•]\s*$/gm, '')
    .trim();
}

export const AIAssistant: React.FC<AIAssistantProps> = ({
  context,
  onSelectFindingById,
  title,
  placeholder
}) => {
  const { t, lang } = useTranslation();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const displayTitle = title || (context.beforeDate ? t('assistant.askAboutChange') : t('assistant.askAboutArea'));
  const displayPlaceholder = placeholder || t('assistant.placeholder');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading, errorMsg]);

  // Reset chat history when location or dates change
  useEffect(() => {
    setMessages([]);
    setErrorMsg(null);
    setInputValue('');
  }, [context.locationId, context.beforeDate, context.afterDate]);

  // Contextual suggested questions
  const getContextualSuggestions = (): string[] => {
    if (!context.findings || context.findings.length === 0) {
      return ["What changed here?", "Is there water here?", "Can you answer in short?"];
    }

    const suggestions: string[] = [];
    const categories = new Set(context.findings.map(f => f.category));
    const isComparison = !!context.beforeDate;

    if (isComparison) {
      suggestions.push("What changed here?");
      if (categories.has('vegetation')) suggestions.push("Where did vegetation decrease?");
      if (categories.has('built-up')) suggestions.push("Show built-up expansion");
      suggestions.push("Can you answer in short?");
    } else {
      suggestions.push("What is the dominant land cover?");
      if (categories.has('water')) suggestions.push("Show me the water level");
      if (categories.has('vegetation')) suggestions.push("How is the vegetation here?");
      suggestions.push("Can I grow crops?");
    }

    return suggestions;
  };

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;

    setErrorMsg(null);

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text
    };
    setMessages(prev => [...prev, userMsg]);
    setInputValue('');
    setIsLoading(true);

    try {
      const conversationHistory = messages.slice(-6).map(m => ({
        role: (m.sender === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        text: m.sender === 'user' ? (m.text || '') : (m.structured?.answer || '')
      }));

      const response: AssistantResponse = await aiService.askQuestion(text, {
        ...context,
        language: lang,
        conversation: conversationHistory
      });
      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        structured: response
      };
      setMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      console.error(err);
      setErrorMsg("I couldn't answer that right now.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionClick = (action: NonNullable<AssistantResponse['actions']>[number]) => {
    if (action.findingId) {
      onSelectFindingById(action.findingId);
    } else if (context.findings && context.findings.length > 0) {
      if (action.type === 'show_water') {
        const match = context.findings.find(f => f.category === 'water');
        if (match) onSelectFindingById(match.id);
      } else if (action.type === 'show_changes') {
        onSelectFindingById(context.findings[0].id);
      } else {
        onSelectFindingById(context.findings[0].id);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage(inputValue);
  };

  return (
    <div className="space-y-4">
      {/* Title */}
      <div className="flex items-center gap-2">
        <div className="p-1 bg-brand-purple-100 text-brand-purple-700 rounded-md">
          <Sparkles className="h-4 w-4" />
        </div>
        <h4 className="font-bold text-brand-neutral-900 text-sm md:text-base">
          {displayTitle}
        </h4>
      </div>

      {/* Message history thread */}
      {messages.length > 0 && (
        <div className="max-h-80 overflow-y-auto space-y-3 pr-1 border border-brand-neutral-200 bg-white rounded-brand-md p-3.5 shadow-brand-sm">
          {messages.map((msg) => {
            const isAi = msg.sender === 'ai';

            if (!isAi) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[85%] bg-brand-neutral-800 text-white px-3.5 py-2 rounded-brand-md text-xs md:text-sm shadow-sm leading-relaxed">
                    <p>{msg.text}</p>
                  </div>
                </div>
              );
            }

            const res = msg.structured;
            if (!res) return null;

            return (
              <div
                key={msg.id}
                className="flex flex-col space-y-2.5 p-3.5 rounded-brand-md text-xs md:text-sm bg-brand-purple-50/30 border border-brand-purple-100/80 text-brand-neutral-900"
              >
                {/* Header label & confidence indicator */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <div className="p-0.5 bg-brand-purple-100 text-brand-purple-700 rounded">
                      <Sparkles className="h-3 w-3" />
                    </div>
                    <span className="text-[10px] font-bold text-brand-purple-700 uppercase tracking-wider">
                      {t('assistant.assistantLabel')}
                    </span>
                  </div>

                  {res.confidence && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${
                      res.confidence.level === 'high'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : res.confidence.level === 'medium'
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}>
                      {res.confidence.level.toUpperCase()} {res.confidence.value ? `(${Math.round(res.confidence.value * 100)}%)` : ''}
                    </span>
                  )}
                </div>

                {/* Level 1: Direct Clean Plain-Text Answer */}
                <div className="text-brand-neutral-900 leading-relaxed font-normal">
                  <p className="text-xs md:text-sm">{sanitizeClientText(res.answer)}</p>
                </div>

                {/* Level 2: Simple Findings (What I found) */}
                {res.simpleFindings && res.simpleFindings.length > 0 && (
                  <div className="bg-white/90 border border-brand-neutral-200/80 rounded-brand-md p-2.5 space-y-1.5 shadow-brand-sm">
                    <p className="text-[10px] font-bold text-brand-neutral-700 uppercase tracking-wider">
                      What I found
                    </p>
                    <div className="grid gap-1">
                      {res.simpleFindings.map((finding, fIdx) => (
                        <div key={fIdx} className="flex items-start gap-1.5 text-[11px] text-brand-neutral-700">
                          <span className="font-semibold text-brand-neutral-900 shrink-0">
                            {sanitizeClientText(finding.label)}:
                          </span>
                          <span className="text-brand-neutral-600">
                            {sanitizeClientText(finding.description)}
                          </span>
                          {finding.findingId && (
                            <button
                              type="button"
                              onClick={() => onSelectFindingById(finding.findingId!)}
                              className="ml-auto text-[10px] text-brand-purple-700 hover:underline font-semibold shrink-0"
                            >
                              View
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action buttons (Show on image / Compare dates / Show changes) */}
                {res.actions && res.actions.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {res.actions.map((act, aIdx) => (
                      <button
                        key={aIdx}
                        type="button"
                        onClick={() => handleActionClick(act)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded font-semibold text-[10px] tracking-wide transition-all shadow-brand-sm cursor-pointer border ${
                          act.type === 'show_on_image' || act.type === 'show_water' || act.type === 'show_changes'
                            ? 'bg-white hover:bg-brand-purple-50 text-brand-purple-700 border-brand-purple-200 hover:border-brand-purple-300'
                            : 'bg-white hover:bg-brand-neutral-50 text-brand-neutral-800 border-brand-neutral-200 hover:border-brand-neutral-300'
                        }`}
                      >
                        {act.type === 'show_on_image' || act.type === 'show_water' ? (
                          <Eye className="h-3 w-3" />
                        ) : act.type === 'compare_dates' ? (
                          <Calendar className="h-3 w-3" />
                        ) : (
                          <Layers className="h-3 w-3" />
                        )}
                        {act.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Level 3: Collapsible Technical Details (Collapsed by default) */}
                {res.technicalDetails && res.technicalDetails.length > 0 && (
                  <details className="group mt-2 border-t border-brand-purple-100/60 pt-2 text-[11px]">
                    <summary className="flex items-center justify-between cursor-pointer select-none text-brand-neutral-600 hover:text-brand-purple-700 font-semibold py-1">
                      <span>Why? / Technical details</span>
                      <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180 text-brand-neutral-500" />
                    </summary>
                    <div className="mt-2 p-2.5 bg-brand-neutral-50 rounded border border-brand-neutral-200/60">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
                        {res.technicalDetails.map((detail, dIdx) => (
                          <div key={dIdx} className="flex justify-between border-b border-brand-neutral-200/40 pb-0.5 last:border-b-0">
                            <span className="font-medium text-brand-neutral-600">{detail.label}</span>
                            <span className="font-semibold text-brand-neutral-900">{String(detail.value)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </details>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="p-3.5 bg-brand-purple-50/40 border border-brand-purple-100 rounded-brand-md flex items-center gap-2.5">
          <div className="p-1 bg-brand-purple-100 text-brand-purple-700 rounded animate-pulse">
            <Sparkles className="h-3.5 w-3.5" />
          </div>
          <div className="flex items-center gap-2 text-xs text-brand-neutral-700 font-medium">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-purple-700" />
            <span>Checking the selected imagery...</span>
          </div>
        </div>
      )}

      {/* Error State */}
      {errorMsg && (
        <div className="p-3.5 bg-status-error-bg/10 border border-status-error-border rounded-brand-md flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 text-status-error-text mt-0.5 flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <div>
              <h5 className="font-semibold text-status-error-text text-xs leading-none">
                I couldn't answer that right now.
              </h5>
              <p className="text-[10px] text-brand-neutral-700 mt-1 leading-normal">
                Please try asking in a different way or retry the request.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                const lastUser = messages.filter(m => m.sender === 'user').pop();
                if (lastUser && lastUser.text) {
                  handleSendMessage(lastUser.text);
                }
              }}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-neutral-700 hover:text-brand-neutral-900 border border-brand-neutral-200 bg-white px-2.5 py-1 rounded transition-colors shadow-brand-sm cursor-pointer"
            >
              <RefreshCw className="h-2.5 w-2.5" />
              Try again
            </button>
          </div>
        </div>
      )}

      {/* Suggested question pills */}
      {!isLoading && !errorMsg && (
        <div className="flex flex-wrap gap-1.5">
          {getContextualSuggestions().map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => handleSendMessage(q)}
              className="px-2.5 py-1.5 bg-brand-neutral-100 hover:bg-brand-purple-50 hover:text-brand-purple-700 border border-brand-neutral-200 hover:border-brand-purple-200 text-[10px] md:text-xs font-semibold text-brand-neutral-800 rounded-brand-full transition-colors cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Chat text input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder={displayPlaceholder}
          value={inputValue}
          disabled={isLoading}
          onChange={(e) => setInputValue(e.target.value)}
          className="flex-1 px-3 py-2 text-xs md:text-sm border border-brand-neutral-200 rounded-brand-md bg-white text-brand-neutral-900 focus:outline-none focus:ring-2 focus:ring-brand-purple-600 disabled:opacity-50 shadow-brand-sm"
        />
        <Button
          type="submit"
          variant="secondary"
          size="sm"
          disabled={isLoading || !inputValue.trim()}
          leftIcon={<Send className="h-3 w-3" />}
        >
          {t('common.send')}
        </Button>
      </form>
    </div>
  );
};
