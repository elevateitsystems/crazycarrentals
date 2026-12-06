"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { ErrorState, Notice, Spinner } from "@/components/Feedback";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAsync } from "@/hooks/use-async";
import { useBusy } from "@/hooks/use-busy";
import { ApiError } from "@/lib/api/client";
import { adminApi } from "@/lib/api/services";
import type { AdminSettings } from "@/lib/api/types";
import { cancellationSummary } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

type Field = keyof AdminSettings;

/** Everything is edited as text (inputs give strings); converted back to the API's types on save. */
type FormState = Omit<AdminSettings, "airportTransferPrice" | "freeCancellationHours"> & {
  airportTransferPrice: string;
  freeCancellationHours: string;
};

const FIELDS: Field[] = [
  "airportTransferEnabled",
  "airportTransferName",
  "airportTransferPrice",
  "airportTransferDescription",
  "airportTransferStartTime",
  "airportTransferEndTime",
  "freeCancellationHours",
  "cancellationPolicy",
  "termsAcknowledgement",
  "termsAndConditions",
];

const LIMITS = { name: [2, 80], description: 1000, hours: [0, 720], policy: 5000, acknowledgement: [10, 500] } as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Accepts the flat settings object, or one nested under `settings`. */
function readSettings(data: unknown): Partial<AdminSettings> {
  if (!isRecord(data)) return {};
  return (isRecord(data.settings) ? data.settings : data) as Partial<AdminSettings>;
}

function toForm(s: Partial<AdminSettings>): FormState {
  return {
    airportTransferEnabled: s.airportTransferEnabled !== false,
    airportTransferName: s.airportTransferName ?? "",
    airportTransferPrice: s.airportTransferPrice == null ? "" : String(s.airportTransferPrice),
    airportTransferDescription: s.airportTransferDescription ?? "",
    airportTransferStartTime: s.airportTransferStartTime ?? "",
    airportTransferEndTime: s.airportTransferEndTime ?? "",
    freeCancellationHours: s.freeCancellationHours == null ? "" : String(s.freeCancellationHours),
    cancellationPolicy: s.cancellationPolicy ?? "",
    termsAcknowledgement: s.termsAcknowledgement ?? "",
    termsAndConditions: s.termsAndConditions ?? "",
  };
}

/** The value as the API expects it. */
function apiValue(form: FormState, field: Field): AdminSettings[Field] {
  if (field === "airportTransferPrice" || field === "freeCancellationHours") return Number(form[field]);
  if (field === "airportTransferEnabled") return form.airportTransferEnabled;
  // Free text keeps the admin's line breaks; only the surrounding whitespace is trimmed.
  return String(form[field]).trim();
}

/** Same rules as the backend, so most mistakes are caught before saving. */
function validate(form: FormState): Partial<Record<Field, string>> {
  const e: Partial<Record<Field, string>> = {};
  const name = form.airportTransferName.trim();
  if (name.length < LIMITS.name[0] || name.length > LIMITS.name[1]) e.airportTransferName = `Enter ${LIMITS.name[0]}–${LIMITS.name[1]} characters.`;

  const price = Number(form.airportTransferPrice);
  if (form.airportTransferPrice.trim() === "" || !Number.isFinite(price) || price < 0) e.airportTransferPrice = "Enter a price of 0 or more (0 = free).";

  if (form.airportTransferDescription.trim().length > LIMITS.description) e.airportTransferDescription = `Keep it to ${LIMITS.description} characters or fewer.`;

  const start = form.airportTransferStartTime;
  const end = form.airportTransferEndTime;
  if (!HHMM.test(start)) e.airportTransferStartTime = "Enter a time as HH:mm (24-hour).";
  if (!HHMM.test(end)) e.airportTransferEndTime = "Enter a time as HH:mm (24-hour).";
  else if (HHMM.test(start) && end <= start) e.airportTransferEndTime = "The end time must be after the start time.";

  const hours = Number(form.freeCancellationHours);
  if (form.freeCancellationHours.trim() === "" || !Number.isInteger(hours) || hours < LIMITS.hours[0] || hours > LIMITS.hours[1]) {
    e.freeCancellationHours = `Enter a whole number from ${LIMITS.hours[0]} to ${LIMITS.hours[1]}.`;
  }

  if (form.cancellationPolicy.trim().length > LIMITS.policy) e.cancellationPolicy = `Keep it to ${LIMITS.policy} characters or fewer.`;

  const ack = form.termsAcknowledgement.trim();
  if (ack.length < LIMITS.acknowledgement[0] || ack.length > LIMITS.acknowledgement[1]) {
    e.termsAcknowledgement = `Enter ${LIMITS.acknowledgement[0]}–${LIMITS.acknowledgement[1]} characters.`;
  }
  return e;
}

/** `400 { errors: [{ field, message }] }` → one message per field. */
function serverFieldErrors(err: unknown): Partial<Record<Field, string>> {
  if (!(err instanceof ApiError) || !isRecord(err.details) || !Array.isArray(err.details.errors)) return {};
  const out: Partial<Record<Field, string>> = {};
  for (const item of err.details.errors) {
    if (isRecord(item) && typeof item.field === "string" && typeof item.message === "string" && (FIELDS as string[]).includes(item.field)) {
      out[item.field as Field] ??= item.message;
    }
  }
  return out;
}

const textareaClass =
  "w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function FieldShell({ id, label, hint, error, count, children }: { id: string; label: string; hint?: React.ReactNode; error?: string; count?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id}>{label}</Label>
        {count && <span className="text-xs tabular-nums text-muted-foreground">{count}</span>}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

function Toast({ text, onClose }: { text: string; onClose: () => void }) {
  // The timer restarts only when the message changes, not on every parent render.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const t = setTimeout(() => close.current(), 4000);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div role="status" className="fixed bottom-6 right-6 z-50 flex max-w-sm items-start gap-3 rounded-xl border border-green-600/30 bg-green-50 px-4 py-3 text-sm text-green-900 shadow-lg">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">{text}</p>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="text-green-900/60 hover:text-green-900">
        <X className="size-4" />
      </button>
    </div>
  );
}

export default function SiteSettingsPage() {
  const settings = useAsync(async () => readSettings((await adminApi.settings()).data), "admin-settings");
  const [run, busy] = useBusy();
  // `saved` is what the server holds; only fields that differ from it are sent.
  const [saved, setSaved] = useState<FormState | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Load the server values into the form once they arrive (state adjusted during render, as elsewhere in the app).
  const [loadedFrom, setLoadedFrom] = useState<Partial<AdminSettings> | null>(null);
  if (settings.data && settings.data !== loadedFrom) {
    setLoadedFrom(settings.data);
    const next = toForm(settings.data);
    setSaved(next);
    setForm(next);
  }

  if (settings.loading && !form) return <Spinner label="Loading site settings…" />;
  if (settings.error && !form) return <ErrorState message={settings.error} onRetry={settings.reload} />;
  if (!form || !saved) return null;

  const changed = FIELDS.filter((f) => form[f] !== saved[f]);
  const set = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm({ ...form, [field]: value });
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  };
  const invalid = (field: Field) => (errors[field] ? { "aria-invalid": true, "aria-describedby": `${field}-error` } : {});

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!changed.length) return setFormError("Nothing has changed yet.");
    const found = validate(form);
    // Only block on fields being saved: a value the server already holds is the server's to judge.
    const blocking = Object.fromEntries(Object.entries(found).filter(([f]) => changed.includes(f as Field) || (f === "airportTransferEndTime" && changed.includes("airportTransferStartTime"))));
    if (Object.keys(blocking).length) {
      setErrors(blocking);
      return setFormError("Please fix the highlighted fields.");
    }
    const body = Object.fromEntries(changed.map((f) => [f, apiValue(form, f)])) as Partial<AdminSettings>;
    void run(async () => {
      try {
        const res = await adminApi.updateSettings(body);
        const fromServer = readSettings(res.data);
        const next = Object.keys(fromServer).length ? toForm({ ...readSettingsFromForm(form), ...fromServer }) : form;
        setSaved(next);
        setForm(next);
        setErrors({});
        setToast(res.message ?? "Site settings saved. New estimates and bookings use them straight away.");
      } catch (err) {
        const fieldErrors = serverFieldErrors(err);
        setErrors(fieldErrors);
        setFormError(Object.keys(fieldErrors).length ? "Please fix the highlighted fields." : err instanceof Error ? err.message : "Could not save the settings.");
      }
    });
  };

  const autoSentence = cancellationSummary(Number.isInteger(Number(form.freeCancellationHours)) && form.freeCancellationHours !== "" ? Number(form.freeCancellationHours) : null);

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Site Settings</h1>
          <p className="mt-2 text-muted-foreground">Airport transfer, cancellation policy and terms shown on the website. Changes apply to new estimates and bookings straight away; existing bookings keep the transfer name and price they were booked with.</p>
        </div>
      </div>

      {formError && <Notice>{formError}</Notice>}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Airport transfer</CardTitle>
          <CardDescription>When switched off, the transfer is hidden from customers everywhere.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <div>
              <Label htmlFor="airportTransferEnabled">Offer airport transfer</Label>
              <p className="text-xs text-muted-foreground">{form.airportTransferEnabled ? "Customers can add it to a booking." : "Hidden from customers."}</p>
            </div>
            <Switch id="airportTransferEnabled" checked={form.airportTransferEnabled} onCheckedChange={(v) => set("airportTransferEnabled", v)} />
          </div>

          <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
            <FieldShell id="airportTransferName" label="Name" error={errors.airportTransferName} count={`${form.airportTransferName.trim().length}/${LIMITS.name[1]}`}>
              <Input id="airportTransferName" maxLength={LIMITS.name[1]} value={form.airportTransferName} onChange={(e) => set("airportTransferName", e.target.value)} {...invalid("airportTransferName")} />
            </FieldShell>
            <FieldShell id="airportTransferPrice" label="Price (AUD)" hint="0 shows as “Free”." error={errors.airportTransferPrice}>
              <Input id="airportTransferPrice" type="number" inputMode="decimal" min="0" step="0.01" value={form.airportTransferPrice} onChange={(e) => set("airportTransferPrice", e.target.value)} {...invalid("airportTransferPrice")} />
            </FieldShell>
          </div>

          <FieldShell id="airportTransferDescription" label="Description" hint="Shown under the option so customers know what the service is." error={errors.airportTransferDescription} count={`${form.airportTransferDescription.trim().length}/${LIMITS.description}`}>
            <textarea id="airportTransferDescription" rows={3} maxLength={LIMITS.description} value={form.airportTransferDescription} onChange={(e) => set("airportTransferDescription", e.target.value)} className={textareaClass} {...invalid("airportTransferDescription")} />
          </FieldShell>

          <div className="grid gap-5 sm:grid-cols-2">
            <FieldShell id="airportTransferStartTime" label="Available from" hint="24-hour time (Tasmanian time)." error={errors.airportTransferStartTime}>
              <Input id="airportTransferStartTime" type="time" step={60} value={form.airportTransferStartTime} onChange={(e) => set("airportTransferStartTime", e.target.value)} {...invalid("airportTransferStartTime")} />
            </FieldShell>
            <FieldShell id="airportTransferEndTime" label="Available until" hint="Must be after the start time." error={errors.airportTransferEndTime}>
              <Input id="airportTransferEndTime" type="time" step={60} value={form.airportTransferEndTime} onChange={(e) => set("airportTransferEndTime", e.target.value)} {...invalid("airportTransferEndTime")} />
            </FieldShell>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cancellation</CardTitle>
          <CardDescription>Shown at checkout, on the booking confirmation and on the manage-booking page.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="max-w-xs">
            <FieldShell id="freeCancellationHours" label="Free cancellation window (hours before pickup)" hint="Whole number, 0–720." error={errors.freeCancellationHours}>
              <Input id="freeCancellationHours" type="number" inputMode="numeric" min={LIMITS.hours[0]} max={LIMITS.hours[1]} step={1} value={form.freeCancellationHours} onChange={(e) => set("freeCancellationHours", e.target.value)} {...invalid("freeCancellationHours")} />
            </FieldShell>
          </div>
          <FieldShell
            id="cancellationPolicy"
            label="Cancellation policy"
            hint={autoSentence ? <>Leave empty to use the automatic sentence: “{autoSentence}”</> : "Leave empty to use the automatic sentence built from the hours."}
            error={errors.cancellationPolicy}
            count={`${form.cancellationPolicy.trim().length}/${LIMITS.policy}`}
          >
            <textarea id="cancellationPolicy" rows={5} maxLength={LIMITS.policy} value={form.cancellationPolicy} onChange={(e) => set("cancellationPolicy", e.target.value)} className={textareaClass} {...invalid("cancellationPolicy")} />
          </FieldShell>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Terms and Conditions</CardTitle>
          <CardDescription>Plain text: line breaks are kept. While the terms are empty, the website shows its current built-in terms.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <FieldShell
            id="termsAcknowledgement"
            label="Checkout tick-box sentence"
            hint="The words “Terms and Conditions” in it link to the terms page."
            error={errors.termsAcknowledgement}
            count={`${form.termsAcknowledgement.trim().length}/${LIMITS.acknowledgement[1]}`}
          >
            <Input id="termsAcknowledgement" maxLength={LIMITS.acknowledgement[1]} value={form.termsAcknowledgement} onChange={(e) => set("termsAcknowledgement", e.target.value)} {...invalid("termsAcknowledgement")} />
          </FieldShell>
          <FieldShell id="termsAndConditions" label="Terms and Conditions" error={errors.termsAndConditions}>
            <textarea id="termsAndConditions" rows={18} value={form.termsAndConditions} onChange={(e) => set("termsAndConditions", e.target.value)} className={cn(textareaClass, "font-mono text-[13px] leading-6")} {...invalid("termsAndConditions")} />
          </FieldShell>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-end gap-3 border-t bg-background/95 px-1 py-4 backdrop-blur">
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
          {changed.length ? `${changed.length} unsaved ${changed.length === 1 ? "change" : "changes"}` : "All changes saved"}
        </p>
        <Button
          type="button"
          variant="outline"
          disabled={!changed.length || busy}
          onClick={() => {
            setForm(saved);
            setErrors({});
            setFormError(null);
          }}
        >
          Discard changes
        </Button>
        <Button type="submit" loading={busy} disabled={!changed.length}>
          {busy ? "Saving…" : "Save settings"}
        </Button>
      </div>

      {toast && <Toast text={toast} onClose={() => setToast(null)} />}
    </form>
  );
}

/** The form as API values, so a partial PATCH response can be merged over it. */
function readSettingsFromForm(form: FormState): Partial<AdminSettings> {
  return Object.fromEntries(FIELDS.map((f) => [f, apiValue(form, f)])) as Partial<AdminSettings>;
}
