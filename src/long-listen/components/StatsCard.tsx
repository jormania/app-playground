import { ChartNoAxesColumn } from 'lucide-react'
import { href } from '../app/router'
import { PageCard } from './PageCards'

/** The way to Stats from the record pages that have one (Journal, Notebook): one card, worded once. */
export function StatsCard() {
  return <PageCard icon={<ChartNoAxesColumn size={16} strokeWidth={1.6} aria-hidden="true" />} head="Stats" href={href({ name: 'stats' })} line="Your hours, what landed, the works worth keeping" />
}
