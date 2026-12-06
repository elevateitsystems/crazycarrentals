import type { Metadata } from "next";
import PageHeader from "@/components/PageHeader";
import RichText from "@/components/RichText";
import { API_URL } from "@/lib/api/config";
import type { PublicSettings, TermsSettings } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { termsMarkdown } from "@/lib/legal/terms";
import { sectionHeadings } from "@/lib/rich-text";

export const metadata: Metadata = {
  title: "Terms and Conditions | TasDrive Rentals",
  description: "The terms and conditions that apply to every TasDrive Rentals vehicle hire.",
};

// How often the page re-checks the admin's terms (Admin → Site Settings).
const TERMS_REVALIDATE_SECONDS = 60;

/** The admin-managed terms, or null when the backend can't be reached or doesn't serve settings yet. */
async function loadTerms(): Promise<TermsSettings | null> {
  try {
    const res = await fetch(`${API_URL}/settings`, { next: { revalidate: TERMS_REVALIDATE_SECONDS } });
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: PublicSettings };
    return body.data?.terms ?? null;
  } catch {
    return null;
  }
}

const fallbackSections = sectionHeadings(termsMarkdown);

export default async function TermsPage() {
  const terms = await loadTerms();
  // Until the client enters their own terms, the static copy is shown.
  const content = terms?.content?.trim();

  return (
    <>
      <PageHeader
        badge="Legal"
        title="Terms and"
        highlight="Conditions."
        description="The terms that apply to every TasDrive Rentals vehicle hire. Please read them before you book."
      />

      <section className="bg-background py-14">
        {content ? (
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
            {terms?.updatedAt && <p className="mb-6 text-sm text-muted-foreground">Last updated {formatDate(terms.updatedAt)}</p>}
            {/* Plain text from the admin: rendered as text (never HTML), with its line breaks kept. */}
            <article className="whitespace-pre-line break-words text-[14.5px] leading-7 text-muted-foreground">{content}</article>
          </div>
        ) : (
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[17rem_1fr] lg:px-8">
            <nav aria-label="Terms and Conditions sections" className="lg:sticky lg:top-28 lg:self-start">
              <details className="rounded-2xl border border-border bg-card p-4 open:pb-3 lg:open:pb-4" open>
                <summary className="cursor-pointer text-sm font-semibold text-foreground lg:pointer-events-none lg:list-none">Contents</summary>
                <ol className="mt-3 max-h-[60vh] space-y-1 overflow-y-auto text-[13px]">
                  {fallbackSections.map((s) => (
                    <li key={s.id}>
                      <a href={`#${s.id}`} className="block rounded-md px-2 py-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                        {s.text}
                      </a>
                    </li>
                  ))}
                </ol>
              </details>
            </nav>

            <article className="min-w-0 max-w-3xl">
              <RichText source={termsMarkdown} />
            </article>
          </div>
        )}
      </section>
    </>
  );
}
