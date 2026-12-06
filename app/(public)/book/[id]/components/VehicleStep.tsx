import CarImage from "@/components/CarImage";
import Link from "next/link";
import type { Car } from "@/components/CarCard";
import type { StepProps } from "@/lib/booking";
import { Notice } from "@/components/Feedback";
import { slotLabel, useTimeSlots } from "@/hooks/use-time-slots";
import FormField, { inputStyles } from "./FormField";
import StepCard from "./StepCard";

type Props = StepProps & {
  car: Car;
  unavailable?: string | null;
  /** Set when the airport transfer was removed because the new pickup time is outside its hours. */
  transferNotice?: string | null;
};

export default function VehicleStep({ car, data, update, onNext, unavailable, transferNotice }: Props) {
  const { pickupTimes, returnTimes } = useTimeSlots();
  const lockedReturn = data.sameReturnTime;
  const timeSelect = (id: "pickupTime" | "returnTime") => {
    const locked = id === "returnTime" && lockedReturn;
    const options = id === "pickupTime" ? pickupTimes : returnTimes;
    // A locked return time mirrors the pickup time, even if the return list doesn't contain it.
    const shown = locked && data.pickupTime && !options.includes(data.pickupTime) ? [data.pickupTime, ...options] : options;
    return (
      <select
        id={id}
        name={id}
        required
        disabled={locked}
        aria-describedby={locked ? "sameReturnTime-hint" : undefined}
        value={data[id]}
        onChange={(e) => update({ [id]: e.target.value })}
        className={`${inputStyles} w-full border disabled:cursor-not-allowed disabled:opacity-70`}
      >
        <option value="" disabled>
          Select time
        </option>
        {shown.map((t) => (
          <option key={t} value={t}>
            {slotLabel(t)}
          </option>
        ))}
      </select>
    );
  };
  const specs = [
    { label: "Seats", value: car.seats },
    { label: "Trans.", value: car.transmission === "Automatic" ? "Auto" : car.transmission },
    { label: "Fuel", value: car.fuel },
    { label: "Doors", value: car.doors },
  ];

  return (
    <StepCard
      title="Confirm your vehicle"
      description="Review your selected vehicle and set your rental dates."
      backHref="/fleet"
      backLabel="Back to Fleet"
      onSubmit={onNext}
      nextDisabled={Boolean(unavailable)}
      error={unavailable}
    >
      <div className="grid overflow-hidden rounded-2xl border-2 border-primary bg-card sm:grid-cols-[1fr_1.6fr]">
        <div className="relative h-52 sm:h-auto sm:min-h-56">
          <CarImage src={car.image} alt={car.name} />
        </div>
        <div className="p-6">
          <span className="inline-block rounded bg-primary/15 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
            Selected vehicle
          </span>
          <h3 className="mt-3 text-2xl font-bold tracking-tight text-foreground">{car.name}</h3>

          <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-3">
            {specs.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</dt>
                <dd className="mt-1 text-base font-semibold text-foreground">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="mt-5 text-sm text-muted-foreground">
            From <span className="text-4xl font-bold tracking-tight text-foreground">${car.price}</span>/day
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-muted/50 p-6">
        <h3 className="text-lg font-semibold text-foreground">Rental details</h3>

        <div className="mt-5 grid gap-x-4 gap-y-5 sm:grid-cols-2">
          <FormField
            id="pickupLocation"
            label="Pickup location"
            required
            wrapperClassName="sm:col-span-2"
            value={data.pickupLocation}
            onChange={(e) => update({ pickupLocation: e.target.value })}
          />
          <FormField
            id="returnLocation"
            label="Return location"
            wrapperClassName="sm:col-span-2"
            placeholder="Same as pickup"
            value={data.returnLocation}
            onChange={(e) => update({ returnLocation: e.target.value })}
          />
          <FormField
            id="pickupDate"
            label="Pickup date"
            type="date"
            required
            min={new Date().toISOString().slice(0, 10)}
            value={data.pickupDate}
            onChange={(e) => update({ pickupDate: e.target.value })}
          />
          <FormField id="pickupTime" label="Pickup time">
            {timeSelect("pickupTime")}
          </FormField>
          <FormField
            id="returnDate"
            label="Return date"
            type="date"
            required
            min={data.pickupDate}
            value={data.returnDate}
            onChange={(e) => update({ returnDate: e.target.value })}
          />
          <FormField id="returnTime" label="Return time">
            {timeSelect("returnTime")}
            <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={lockedReturn}
                onChange={(e) => update({ sameReturnTime: e.target.checked })}
                className="size-4 accent-[#4f9a0e]"
              />
              Return at the same time
            </label>
            {lockedReturn && (
              <p id="sameReturnTime-hint" className="text-xs text-muted-foreground">
                Return time follows your pickup time.
              </p>
            )}
          </FormField>
        </div>
        {transferNotice && (
          <Notice kind="info" className="mt-5">
            {transferNotice}
          </Notice>
        )}
      </div>

      <Link
        href="/fleet"
        className="mt-5 inline-block text-sm font-medium text-muted-foreground transition hover:text-foreground"
      >
        ← Change vehicle
      </Link>
    </StepCard>
  );
}
