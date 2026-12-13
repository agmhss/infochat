import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Send, Bot, User, Loader2, Sparkles, Trash2, Sun, Moon, 
  Mic, MicOff, Volume2, VolumeX, Download, FileText, Image as ImageIcon, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { Message, AppLanguage, AssistantMode } from './types';
import { auth, testConnection } from './services/firebase';
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import Mermaid from './components/Mermaid';
import { NewsScheduleBar } from './components/NewsScheduleBar';
import { CircularLinks } from './components/CircularLinks';
import confetti from 'canvas-confetti';
import { statsService, AppStats } from './services/statsService';
import {
  askSchoolBuddy,
  isWebSpeechSupported,
  speakWithWebSpeech,
  stopWebSpeech,
} from './services/schoolBuddyService';
import {
  buildSchoolHistory,
  getSchoolFirstTalkWelcome,
  getSchoolWelcomeMessage,
  isGreetingOnly,
} from './services/schoolBuddyUtils';

const App: React.FC = () => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [activeMode, setActiveMode] = useState<AssistantMode>('study');
  const [isBrowserSpeaking, setIsBrowserSpeaking] = useState(false);
  const hasGreetedSchoolRef = useRef(false);
  const lastSpokenTextRef = useRef('');
  const [input, setInput] = useState('');
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [language, setLanguage] = useState<AppLanguage>('English');
  const [messages, setMessages] = useState<Message[]>([
    { role: 'model', content: "Hello! I'm the GTK AI Assistant. How can I help you with your studies or projects today?" }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingTime, setLoadingTime] = useState(0);
  const loadingTimerRef = useRef<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isVoiceEnabled, setIsVoiceEnabled] = useState(false);
  const [volume, setVolume] = useState(1.0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [showFullExportMenu, setShowFullExportMenu] = useState(false);
  const [activeMsgExportIdx, setActiveMsgExportIdx] = useState<number | null>(null);
  const [downloadingMsgIndex, setDownloadingMsgIndex] = useState<number | null>(null);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [stats, setStats] = useState<AppStats>({ visitorCount: 0, replyCount: 0 });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const t = {
    English: {
      greeting: "Hello student! I'm your GTK AI Assistant. I can help you solve Math problems, analyze textbook images, and generate study diagrams. You can also switch to News & Schedule for AGMHSS circulars, exam dates, and daily student news!",
      placeholder: "Ask your assistant anything...",
      schoolPlaceholder: "Ask about school circulars, exam dates, or today's news...",
      title: "AI Assistant",
      hub: "Knowledge Hub",
      thinking: "GTK AI counting stars...",
      schoolThinking: "Checking AGMHSS circulars & daily news...",
      checkingBackup: "Still thinking, exploring backup brains...",
      thinkingLong: "Almost there, trying several AI models...",
      thinkingExtra: "Just a bit more time, checking all available resources...",
      thinkingGivingUp: "Exhausted all models. One moment...",
      clearConfirm: "Are you sure you want to clear the conversation?",
      cleared: "Conversation cleared. Ready for new questions!",
      error: "I'm having trouble connecting right now. Please check your connection and try again.",
      footer: "Created by Thiraviya Kumar G",
      export: "Export to PDF",
      portrait: "Portrait",
      landscape: "Landscape",
      listening: "Listening...",
      stopListening: "Stop Listening",
      ocrButton: "Add Image for Math/OCR",
      clearImage: "Remove Image"
    },
    Tamil: {
      greeting: "வணக்கம் மாணவரே! நான் உங்கள் GTK AI உதவியாளர். கணிதப் பிரச்சனைகளைத் தீர்க்கவும், பாடப்புத்தகப் படங்களைப் பகுப்பாய்வு செய்யவும், வரைபடங்களை உருவாக்கவும் நான் உங்களுக்கு உதவுவேன். செய்திகள் & அட்டவணை பகுதியில் பள்ளி சுற்றறிக்கைகள், தேர்வுத் தேதிகள் மற்றும் இன்றைய செய்திகளையும் பார்க்கலாம்!",
      placeholder: "ஏதாவது கேளுங்கள்...",
      schoolPlaceholder: "பள்ளி சுற்றறிக்கைகள், தேர்வுத் தேதிகள் அல்லது இன்றைய செய்திகள் பற்றி கேளுங்கள்...",
      title: "AI உதவியாளர்",
      hub: "அறிவு மையம்",
      thinking: "GTK AI யோசிக்கிறது...",
      schoolThinking: "பள்ளி சுற்றறிக்கைகள் & இன்றைய செய்திகளைத் தேடுகிறது...",
      checkingBackup: "யோசிக்கிறது... மாற்று வழிகளைத் தேடுகிறது...",
      thinkingLong: "கிட்டத்தட்ட முடிந்தது... பல்வேறு AI மாதிரிகளை முயற்சிக்கிறது...",
      thinkingExtra: "இன்னும் கொஞ்சம் நேரம்... அனைத்து ஆதாரங்களையும் சரிபார்க்கிறது...",
      thinkingGivingUp: "அனைத்து மாதிரிகளும் முயற்சிக்கப்பட்டன. ஒரு நிமிடம்...",
      clearConfirm: "உரையாடலை அழிக்க விரும்புகிறீர்களா?",
      cleared: "உரையாடல் அழிக்கப்பட்டது. புதிய கேள்விகளுக்குத் தயார்!",
      error: "தற்போது இணைப்பதில் சிக்கல் உள்ளது. உங்கள் இணைப்பைச் சரிபார்த்து மீண்டும் முயற்சிக்கவும்.",
      footer: "Created by Thiraviya Kumar G",
      export: "PDF-ஆக மாற்றுக",
      portrait: "நேர்நிலை (Portrait)",
      landscape: "கிடைநிலை (Landscape)",
      listening: "கேட்கிறது...",
      stopListening: "நிறுத்து",
      ocrButton: "கணிதம்/OCR-க்கு படம் சேர்க்கவும்",
      clearImage: "படத்தை நீக்கு"
    }
  };

  useEffect(() => {
    // Stats subscription
    const unsubscribeStats = statsService.subscribeToStats((newStats) => {
      setStats(newStats);
    });

    // Auth subscription
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });

    // Increment visitor count once per unique session
    const hasVisited = sessionStorage.getItem('gtk_visited');
    if (!hasVisited) {
      sessionStorage.setItem('gtk_visited', 'true');
      statsService.incrementVisitors().catch((err) => {
        console.error('Failed to increment visitors:', err);
      });
    }

    // Test connection
    testConnection();

    return () => {
      unsubscribeStats();
      unsubscribeAuth();
    };
  }, []);

  const handleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error("Login failed:", err);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  useEffect(() => {
    if (messages.length === 1) {
      setMessages([
        {
          role: 'model',
          content: activeMode === 'school' ? getSchoolWelcomeMessage(language) : t[language].greeting,
          source: activeMode,
        },
      ]);
    }
  }, [language, activeMode]);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      scrollRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading]);

  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(volume, audioContextRef.current?.currentTime || 0, 0.1);
    }
  }, [volume]);

  useEffect(() => {
    if (audioSourceRef.current) {
      audioSourceRef.current.playbackRate.setTargetAtTime(playbackSpeed, audioContextRef.current?.currentTime || 0, 0.1);
    }
  }, [playbackSpeed]);

  const speak = async (text: string) => {
    if (!isVoiceEnabled || !text) return;
    
    // Stop any current audio
    if (audioSourceRef.current) {
      audioSourceRef.current.stop();
      audioSourceRef.current = null;
    }

    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.substring(0, 500), language }),
      });
      const data = await response.json();
      if (data.audio) {
        if (!audioContextRef.current) {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        }
        
        const audioCtx = audioContextRef.current;
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume();
        }

        if (!gainNodeRef.current) {
          gainNodeRef.current = audioCtx.createGain();
          gainNodeRef.current.connect(audioCtx.destination);
          gainNodeRef.current.gain.value = volume;
        }

        const binary = atob(data.audio);
        const bytes = new Int16Array(binary.length / 2);
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = (binary.charCodeAt(i * 2 + 1) << 8) | binary.charCodeAt(i * 2);
        }
        
        const float32 = new Float32Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) {
          float32[i] = bytes[i] / 32768;
        }

        const buffer = audioCtx.createBuffer(1, float32.length, 24000);
        buffer.getChannelData(0).set(float32);
        
        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = playbackSpeed;
        source.connect(gainNodeRef.current);
        audioSourceRef.current = source;
        
        source.onended = () => {
          if (audioSourceRef.current === source) audioSourceRef.current = null;
        };
        
        source.start();
      }
    } catch (err) {
      console.error("TTS failed:", err);
    }
  };

  const stopSpeaking = () => {
    if (audioSourceRef.current) {
      audioSourceRef.current.stop();
      audioSourceRef.current = null;
    }
    stopWebSpeech();
    setIsBrowserSpeaking(false);
  };

  const speakSchoolReply = (text: string) => {
    if (!text) return;
    lastSpokenTextRef.current = text;
    if (!isWebSpeechSupported()) return;
    stopSpeaking();
    speakWithWebSpeech(text, language, {
      volume,
      rate: playbackSpeed,
      onStart: () => setIsBrowserSpeaking(true),
      onEnd: () => setIsBrowserSpeaking(false),
      onError: () => setIsBrowserSpeaking(false),
    });
  };

  const handleRepeatLastReply = () => {
    const latestModelMsg = [...messages].reverse().find((m) => m.role === 'model' && m.content.trim())?.content;
    const textToSpeak = latestModelMsg || lastSpokenTextRef.current;
    if (textToSpeak) {
      speakSchoolReply(textToSpeak);
    }
  };

  const handleModeChange = (nextMode: AssistantMode) => {
    stopSpeaking();
    setActiveMode(nextMode);
  };

  const handleSend = async (messageText?: string, overrideMode?: AssistantMode) => {
    stopSpeaking();
    const targetMode = overrideMode || activeMode;
    const textToSend = (messageText ?? input).trim();
    if ((!textToSend && (!selectedImage || targetMode === 'school')) || isLoading) return;

    if (targetMode === 'school') {
      const userMsg: Message = {
        role: 'user',
        content: textToSend,
        source: 'school',
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');

      if (!hasGreetedSchoolRef.current && isGreetingOnly(textToSend)) {
        hasGreetedSchoolRef.current = true;
        const greetText = getSchoolFirstTalkWelcome(language);
        lastSpokenTextRef.current = greetText;
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            content: greetText,
            circulars: [],
            source: 'school',
            sourceLabel: language === 'Tamil' ? 'AGMHSS வரவேற்பு' : 'AGMHSS News & Schedule',
          },
        ]);
        if (isVoiceEnabled) speakSchoolReply(greetText);
        return;
      }

      hasGreetedSchoolRef.current = true;
      setIsLoading(true);
      setLoadingTime(0);
      if (loadingTimerRef.current) clearInterval(loadingTimerRef.current);
      loadingTimerRef.current = window.setInterval(() => {
        setLoadingTime((prev) => prev + 1);
      }, 1000);

      try {
        const schoolHistory = buildSchoolHistory(messages);
        const result = await askSchoolBuddy({
          question: textToSend,
          language,
          history: schoolHistory,
        });

        lastSpokenTextRef.current = result.text;
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            content: result.text,
            circulars: result.circulars,
            source: 'school',
            sourceLabel: result.sourceLabel,
          },
        ]);

        if (isVoiceEnabled && !result.isError) {
          speakSchoolReply(result.text);
        }
        if (!result.isError) {
          statsService.incrementReplies().catch((err) => {
            console.error('Failed to increment replies:', err);
          });
        }
      } finally {
        setIsLoading(false);
        if (loadingTimerRef.current) {
          clearInterval(loadingTimerRef.current);
          loadingTimerRef.current = null;
        }
      }
      return;
    }

    const userMsg: Message = { 
      role: 'user', 
      content: textToSend,
      userImage: selectedImage || undefined,
      source: 'study',
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setSelectedImage(null);
    setIsLoading(true);
    setLoadingTime(0);
    if (loadingTimerRef.current) clearInterval(loadingTimerRef.current);
    loadingTimerRef.current = window.setInterval(() => {
      setLoadingTime(prev => prev + 1);
    }, 1000);

    // Add a placeholder for the AI response
    const aiPlaceholder: Message = { role: 'model', content: '', source: 'study' };
    setMessages(prev => [...prev, aiPlaceholder]);
    
    // Only send study messages as context for Gemini study tutoring
    const currentMessages = [...messages.filter((m) => m.source !== 'school'), userMsg];

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: currentMessages, language }),
      });
      
      if (!response.ok) {
        if (response.status === 429) throw new Error("429");
        if (response.status === 404 || response.status === 405) throw new Error("STATIC_HOST");
        throw new Error("FAILED_FETCH");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let fullText = "";
      let isDone = false;
      let buffer = "";

      if (!reader) throw new Error("No reader");

      while (!isDone) {
        const { value, done } = await reader.read();
        
        if (done) {
          isDone = true;
          // Fallback if the server closed without sending the "done" JSON
          setIsLoading(false); 
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || ""; // Keep the incomplete line in buffer

        for (const line of lines) {
          const trimmedLine = line.trim();
          if (!trimmedLine || !trimmedLine.startsWith('data: ')) continue;
          
          try {
            const data = JSON.parse(trimmedLine.slice(6));
            
            if (data.error) {
              throw new Error(data.error === "LIMIT" ? "429" : "ERROR");
            }

            if (data.chunk) {
              fullText += data.chunk;
              setMessages(prev => {
                const newMsgs = [...prev];
                // Safely update the last message which should be the placeholder/response
                const targetIdx = newMsgs.length - 1;
                if (newMsgs[targetIdx] && newMsgs[targetIdx].role === 'model') {
                  newMsgs[targetIdx] = { ...newMsgs[targetIdx], content: fullText };
                }
                return newMsgs;
              });
            }

            if (data.done) {
              isDone = true;
              setMessages(prev => {
                const newMsgs = [...prev];
                const targetIdx = newMsgs.length - 1;
                if (newMsgs[targetIdx] && newMsgs[targetIdx].role === 'model') {
                  newMsgs[targetIdx] = { 
                    ...newMsgs[targetIdx], 
                    content: data.fullText || fullText,
                    image: data.image,
                    visualError: data.visualError === "VISUAL_QUOTA_EXCEEDED"
                  };
                }
                return newMsgs;
              });

              if (isVoiceEnabled) speak(data.fullText || fullText);
              statsService.incrementReplies().catch((err) => {
                console.error('Failed to increment replies:', err);
              });
              if (data.image) {
                confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
              }
            }
          } catch (e) {
            if (e instanceof Error && e.message === "429") throw e;
            // Catch parsing errors for partial lines that might have slipped through
            console.warn("Stream line parse error:", e);
          }
        }
      }
    } catch (error: any) {
      let displayError = t[language].error;
      if (error instanceof Error && error.message === "429") {
        displayError = language === 'Tamil' ? "AI தற்போது அதன் அதிகபட்ச திறனில் உள்ளது. தயவு செய்து சில நிமிடங்கள் கழித்து மீண்டும் முயற்சிக்கவும்." : "The AI is currently at maximum capacity. Please try again in a few minutes.";
      } else if (error instanceof Error && error.message === "STATIC_HOST") {
        displayError = language === 'Tamil'
          ? "படிப்பு AI சேவைக்கு சர்வர் தேவை. ஆனால் 'செய்திகள் & அட்டவணை' (News & Schedule) பகுதி இங்கே நேரடியாக வேலை செய்கிறது—மேலே உள்ள 'செய்திகள் & அட்டவணை' தாவலைத் தேர்ந்தெடுக்கவும்!"
          : "Study Assistant AI requires a live backend server (such as AI Studio / Cloud Run). However, the **News & Schedule** tab works live right here on GitHub Pages—switch to **News & Schedule** above!";
      }
      
      setMessages(prev => {
        const newMsgs = [...prev];
        const lastIdx = newMsgs.length - 1;
        if (lastIdx >= 0 && newMsgs[lastIdx].role === 'model') {
          newMsgs[lastIdx] = { ...newMsgs[lastIdx], content: displayError };
        } else {
          newMsgs.push({ role: 'model', content: displayError });
        }
        return newMsgs;
      });
    } finally {
      setIsLoading(false);
      if (loadingTimerRef.current) {
        clearInterval(loadingTimerRef.current);
        loadingTimerRef.current = null;
      }
    }
  };

  const startListening = () => {
    stopSpeaking();
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = language === 'Tamil' ? 'ta-IN' : 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onspeechstart = () => stopSpeaking();
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      stopSpeaking();
      const transcript = event.results[0][0].transcript;
      setInput(transcript);
      handleSend(transcript);
    };

    recognition.start();
  };

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [isProcessingImage, setIsProcessingImage] = useState(false);

  const processImageFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) {
        reject(new Error(language === 'Tamil' ? "தயவுசெய்து ஒரு படக் கோப்பைத் தேர்ந்தெடுக்கவும்." : "Please select a valid image file."));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(language === 'Tamil' ? "படத்தைப் படிக்க முடியவில்லை." : "Failed to read image file."));
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error(language === 'Tamil' ? "படத்தை ஏற்ற முடியவில்லை." : "Failed to load image."));
        img.onload = () => {
          const MAX_DIM = 1600;
          let width = img.width;
          let height = img.height;

          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(e.target?.result as string);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = e.target?.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleImageFile = async (file: File) => {
    try {
      setIsProcessingImage(true);
      const dataUrl = await processImageFile(file);
      setSelectedImage(dataUrl);
    } catch (err: any) {
      alert(err.message || (language === 'Tamil' ? "படம் ஏற்றுவதில் தோல்வி" : "Failed to upload image"));
    } finally {
      setIsProcessingImage(false);
    }
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await handleImageFile(file);
      e.target.value = '';
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          await handleImageFile(file);
          break;
        }
      }
    }
  };

  const exportPDF = async (orientation: 'p' | 'l' = 'p') => {
    if (!chatContainerRef.current) return;
    
    try {
      setIsGeneratingPDF(true);
      setShowFullExportMenu(false);
      
      const element = chatContainerRef.current;
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: isDarkMode ? '#020617' : '#fafafa',
        onclone: (clonedDoc) => {
          const style = clonedDoc.createElement('style');
          style.innerHTML = `
            /* Aggressive fallback for oklch colors which html2canvas doesn't support */
            :root {
              --color-slate-50: #f8fafc !important;
              --color-slate-100: #f1f5f9 !important;
              --color-slate-200: #e2e8f0 !important;
              --color-slate-800: #1e293b !important;
              --color-slate-900: #0f172a !important;
              --color-indigo-600: #4f46e5 !important;
              --color-cyan-500: #06b6d4 !important;
            }
            * { 
              border-color: #cbd5e1 !important;
            }
            .dark * {
              border-color: #334155 !important;
            }
            /* Remove oklch from any inline styles that might be present */
            [style*="oklch"] {
              background-color: transparent !important;
              border-color: transparent !important;
              color: inherit !important;
            }
            /* Hide UI elements in PDF */
            .md\\:absolute, .mt-2.md\\:mt-0, button, header, footer {
              display: none !important;
            }
            /* Reset some spacing for PDF */
            body { background: white !important; }
            .message-content { box-shadow: none !important; border: 1px solid #e2e8f0 !important; }
          `;
          clonedDoc.head.appendChild(style);
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF(orientation, 'mm', 'a4');
      
      const margin = 15;
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const imgProps = pdf.getImageProperties(imgData);
      const contentWidth = pdfWidth - (margin * 2);
      const contentHeight = (imgProps.height * contentWidth) / imgProps.width;
      
      let heightLeft = contentHeight;
      let position = 20; // Initial top position after header

      // Header on first page
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(18);
      pdf.setTextColor(249, 115, 22);
      pdf.text(`GTK Knowledge Hub`, margin, 12);
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Generated on ${new Date().toLocaleString()}`, pdfWidth - margin - 50, 12);
      pdf.line(margin, 14, pdfWidth - margin, 14);

      // Page 1 content
      pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight);
      
      // Mask for Page 1 bottom margin
      const bgRGB = isDarkMode ? [2, 6, 23] : [250, 250, 250];
      pdf.setFillColor(bgRGB[0], bgRGB[1], bgRGB[2]);
      pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');

      heightLeft -= (pdfHeight - position - margin);

      while (heightLeft > 0) {
        pdf.addPage();
        position = margin - (contentHeight - heightLeft);
        pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight);
        
        // Mask top and bottom margins on subsequent pages
        pdf.setFillColor(bgRGB[0], bgRGB[1], bgRGB[2]);
        pdf.rect(0, 0, pdfWidth, margin, 'F');
        pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
        
        heightLeft -= (pdfHeight - (margin * 2));
      }

      pdf.save(`GTK-Full-Conversation-${new Date().getTime()}.pdf`);
      confetti({ particleCount: 150, spread: 70, origin: { y: 0.6 } });
    } catch (error) {
      console.error("Full PDF generation failed:", error);
      alert("PDF generation failed. The chat might be too long.");
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const downloadSingleMessagePDF = async (index: number, orientation: 'p' | 'l' = 'p') => {
    const element = document.getElementById(`msg-content-${index}`);
    if (!element) return;

    try {
      setActiveMsgExportIdx(index);
      setDownloadingMsgIndex(null);
      
      const clone = element.cloneNode(true) as HTMLElement;
      
      // Ensure clone is visible for capture but off-screen
      clone.style.width = orientation === 'p' ? '180mm' : '260mm';
      clone.style.padding = '15mm';
      clone.style.background = 'white';
      clone.style.color = 'black';
      clone.style.position = 'fixed';
      clone.style.top = '-10000px';
      clone.style.left = '-10000px';
      clone.classList.add('prose', 'max-w-none');
      
      // Fix potential transparent backgrounds in clone
      clone.querySelectorAll('*').forEach((child: any) => {
        if (child.style) child.style.backgroundColor = 'transparent';
      });

      document.body.appendChild(clone);

      const canvas = await html2canvas(clone, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          const style = clonedDoc.createElement('style');
          style.innerHTML = `
            :root {
              --color-slate-200: #e2e8f0 !important;
              --color-slate-800: #1e293b !important;
            }
            * { 
              border-color: #e2e8f0 !important;
              color: #334155 !important;
            }
            .prose, .prose * {
              color: #334155 !important;
            }
            .bg-indigo-600 { background-color: #4f46e5 !important; color: white !important; }
            .bg-indigo-600 * { color: white !important; }
            [style*="oklch"] {
              background-color: #ffffff !important;
              color: #334155 !important;
            }
          `;
          clonedDoc.head.appendChild(style);
        }
      });
      
      document.body.removeChild(clone);

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF(orientation, 'mm', 'a4');
      const margin = 15;
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      
      const imgProps = pdf.getImageProperties(imgData);
      const contentWidth = pdfWidth - (margin * 2);
      const contentHeight = (imgProps.height * contentWidth) / imgProps.width;

      let position = 25; // Header space
      let heightLeft = contentHeight;

      // Page 1 header
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(16);
      pdf.setTextColor(249, 115, 22); // Orange-500
      pdf.text(`GTK AI Assistant`, margin, 12);
      
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`Message Export • ${new Date().toLocaleString()}`, margin, 18);
      pdf.line(margin, 20, pdfWidth - margin, 20);

      pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight);
      
      // Mask for Page 1 bottom margin
      pdf.setFillColor(255, 255, 255);
      pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');

      // Remaining pages
      heightLeft -= (pdfHeight - position - margin);
      while (heightLeft > 0) {
        pdf.addPage();
        position = margin - (contentHeight - heightLeft);
        pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight);
        
        // Mask top and bottom margins on subsequent pages
        pdf.setFillColor(255, 255, 255);
        pdf.rect(0, 0, pdfWidth, margin, 'F');
        pdf.rect(0, pdfHeight - margin, pdfWidth, margin, 'F');
        
        heightLeft -= (pdfHeight - (margin * 2));
      }
      
      pdf.save(`GTK-Reply-${new Date().getTime()}.pdf`);
      confetti({ particleCount: 100, spread: 70, origin: { y: 0.7 } });
    } catch (err) {
      console.error("PDF generation failed:", err);
      alert("PDF generation failed for this message.");
    } finally {
      setActiveMsgExportIdx(null);
      setDownloadingMsgIndex(null);
    }
  };

  const clearChat = () => {
    if (window.confirm(t[language].clearConfirm)) {
      hasGreetedSchoolRef.current = false;
      setMessages([
        {
          role: 'model',
          content: activeMode === 'school' ? getSchoolWelcomeMessage(language) : t[language].cleared,
          source: activeMode,
        },
      ]);
      stopSpeaking();
    }
  };

  return (
    <div className="h-[100dvh] flex flex-col overflow-hidden bg-[#fafafa] dark:bg-slate-950 text-slate-900 dark:text-slate-200 transition-colors duration-300 font-sans selection:bg-indigo-500/30 relative">
      <style dangerouslySetInnerHTML={{ __html: `
        ::-webkit-scrollbar { width: 8px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { 
          background: linear-gradient(to bottom, #fbbf24, #fb923c, #f472b6); 
          border-radius: 10px;
          border: 2px solid white;
        }
        .prose pre { background-color: #1e293b !important; border-radius: 1rem; }
        .no-scrollbar::-webkit-scrollbar { display: none; }
        .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}} />

      {/* Floating Decorative Shapes for Child-friendly look */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-20 dark:opacity-5">
        <motion.div 
          animate={{ y: [0, -20, 0], rotate: [0, 10, 0] }}
          transition={{ duration: 5, repeat: Infinity }}
          className="absolute top-20 left-10 w-32 h-32 bg-yellow-400 rounded-full blur-3xl"
        />
        <motion.div 
          animate={{ y: [0, 30, 0], rotate: [0, -15, 0] }}
          transition={{ duration: 7, repeat: Infinity }}
          className="absolute bottom-40 right-20 w-40 h-40 bg-pink-400 rounded-full blur-3xl"
        />
        <motion.div 
          animate={{ x: [0, 20, 0] }}
          transition={{ duration: 6, repeat: Infinity }}
          className="absolute top-1/2 left-1/3 w-24 h-24 bg-cyan-400 rounded-full blur-3xl"
        />
      </div>
      
      {/* Header */}
      <header className="shrink-0 z-50 border-b border-slate-200 dark:border-white/10 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-yellow-400 via-orange-400 to-pink-500 p-2 rounded-2xl shadow-lg ring-2 ring-white/20 transform rotate-3">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg md:text-xl tracking-tight leading-none text-transparent bg-clip-text bg-gradient-to-r from-orange-600 to-pink-600 dark:from-orange-400 dark:to-pink-400">
                GTK <span className="">{t[language].title}</span>
              </h1>
              <p className="text-[10px] text-slate-500 uppercase tracking-widest font-extrabold mt-1">{t[language].hub}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-1 md:gap-2">
            <div className="relative">
              <button 
                onClick={() => setShowFullExportMenu(!showFullExportMenu)}
                disabled={isGeneratingPDF}
                className={`flex items-center gap-2 p-2 rounded-xl transition-all text-xs font-bold uppercase tracking-wider ${
                  showFullExportMenu || isGeneratingPDF 
                  ? 'bg-cyan-500 text-white shadow-lg' 
                  : 'text-slate-500 hover:text-cyan-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title={t[language].export}
              >
                {isGeneratingPDF ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">{t[language].export}</span>
              </button>
              
              <AnimatePresence>
                {showFullExportMenu && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 10 }}
                    className="absolute top-full right-0 mt-2 bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl z-[70] min-w-[160px] overflow-hidden"
                  >
                    <button 
                      onClick={() => exportPDF('p')} 
                      className="w-full text-left px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center gap-3"
                    >
                      <div className="w-3 h-4 border-2 border-slate-400 rounded-sm"></div>
                      {t[language].portrait} (A4)
                    </button>
                    <button 
                      onClick={() => exportPDF('l')} 
                      className="w-full text-left px-4 py-2 md:py-3 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center gap-3"
                    >
                      <div className="w-4 h-3 border-2 border-slate-400 rounded-sm"></div>
                      {t[language].landscape} (A4)
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <select 
              value={language}
              onChange={(e) => setLanguage(e.target.value as AppLanguage)}
              className="bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-xs font-bold px-2 py-1 outline-none focus:ring-2 focus:ring-cyan-500 transition-all text-slate-700 dark:text-slate-200"
            >
              <option value="English">EN</option>
              <option value="Tamil">தமிழ்</option>
            </select>
            <button 
                onClick={clearChat}
                className="p-2 text-slate-400 hover:text-red-500 transition-colors"
                title="Clear Chat"
            >
                <Trash2 className="w-5 h-5" />
            </button>
            <div className="relative">
              <button 
                  onClick={() => {
                    if (audioSourceRef.current) {
                      stopSpeaking();
                    } else if (isVoiceEnabled) {
                      setShowVoiceSettings(!showVoiceSettings);
                    } else {
                      setIsVoiceEnabled(true);
                      setShowVoiceSettings(true);
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (isVoiceEnabled) setShowVoiceSettings(!showVoiceSettings);
                  }}
                  className={`p-2 transition-colors ${isVoiceEnabled ? 'text-indigo-500 animate-pulse' : 'text-slate-400'} ${audioSourceRef.current ? 'text-red-500' : ''}`}
                  title={audioSourceRef.current ? 'Stop Speaking' : (isVoiceEnabled ? 'Voice Settings' : 'Enable Voice')}
              >
                  {audioSourceRef.current ? <VolumeX className="w-5 h-5" /> : (isVoiceEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />)}
              </button>

              <AnimatePresence>
                {showVoiceSettings && isVoiceEnabled && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 10 }}
                    className="absolute top-12 right-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 w-64 z-[60]"
                  >
                    <div className="space-y-6">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Voice Enabled</span>
                        <button 
                          onClick={() => setIsVoiceEnabled(!isVoiceEnabled)}
                          className={`w-10 h-5 rounded-full transition-colors relative ${isVoiceEnabled ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                        >
                          <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${isVoiceEnabled ? 'translate-x-5' : ''}`} />
                        </button>
                      </div>

                      <div className="space-y-3">
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          <span>Volume</span>
                          <span>{Math.round(volume * 100)}%</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="1" 
                          step="0.1" 
                          value={volume}
                          onChange={(e) => setVolume(parseFloat(e.target.value))}
                          className="w-full accent-indigo-600 h-1 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer"
                        />
                      </div>

                      <div className="space-y-3">
                        <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          <span>Speed</span>
                          <span>{playbackSpeed.toFixed(1)}x</span>
                        </div>
                        <input 
                          type="range" 
                          min="0.5" 
                          max="2" 
                          step="0.1" 
                          value={playbackSpeed}
                          onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                          className="w-full accent-cyan-600 h-1 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer"
                        />
                      </div>

                      <button 
                        onClick={() => setShowVoiceSettings(false)}
                        className="w-full py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl text-xs font-bold transition-colors"
                      >
                        Done
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button 
                onClick={() => setIsDarkMode(!isDarkMode)}
                className="p-2 text-slate-400 hover:text-cyan-500 transition-colors"
                aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
                {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
            
            {user ? (
              <button 
                onClick={handleLogout}
                className="flex items-center gap-2 p-1 pr-3 bg-slate-100 dark:bg-slate-800 rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition-all group"
                title={`Signed in as ${user.displayName}`}
              >
                {user.photoURL && <img src={user.photoURL} alt="User" className="w-7 h-7 rounded-full border-2 border-white dark:border-slate-700" />}
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 hidden sm:inline group-hover:text-red-500">Log Out</span>
              </button>
            ) : (
              <button 
                onClick={handleLogin}
                className="p-2 text-slate-400 hover:text-indigo-500 transition-colors"
                title="Login with Google"
              >
                <User className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mode Switcher & AGMHSS News / Schedule Bar */}
      <NewsScheduleBar
        activeMode={activeMode}
        language={language}
        isLoading={isLoading}
        isSpeaking={isBrowserSpeaking}
        canRepeat={messages.some((m) => m.role === 'model' && m.content.trim().length > 0)}
        onModeChange={handleModeChange}
        onQuickQuery={(query) => handleSend(query, 'school')}
        onPauseSpeech={stopSpeaking}
        onRepeatSpeech={handleRepeatLastReply}
      />

      {/* Main Chat Area */}
      <main className="flex-1 overflow-y-auto no-scrollbar md:scrollbar scroll-smooth">
        <div ref={chatContainerRef} className="max-w-4xl w-full mx-auto px-4 pt-6 pb-20 space-y-8">
          <AnimatePresence initial={false}>
            {messages.map((msg, idx) => (
              <motion.div 
                key={idx}
                initial={{ opacity: 0, y: 10, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`flex gap-3 max-w-[95%] sm:max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div className={`w-10 h-10 md:w-12 md:h-12 rounded-2xl shrink-0 flex items-center justify-center shadow-xl transform ${msg.role === 'user' ? 'rotate-3' : '-rotate-3'} ${
                    msg.role === 'user' 
                    ? 'bg-gradient-to-br from-indigo-500 to-purple-500 text-white' 
                    : 'bg-gradient-to-br from-yellow-400 to-orange-500 text-white'
                  }`}>
                    {msg.role === 'user' ? <User className="w-6 h-6" /> : <Bot className="w-6 h-6" />}
                  </div>
                  <div id={`msg-${idx}`} className={`space-y-4 ${msg.role === 'user' ? 'items-end' : 'items-start'} w-full`}>
                    <div id={`msg-bubble-${idx}`} className="relative group/msg w-full">
                      <div id={`msg-content-${idx}`} className={`message-content p-5 md:p-7 rounded-[2rem] shadow-xl prose prose-slate dark:prose-invert max-w-none text-sm md:text-base leading-relaxed ${
                        msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-tr-none'
                        : 'bg-white dark:bg-slate-900 border-2 border-orange-100 dark:border-white/10 text-slate-800 dark:text-slate-200 rounded-tl-none'
                      }`}>
                        <ReactMarkdown 
                          remarkPlugins={[remarkGfm, remarkMath]}
                          rehypePlugins={[rehypeHighlight, rehypeKatex]}
                          components={{
                            code({node, inline, className, children, ...props}: any) {
                              const match = /language-(\w+)/.exec(className || '');
                              if (!inline && match && match[1] === 'mermaid') {
                                return <Mermaid chart={String(children).replace(/\n$/, '')} />;
                              }
                              return (
                                <code className={`${className} ${inline ? 'bg-slate-100 dark:bg-slate-800 px-1 rounded' : 'block p-4 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-white/5 font-mono text-xs overflow-x-auto'}`} {...props}>
                                  {children}
                                </code>
                              )
                            }
                          }}
                        >
                          {msg.content}
                        </ReactMarkdown>

                        {msg.userImage && (
                          <div className="mt-4 rounded-xl overflow-hidden border-2 border-indigo-400/30">
                            <img src={msg.userImage} alt="User Upload" className="w-full h-auto max-h-[300px] object-contain bg-white/10" />
                            <div className="bg-indigo-700/50 p-1.5 text-[9px] font-bold uppercase tracking-widest text-indigo-100 flex items-center gap-2">
                              <ImageIcon className="w-3 h-3" /> {language === 'Tamil' ? 'பகுப்பாய்வுக்கான படம்' : 'Image for Analysis'}
                            </div>
                          </div>
                        )}

                        {msg.circulars && msg.circulars.length > 0 && (
                          <CircularLinks circulars={msg.circulars} language={language} />
                        )}
                      </div>

                      {msg.role === 'model' && msg.source === 'school' && (msg.sourceLabel || isWebSpeechSupported()) && (
                        <div className="mt-2 px-2 flex items-center gap-3 flex-wrap text-xs text-slate-500 dark:text-slate-400">
                          {msg.sourceLabel && <span>{msg.sourceLabel}</span>}
                          {msg.sourceLabel && isWebSpeechSupported() && <span aria-hidden="true">·</span>}
                          {isWebSpeechSupported() && (
                            <button
                              type="button"
                              onClick={() => speakSchoolReply(msg.content)}
                              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{language === 'Tamil' ? 'மீண்டும் கேள்' : 'Listen again'}</span>
                            </button>
                          )}
                        </div>
                      )}
                      
                      {/* Actions - Visible on side on desktop, bottom on mobile */}
                      <div className={`mt-2 md:mt-0 flex md:flex-col gap-2 md:absolute md:top-2 ${msg.role === 'user' ? 'md:-left-12 justify-end' : 'md:-right-12 justify-start'} opacity-100 md:opacity-0 md:group-hover/msg:opacity-100 transition-opacity z-10`}>
                        <button 
                          onClick={() => {
                            navigator.clipboard.writeText(msg.content);
                            confetti({ particleCount: 30, spread: 50, origin: { y: 0.8 } });
                          }}
                          className="p-2.5 rounded-xl bg-white dark:bg-slate-800 shadow-md border border-slate-200 dark:border-white/10 text-slate-500 hover:text-indigo-500 hover:shadow-lg transition-all"
                          title="Copy Message"
                        >
                          <FileText className="w-4 h-4 md:w-5 md:h-5" />
                        </button>
                        
                        <div className="relative">
                          <button 
                            onClick={() => setDownloadingMsgIndex(downloadingMsgIndex === idx ? null : idx)}
                            disabled={activeMsgExportIdx !== null}
                            className={`p-2.5 rounded-xl shadow-md border border-slate-200 dark:border-white/10 transition-all hover:shadow-lg ${
                              downloadingMsgIndex === idx || activeMsgExportIdx === idx
                              ? 'bg-cyan-500 text-white' 
                              : 'bg-white dark:bg-slate-800 text-slate-500 hover:text-cyan-500'
                            } disabled:opacity-50`}
                            title="Download PDF"
                          >
                            {activeMsgExportIdx === idx ? (
                              <Loader2 className="w-4 h-4 md:w-5 md:h-5 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4 md:w-5 md:h-5" />
                            )}
                          </button>
                          
                          <AnimatePresence>
                            {downloadingMsgIndex === idx && (
                              <motion.div 
                                initial={{ opacity: 0, scale: 0.9, y: 10 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.9, y: 10 }}
                                className={`absolute top-full mt-2 md:top-0 right-0 md:right-auto ${msg.role === 'user' ? 'md:right-full md:mr-2' : 'md:left-full md:ml-2'} bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl z-[100] min-w-[140px] overflow-hidden`}
                              >
                                <button 
                                  onClick={() => downloadSingleMessagePDF(idx, 'p')}
                                  className="w-full text-left px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-bold uppercase tracking-wider flex items-center gap-3"
                                >
                                  <div className="w-3 h-4 border-2 border-slate-400 rounded-sm"></div> {t[language].portrait}
                                </button>
                                <button 
                                  onClick={() => downloadSingleMessagePDF(idx, 'l')}
                                  className="w-full text-left px-4 py-3 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-bold uppercase tracking-wider flex items-center gap-3"
                                >
                                  <div className="w-4 h-3 border-2 border-slate-400 rounded-sm"></div> {t[language].landscape}
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </div>
                    </div>
                    {msg.image && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="rounded-2xl overflow-hidden border-4 border-white dark:border-slate-800 shadow-2xl max-w-md"
                      >
                        <img src={msg.image} alt="Visual Aid" className="w-full h-auto" referrerPolicy="no-referrer" />
                        <div className="bg-white dark:bg-slate-800 p-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          <span className="flex items-center gap-1"><ImageIcon className="w-3 h-3" /> AI Generated Picture</span>
                        </div>
                      </motion.div>
                    )}
                    {msg.visualError && (
                        <div className="text-[10px] bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 p-2 rounded-lg border border-amber-200 dark:border-amber-500/20 flex items-center gap-2 max-w-sm">
                            <Sparkles className="w-3 h-3" />
                            <span>Visual AI is currently busy (free tier limit). I've provided the detailed description above instead!</span>
                        </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
            {isLoading && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex justify-start"
              >
                <div className="flex flex-col ml-11 md:ml-14 gap-2">
                  <div className="flex gap-3 items-center text-slate-400 italic text-sm">
                    <div className="flex space-x-1">
                      <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-2 h-2 bg-violet-500 rounded-full animate-bounce"></div>
                    </div>
                    {activeMode === 'school' ? (
                      t[language].schoolThinking
                    ) : (
                      <>
                        {loadingTime < 5 && t[language].thinking}
                        {loadingTime >= 5 && loadingTime < 12 && t[language].checkingBackup}
                        {loadingTime >= 12 && loadingTime < 20 && t[language].thinkingLong}
                        {loadingTime >= 20 && loadingTime < 35 && t[language].thinkingExtra}
                        {loadingTime >= 35 && t[language].thinkingGivingUp}
                      </>
                    )}
                  </div>
                  {loadingTime > 3 && (
                    <div className="w-48 h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <motion.div 
                        initial={{ width: 0 }}
                        animate={{ width: "100%" }}
                        transition={{ duration: 45, ease: "linear" }}
                        className="h-full bg-gradient-to-r from-cyan-500 via-indigo-500 to-pink-500"
                      />
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={scrollRef} className="h-20" />
        </div>
      </main>

      {/* Input Dock */}
      <footer className="shrink-0 p-4 md:p-8 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-t border-slate-200 dark:border-white/10">
        <div className="max-w-4xl mx-auto flex flex-col gap-4">
          
          <AnimatePresence>
            {(selectedImage || isProcessingImage) && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="relative w-28 h-28 rounded-2xl overflow-hidden border-4 border-orange-400 shadow-lg group bg-slate-100 dark:bg-slate-800 flex items-center justify-center"
              >
                {isProcessingImage ? (
                  <div className="flex flex-col items-center gap-1 text-slate-500 text-xs p-2 text-center font-bold">
                    <Loader2 className="w-6 h-6 animate-spin text-orange-500" />
                    <span>{language === 'Tamil' ? 'படம் செயலாக்கப்படுகிறது...' : 'Processing...'}</span>
                  </div>
                ) : (
                  <>
                    <img src={selectedImage!} alt="Preview" className="w-full h-full object-cover" />
                    <button 
                      type="button"
                      onClick={() => setSelectedImage(null)}
                      className="absolute top-1 right-1 p-1.5 bg-red-500 hover:bg-red-600 text-white rounded-full shadow-md transition-all"
                      title={t[language].clearImage}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <form 
            onSubmit={(e) => { e.preventDefault(); handleSend(); }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) await handleImageFile(file);
            }}
            className="relative group w-full"
          >
            <div className="absolute -inset-2 bg-gradient-to-r from-yellow-400 via-orange-400 to-pink-500 rounded-[2.5rem] blur opacity-25 group-focus-within:opacity-50 transition duration-1000 group-hover:opacity-40"></div>
            <div className="relative flex items-center bg-white dark:bg-slate-900 border-2 border-orange-100 dark:border-white/10 rounded-[2rem] p-2 md:p-3 shadow-2xl overflow-hidden">
              {/* File upload input */}
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*" 
                onChange={handleImageSelect}
              />
              {/* Direct camera capture input */}
              <input 
                type="file" 
                ref={cameraInputRef} 
                className="hidden" 
                accept="image/*"
                capture="environment"
                onChange={handleImageSelect}
              />
              
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessingImage}
                className="p-3 md:p-4 mr-1 text-slate-400 hover:text-cyan-500 bg-slate-50 dark:bg-slate-800 rounded-2xl transition-all disabled:opacity-50"
                title={t[language].ocrButton}
              >
                <ImageIcon className="w-5 h-5 md:w-6 md:h-6" />
              </button>

              <button
                type="button"
                onClick={startListening}
                className={`p-3 md:p-4 mr-1 rounded-2xl transition-all ${isListening ? 'bg-red-500 text-white animate-pulse' : 'text-slate-400 hover:text-orange-500 bg-slate-50 dark:bg-slate-800'}`}
                title="Voice Input"
              >
                {isListening ? <MicOff className="w-5 h-5 md:w-6 md:h-6" /> : <Mic className="w-5 h-5 md:w-6 md:h-6" />}
              </button>

              <input
                type="text"
                value={input}
                onPaste={handlePaste}
                onChange={(e) => {
                  stopSpeaking();
                  setInput(e.target.value);
                }}
                placeholder={
                  isListening
                    ? t[language].listening
                    : activeMode === 'school'
                      ? t[language].schoolPlaceholder
                      : t[language].placeholder
                }
                className="flex-1 min-w-0 bg-transparent border-none outline-none px-2.5 md:px-6 py-3 md:py-4 text-slate-900 dark:text-white placeholder:text-slate-400 font-bold text-sm md:text-lg"
              />

              <button
                type="submit"
                aria-label={language === 'Tamil' ? 'கேள்வி அனுப்பு' : 'Send message'}
                disabled={(!input.trim() && (!selectedImage || activeMode === 'school')) || isLoading || isProcessingImage}
                className="shrink-0 p-3 md:p-4 bg-gradient-to-br from-orange-500 to-pink-500 text-white rounded-2xl shadow-lg disabled:opacity-50 disabled:scale-95 transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
              >
                <Send className="w-5 h-5 md:w-6 md:h-6" />
              </button>
            </div>
          </form>
          <div className="flex justify-center items-center gap-6 flex-wrap">
            <div className="flex gap-2">
              <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full whitespace-nowrap">
                <User className="w-3 h-3" />
                <span>{stats.visitorCount} {language === 'Tamil' ? 'மாணவர்கள்' : 'Visitors'}</span>
              </div>
              <div className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-full whitespace-nowrap">
                <Bot className="w-3 h-3" />
                <span>{stats.replyCount} {language === 'Tamil' ? 'பதில்கள்' : 'Replies'}</span>
              </div>
            </div>
            <p className="text-[9px] text-slate-400 font-extrabold uppercase tracking-[0.2em] bg-slate-100 dark:bg-slate-800 px-4 py-1 rounded-full whitespace-nowrap">
              {t[language].footer}
            </p>
          </div>
          
          <div className="flex justify-center items-center gap-4 mt-1 opacity-60">
            <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full border border-slate-200 dark:border-white/5">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
              <span className="text-[9px] font-bold uppercase tracking-tight text-slate-500">
                {stats.visitorCount.toLocaleString()} {language === 'Tamil' ? 'பார்வையாளர்கள்' : 'Visitors'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 rounded-full border border-slate-200 dark:border-white/5">
              <Sparkles className="w-2.5 h-2.5 text-orange-500" />
              <span className="text-[9px] font-bold uppercase tracking-tight text-slate-500">
                {stats.replyCount.toLocaleString()} {language === 'Tamil' ? 'பதில்கள்' : 'Replies'}
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
