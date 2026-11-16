import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Send,
  Sparkles,
  AlertTriangle,
  FileText,
  TrendingUp,
  Terminal,
  Copy,
  Check,
  ShieldAlert,
  ShieldCheck,
  Bot,
  User,
  Zap,
  Radio,
  ExternalLink,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/auth-context';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  engine?: string;
  timestamp: Date;
  suggestions?: string[];
}

export default function AiAssistantPage() {
  const { token } = useAuth();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `### Welcome to SmartSOC AI Command Assistant

I am your autonomous SOC Tier-3 intelligence assistant, powered by Google Gemini and the SmartSOC Threat Correlation Engine.

**Monitored Lab Posture:**
- **Target Host:** \`ubuntu-victim-srv01\` (\`192.168.56.3\`) — Monitored via Suricata IDS & Wazuh EDR
- **Adversary Node:** \`kali-redteam-box\` (\`192.168.56.106\`) — Active port scanning on port 9200
- **Biometric Hardware:** Mantra MFS100 Optical Fingerprint Bridge active on \`127.0.0.1:8088\`

Select a quick action below or type a query to investigate threats and generate automated containment playbooks.`,
      engine: 'SmartSOC Autonomous Intelligence',
      timestamp: new Date(),
      suggestions: [
        'Analyze Kali Linux 192.168.56.106 port scan',
        'Generate iptables firewall rule for Ubuntu 192.168.56.3',
        'Triage SSH brute force authentication attempts',
        'Explain biometric physical access correlation',
      ],
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(id);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleSend = async (queryText?: string) => {
    const textToSend = queryText || input;
    if (!textToSend.trim() || isTyping) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: textToSend.trim(),
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!queryText) setInput('');
    setIsTyping(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: textToSend.trim() }),
      });

      if (!res.ok) {
        throw new Error('Failed to fetch AI response');
      }

      const data = await res.json();
      const assistantMessage: Message = {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        content: data.message,
        engine: data.engine || 'SmartSOC Autonomous Engine',
        timestamp: new Date(data.timestamp || Date.now()),
        suggestions: data.suggestions || [],
      };
      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      toast.error('AI Assistant could not process request');
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${Date.now()}`,
          role: 'assistant',
          content: `⚠️ **Error communicating with AI engine**: ${err.message || 'Check network connection or API settings.'}`,
          engine: 'System Fallback',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const quickPrompts = [
    {
      title: 'Analyze Kali 192.168.56.106 Reconnaissance',
      prompt: 'Analyze the Nmap port scan from Kali 192.168.56.106 against Ubuntu 192.168.56.3',
      icon: ShieldAlert,
    },
    {
      title: 'Generate SOAR Firewall Playbook',
      prompt: 'Generate an iptables and Windows Defender Firewall playbook to block adversary 192.168.56.106',
      icon: Terminal,
    },
    {
      title: 'Investigate SSH Brute Force Attacks',
      prompt: 'Triage SSH brute-force attack attempts targeting port 22 on the Ubuntu victim server',
      icon: AlertTriangle,
    },
    {
      title: 'Mantra Biometric IoT Physical Security',
      prompt: 'Explain how Mantra MFS100 biometric fingerprint scans correlate with digital endpoint access in SmartSOC',
      icon: Radio,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="h-[calc(100vh-7.5rem)] flex flex-col space-y-4"
    >
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">AI Security Assistant</h1>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-xs gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Gemini & Autonomous SOC Engine
            </Badge>
          </div>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Interactive Tier-3 SOC Co-Pilot: threat triage, MITRE ATT&CK correlation, and automated containment generation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="font-mono text-xs text-muted-foreground px-2.5 py-1">
            Victim: 192.168.56.3 • Attacker: 192.168.56.106
          </Badge>
        </div>
      </div>

      {/* Main Chat Container */}
      <Card className="flex-1 border-card-border bg-card flex flex-col overflow-hidden shadow-sm">
        {/* Messages Stream */}
        <CardContent className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 max-w-4xl ${
                msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto'
              }`}
            >
              {/* Avatar Icon */}
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-primary/20 text-primary'
                }`}
              >
                {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
              </div>

              {/* Message Bubble */}
              <div
                className={`rounded-2xl px-4 py-3 text-sm space-y-2 shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-tr-none'
                    : 'bg-muted/50 border border-border/80 text-foreground rounded-tl-none'
                }`}
              >
                {/* Assistant Engine Header */}
                {msg.role === 'assistant' && (
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground border-b border-border/50 pb-1.5 mb-1 gap-4">
                    <span className="font-medium text-primary flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {msg.engine || 'SmartSOC AI'}
                    </span>
                    <div className="flex items-center gap-2">
                      <span>{format(msg.timestamp, 'HH:mm:ss')}</span>
                      <button
                        onClick={() => copyToClipboard(msg.content, msg.id)}
                        className="hover:text-foreground transition-colors p-0.5"
                        title="Copy message"
                      >
                        {copiedIndex === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Content rendering */}
                <div className="whitespace-pre-wrap leading-relaxed space-y-2 text-xs sm:text-sm font-sans">
                  {msg.content}
                </div>

                {/* Suggestions Pills */}
                {msg.suggestions && msg.suggestions.length > 0 && (
                  <div className="pt-2 border-t border-border/40 mt-2 flex flex-wrap gap-1.5">
                    {msg.suggestions.map((sug, i) => (
                      <button
                        key={i}
                        onClick={() => handleSend(sug)}
                        className="text-[11px] px-2.5 py-1 rounded-md bg-background/80 hover:bg-primary/10 hover:text-primary border border-border/80 text-muted-foreground transition-colors text-left flex items-center gap-1"
                      >
                        <Zap className="w-2.5 h-2.5 text-amber-500" />
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Typing indicator */}
          {isTyping && (
            <div className="flex gap-3 mr-auto">
              <div className="w-8 h-8 rounded-lg bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 animate-pulse">
                <Bot className="w-4 h-4" />
              </div>
              <div className="rounded-2xl rounded-tl-none bg-muted/50 border border-border/80 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-primary animate-spin" />
                <span>SmartSOC Intelligence analyzing telemetry & generating response...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </CardContent>

        {/* Quick Action Suggestion Bar */}
        <div className="px-4 py-2 bg-muted/20 border-t border-border/60 overflow-x-auto flex items-center gap-2 no-scrollbar">
          <span className="text-[11px] font-medium text-muted-foreground whitespace-nowrap uppercase tracking-wider flex items-center gap-1">
            <Zap className="w-3 h-3 text-amber-500" /> Quick Triage:
          </span>
          {quickPrompts.map((qp, idx) => (
            <Button
              key={idx}
              variant="outline"
              size="sm"
              onClick={() => handleSend(qp.prompt)}
              disabled={isTyping}
              className="text-xs h-7 px-2.5 text-muted-foreground hover:text-foreground whitespace-nowrap bg-background/60"
            >
              {qp.title}
            </Button>
          ))}
        </div>

        {/* Input Form */}
        <div className="p-3 sm:p-4 bg-card border-t border-border flex items-center gap-2">
          <Input
            placeholder="Ask about a CVE, IP address, Suricata SID, or ask to generate containment commands..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            disabled={isTyping}
            className="flex-1 bg-muted/30 focus-visible:ring-primary"
          />
          <Button
            onClick={() => handleSend()}
            disabled={!input.trim() || isTyping}
            className="gap-1.5 px-4"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
      </Card>
    </motion.div>
  );
}
