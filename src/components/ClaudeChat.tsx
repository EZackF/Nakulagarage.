import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, Loader2, ChevronDown, X } from 'lucide-react';
import { ChatMessage } from '../types';

interface ClaudeChatProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function ClaudeChat({ isOpen, onClose }: ClaudeChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Add welcome message when component mounts
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          id: '1',
          sender: 'assistant',
          text: 'Halo! Saya adalah Asisten Mekanik NakulaGarage yang menggunakan Claude AI. Saya bisa membantu Anda dengan pertanyaan tentang suku cadang Toyota klasik, kompatibilitas bagian, atau saran restorasi. Ada yang bisa saya bantu?',
          createdAt: new Date().toISOString(),
        },
      ]);
    }
  }, [messages.length]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: input,
      createdAt: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/claude/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [
            ...messages,
            userMessage,
          ],
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to get response from Claude AI');
      }

      const data = await response.json();
      const aiMessage: ChatMessage = {
        id: Date.now().toString() + 'a',
        sender: 'assistant',
        text: data.text,
        createdAt: new Date().toISOString(),
      };

      setMessages(prev => [...prev, aiMessage]);
    } catch (error) {
      console.error('Error chatting with Claude:', error);
      const errorMessage: ChatMessage = {
        id: Date.now().toString() + 'e',
        sender: 'assistant',
        text: 'Maaf, saya mengalami kesulitan terhubung dengan layanan AI. Silakan coba lagi dalam beberapa saat.',
        createdAt: new Date().toISOString(),
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-4 right-4 w-96 h-[500px] flex flex-col border border-slate-200 rounded-2xl shadow-lg bg-white z-50">
      <div className="flex justify-between items-center bg-slate-50 border-b border-slate-200 px-4 py-3 rounded-t-2xl">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#EB1C24]" />
          <span className="font-semibold text-slate-900 text-sm">Asisten NakulaGarage (Claude)</span>
        </div>
        <div className="flex items-center gap-2 text-slate-500 hover:text-slate-700 cursor-pointer">
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} max-w-[80%]`}
          >
            <div
              className={`max-w-xs px-3 py-2 rounded-lg ${
                msg.sender === 'user'
                  ? 'bg-[#EB1C24] text-white'
                  : 'bg-slate-50 text-slate-900 border border-slate-200'
              }`}
            >
              <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>
              {msg.thinking && (
                <div className="text-xs text-slate-500 mt-1 italic">
                  <i> {msg.thinking}</i>
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="flex items-center gap-2 px-4 py-3 border-t border-slate-200">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ketik pesan Anda..."
          disabled={isLoading}
          className="flex-1 px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#EB1C24] text-sm"
        />
        <button
          onClick={handleSend}
          disabled={isLoading || !input.trim()}
          className={`px-4 py-2 rounded-lg ${
            isLoading || !input.trim()
              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
              : 'bg-[#EB1C24] text-white hover:bg-[#CC141B] transition'
          }`}
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
}