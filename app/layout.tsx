import type { Metadata } from "next"
import { Bebas_Neue, Manrope } from "next/font/google"
import "./globals.css"

const bebasNeue = Bebas_Neue({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-bebas",
})

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
})

export const metadata: Metadata = {
  metadataBase: new URL("https://livequiz-app-psi.vercel.app"),
  title: "LiveQuiz — AI-powered multiplayer trivia",
  description: "Type a topic, get instant AI-generated questions, and play live with anyone. No sign-up required.",
  openGraph: {
    title: "LiveQuiz — AI-powered multiplayer trivia",
    description: "Type a topic → Claude generates 5 questions → play live with anyone. No sign-up needed.",
    url: "https://livequiz-app-psi.vercel.app",
    siteName: "LiveQuiz",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "LiveQuiz — AI-powered multiplayer trivia",
    description: "Type a topic → Claude generates 5 questions → play live with anyone.",
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${bebasNeue.variable} ${manrope.variable} h-full`}>
      <body className="min-h-full flex flex-col antialiased">{children}</body>
    </html>
  )
}
