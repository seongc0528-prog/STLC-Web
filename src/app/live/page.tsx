import type { Metadata } from 'next'
import { PageHero } from '@/components/PageHero'
import { SITE_NAME_EN } from '@/lib/site'
import { LiveConnect } from './LiveConnect'

export const metadata: Metadata = {
  title: 'Live Translation',
  description: `Follow the sermon at ${SITE_NAME_EN} in English, live on your phone.`,
}

export default function LivePage() {
  return (
    <main>
      <PageHero
        title="Live Translation"
        href="/live"
        description="Read the sermon in English as it is preached. Use earphones to listen."
      />
      <div className="container-page py-16">
        <LiveConnect />
      </div>
    </main>
  )
}
