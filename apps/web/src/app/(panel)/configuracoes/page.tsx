import { PageHeading } from '@/components/page-heading'
import { TwoFactor } from '@/components/two-factor'
import { messages } from '@/i18n/pt-BR'
import { requireActor } from '@/server/access'

const page = messages.pages.settings
export const metadata = { title: page.title }

export default async function Settings() {
  const actor = await requireActor()
  return <><PageHeading title={page.title} /><TwoFactor enabled={actor.twoFactorEnabled} /></>
}
