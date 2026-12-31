"use client";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M6 8V3h12v5M6 17H3v-7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v7h-3" />
        <path d="M6 14h12v7H6zM16 11h2" />
      </svg>
      <span>Print<span className="print-label"> / Save PDF</span></span>
    </button>
  );
}

export function SignOut() {
  return (
    <form method="post" action="/logout" onSubmit={() => {
      try { sessionStorage.removeItem("mousetrap:unsaved-draft"); } catch {}
    }}>
      <button type="submit">Sign out</button>
    </form>
  );
}
