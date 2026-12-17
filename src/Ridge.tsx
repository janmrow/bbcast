export function BrandRidge() {
  return (
    <svg
      className="brand-ridge"
      viewBox="0 0 32 22"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 18 10 6l8 12" />
      <path d="M15 14 21.5 4 30 18h-6.5" />
    </svg>
  );
}

export function Hillside() {
  return (
    <svg
      className="ridge"
      viewBox="0 0 360 44"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="ridge-far"
        d="M0 28C18 23 32 18 48 15c14-2 24-6 36-7 14-2 24 4 40 8 16 4 34 4 52 1 18-3 36-9 56-10 16-1 32 5 50 8 18 3 38 1 58 0 8 0 14 1 20 2v27H0Z"
      />
      <path
        className="ridge-mid"
        d="M0 21c20-4 38-10 58-10 18 0 34 8 54 11 20 3 40-4 62-9 20-5 40-3 60 3 20 6 42 4 64-1 18-4 36-5 50-2l12 2v29H0Z"
      />
      <path
        className="ridge-near"
        d="M0 31c20-3 34-8 52-8 20 0 36 7 56 9 20 2 40-5 62-10 20-4 40-2 62 5 20 6 42 8 64 4 20-3 40-8 56-6l8 1v18H0Z"
      />
    </svg>
  );
}
