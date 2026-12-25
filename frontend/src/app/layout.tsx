import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Talk-to-Your-Database | Secure Natural Language Analytics",
  description:
    "Role-scoped natural language SQL analytics with sqlglot firewall, PII masking, and interactive visualizations.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
