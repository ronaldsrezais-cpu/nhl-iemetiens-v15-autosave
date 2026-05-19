import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NHL Iemetiens Prediction League",
  description: "Daily hockey predictions and editable playoff bracket"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
