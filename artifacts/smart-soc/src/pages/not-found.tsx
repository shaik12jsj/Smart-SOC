import { Link } from 'wouter';
import { ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="text-center space-y-6">
        <div className="flex justify-center">
          <div className="w-20 h-20 bg-primary/20 rounded-full flex items-center justify-center">
            <ShieldAlert className="w-12 h-12 text-primary" />
          </div>
        </div>
        <div>
          <h1 className="text-6xl font-bold">404</h1>
          <p className="text-xl text-muted-foreground mt-2">Page not found</p>
        </div>
        <Link href="/">
          <Button>Return to Dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
