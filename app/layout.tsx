import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { Nav } from "@/components/client";
import { getUser } from "@/lib/session";
import { APP_NAME, REPO_URL, TAGLINE } from "@/lib/brand";
import "./globals.css";

const body = Barlow({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-body" });
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-display" });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: `${TAGLINE} Track DSA, system design, LLD, mock interviews and job applications with your squad.`,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>
        <Nav user={user ? { login: user.login, avatar_url: user.avatar_url } : null} />
        <main className="wrap">{children}</main>
        <footer className="footer wrap">
          {APP_NAME} is open source.{" "}
          <a href={REPO_URL} target="_blank" rel="noreferrer">Read the code or add a track</a>.
        </footer>
      </body>
    </html>
  );
}
