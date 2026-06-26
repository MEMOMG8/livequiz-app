import { Suspense } from "react"
import LandingContent from "@/components/landing-content"

export default function LandingPage() {
  return (
    <Suspense fallback={null}>
      <LandingContent />
    </Suspense>
  )
}
