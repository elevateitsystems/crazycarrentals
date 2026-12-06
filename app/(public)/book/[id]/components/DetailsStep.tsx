import { RESIDENTIAL_ADDRESS_MAX, type StepProps } from "@/lib/booking";
import { Notice } from "@/components/Feedback";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useBookingExtras } from "@/hooks/use-time-slots";
import { transferHoursText, transferOffered, transferPriceLabel, withinTransferHours } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import FormField from "./FormField";
import InfoNote from "./InfoNote";
import StepCard from "./StepCard";

type Props = StepProps & {
  /** Set when the airport transfer was removed because the pickup time is outside its hours. */
  transferNotice?: string | null;
};

export default function DetailsStep({ data, update, onNext, onBack, transferNotice }: Props) {
  const { data: catalog } = useBookingExtras();
  const transfer = catalog?.airportShuttle;
  const showTransfer = transferOffered(transfer);
  const inHours = withinTransferHours(transfer, data.pickupTime);
  const hours = transferHoursText(transfer);
  const price = transferPriceLabel(transfer?.price);

  return (
    <StepCard
      title="Your details"
      description="Enter your contact information for the booking confirmation."
      onSubmit={onNext}
      onBack={onBack}
    >
      <div className="grid gap-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField
            id="firstName"
            label="First name"
            placeholder="Sarah"
            required
            value={data.firstName}
            onChange={(e) => update({ firstName: e.target.value })}
          />
          <FormField
            id="lastName"
            label="Last name"
            placeholder="Mitchell"
            required
            value={data.lastName}
            onChange={(e) => update({ lastName: e.target.value })}
          />
          <FormField
            id="residentialAddress"
            label="Residential address"
            placeholder="12 Example St, Launceston TAS 7250"
            autoComplete="street-address"
            required
            maxLength={RESIDENTIAL_ADDRESS_MAX}
            wrapperClassName="sm:col-span-2"
            value={data.residentialAddress}
            onChange={(e) => update({ residentialAddress: e.target.value })}
          />
        </div>
        <FormField
          id="email"
          label="Email address"
          type="email"
          placeholder="sarah@example.com"
          required
          value={data.email}
          onChange={(e) => update({ email: e.target.value })}
        />
        <FormField
          id="phone"
          label="Phone number"
          type="tel"
          placeholder="04XX XXX XXX"
          required
          value={data.phone}
          onChange={(e) => update({ phone: e.target.value })}
        />

        <InfoNote>
          Your information is secure and will only be used to manage your booking. We do not share your data with
          third parties.
        </InfoNote>

        {showTransfer && (
          <div className={cn("mt-2 flex items-center justify-between gap-4 rounded-2xl border border-border bg-muted/30 p-5", !inHours && "opacity-75")}>
            <div className="flex flex-col gap-1">
              <Label htmlFor="airportShuttle" className="text-base font-semibold">
                {transfer.name ?? "Airport transfer"}
              </Label>
              {transfer.description && <span className="text-sm text-muted-foreground">{transfer.description}</span>}
              {hours && (
                <span id="airportShuttle-hours" className={cn("text-sm", inHours ? "text-muted-foreground" : "font-medium text-destructive")}>
                  {inHours ? hours : `Not available for a ${data.pickupTime} pickup. ${hours}.`}
                </span>
              )}
              {price && <span className="text-sm font-semibold text-foreground">{price}</span>}
            </div>
            <Switch
              id="airportShuttle"
              checked={data.airportShuttle}
              disabled={!inHours}
              aria-describedby={hours ? "airportShuttle-hours" : undefined}
              onCheckedChange={(checked) => update({ airportShuttle: checked })}
            />
          </div>
        )}
        {transferNotice && <Notice kind="info">{transferNotice}</Notice>}
      </div>
    </StepCard>
  );
}
