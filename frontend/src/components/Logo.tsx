/** Pattikonda mark: a tomato (for the market) with a hill (konda) inside it.
 *  Replace public/favicon.svg and this component together to change the logo. */
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false" className="logo">
      <path d="M32 14c-13.8 0-25 10-25 23.5S18.2 60 32 60s25-9 25-22.5S45.8 14 32 14z" fill="#C23B22" />
      <path d="M10.5 46.5 22 34l7 7 9-11 15.5 16.2A25.6 25.6 0 0 1 32 60c-9.6 0-17.8-5.4-21.5-13.5z" fill="#fff" opacity=".92" />
      <path d="M32 18c-1-4.6-4.6-7.6-9.6-8.4 3.4 2.2 5 4.3 5.8 7.3-3.5-1.9-7.3-1.9-11.2 0 4.7.3 8.2 2 10.6 4.6 1.6.2 3.1.3 4.4.3z" fill="#3C7A4A" />
      <path d="M32 18c1-4.6 4.6-7.6 9.6-8.4-3.4 2.2-5 4.3-5.8 7.3 3.5-1.9 7.3-1.9 11.2 0-4.7.3-8.2 2-10.6 4.6-1.6.2-3.1.3-4.4.3z" fill="#3C7A4A" />
      <path d="M30.6 18.5V7.5c0-1.2 2.8-1.2 2.8 0v11z" fill="#2F6B3C" />
    </svg>
  );
}
