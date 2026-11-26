import { Navbar } from "@/components/landing/navbar"
import { Hero } from "@/components/landing/hero"
import { Cta, Faq, Features, Footer, HowItWorks, Roles, Stats } from "@/components/landing/sections"

export default function Home() {
  return (
    <>
      <Navbar />
      <main className="flex-1">
        <Hero />
        <Stats />
        <Features />
        <HowItWorks />
        <Roles />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </>
  )
}
