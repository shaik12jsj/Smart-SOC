import { cn } from '@/lib/utils';

interface RiskScoreBarProps {
  score: number;
  className?: string;
}

export function RiskScoreBar({ score, className }: RiskScoreBarProps) {
  const getColor = (score: number) => {
    if (score >= 71) return 'bg-red-500';
    if (score >= 41) return 'bg-amber-500';
    return 'bg-green-500';
  };

  return (
    <div className={cn('flex items-center gap-2', className)} data-testid="risk-score-bar">
      <div className="h-2 flex-1 bg-muted rounded-full overflow-hidden">
        <div
          className={cn('h-full transition-all', getColor(score))}
          style={{ width: `${score}%` }}
        />
      </div>
      <span className="text-xs font-mono text-muted-foreground min-w-[3ch] text-right">
        {score}
      </span>
    </div>
  );
}
