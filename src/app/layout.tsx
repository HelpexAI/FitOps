import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import { QueryProvider } from "@/components/QueryProvider";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "FitOps — Multi-Tenant Gym Management",
  description:
    "Crisp, operational B2B gym management SaaS for attendance, memberships, dues, walk-ins, and branch accounting.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`light scroll-smooth ${manrope.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-on-background font-body flex flex-col">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
