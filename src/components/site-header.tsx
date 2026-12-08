import Link from "next/link";
import { currentUser, membershipsOf } from "@/lib/auth";
import { all } from "@/lib/db";
import { BRAND } from "@/lib/brand";
import { signOut } from "@/app/actions/auth";
import { NavLink } from "./nav-link";
import { buttonClass, cx } from "./ui";

/** The Tonsor symbol (logo concept B, "the fade": a T whose stem fades out in bars). Source: public/brand. */
function Mark({ className = "fill-ink" }: { className?: string }) {
  return (
    <svg viewBox="24 32 208 178" aria-hidden="true" className={cx("h-6 w-auto", className)}>
      <path d="M32 40 H224 V88 H156 V128 H100 V88 H32 Z M100 140 H156 V160 H100 Z M100 172 H156 V184 H100 Z M100 196 H156 V202 H100 Z" />
    </svg>
  );
}

export function Logo({ inverse = false }: { inverse?: boolean }) {
  // A plain <a>: "/" is the static marketing page, not a React route.
  return (
    <a href="/" className="inline-flex items-center gap-2.5 rounded-lg" aria-label={`${BRAND} home`}>
      <Mark className={inverse ? "fill-ivory" : "fill-ink"} />
      <span translate="no" className={cx("font-display text-[26px] font-semibold leading-none tracking-[-0.01em]", inverse ? "text-ivory" : "text-ink")}>
        {BRAND}
      </span>
    </a>
  );
}

const WRAP = "mx-auto w-[min(100%-48px,1280px)] max-sm:w-[calc(100%-40px)]";
const PLAIN = "inline-flex min-h-11 items-center px-3 text-[15px] font-medium text-ivory/75 transition-colors hover:text-ivory";

/** Static shell shown while the signed-in state streams in. */
export function HeaderFallback() {
  return (
    <header className="sticky top-0 z-40 border-b border-ivory/10 bg-ink">
      <div className={cx(WRAP, "flex h-[72px] items-center")}>
        <Logo inverse />
      </div>
    </header>
  );
}

export async function SiteHeader() {
  const user = await currentUser();
  const isMember = user ? membershipsOf(user.id).length > 0 : false;
  const unread = user
    ? (all<{ n: number }>(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL`, user.id)[0]?.n ?? 0)
    : 0;
  const third = isMember ? { href: "/studio", label: "Studio" } : { href: "/for-shops", label: "For shops" };
  const initial = user?.name.trim()[0]?.toUpperCase() ?? "";

  return (
    <header className="sticky top-0 z-40 border-b border-ivory/10 bg-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-ivory focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      <div className={cx(WRAP, "flex h-[72px] items-center gap-10")}>
        <Logo inverse />
        <nav aria-label="Main" className="hidden items-center md:flex">
          <NavLink href="/search">Find a barber</NavLink>
          <NavLink href="/consult">Consultation</NavLink>
          <NavLink href="/pricing">Pricing</NavLink>
          <NavLink href={third.href}>{third.label}</NavLink>
          {user?.isPlatformAdmin && <NavLink href="/admin">Admin</NavLink>}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          {user ? (
            <>
              <Link
                href="/me"
                className="group inline-flex min-h-11 items-center gap-2.5 rounded-full py-1 pl-1 pr-3 text-[15px] font-medium text-ivory transition-colors hover:bg-ivory/10"
                aria-label={unread > 0 ? `Your account, ${unread} unread updates` : "Your account"}
              >
                <span aria-hidden="true" className="relative inline-flex size-9 items-center justify-center rounded-full bg-ivory font-display text-lg font-semibold text-ink">
                  {initial}
                  {unread > 0 && <span className="absolute -right-0.5 -top-0.5 size-3 rounded-full border-2 border-ink bg-brass-light" />}
                </span>
                <span className="hidden max-w-32 truncate sm:inline">{user.name.split(" ")[0]}</span>
              </Link>
              <form action={signOut}>
                <button className={cx(PLAIN, "cursor-pointer")}>Sign out</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login" className={cx(PLAIN, "max-sm:hidden")}>Sign in</Link>
              <Link href="/search" className={cx(buttonClass({ variant: "gold" }), "ml-2")}>
                Book a haircut
              </Link>
            </>
          )}
        </div>
      </div>
      <nav aria-label="Main mobile" className="flex gap-1 overflow-x-auto border-t border-ivory/10 px-4 py-1.5 md:hidden">
        <NavLink mobile href="/search">Find a barber</NavLink>
        <NavLink mobile href="/consult">Consultation</NavLink>
        <NavLink mobile href="/pricing">Pricing</NavLink>
        <NavLink mobile href={third.href}>{third.label}</NavLink>
        {user?.isPlatformAdmin && <NavLink mobile href="/admin">Admin</NavLink>}
        {!user && <NavLink mobile href="/login">Sign in</NavLink>}
      </nav>
    </header>
  );
}

const FOOT_LINK = "inline-flex min-h-9 items-center text-ivory/70 transition-colors hover:text-ivory";

/** The footer for working screens: one quiet line. */
export function SlimFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className={cx(WRAP, "flex flex-wrap items-center justify-between gap-3 py-6 text-[13px] text-ink-muted")}>
        <span className="inline-flex items-center gap-2"><Mark className="h-4 w-auto fill-ink-muted" />© 2026 {BRAND}</span>
        <span className="flex gap-5">
          <Link href="/privacy" className="inline-flex min-h-9 items-center hover:text-ink">Privacy</Link>
          <Link href="/for-shops" className="inline-flex min-h-9 items-center hover:text-ink">Shop tools</Link>
        </span>
      </div>
    </footer>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-ivory">
      <div className={cx(WRAP, "grid gap-12 py-20 text-[15px] md:grid-cols-[1.6fr_1fr_1fr_1fr]")}>
        <div className="flex flex-col gap-6">
          <Logo inverse />
          <p className="max-w-sm font-display text-[28px] leading-[1.15] text-ivory/90">Barber booking with clear prices.</p>
          <Link href="/search" className={cx(buttonClass({ variant: "gold" }), "self-start")}>Book a haircut</Link>
        </div>
        <div className="flex flex-col gap-1">
          <p className="mb-2 text-[13px] font-medium tracking-[0.02em] text-brass-light">Customers</p>
          <Link href="/search" className={FOOT_LINK}>Find a barber</Link>
          <Link href="/consult" className={FOOT_LINK}>Style consultation</Link>
          <Link href="/how-prices-work" className={FOOT_LINK}>How prices work</Link>
          <Link href="/me" className={FOOT_LINK}>Your bookings</Link>
          <Link href="/me/messages" className={FOOT_LINK}>Messages</Link>
        </div>
        <div className="flex flex-col gap-1">
          <p className="mb-2 text-[13px] font-medium tracking-[0.02em] text-brass-light">Barbershops</p>
          <Link href="/for-shops" className={FOOT_LINK}>Shop tools</Link>
          <Link href="/for-shops/start" className={FOOT_LINK}>List your shop</Link>
          <Link href="/pricing" className={FOOT_LINK}>Pricing</Link>
          <Link href="/studio" className={FOOT_LINK}>Studio sign in</Link>
        </div>
        <div className="flex flex-col gap-1">
          <p className="mb-2 text-[13px] font-medium tracking-[0.02em] text-brass-light">Trust</p>
          <Link href="/privacy" className={FOOT_LINK}>Privacy and photos</Link>
          <Link href="/me/privacy" className={FOOT_LINK}>Your data</Link>
          <Link href="/support" className={FOOT_LINK}>Help & support</Link>
        </div>
      </div>
      {/* The name in spaced capitals, edge to edge on the content lines, as the landing page's close. */}
      <div className={WRAP} aria-hidden="true">
        <p className="flex justify-between pb-10 font-display text-[clamp(48px,15.6vw,224px)] font-medium uppercase leading-[0.86] text-ivory">
          {BRAND.split("").map((letter, i) => <span key={i}>{letter}</span>)}
        </p>
      </div>
      <div className="border-t border-ivory/10">
        <div className={cx(WRAP, "flex flex-wrap justify-between gap-2 py-6 text-[13px] text-ivory/60")}>
          <span>© 2026 {BRAND}</span>
          <a href="/credits.html" className="transition-colors hover:text-ivory">Photographs via Wikimedia Commons</a>
        </div>
      </div>
    </footer>
  );
}
