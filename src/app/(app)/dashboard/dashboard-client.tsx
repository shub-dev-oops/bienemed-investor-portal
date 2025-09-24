
"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DollarSign, TrendingUp, Calendar, Percent, GanttChart } from 'lucide-react';

type Investment = {
  id: string;
  name: string;
  amount: number;
  // This is APR as a number like 12 (not 0.12)
  return: number;
  payoutDate: string; // ISO string
  status: string;     // e.g. "Loan Active", "Matured", etc.
};

// helper so UI isn’t brittle to spacing/case
const normalize = (s?: string) => (s ?? '').replace(/\s+/g, '').toLowerCase();

export function DashboardClient({ investments }: { investments: Investment[] }) {
  // normalize once
  const invs = investments.map(inv => ({
    ...inv,
    apr: inv.return, // clarify naming locally
    normStatus: normalize(inv.status),
  }));

  const LOAN_ACTIVE = 'loanactive';
  const MATURED = 'matured';

  const activeInvestments = invs.filter(inv => inv.normStatus === LOAN_ACTIVE);

  const totalInvestment = activeInvestments.reduce((sum, inv) => sum + (inv.amount || 0), 0);

  // Weighted average APR (still in percent units, e.g. 11.25)
  const weightedAprSum = activeInvestments.reduce((sum, inv) => sum + (inv.amount || 0) * (inv.apr || 0), 0);
  const averageApr = totalInvestment > 0 ? weightedAprSum / totalInvestment : 0;

  // Very simple YTD: sum of principal * APR% for matured
  const matured = invs.filter(inv => inv.normStatus === MATURED);
  const ytdReturns = matured.reduce((sum, inv) => sum + ((inv.amount || 0) * (inv.apr || 0)) / 100, 0);

  const upcoming = activeInvestments
    .filter(inv => inv.payoutDate && new Date(inv.payoutDate) > new Date())
    .sort((a, b) => new Date(a.payoutDate).getTime() - new Date(b.payoutDate).getTime());

  const nextPayout = upcoming[0];
  const nextPayoutAmount = nextPayout ? ((nextPayout.amount || 0) * (nextPayout.apr || 0)) / 100 : 0;
  const nextPayoutDate = nextPayout ? new Date(nextPayout.payoutDate).toLocaleDateString() : 'N/A';

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Investment</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${totalInvestment.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground">Sum of all active loans</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">YTD Returns</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              +${ytdReturns.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground">From matured investments</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Next Payout</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${nextPayoutAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground">On {nextPayoutDate}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Average APR</CardTitle>
            <Percent className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{averageApr.toFixed(2)}%</div>
            <p className="text-xs text-muted-foreground">Weighted average on active loans</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-headline">Upcoming Payouts</CardTitle>
          <CardDescription>A calendar view of your upcoming investment payouts.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center h-60 text-center">
          <GanttChart className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-lg font-semibold text-muted-foreground">Calendar View Coming Soon</h3>
          <p className="text-sm text-muted-foreground">This section will display a calendar of your future payouts.</p>
        </CardContent>
      </Card>
    </div>
  );
}
