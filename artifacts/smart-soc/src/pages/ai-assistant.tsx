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
  Lock,
  ArrowRight,
  Activity,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/auth-context';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { MarkdownMessage } from '@/components/markdown-message';

interface ActionCard {
  id: string;
  label: string;
  actionId?: string;
  targetValue?: string;
  variant?: 'default' | 'destructive' | 'outline';
  href?: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  engine?: string;
  timestamp: Date;
  actionCards?: ActionCard[];
  suggestions?: string[];
}

export default function AiAssistantPage() {
  const { token } = useAuth();
  const [, setLocation] = useLocation();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: `### 🛡️ SmartSOC AI Security Operations Assistant

I am your autonomous SOC Tier-3 co-pilot, monitoring security events across your network endpoints, servers, and connected physical biometric devices.

**Active SOC Threat Posture:**
- **Integrated Sensors:** Suricata Network IDS, Wazuh Host EDR, and Physical IoT Scanner
- **Threat Correlation:** Real-time multi-stage attack detection and alert prioritization
- **SOAR Automated Mitigations:** Perimeter firewall drops (iptables/netsh), endpoint quarantine, and service isolation

Select a quick triage prompt below or ask about any alert, suspicious IP address, or containment playbook.`,
      engine: 'SmartSOC Autonomous Intelligence',
      timestamp: new Date(),
      actionCards: [
        {
          id: 'view_response',
          label: 'Open SOAR Response Center',
          href: '/response',
          variant: 'default',
        },
        {
          id: 'view_alerts',
          label: 'Inspect Active Alerts',
          href: '/alerts',
          variant: 'outline',
        },
      ],
      suggestions: [
        'Summarize the most recent alert',
        'Analyze latest reconnaissance probes',
        'Triage credential and SSH brute force attacks',
        'Explain biometric physical access correlation',
      ],
    },
  ]);

  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [executingActionId, setExecutingActionId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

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
        actionCards: data.actionCards || [],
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
          content: `### ⚠️ Connection Notice\nCould not communicate with the backend: ${err.message || 'Please check your connection.'}`,
          engine: 'System Notice',
          timestamp: new Date(),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleActionClick = async (card: ActionCard) => {
    if (card.href) {
      setLocation(card.href);
      return;
    }

    if (card.actionId && card.targetValue) {
      setExecutingActionId(card.id);
      try {
        const res = await fetch('/api/response/actions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            actionId: card.actionId,
            targetType: 'endpoint',
            targetValue: card.targetValue,
            reason: `Direct action executed via AI Assistant recommendations`,
          }),
        });

        if (!res.ok) throw new Error('Action execution failed');
        const data = await res.json();
        toast.success(data.message || 'Action executed successfully');

        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            role: 'assistant',
            content: `### ✅ SOAR Action Executed: ${card.label}\n\nTarget \`${card.targetValue}\` successfully contained.\n\n\`\`\`bash\n${data.generatedCommand || '# Command applied'}\n\`\`\``,
            engine: 'SmartSOC SOAR Engine',
            timestamp: new Date(),
          },
        ]);
      } catch (err: any) {
        toast.error(err.message || 'Failed to trigger response action');
      } finally {
        setExecutingActionId(null);
      }
    }
  };

  const quickPrompts = [
    {
      title: 'Summarize Last Alert',
      prompt: 'Summarize the last alert and tell me what actions to take',
      icon: ShieldAlert,
    },
    {
      title: 'Analyze Network Reconnaissance',
      prompt: 'Analyze active port scanning and reconnaissance probes from network alerts',
      icon: Terminal,
    },
    {
      title: 'SSH & Credential Attacks',
      prompt: 'Triage SSH brute-force attack attempts and recommend host hardening steps',
      icon: AlertTriangle,
    },
    {
      title: 'Biometric IoT Physical Security',
      prompt: 'Explain how Mantra MFS100 biometric fingerprint scans correlate with digital endpoint access in SmartSOC',
      icon: Radio,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="h-[calc(100vh-7.5rem)] flex flex-col space-y-3"
    >
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-3xl font-bold tracking-tight">AI Security Assistant</h1>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/30 text-xs gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              Autonomous Tier-3 SOC Co-Pilot
            </Badge>
          </div>
          <p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
            Live threat triage, MITRE ATT&CK technique mapping, and actionable containment guidance.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs bg-emerald-500/10 text-emerald-500 border-emerald-500/30 gap-1.5 py-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse inline-block" />
            Live SOC Stream Active
          </Badge>
          <Badge variant="secondary" className="text-xs text-muted-foreground px-2.5 py-1 hidden sm:inline-flex gap-1">
            <Activity className="w-3 h-3 text-primary" />
            Real-Time IDS & EDR Ingestion
          </Badge>
        </div>
      </div>

      {/* Main Chat Container */}
      <Card className="flex-1 border-card-border bg-card flex flex-col overflow-hidden shadow-sm">
        {/* Messages Stream */}
        <CardContent className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 max-w-4xl ${
                msg.role === 'user' ? 'ml-auto flex-row-reverse' : 'mr-auto w-full'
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
                className={`rounded-2xl px-4 py-3.5 text-xs sm:text-sm space-y-3 shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground rounded-tr-none max-w-lg'
                    : 'bg-muted/40 border border-border/80 text-foreground rounded-tl-none w-full max-w-3xl'
                }`}
              >
                {/* Assistant Engine Header */}
                {msg.role === 'assistant' && (
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground border-b border-border/50 pb-2 mb-1">
                    <span className="font-semibold text-primary flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      {msg.engine || 'SmartSOC AI'}
                    </span>
                    <span className="font-mono text-[10px]">{format(msg.timestamp, 'HH:mm:ss')}</span>
                  </div>
                )}

                {/* Structured Markdown Rendering */}
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                ) : (
                  <MarkdownMessage content={msg.content} />
                )}

                {/* Interactive Action Buttons */}
                {msg.actionCards && msg.actionCards.length > 0 && (
                  <div className="pt-3 border-t border-border/50 space-y-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-500" /> Actionable Next Steps:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {msg.actionCards.map((card) => (
                        <Button
                          key={card.id}
                          size="sm"
                          variant={card.variant || 'default'}
                          onClick={() => handleActionClick(card)}
                          disabled={executingActionId === card.id}
                          className="text-xs h-8 gap-1.5 shadow-sm"
                        >
                          {card.actionId === 'block_ip' ? (
                            <Lock className="w-3.5 h-3.5" />
                          ) : card.href ? (
                            <ExternalLink className="w-3.5 h-3.5" />
                          ) : (
                            <Zap className="w-3.5 h-3.5" />
                          )}
                          {executingActionId === card.id ? 'Executing...' : card.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Suggestion Follow-up Pills */}
                {msg.suggestions && msg.suggestions.length > 0 && (
                  <div className="pt-2 border-t border-border/40 flex flex-wrap gap-1.5">
                    {msg.suggestions.map((sug, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => handleSend(sug)}
                        className="text-[11px] px-2.5 py-1 rounded-md bg-background/90 hover:bg-primary/10 hover:text-primary border border-border/80 text-muted-foreground transition-colors text-left flex items-center gap-1.5"
                      >
                        <ArrowRight className="w-3 h-3 text-primary flex-shrink-0" />
                        {sug}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="flex gap-3 mr-auto">
              <div className="w-8 h-8 rounded-lg bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 animate-pulse">
                <Bot className="w-4 h-4" />
              </div>
              <div className="rounded-2xl rounded-tl-none bg-muted/40 border border-border/80 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-primary animate-spin" />
                <span>SmartSOC Intelligence analyzing telemetry & preparing action plan...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </CardContent>

        {/* Quick Triage Bar */}
        <div className="px-4 py-2 bg-muted/20 border-t border-border/60 overflow-x-auto flex items-center gap-2 no-scrollbar">
          <span className="text-[11px] font-semibold text-muted-foreground whitespace-nowrap uppercase tracking-wider flex items-center gap-1">
            <Zap className="w-3 h-3 text-amber-500" /> Quick Triage:
          </span>
          {quickPrompts.map((qp, idx) => (
            <Button
              key={idx}
              variant="outline"
              size="sm"
              onClick={() => handleSend(qp.prompt)}
              disabled={isTyping}
              className="text-xs h-7 px-2.5 text-muted-foreground hover:text-foreground whitespace-nowrap bg-background/70 border-border/60"
            >
              {qp.title}
            </Button>
          ))}
        </div>

        {/* Chat Input */}
        <div className="p-3 sm:p-4 bg-card border-t border-border flex items-center gap-2">
          <Input
            placeholder="Ask: 'Summarize last alert', 'How to contain threat', 'Generate iptables rule'..."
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
