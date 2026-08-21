"use client";

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { LoadingState } from '@/components/ui/loading-state';
import { ErrorState } from '@/components/ui/error-state';
import { aiService, AssistantResponse } from '@/services/ai-service';
import { Bot, User, Copy, RefreshCcw, Send, Sparkles, ChevronDown } from 'lucide-react';

interface AIAnalysisPanelProps {
  analysisResult: any;
  context?: any;
}

interface ChatMessage {
  role: 'ai' | 'user';
  text?: string;
  structured?: AssistantResponse;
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

export function AIAnalysisPanel({ analysisResult, context }: AIAnalysisPanelProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const fetchInitialAnalysis = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await aiService.analyzeData(analysisResult, undefined, context);
      setMessages([{ role: 'ai', structured: result }]);
    } catch (err) {
      setError("Failed to fetch AI analysis. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (analysisResult) {
      fetchInitialAnalysis();
    }
  }, [analysisResult]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const handleSendMessage = async () => {
    if (!inputValue.trim()) return;

    const userQuestion = inputValue.trim();
    setInputValue('');
    setMessages(prev => [...prev, { role: 'user', text: userQuestion }]);
    setIsTyping(true);

    try {
      const result = await aiService.analyzeData(analysisResult, userQuestion, context);
      setMessages(prev => [...prev, { role: 'ai', structured: result }]);
    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'ai',
        structured: { answer: "I couldn't answer that right now.", confidence: { level: 'low', value: 0.0 } }
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text);
  };

  if (loading) {
    return (
      <Card className="mt-6 border-indigo-100 shadow-md">
        <CardContent className="pt-6">
          <LoadingState message="Checking the selected imagery..." />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="mt-6 border-red-100 shadow-md">
        <CardContent className="pt-6">
          <ErrorState 
            title="Analysis Failed" 
            message={error} 
            onRetry={fetchInitialAnalysis} 
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="mt-6 border-indigo-100 shadow-md overflow-hidden flex flex-col max-h-[800px]">
      <CardHeader className="bg-indigo-50/50 pb-4">
        <div className="flex justify-between items-center">
          <div>
            <CardTitle className="text-indigo-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-500" />
              GPT-OSS Scientific Analysis
            </CardTitle>
            <CardDescription>Simple for everyone, powerful when needed</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={fetchInitialAnalysis} className="gap-2">
            <RefreshCcw className="w-4 h-4" />
            Restart
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="p-0 overflow-y-auto flex-1 bg-slate-50">
        <div className="flex flex-col p-4 gap-4">
          {messages.map((msg, idx) => {
            if (msg.role === 'user') {
              return (
                <div key={idx} className="flex gap-3 justify-end">
                  <div className="bg-indigo-600 text-white rounded-2xl rounded-tr-sm p-3.5 max-w-[85%] text-sm shadow-sm leading-relaxed">
                    <p>{msg.text}</p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center shrink-0 mt-1">
                    <User className="w-4 h-4 text-slate-600" />
                  </div>
                </div>
              );
            }

            const res = msg.structured;
            if (!res) return null;

            return (
              <div key={idx} className="flex gap-3 justify-start">
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-1">
                  <Bot className="w-4 h-4 text-indigo-700" />
                </div>
                
                <div className="relative group max-w-[85%] rounded-2xl rounded-tl-sm p-4 bg-white border border-slate-200 shadow-sm text-slate-800 space-y-3">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="absolute top-2 right-2 h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={() => handleCopy(res.answer)}
                    title="Copy analysis"
                  >
                    <Copy className="w-3 h-3" />
                  </Button>

                  {/* Level 1: Direct Clean Plain-Text Answer */}
                  <div className="text-sm leading-relaxed font-normal text-slate-900">
                    <p>{sanitizeClientText(res.answer)}</p>
                  </div>

                  {/* Level 2: Simple Findings */}
                  {res.simpleFindings && res.simpleFindings.length > 0 && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1.5">
                      <p className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">
                        What I found
                      </p>
                      <div className="grid gap-1">
                        {res.simpleFindings.map((finding, fIdx) => (
                          <div key={fIdx} className="flex items-start gap-1.5 text-xs text-slate-700">
                            <span className="font-semibold text-slate-900 shrink-0">
                              {sanitizeClientText(finding.label)}:
                            </span>
                            <span className="text-slate-600">
                              {sanitizeClientText(finding.description)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Level 3: Collapsible Technical Details (Collapsed by default) */}
                  {res.technicalDetails && res.technicalDetails.length > 0 && (
                    <details className="group border-t border-slate-100 pt-2 text-xs">
                      <summary className="flex items-center justify-between cursor-pointer select-none text-indigo-700 hover:text-indigo-900 font-semibold py-1">
                        <span>Why? / Technical details</span>
                        <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180 text-slate-400" />
                      </summary>
                      <div className="mt-2 p-2.5 bg-slate-50 rounded border border-slate-200/80">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs">
                          {res.technicalDetails.map((detail, dIdx) => (
                            <div key={dIdx} className="flex justify-between border-b border-slate-200/50 pb-0.5 last:border-b-0">
                              <span className="font-medium text-slate-600">{detail.label}</span>
                              <span className="font-semibold text-slate-900">{String(detail.value)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              </div>
            );
          })}
          
          {isTyping && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center shrink-0 mt-1">
                <Bot className="w-4 h-4 text-indigo-700" />
              </div>
              <div className="bg-white border border-slate-200 shadow-sm rounded-2xl rounded-tl-sm p-4 flex items-center gap-1.5 text-xs text-slate-500">
                <div className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                <span className="ml-1 text-xs text-slate-500">Checking the selected imagery...</span>
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
      </CardContent>
      
      <CardFooter className="p-3 bg-white border-t border-slate-100">
        <form 
          onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
          className="flex w-full items-center space-x-2"
        >
          <input 
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask a question (e.g. How is the vegetation here?, Can I grow crops?)..."
            className="flex-1 h-10 px-3 py-2 text-sm rounded-md border border-slate-200 bg-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
            disabled={isTyping}
          />
          <Button type="submit" size="sm" disabled={!inputValue.trim() || isTyping} className="bg-indigo-600 hover:bg-indigo-700">
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </CardFooter>
    </Card>
  );
}
