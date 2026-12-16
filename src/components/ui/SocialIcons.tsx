// src/components/ui/SocialIcons.tsx
//
// The Facebook and Instagram marks, from one place. FacebookIcon is today's,
// from src/components/ui/FacebookIcon.tsx; InstagramIcon is drawn here.
export { FacebookIcon } from '@/components/ui/FacebookIcon'

export function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.25" />
      <circle cx="17.4" cy="6.6" r="0.6" fill="currentColor" stroke="none" />
    </svg>
  )
}
