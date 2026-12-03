import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Fairway — Tee Time Booking", template: "%s · Fairway" },
  description: "Book tee times at local golf courses. A Next.js, Postgres and Redis demo app.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <header className="border-b border-emerald-900/10 bg-emerald-900 text-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <span aria-hidden className="inline-block h-3 w-3 rounded-full bg-white ring-4 ring-emerald-400/60" />
              Fairway
            </Link>
            <nav className="text-sm text-emerald-100">
              <Link href="/" className="hover:text-white">
                Courses
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
        <footer className="border-t border-stone-200 py-6 text-center text-xs text-stone-500">
          Demo app — Next.js · PostgreSQL · Redis · Tailwind. Courses are fictional.
        </footer>
      </body>
    </html>
  );
}
