
"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Terminal, Loader2, Layers, CheckCircle2 } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";

export function SetupPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string; logs?: string[] } | null>(null);
  const logsTextAreaRef = useRef<HTMLTextAreaElement>(null);

  const handleSetup = async () => {
    setIsLoading(true);
    setResult(null);
    try {
      const response = await fetch('/api/setup', {
        method: 'POST',
      });
      const data = await response.json();
      setResult(data);
    } catch (error) {
      const message = error instanceof Error ? error.message : "An unknown error occurred.";
      setResult({ success: false, message, logs: [message] });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (logsTextAreaRef.current) {
        logsTextAreaRef.current.scrollTop = logsTextAreaRef.current.scrollHeight;
    }
  }, [result?.logs]);
  
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 sm:p-8 bg-muted/40">
      <div className="flex items-center gap-3 mb-8">
        <Layers className="h-8 w-8 text-primary" />
        <h1 className="text-3xl sm:text-4xl font-bold font-headline text-center text-primary">
          bienemed Investor Portal
        </h1>
      </div>
      
      <Card className="w-full max-w-xl shadow-lg">
        <CardHeader>
          <CardTitle className="font-headline text-2xl">One-Time Setup</CardTitle>
          <CardDescription>
            Click the button below to provision the necessary SharePoint lists ('InvestorDetails' and 'Investments') for your portal. This may take a moment.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {result && (
            <Alert variant={result.success ? "default" : "destructive"}>
              {result.success ? <CheckCircle2 className="h-4 w-4" /> : <Terminal className="h-4 w-4" />}
              <AlertTitle>{result.success ? "Success!" : "Error"}</AlertTitle>
              <AlertDescription>
                {result.message}
              </AlertDescription>
            </Alert>
          )}

          {result?.logs && (
             <div>
                <label htmlFor="logs" className="text-sm font-medium">Setup Logs</label>
                <Textarea
                    id="logs"
                    ref={logsTextAreaRef}
                    readOnly
                    value={result.logs.join('\n')}
                    className="mt-1 h-48 font-mono text-xs bg-muted/50"
                    placeholder="Setup logs will appear here..."
                />
            </div>
          )}

        </CardContent>
        <CardFooter className="flex justify-end bg-muted/30 p-4 rounded-b-lg">
          {result?.success ? (
            <Button asChild>
              <Link href="/login">Proceed to Login</Link>
            </Button>
          ) : (
            <Button onClick={handleSetup} disabled={isLoading}>
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Setup SharePoint Lists
            </Button>
          )}
        </CardFooter>
      </Card>
    </main>
  );
}
