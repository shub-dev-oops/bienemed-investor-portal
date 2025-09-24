
import { Suspense } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { getAllInvestors, type Investor } from '@/lib/sharepoint';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Terminal } from 'lucide-react';
import { CreateInvestorForm } from './create-investor-form';

async function InvestorList() {
    const { investors, error } = await getAllInvestors();

    if (error) {
        return (
            <Alert variant="destructive">
                <Terminal className="h-4 w-4" />
                <AlertTitle>Error Loading Investors</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
            </Alert>
        )
    }

    if (!investors || investors.length === 0) {
        return <p className="text-center text-sm text-muted-foreground py-8">No investors found.</p>
    }

    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>Investor ID</TableHead>
                    <TableHead>Full Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Type</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {investors.map((investor) => (
                    <TableRow key={investor.numericId}>
                        <TableCell className="font-medium">{investor.id}</TableCell>
                        <TableCell>{investor.fullName || 'N/A'}</TableCell>
                        <TableCell>{investor.email}</TableCell>
                        <TableCell>
                            <Badge variant={investor.investorType ? 'default' : 'secondary'}>
                                {investor.investorType || 'N/A'}
                            </Badge>
                        </TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
}

function InvestorListSkeleton() {
    return (
        <div className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
        </div>
    )
}

export default function AdminPage() {
    return (
         <div className="grid auto-rows-max items-start gap-4 lg:gap-8">
            <Card>
                <CardHeader>
                    <CardTitle className="font-headline">Create New Investor</CardTitle>
                    <CardDescription>
                       Enter the email address of the new investor. This will create a basic profile for them and log an "invite" to the console for them to complete their onboarding.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <CreateInvestorForm />
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle className="font-headline">Investor Overview</CardTitle>
                    <CardDescription>
                        A list of all investor profiles in the system.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Suspense fallback={<InvestorListSkeleton />}>
                        <InvestorList />
                    </Suspense>
                </CardContent>
            </Card>
        </div>
    );
}
