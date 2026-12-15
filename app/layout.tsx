import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'AuthKit + Neon example',
  description: 'WorkOS AuthKit, the Neon Data API, and row-level security in a Next.js app',
};

// Typed directly instead of with Next's generated LayoutProps, so `tsc` passes
// before the first `next build`.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
