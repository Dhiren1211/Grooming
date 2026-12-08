import { ButtonLink } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 px-4 py-24">
      <p className="text-[13px] font-medium text-brass">404</p>
      <h1 className="font-display text-4xl font-medium tracking-tight">We couldn’t find that page</h1>
      <p className="text-ink-muted">It may have moved, or you may not have access to it.</p>
      <div className="flex gap-2">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/search" variant="secondary">Find a barber</ButtonLink>
      </div>
    </div>
  );
}
