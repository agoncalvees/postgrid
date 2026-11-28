'use client'
import { Button } from '@/components/base/buttons/button'
import { PageHeading } from '@/components/page-heading'
import { messages } from '@/i18n/pt-BR'

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { title, description, retry } = messages.failure
  return <><PageHeading title={title} description={description} /><Button onPress={reset}>{retry}</Button></>
}
