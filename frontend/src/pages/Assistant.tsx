import React, { useState, useRef, useEffect } from 'react';
import { useMutation } from '@tanstack/react-query';
import { sendAssistantMessage } from '../api/assistantApi';
import { useAuth } from '../context/AuthContext';
import { 
  Bot, Send, MessageSquare, Globe, Sparkles, 
  HelpCircle, RefreshCw, User, Check 
} from 'lucide-react';

interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
}

export const Assistant: React.FC = () => {
  const { user } = useAuth();
  const [selectedLang, setSelectedLang] = useState<string>('English');
  const [inputText, setInputText] = useState<string>('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    { sender: 'ai', text: 'Welcome to the TTD Live Smart Queue AI Assistant. I can help you with waiting times, queue status, and general pilgrimage information. What would you like to know?' }
  ]);
  
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auto scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // TanStack Query Mutation
  const chatMutation = useMutation({
    mutationFn: (message: string) => sendAssistantMessage(user?.id ? String(user.id) : null, selectedLang, message),
    onSuccess: (data) => {
      setChatHistory(prev => [
        ...prev,
        { sender: 'ai', text: data.response }
      ]);
    },
    onError: (err: any) => {
      setChatHistory(prev => [
        ...prev,
        { sender: 'ai', text: "Error: AI Assistant service temporarily unavailable. Please verify connection." }
      ]);
    }
  });

  const handleSendMessage = (textToSend: string) => {
    if (!textToSend.trim() || chatMutation.isPending) return;
    
    // Append user message
    setChatHistory(prev => [
      ...prev,
      { sender: 'user', text: textToSend }
    ]);
    
    setInputText('');
    chatMutation.mutate(textToSend);
  };

  const handleLangChange = (lang: string) => {
    setSelectedLang(lang);
    let greeting = "Welcome to the TTD Live Smart Queue AI Assistant. I can help you with waiting times, queue status, and general pilgrimage information. What would you like to know?";
    
    if (lang === 'Telugu') {
      greeting = "తిరుమల తిరుపతి దేవస్థానం లైవ్ స్మార్ట్ క్యూ అసిస్టెంట్ కు స్వాగతం. క్యూ సమయాలు మరియు వివరాలను తెలుసుకోవడానికి నన్ను అడగండి.";
    } else if (lang === 'Hindi') {
      greeting = "टीटीडी लाइव स्मार्ट कतार सहायक में आपका स्वागत है। मैं आपकी कतार स्थिति और प्रतीक्षा समय के प्रश्नों में सहायता कर सकता हूँ।";
    } else if (lang === 'Tamil') {
      greeting = "டிடிடி லைவ் ஸ்மார்ட் வரிசை உதவி மையத்திற்கு உங்களை வரவேற்கிறோம். வரிசையின் விவரங்களை அறிய என்னை அணுகவும்.";
    } else if (lang === 'Kannada') {
      greeting = "ಟಿಟಿಡಿ ಲೈವ್ ಸ್ಮಾರ್ಟ್ ಕ್ಯೂ ಅಸಿಸ್ಟೆಂಟ್‌ಗೆ ಸುಸ್ವಾಗತ. ದರ್ಶನ ಮತ್ತು ಕ್ಯೂ ಸಮಯದ ಮಾಹಿತಿ ತಿಳಿಯಲು ನನ್ನನ್ನು ಕೇಳಿ.";
    }
    
    setChatHistory([{ sender: 'ai', text: greeting }]);
  };

  const suggestedReplies = selectedLang === 'Telugu' 
    ? ["క్యూ లైన్ సమయం ఎంత?", "ఏదైనా అత్యవసర హెచ్చరికలు ఉన్నాయా?"]
    : (selectedLang === 'Hindi' 
      ? ["कतार प्रतीक्षा समय क्या है?", "क्या कोई सुरक्षा अलर्ट है?"]
      : ["What is the estimated wait time?", "Are there any active alerts?"]);

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-950 border border-slate-800 p-6 rounded-2xl shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-slate-100 tracking-tight">AI Pilgrim Assistant</h2>
            <p className="text-xs text-slate-400 mt-1">Google Gemini API powered multilingual chat helper</p>
          </div>
        </div>

        {/* Language selector */}
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 p-1 rounded-xl">
          <Globe className="w-4 h-4 text-slate-500 ml-2" />
          <select 
            value={selectedLang} 
            onChange={(e) => handleLangChange(e.target.value)}
            className="bg-transparent text-slate-350 text-xs font-bold p-1.5 focus:outline-none cursor-pointer"
          >
            {['English', 'Telugu', 'Hindi', 'Tamil', 'Kannada'].map(l => (
              <option key={l} value={l} className="bg-slate-900 text-slate-300 font-bold">{l}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Chat Windows container */}
      <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-xl flex flex-col h-[500px]">
        
        {/* Messages list */}
        <div className="flex-1 p-6 overflow-y-auto space-y-4">
          {chatHistory.map((msg, idx) => (
            <div 
              key={idx} 
              className={`flex items-start gap-3 max-w-[80%] ${
                msg.sender === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
              }`}
            >
              <div className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs shrink-0 ${
                msg.sender === 'user' 
                  ? 'bg-amber-500 border-amber-400 text-slate-950 font-bold' 
                  : 'bg-slate-900 border-slate-850 text-amber-400'
              }`}>
                {msg.sender === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>
              
              <div className={`p-4 rounded-2xl text-xs leading-relaxed ${
                msg.sender === 'user' 
                  ? 'bg-amber-500 text-slate-950 rounded-tr-none font-bold' 
                  : 'bg-slate-900 border border-slate-850 text-slate-300 rounded-tl-none'
              }`}>
                {msg.text.split('\n').map((line, lIdx) => (
                  <p key={lIdx} className={lIdx > 0 ? 'mt-1' : ''}>{line}</p>
                ))}
              </div>
            </div>
          ))}

          {chatMutation.isPending && (
            <div className="flex items-start gap-3 max-w-[80%]">
              <div className="w-8 h-8 rounded-full bg-slate-900 border border-slate-850 flex items-center justify-center text-amber-400 shrink-0">
                <Bot className="w-4 h-4 animate-bounce" />
              </div>
              <div className="p-4 rounded-2xl rounded-tl-none bg-slate-900 border border-slate-850 text-slate-500 text-xs flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Gemini is composing response...
              </div>
            </div>
          )}
          <div ref={bottomRef}></div>
        </div>

        {/* Suggested actions list */}
        <div className="px-6 py-2 border-t border-slate-900 bg-slate-950 flex gap-2 overflow-x-auto pr-1">
          {suggestedReplies.map((reply, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(reply)}
              className="px-3 py-1.5 rounded-full bg-slate-900 border border-slate-850 hover:border-slate-700 text-slate-400 hover:text-slate-200 text-[10px] font-bold whitespace-nowrap transition-all"
            >
              {reply}
            </button>
          ))}
        </div>

        {/* Input box */}
        <div className="p-4 border-t border-slate-900 bg-slate-950 flex gap-3">
          <input 
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage(inputText)}
            placeholder={selectedLang === 'Telugu' ? 'ఏదైనా అడగండి...' : 'Ask pilgrim question here...'}
            className="flex-1 bg-slate-900 border border-slate-850 rounded-xl p-3 text-xs focus:border-amber-500 focus:outline-none text-slate-200"
            disabled={chatMutation.isPending}
          />
          <button
            onClick={() => handleSendMessage(inputText)}
            disabled={!inputText.trim() || chatMutation.isPending}
            className="p-3 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 rounded-xl transition-all shadow-lg shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>

      </div>

    </div>
  );
};
export default Assistant;
