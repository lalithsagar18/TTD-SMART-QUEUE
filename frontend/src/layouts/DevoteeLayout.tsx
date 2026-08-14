import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/LanguageContext';
import { useNotifications } from '../context/NotificationContext';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { 
  Bell, User, LogOut, Home, Calendar, Languages, Shield, 
  CheckCircle, Accessibility, MessageSquare, X, Send, Bot 
} from 'lucide-react';

interface ChatMessage {
  id: number;
  sender: 'user' | 'bot';
  text: string;
}

export const DevoteeLayout: React.FC = () => {
  const { user, logout, isAuthenticated } = useAuth();
  const { t, language, setLanguage } = useTranslation();
  const { notifications, unreadCount, markAllAsRead } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showAccessibility, setShowAccessibility] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [largeButtons, setLargeButtons] = useState(false);

  // Chatbot states
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([
    {
      id: 1,
      sender: 'bot',
      text: language === 'te' 
        ? 'నమస్కారం! నేను శ్రీవారి డిజిటల్ సహాయకుడిని. నేను మీకు ఎలా సహాయం చేయగలను?' 
        : 'Namaskaram! I am Srivari AI Assistant. How can I help you today?'
    }
  ]);

  // Enforce DEVOTEE role guard
  React.useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login');
    } else if (user && user.role !== 'DEVOTEE') {
      if (user.role === 'ADMIN') navigate('/admin');
      if (user.role === 'STAFF') navigate('/staff');
    }
  }, [user, isAuthenticated]);

  const toggleLargeText = () => {
    setLargeText(!largeText);
    if (!largeText) {
      document.body.classList.add('large-text-mode');
    } else {
      document.body.classList.remove('large-text-mode');
    }
  };

  // Bot response mapping
  const getBotResponse = (query: string): string => {
    const q = query.toLowerCase();
    if (language === 'te') {
      if (q.includes('సమయం') || q.includes('wait') || q.includes('time') || q.includes('కౌంట్')) {
        return 'మీరు కేటాయించిన క్యూ యొక్క ప్రస్తుత వేచి ఉండే సమయం 0-10 నిమిషాలు మాత్రమే. దయచేసి మీ డ్యాష్‌బోర్డ్ కౌంట్‌డౌన్ నిరంతరం గమనించండి.';
      }
      if (q.includes('వీల్') || q.includes('సహాయం') || q.includes('wheelchair') || q.includes('senior')) {
        return 'వృద్ధులు లేదా వైద్య సహాయం అవసరమైన భక్తులకు గేట్ 1 వద్ద ఉచిత వీల్ చైర్ సదుపాయం మరియు సహాయకులు అందుబాటులో ఉంటారు.';
      }
      if (q.includes('గేట్') || q.includes('రిపోర్ట్') || q.includes('gate') || q.includes('వద్ద')) {
        return 'మీకు కేటాయించిన క్యూ గేట్ నంబర్ మీ డిజిటల్ పాస్ పై ముద్రించబడి ఉంటుంది. మీ రిపోర్టింగ్ సమయానికి +/- 30 నిమిషాల వ్యవధిలో అక్కడ హాజరు కావాలి.';
      }
      return 'క్షమించండి, మీ ప్రశ్న నాకు అర్థం కాలేదు. దయచేసి క్యూ సమయం, వీల్ చైర్ సాయం లేదా గేట్ రిపోర్టింగ్ గురించి అడగండి.';
    } else {
      if (q.includes('wait') || q.includes('time') || q.includes('delay') || q.includes('status')) {
        return 'Your queue currently has a wait time of 0-10 mins. Please monitor your live dashboard countdown timer for real-time reporting alerts.';
      }
      if (q.includes('wheelchair') || q.includes('assistance') || q.includes('senior') || q.includes('medical')) {
        return 'TTD provides free wheelchairs and support assistants at Gate 1. Please display your assistance marker flag to staff on arrival.';
      }
      if (q.includes('gate') || q.includes('report') || q.includes('where') || q.includes('timing')) {
        return 'Please report strictly at your assigned queue gate (displayed on your active pass) within +/- 30 minutes of your scheduled reporting window.';
      }
      return "I'm sorry, I didn't quite catch that. You can ask about waiting times, wheelchair support, gate locations, or reporting details.";
    }
  };

  const handleSendChat = (textToSend?: string) => {
    const text = textToSend || chatInput;
    if (!text.trim()) return;

    const userMsg: ChatMessage = {
      id: Date.now(),
      sender: 'user',
      text: text
    };

    setChatHistory(prev => [...prev, userMsg]);
    if (!textToSend) setChatInput('');

    // Simulate bot response
    setTimeout(() => {
      const botMsg: ChatMessage = {
        id: Date.now() + 1,
        sender: 'bot',
        text: getBotResponse(text)
      };
      setChatHistory(prev => [...prev, botMsg]);
    }, 600);
  };

  if (!user || user.role !== 'DEVOTEE') return null;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col relative">
      {/* Top Banner */}
      <div className="bg-[#111e38] text-white py-1 text-center text-[10px] sm:text-xs uppercase tracking-widest font-semibold border-b border-orange-500/20">
        Tirumala Tirupati Devasthanams • Digital Queue Services
      </div>

      {/* Navigation Header */}
      <header className="bg-white border-b border-gray-100 shadow-sm sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-temple-saffron flex items-center justify-center text-white font-extrabold text-sm border-2 border-amber-300">
              ॐ
            </div>
            <div>
              <h1 className="font-extrabold text-gray-900 tracking-tight text-sm sm:text-base leading-none">
                {t('app_title')}
              </h1>
              <span className="text-[10px] text-gray-500 uppercase tracking-widest font-bold">
                Devotee Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-4">
            <nav className="hidden md:flex items-center gap-1">
              <Link
                to="/devotee"
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  location.pathname === '/devotee' ? 'bg-orange-50 text-temple-saffron' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {t('navigation.dashboard')}
              </Link>
              <Link
                to="/devotee/bookings"
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  location.pathname.startsWith('/devotee/bookings') ? 'bg-orange-50 text-temple-saffron' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {t('navigation.bookings')}
              </Link>
              <Link
                to="/devotee/profile"
                className={`px-3 py-2 rounded-lg text-sm font-semibold transition-all ${
                  location.pathname === '/devotee/profile' ? 'bg-orange-50 text-temple-saffron' : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                {t('navigation.profile')}
              </Link>
            </nav>

            <button
              onClick={() => setShowAccessibility(!showAccessibility)}
              className="p-2 text-gray-600 hover:text-temple-saffron hover:bg-gray-50 rounded-lg transition-colors relative"
              title="Senior Accessibility Mode"
            >
              <Accessibility className="w-5 h-5" />
            </button>

            <button
              onClick={() => { setShowNotifications(!showNotifications); setShowAccessibility(false); }}
              className="p-2 text-gray-600 hover:text-temple-saffron hover:bg-gray-50 rounded-lg transition-colors relative"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 bg-temple-saffron text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full ring-2 ring-white animate-pulse">
                  {unreadCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-1 bg-gray-50 px-2 py-1 rounded-lg border border-gray-200">
              <Languages className="w-3.5 h-3.5 text-temple-saffron" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'en' | 'te')}
                className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer"
              >
                <option value="en">EN</option>
                <option value="te">తెలుగు</option>
              </select>
            </div>

            <button
              onClick={() => { logout(); navigate('/login'); }}
              className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              title="Log Out"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {showAccessibility && (
        <div className="bg-orange-50 border-b border-orange-100 p-4 shadow-inner">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h4 className="font-bold text-temple-saffron text-sm flex items-center gap-2">
                <Accessibility className="w-4 h-4" />
                Senior Citizen & Accessibility Options
              </h4>
              <p className="text-xs text-gray-600">Enlarge layout fonts and buttons for easy readability.</p>
            </div>
            <div className="flex gap-4">
              <button
                onClick={toggleLargeText}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                  largeText ? 'bg-temple-saffron text-white border-temple-saffron' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
              >
                {largeText ? '✓ Large Text Active' : 'Enable Large Text'}
              </button>
              <button
                onClick={() => setLargeButtons(!largeButtons)}
                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                  largeButtons ? 'bg-temple-saffron text-white border-temple-saffron' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                }`}
              >
                {largeButtons ? '✓ Large Buttons Active' : 'Enable Large Buttons'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showNotifications && (
        <div className="absolute right-4 top-16 w-80 bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden mt-1 max-h-[400px] flex flex-col">
          <div className="p-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
            <h3 className="font-bold text-gray-800 text-sm">Live Updates</h3>
            <button
              onClick={() => { markAllAsRead(); setShowNotifications(false); }}
              className="text-xs text-temple-saffron hover:underline font-semibold"
            >
              Clear All
            </button>
          </div>
          <div className="overflow-y-auto divide-y divide-gray-50 flex-1">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-400">
                No recent queue notifications.
              </div>
            ) : (
              notifications.map((notif) => (
                <div key={notif.id} className={`p-4 hover:bg-gray-50 text-xs transition-colors ${!notif.is_read ? 'bg-blue-50/40' : ''}`}>
                  <h4 className="font-bold text-gray-900 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5 text-green-500 shrink-0" />
                    {notif.title}
                  </h4>
                  <p className="text-gray-600 mt-1">{notif.message}</p>
                  <span className="text-[10px] text-gray-400 mt-2 block">
                    {new Date(notif.sent_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Main Outlet */}
      <main className="flex-grow max-w-6xl w-full mx-auto p-4 flex flex-col">
        <Outlet context={{ largeButtons }} />
      </main>

      {/* FLOATING MULTILINGUAL AI ASSISTANT CHATBOT */}
      <div className="fixed bottom-20 right-6 md:bottom-8 md:right-8 z-50 flex flex-col items-end">
        {/* Toggle Button */}
        <button
          onClick={() => setShowChat(!showChat)}
          className="bg-gradient-to-r from-temple-saffron to-amber-600 hover:from-orange-600 hover:to-amber-700 text-white p-3.5 rounded-full shadow-xl shadow-orange-500/20 hover:shadow-orange-500/35 transition-all duration-200 hover:scale-105 active:scale-95 flex items-center justify-center border-2 border-amber-300"
          title="Srivari AI Assistant"
        >
          {showChat ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5 animate-pulse" />}
        </button>

        {/* Chat window */}
        {showChat && (
          <div className="w-80 sm:w-96 h-[420px] bg-white rounded-3xl shadow-2xl border border-orange-100 flex flex-col overflow-hidden mt-3 transition-all duration-300 animate-slide-up">
            {/* Header */}
            <div className="bg-[#111e38] text-white p-4 flex items-center gap-2 border-b border-orange-500/20 relative">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-temple-saffron to-amber-400"></div>
              <div className="w-8 h-8 rounded-full bg-amber-400 flex items-center justify-center text-blue-900 font-extrabold">
                <Bot className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs tracking-wide">
                  {language === 'te' ? 'శ్రీవారి AI సహాయకుడు' : 'Srivari AI Helper'}
                </h4>
                <span className="text-[9px] text-green-400 font-bold uppercase tracking-widest block">
                  {language === 'te' ? 'ఆన్‌లైన్ • మల్టీలింగ్వల్' : 'Online • Multilingual'}
                </span>
              </div>
              <button 
                onClick={() => setShowChat(false)} 
                className="ml-auto text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages body */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-gray-50 custom-scrollbar text-xs">
              {chatHistory.map(msg => (
                <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-sm leading-relaxed ${
                    msg.sender === 'user' 
                      ? 'bg-temple-saffron text-white rounded-tr-none' 
                      : 'bg-white text-gray-800 border border-orange-50 rounded-tl-none'
                  }`}>
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Templates Panel */}
            <div className="px-4 py-2 bg-gray-100/50 border-t border-gray-100 flex gap-1.5 overflow-x-auto whitespace-nowrap custom-scrollbar">
              <button 
                onClick={() => handleSendChat(language === 'te' ? 'క్యూ సమయం ఎంత?' : 'What is my wait time?')}
                className="text-[9px] bg-white border border-gray-200 hover:border-orange-200 rounded-full px-2.5 py-1 font-bold text-gray-600 transition-colors"
              >
                🕒 {language === 'te' ? 'వేచి ఉండే సమయం' : 'Wait Time'}
              </button>
              <button 
                onClick={() => handleSendChat(language === 'te' ? 'వీల్ చైర్ సాయం?' : 'Need wheelchair support')}
                className="text-[9px] bg-white border border-gray-200 hover:border-orange-200 rounded-full px-2.5 py-1 font-bold text-gray-600 transition-colors"
              >
                ♿ {language === 'te' ? 'వీల్ చైర్ సాయం' : 'Wheelchair'}
              </button>
              <button 
                onClick={() => handleSendChat(language === 'te' ? 'నేను ఏ గేట్ వద్దకు వెళ్ళాలి?' : 'Which gate to report?')}
                className="text-[9px] bg-white border border-gray-200 hover:border-orange-200 rounded-full px-2.5 py-1 font-bold text-gray-600 transition-colors"
              >
                🚪 {language === 'te' ? 'గేట్ వివరాలు' : 'Gate Details'}
              </button>
            </div>

            {/* Input Box */}
            <form 
              onSubmit={(e) => { e.preventDefault(); handleSendChat(); }}
              className="p-3 border-t border-gray-100 bg-white flex gap-2"
            >
              <input
                type="text"
                placeholder={language === 'te' ? 'ప్రశ్నను ఇక్కడ టైప్ చేయండి...' : 'Type message here...'}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 text-xs focus:outline-none focus:ring-2 focus:ring-temple-saffron/20"
              />
              <button
                type="submit"
                className="bg-[#111e38] hover:bg-blue-900 text-white p-2.5 rounded-xl flex items-center justify-center transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Mobile Footer Tab Bar */}
      <footer className="bg-white border-t border-gray-100 py-2 sticky bottom-0 md:hidden z-40 shadow-lg">
        <div className="flex justify-around items-center">
          <Link to="/devotee" className="flex flex-col items-center text-gray-500 hover:text-temple-saffron">
            <Home className="w-5 h-5" />
            <span className="text-[9px] mt-0.5">{t('navigation.dashboard')}</span>
          </Link>
          <Link to="/devotee/bookings" className="flex flex-col items-center text-gray-500 hover:text-temple-saffron">
            <Calendar className="w-5 h-5" />
            <span className="text-[9px] mt-0.5">{t('navigation.bookings')}</span>
          </Link>
          <Link to="/devotee/profile" className="flex flex-col items-center text-gray-500 hover:text-temple-saffron">
            <User className="w-5 h-5" />
            <span className="text-[9px] mt-0.5">{t('navigation.profile')}</span>
          </Link>
        </div>
      </footer>
    </div>
  );
};
export default DevoteeLayout;
