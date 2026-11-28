import { notFound } from 'next/navigation'
import { Prototype } from './prototype'
import './prototype.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Laboratório V3', robots: { index: false, follow: false } }

export default function Page() {
  if (process.env.NODE_ENV !== 'development' && process.env.POSTGRID_V3_PREVIEW !== '1') notFound()
  return <Prototype />
}
