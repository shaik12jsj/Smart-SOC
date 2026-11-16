import React, { useState } from 'react';
import { Terminal, Copy, Check, ShieldAlert, Zap, Radio, AlertTriangle, KeyRound, Server } from 'lucide-react';
import { toast } from 'sonner';

interface MarkdownMessageProps {
  content: string;
}

export function MarkdownMessage({ content }: MarkdownMessageProps) {
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  const copyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeId(id);
    toast.success('Command copied to clipboard');
    setTimeout(() => setCopiedCodeId(null), 2000);
  };

  // Helper to format inline markdown (bold, code, links)
  const formatInline = (text: string): React.ReactNode[] => {
    // Split by code backticks first: `code`
    const parts = text.split(/(`[^`]+`)/g);

    return parts.map((part, i) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
        const codeText = part.slice(1, -1);
        const isIp = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(codeText);
        const isMitre = /^T\d{4}/.test(codeText);

        return (
          <code
            key={i}
            className={`font-mono text-xs px-1.5 py-0.5 rounded border inline-block my-0.5 ${
              isIp
                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                : isMitre
                ? 'bg-red-500/10 text-red-400 border-red-500/30 font-semibold'
                : 'bg-muted/90 text-primary border-border/80'
            }`}
          >
            {codeText}
          </code>
        );
      }

      // Inside normal text, parse **bold**
      const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
      return (
        <span key={i}>
          {boldParts.map((bPart, j) => {
            if (bPart.startsWith('**') && bPart.endsWith('**') && bPart.length > 4) {
              return (
                <strong key={j} className="font-semibold text-foreground">
                  {bPart.slice(2, -2)}
                </strong>
              );
            }
            return bPart;
          })}
        </span>
      );
    });
  };

  // Parse text into logical blocks: headings, code fences, lists, paragraphs
  const lines = content.split('\n');
  const blocks: React.ReactNode[] = [];

  let inCodeFence = false;
  let codeBuffer: string[] = [];
  let codeLang = '';
  let codeBlockIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Check code fence start/end
    if (line.startsWith('```')) {
      if (!inCodeFence) {
        inCodeFence = true;
        codeLang = line.replace('```', '').trim() || 'bash';
        codeBuffer = [];
      } else {
        inCodeFence = false;
        const codeText = codeBuffer.join('\n');
        const blockId = `code-block-${codeBlockIndex++}`;
        const currentCode = codeText;

        blocks.push(
          <div key={blockId} className="my-3 rounded-xl overflow-hidden border border-border/80 bg-black/80 shadow-md">
            {/* Terminal Top Bar */}
            <div className="flex items-center justify-between px-3.5 py-2 bg-muted/40 border-b border-border/60 text-xs">
              <div className="flex items-center gap-2 text-muted-foreground font-mono">
                <div className="flex gap-1.5 items-center">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500/80 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
                </div>
                <span className="text-[11px] font-semibold text-foreground/80 flex items-center gap-1 ml-1">
                  <Terminal className="w-3.5 h-3.5 text-primary" /> {codeLang.toUpperCase()} CONSOLE
                </span>
              </div>

              <button
                type="button"
                onClick={() => copyCode(currentCode, blockId)}
                className="flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-background/80 hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors border border-border/60"
              >
                {copiedCodeId === blockId ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400 font-medium">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy CLI</span>
                  </>
                )}
              </button>
            </div>

            {/* Code Content */}
            <div className="p-3.5 overflow-x-auto text-xs font-mono leading-relaxed text-emerald-400">
              <pre className="select-text whitespace-pre">{codeText}</pre>
            </div>
          </div>
        );
      }
      continue;
    }

    if (inCodeFence) {
      codeBuffer.push(line);
      continue;
    }

    // Heading 3: ### ...
    if (line.startsWith('### ')) {
      const headingText = line.replace('### ', '').trim();
      const isAlert = headingText.includes('🚨') || headingText.toLowerCase().includes('alert');
      const isAction = headingText.includes('🎯') || headingText.toLowerCase().includes('action') || headingText.toLowerCase().includes('playbook');
      const isRecon = headingText.includes('🔍') || headingText.toLowerCase().includes('recon');

      blocks.push(
        <div
          key={`heading-${i}`}
          className={`mt-4 mb-2 pb-1.5 border-b flex items-center gap-2 ${
            isAlert
              ? 'border-red-500/40 text-red-400'
              : isAction
              ? 'border-emerald-500/40 text-emerald-400'
              : isRecon
              ? 'border-amber-500/40 text-amber-400'
              : 'border-primary/40 text-primary'
          }`}
        >
          {isAlert && <ShieldAlert className="w-4 h-4 flex-shrink-0" />}
          {isAction && <Zap className="w-4 h-4 flex-shrink-0" />}
          {isRecon && <AlertTriangle className="w-4 h-4 flex-shrink-0" />}
          <h3 className="text-sm font-bold tracking-tight text-foreground">{headingText}</h3>
        </div>
      );
      continue;
    }

    // Heading 4 or 2: ## or ####
    if (line.startsWith('## ') || line.startsWith('#### ')) {
      const text = line.replace(/^[#]+\s*/, '').trim();
      blocks.push(
        <h4 key={`h4-${i}`} className="text-xs font-bold uppercase tracking-wider text-muted-foreground mt-3 mb-1">
          {text}
        </h4>
      );
      continue;
    }

    // Numbered step: 1. ... or 2. ...
    const stepMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (stepMatch) {
      const stepNum = stepMatch[1];
      const stepContent = stepMatch[2];

      blocks.push(
        <div key={`step-${i}`} className="flex items-start gap-2.5 my-1.5 pl-1">
          <span className="w-5 h-5 rounded-full bg-primary/20 text-primary text-[11px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5 border border-primary/30">
            {stepNum}
          </span>
          <div className="text-xs leading-relaxed flex-1 text-foreground/90">
            {formatInline(stepContent)}
          </div>
        </div>
      );
      continue;
    }

    // Bullet point: - ... or * ...
    if (line.startsWith('- ') || line.startsWith('* ')) {
      const bulletContent = line.slice(2).trim();

      blocks.push(
        <div key={`bullet-${i}`} className="flex items-start gap-2 my-1 pl-2">
          <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0 mt-1.5" />
          <div className="text-xs leading-relaxed flex-1 text-foreground/90">
            {formatInline(bulletContent)}
          </div>
        </div>
      );
      continue;
    }

    // Plain text / empty line
    if (!line.trim()) {
      blocks.push(<div key={`spacer-${i}`} className="h-1" />);
    } else {
      blocks.push(
        <p key={`p-${i}`} className="text-xs leading-relaxed my-1 text-foreground/90">
          {formatInline(line)}
        </p>
      );
    }
  }

  return <div className="space-y-1">{blocks}</div>;
}

