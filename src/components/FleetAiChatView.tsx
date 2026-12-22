import React, { useState } from 'react';
import { Sparkles, Send, Bot, User, Database, AlertCircle, RefreshCw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  isFunctionCalled?: boolean;
}

export const FleetAiChatView: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'MSG-INIT',
      sender: 'ai',
      text: `Olá! Sou o **FLEET AI**, o assistente inteligente de inteligência e telemetria da transportadora.

Estou conectado diretamente à base de dados centralizada do sistema. Posso analisar:
* Desempenho e ranking de motoristas
* Médias realizadas vs metas de 100% e 95% por modelo de caminhão
* Proporção de KM carregado e retorno vazio
* Detecção de anomalias (hodômetro regressivo, divergência GPS)
* Economia e perdas líquidas de combustível em litros e reais

Como posso ajudar sua gestão operacional hoje?`,
      timestamp: new Date().toLocaleTimeString('pt-BR'),
    },
  ]);

  const [inputPrompt, setInputPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const quickQuestions = [
    'Qual motorista teve melhor eficiência e diesel economizado?',
    'Quais viagens possuem inconsistências ou alertas críticos?',
    'Qual a proporção geral de KM vazio e KM carregado da frota?',
    'Qual modelo de caminhão apresentou maior média realizada?',
    'Qual o valor financeiro total de diesel economizado este mês?',
  ];

  const handleSend = async (promptToSend?: string) => {
    const prompt = (promptToSend || inputPrompt).trim();
    if (!prompt || isLoading) return;

    const userMsg: ChatMessage = {
      id: `USR-${Date.now()}`,
      sender: 'user',
      text: prompt,
      timestamp: new Date().toLocaleTimeString('pt-BR'),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputPrompt('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await response.json();

      const aiMsg: ChatMessage = {
        id: `AI-${Date.now()}`,
        sender: 'ai',
        text: data.answer || 'Não foi possível obter resposta do assistente.',
        timestamp: new Date().toLocaleTimeString('pt-BR'),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ERR-${Date.now()}`,
          sender: 'ai',
          text: `Erro ao conectar com o serviço Fleet AI: ${err.message}`,
          timestamp: new Date().toLocaleTimeString('pt-BR'),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Header Banner */}
      <div className="bg-slate-900 rounded-xl p-4 text-white border border-slate-800 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-900/30">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold">FLEET AI — Assistente de Inteligência Operacional</h2>
              <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-500/30 font-semibold">
                Gemini 3.8 Flash • Function Calling Ativo
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Respostas auditadas baseadas exclusivamente nos dados reais das 100 viagens, 20 veículos e 20 motoristas.
            </p>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700/60">
          <Database className="h-3.5 w-3.5 text-emerald-400" />
          <span>Banco Conectado</span>
        </div>
      </div>

      {/* Suggested Quick Questions */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        <span className="text-xs font-semibold text-slate-400 shrink-0">Perguntas sugeridas:</span>
        {quickQuestions.map((q, idx) => (
          <button
            key={idx}
            onClick={() => handleSend(q)}
            disabled={isLoading}
            className="text-xs bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 px-3 py-1.5 rounded-full whitespace-nowrap shadow-2xs transition-colors disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Messages Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs h-[480px] flex flex-col overflow-hidden">
        <div className="flex-1 p-5 overflow-y-auto space-y-4">
          {messages.map((msg) => {
            const isAi = msg.sender === 'ai';
            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isAi ? 'items-start' : 'items-start flex-row-reverse'}`}
              >
                <div
                  className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isAi
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-800 text-white'
                  }`}
                >
                  {isAi ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                </div>

                <div
                  className={`max-w-2xl rounded-2xl p-4 text-xs ${
                    isAi
                      ? 'bg-slate-50 border border-slate-200 text-slate-800 shadow-2xs'
                      : 'bg-emerald-600 text-white font-medium'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1 pb-1 border-b border-slate-200/40 text-[10px] opacity-70">
                    <span className="font-bold">{isAi ? 'FLEET AI (Dados Reais)' : 'Você'}</span>
                    <span>{msg.timestamp}</span>
                  </div>

                  <div className="space-y-1.5 leading-relaxed prose prose-xs max-w-none">
                    <ReactMarkdown>{msg.text}</ReactMarkdown>
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex gap-3 items-start">
              <div className="h-8 w-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 animate-pulse">
                <Bot className="h-4 w-4" />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-500 flex items-center gap-2">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                <span>Consultando banco central e calculando parâmetros operacionais...</span>
              </div>
            </div>
          )}
        </div>

        {/* Input Form */}
        <div className="p-3 bg-slate-50 border-t border-slate-200">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              placeholder="Faça uma pergunta sobre consumo, médias, motoristas ou anomalias..."
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              disabled={isLoading}
              className="flex-1 bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-2xs"
            />
            <button
              type="submit"
              disabled={isLoading || !inputPrompt.trim()}
              className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-colors disabled:opacity-40 shadow-xs"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
