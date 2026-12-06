import Hero from '../components/landing/Hero'
import Navbar from '../components/landing/Navbar'
import { CallToAction, DatabaseMarquee, Features, Footer, HowItWorks, Safety } from '../components/landing/Sections'
import '../styles/landing.css'

export default function LandingPage() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <DatabaseMarquee />
        <Features />
        <HowItWorks />
        <Safety />
        <CallToAction />
      </main>
      <Footer />
    </>
  )
}
