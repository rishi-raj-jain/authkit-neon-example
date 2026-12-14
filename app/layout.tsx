import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'AuthKit + Neon example',
  description: 'WorkOS AuthKit, the Neon Data API, and row-level security in a Next.js app',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-neutral-900 antialiased">{children}</body>
    </html>
  );
}
