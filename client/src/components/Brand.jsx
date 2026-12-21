export default function Brand({ compact = false }) {
  return (
    <span className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={compact ? 'h-5 w-5 shrink-0' : 'h-6 w-6 shrink-0'}
        aria-hidden="true"
      >
        <path
          d="M19 22L10.5 32L19 42"
          stroke="#F4F4F5"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M45 22L53.5 32L45 42"
          stroke="#F4F4F5"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M32 15C32 15 41.5 26.8 41.5 34.5C41.5 39.75 37.25 44 32 44C26.75 44 22.5 39.75 22.5 34.5C22.5 26.8 32 15 32 15Z"
          fill="#FF9933"
        />
      </svg>
      <span>
        codrop<span className="text-saffron-500">.</span>
      </span>
    </span>
  );
}
