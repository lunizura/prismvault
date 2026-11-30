type IconProps = {
  className?: string;
};

export function PrismLogoIcon({ className = 'w-6 h-6' }: IconProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <polygon
        points="14,2 25,21 3,21"
        stroke="#fbbf24"
        strokeWidth="2"
        fill="#151c2a"
      />
      <line x1="1" y1="15" x2="10.5" y2="15" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" />
      <line x1="17.5" y1="13" x2="27" y2="8.5" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
      <line x1="17.5" y1="16" x2="27" y2="19.5" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
      <circle cx="14" cy="14.5" r="2.2" fill="#fef3c7" />
    </svg>
  );
}

export function SoundOnIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 7.5H6.8L11 4V16L6.8 12.5H3.5V7.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M14 7.2C15.1 8.4 15.1 11.6 14 12.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M16.2 5C18.2 7.5 18.2 12.5 16.2 15"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SoundOffIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 7.5H6.8L11 4V16L6.8 12.5H3.5V7.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 7.5L17.5 12.5M17.5 7.5L13.5 12.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function UndoIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M7.5 5.5L3.5 9L7.5 12.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 9H12.2C14.7 9 16.5 10.6 16.5 12.8C16.5 14.7 15 16 13 16H10"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ResetIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 4.5V8.5H8.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5.2 8.2A6 6 0 1 1 5.5 13.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TrophyIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M6 3.5H14V8.5C14 10.9 12.2 12.8 10 12.8C7.8 12.8 6 10.9 6 8.5V3.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M6 5.5H3.5V7.5C3.5 9.1 4.6 10.2 6 10.4M14 5.5H16.5V7.5C16.5 9.1 15.4 10.2 14 10.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M10 12.8V16M7 16.5H13"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HelpIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="7.2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M8.1 7.8C8.3 6.7 9.1 6.1 10.2 6.1C11.4 6.1 12.2 6.8 12.2 7.8C12.2 8.7 11.6 9.2 10.8 9.7C10.2 10.1 10 10.5 10 11.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="10" cy="13.8" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function ShareCommentIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 4.5H16.5V13.2H8.2L4.8 16.2V13.2H3.5V4.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M7 8.5H13M7 10.8H11"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CopyIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="7" width="9.5" height="9.5" rx="1.8" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M13 7V5.2C13 4.3 12.3 3.5 11.3 3.5H5.2C4.3 3.5 3.5 4.3 3.5 5.2V11.3C3.5 12.3 4.3 13 5.2 13H7"
        stroke="currentColor"
        strokeWidth="1.7"
      />
    </svg>
  );
}

export function CheckIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.5 10.5L8.3 14.2L15.8 6.2"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CloseIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.5 5.5L14.5 14.5M14.5 5.5L5.5 14.5"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FlameIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10.5 2.5C11.4 5.5 15 7.4 15 11.4C15 14.6 12.8 17 10 17C7.2 17 5 14.6 5 11.5C5 9.2 6.3 7.5 7.5 6.4C7.4 8.2 8.2 9.1 9.1 9.2C8.7 6.8 9.2 4.3 10.5 2.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HintBulbIcon({ className = 'w-4 h-4' }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 3C7.2 3 5.2 5 5.2 7.6C5.2 9.4 6.2 10.7 7.3 11.7C7.7 12.1 8 12.7 8 13.4H12C12 12.7 12.3 12.1 12.7 11.7C13.8 10.7 14.8 9.4 14.8 7.6C14.8 5 12.8 3 10 3Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M8.2 16H11.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
