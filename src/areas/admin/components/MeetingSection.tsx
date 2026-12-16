// src/areas/admin/components/MeetingSection.tsx
// Admin → Annual meeting: the page's form, and under it the email that asks everyone to join, which is made from what
// the form has saved.
import { useState } from 'react'
import { MeetingDetailsPanel } from '@/areas/admin/components/MeetingDetailsPanel'
import { MeetingEmailPanel } from '@/areas/admin/components/MeetingEmailPanel'

export function MeetingSection() {
  const [saves, setSaves] = useState(0)
  return (
    <div className="space-y-6">
      <MeetingDetailsPanel onSaved={() => setSaves((n) => n + 1)} />
      <MeetingEmailPanel key={saves} />
    </div>
  )
}
