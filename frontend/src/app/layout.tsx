import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import ClientLayout from "@/components/layout/ClientLayout";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MedSync | Personal Health Hub",
  description: "AI-Powered Medical Records & Insights",
  appleWebApp: { capable: true, title: "MedSync", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#1B4332" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <ClientLayout>
          {children}
        </ClientLayout>
      </body>
    </html>
  );
}