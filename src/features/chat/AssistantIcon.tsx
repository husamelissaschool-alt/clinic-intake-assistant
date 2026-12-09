// NEW IN WEEK 5. This file did not exist before.
//
// The assistant's robot: on the card's title and beside every answer, so the nurse can tell at a
// glance which words the model wrote. Drawn as an inline SVG, like the app's other icons, so there
// is no image file to load.
export function AssistantIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {/* antennae */}
      <path d="M15 10.5L13.5 5.5M25 10.5L26.5 5.5" stroke="#8fa6d6" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="13.3" cy="4.8" r="1.5" fill="var(--blue)" />
      <circle cx="26.7" cy="4.8" r="1.5" fill="var(--blue)" />
      {/* headset band and ear cups */}
      <path d="M7.5 20a12.5 12.5 0 0 1 25 0" stroke="#8fa6d6" strokeWidth="1.4" fill="none" />
      <rect x="5.5" y="16.5" width="4.5" height="8" rx="2.2" fill="#c9d8fb" stroke="#8fa6d6" strokeWidth="0.8" />
      <rect x="30" y="16.5" width="4.5" height="8" rx="2.2" fill="#c9d8fb" stroke="#8fa6d6" strokeWidth="0.8" />
      {/* head, visor and eyes */}
      <rect x="9" y="10" width="22" height="17" rx="8" fill="#fff" stroke="#c3cfe6" strokeWidth="0.8" />
      <rect x="12" y="13.8" width="16" height="8.6" rx="4.3" fill="#18213d" />
      <circle cx="16.4" cy="18.1" r="2.3" fill="#4d8bff" />
      <circle cx="23.6" cy="18.1" r="2.3" fill="#4d8bff" />
      <circle cx="17.1" cy="17.4" r="0.7" fill="#fff" />
      <circle cx="24.3" cy="17.4" r="0.7" fill="#fff" />
      {/* body with a medical cross */}
      <rect x="14" y="28.3" width="12" height="10" rx="4.5" fill="#fff" stroke="#c3cfe6" strokeWidth="0.8" />
      <path d="M19.1 30.6h1.8v1.9h1.9v1.8h-1.9v1.9h-1.8v-1.9h-1.9v-1.8h1.9z" fill="var(--blue)" />
    </svg>
  )
}
