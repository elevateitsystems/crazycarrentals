"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import BrandLoader from "@/components/BrandLoader";
import { ErrorState } from "@/components/Feedback";
import { useAsync } from "@/hooks/use-async";
import { useBookingExtras } from "@/hooks/use-time-slots";
import { ApiError } from "@/lib/api/client";
import { bookingsApi, carsApi } from "@/lib/api/services";
import type { Booking } from "@/lib/api/types";
import { useAuth } from "@/lib/auth";
import { toCar } from "@/lib/cars";
import {
  initialBooking,
  LAST_STEP,
  paymentOption,
  readEstimate,
  RESIDENTIAL_ADDRESS_MAX,
  SOLD_OUT_MESSAGE,
  toCreateInput,
  toTripInput,
  type BookingData,
  type Estimate,
} from "@/lib/booking";
import { transferAvailableAt, transferOffered, transferUnavailableText } from "@/lib/site-settings";
import BookingStepper from "./BookingStepper";
import OrderSummary from "./OrderSummary";
import VehicleStep from "./VehicleStep";
import ExtrasStep from "./ExtrasStep";
import DetailsStep from "./DetailsStep";
import PaymentStep from "./PaymentStep";
import ConfirmationStep from "./ConfirmationStep";
import CardPayment from "./CardPayment";

export default function BookingFlow({ carId }: { carId: string }) {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const availabilityQuery = {
    pickupDate: searchParams.get("pickupDate") ?? undefined,
    pickupTime: searchParams.get("pickupTime") ?? undefined,
    returnDate: searchParams.get("returnDate") ?? undefined,
    returnTime: searchParams.get("returnTime") ?? undefined,
    pickupLocation: searchParams.get("pickupLocation") ?? undefined,
    age: searchParams.get("age") ?? undefined,
  };
  const carState = useAsync(async () => (await carsApi.get(carId, availabilityQuery)).data, `${carId}:${searchParams.toString()}`);

  const [step, setStep] = useState(1);
  const [data, setData] = useState<BookingData>(() => initialBooking(searchParams));
  const [booking, setBooking] = useState<Booking | null>(null);
  // A PAY_NOW booking the backend is holding while the customer pays by card.
  const [hold, setHold] = useState<{ booking: Booking; clientSecret: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [estimatedKey, setEstimatedKey] = useState<string | null>(null);
  const [estimating, setEstimating] = useState(false);
  const [estimateError, setEstimateError] = useState<string | null>(null);
  const [estimateErrorKey, setEstimateErrorKey] = useState<string | null>(null);

  // "Return at the same time" keeps the return time equal to the pickup time, whichever of the two changes.
  const update = (patch: Partial<BookingData>) =>
    setData((prev) => {
      const next = { ...prev, ...patch };
      return next.sameReturnTime ? { ...next, returnTime: next.pickupTime } : next;
    });

  // Airport transfer: admin-managed, so it can be switched off or limited to certain pickup hours.
  // Never send airportShuttle: true for a transfer that is off or outside its hours.
  const catalog = useBookingExtras();
  const catalogReady = !catalog.loading;
  const transfer = catalog.data?.airportShuttle;
  const [transferNotice, setTransferNotice] = useState<string | null>(null);
  if (catalogReady && data.airportShuttle && !transferAvailableAt(transfer, data.pickupTime)) {
    // Adjusted during render (as with the prefill below), so no estimate is ever sent with the stale choice.
    setData((prev) => ({ ...prev, airportShuttle: false }));
    if (transferOffered(transfer)) setTransferNotice(`${transferUnavailableText(transfer)} It has been removed from your booking.`);
  }
  if (transferNotice && data.airportShuttle) setTransferNotice(null);

  // Prefill contact details once for a signed-in customer, without overwriting what they typed.
  // (State adjusted during render, which React supports for deriving state from props/context.)
  const [prefilled, setPrefilled] = useState(false);
  if (user && !prefilled) {
    setPrefilled(true);
    const [first = "", ...rest] = (user.name ?? "").split(" ");
    setData((prev) => ({
      ...prev,
      firstName: prev.firstName || first,
      lastName: prev.lastName || rest.join(" "),
      email: prev.email || user.email || "",
      phone: prev.phone || user.phoneNumber || "",
      residentialAddress: prev.residentialAddress || user.address || "",
    }));
  }

  // Server-side price estimate: re-run (debounced) whenever something that affects the price changes.
  const { pickupDate, pickupTime, returnDate, returnTime, extras, airportShuttle, paymentTiming } = data;
  const hasDates = Boolean(pickupDate && pickupTime && returnDate && returnTime);
  // Wait for the transfer settings so an off or out-of-hours transfer is dropped before the first estimate.
  const canEstimate = hasDates && catalogReady;
  const estimateKey = JSON.stringify([pickupDate, pickupTime, returnDate, returnTime, extras, airportShuttle, paymentTiming]);
  useEffect(() => {
    if (!canEstimate) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setEstimating(true);
      setEstimateError(null);
      setEstimateErrorKey(null);
      try {
        const res = await bookingsApi.estimate({ ...toTripInput(carId, data), paymentOption: paymentOption(data) });
        if (!cancelled) {
          setEstimate(readEstimate(res.data));
          setEstimatedKey(estimateKey);
        }
      } catch (err) {
        if (!cancelled) {
          setEstimate(null);
          setEstimateError(err instanceof Error ? err.message : "Could not calculate the price.");
          setEstimateErrorKey(estimateKey);
        }
      } finally {
        if (!cancelled) setEstimating(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // `data` is intentionally summarised by estimateKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carId, canEstimate, estimateKey]);

  const currentEstimate = estimatedKey === estimateKey ? estimate : null;
  const currentEstimateError = estimateErrorKey === estimateKey ? estimateError : null;
  const estimateReady = Boolean(currentEstimate && !estimating);

  const go = (to: number) => {
    setStep(to);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const onNext = () => go(Math.min(step + 1, LAST_STEP));
  const onBack = () => go(Math.max(step - 1, 1));

  const submit = async () => {
    const validEmail = /^\S+@\S+\.\S+$/.test(data.email);
    const validPhone = data.phone.trim().length >= 6;
    const address = data.residentialAddress.trim();
    if (!data.firstName.trim() || !data.lastName.trim() || !validEmail || !validPhone || !address || !data.pickupLocation.trim() || !(data.returnLocation || data.pickupLocation).trim() || !data.pickupTime || !data.returnTime || !data.acceptedTerms) {
      setSubmitError("Please complete all renter details (including your residential address), locations, dates, times, and accept the terms before continuing.");
      return;
    }
    if (address.length > RESIDENTIAL_ADDRESS_MAX) {
      setSubmitError(`Your residential address must be ${RESIDENTIAL_ADDRESS_MAX} characters or fewer.`);
      return;
    }
    if (!estimateReady || !currentEstimate) {
      setSubmitError("Please wait for the latest availability and price check to finish.");
      return;
    }
    if (!currentEstimate.available) {
      setSubmitError(currentEstimate.unavailableReason ?? "This vehicle is not available for these dates.");
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setNeedsLogin(false);
    try {
      const res = await bookingsApi.create(toCreateInput(carId, data));
      const created = res.data;
      if (paymentOption(data) === "PAY_NOW") {
        if (!created?.clientSecret) throw new Error("The server created the booking but did not start a card payment. Please contact us.");
        setHold({ booking: created, clientSecret: created.clientSecret });
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setBooking(created);
        go(LAST_STEP);
      }
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) setNeedsLogin(true);
      setSubmitError(err instanceof Error ? err.message : "Could not create the booking.");
    } finally {
      setSubmitting(false);
    }
  };

  if (carState.loading) return <BrandLoader label="Loading vehicle…" className="min-h-[60vh]" />;
  if (carState.error || !carState.data) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16">
        <ErrorState message={carState.error ?? "Vehicle not found."} onRetry={carState.reload} />
      </div>
    );
  }
  const car = toCar(carState.data);
  // Sold out per the car lookup or the latest estimate for the chosen dates.
  const vehicleUnavailable = car.soldOut || currentEstimate?.soldOut ? SOLD_OUT_MESSAGE : null;
  const stepProps = { data, update, onNext, onBack };

  return (
    <main className="min-h-screen bg-background">
      <BookingStepper current={step} />

      <div className="mx-auto max-w-[88rem] px-4 py-10 sm:px-6 sm:py-12">
        {step === LAST_STEP && booking ? (
          <ConfirmationStep car={car} data={data} booking={booking} freeCancellationHours={estimate?.freeCancellationHours} />
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <div>
              {step === 1 && <VehicleStep car={car} unavailable={vehicleUnavailable} transferNotice={transferNotice} {...stepProps} />}
              {step === 2 && <ExtrasStep {...stepProps} />}
              {step === 3 && <DetailsStep transferNotice={transferNotice} {...stepProps} />}
              {step === 4 && hold && (
                <CardPayment
                  booking={hold.booking}
                  clientSecret={hold.clientSecret}
                  data={data}
                  carId={carId}
                  onPaid={(paid) => {
                    setHold(null);
                    setBooking(paid);
                    go(LAST_STEP);
                  }}
                  onReset={() => setHold(null)}
                />
              )}
              {step === 4 && !hold && (
                <PaymentStep
                  total={currentEstimate?.total}
                  estimate={currentEstimate}
                  estimateReady={estimateReady}
                  unavailable={currentEstimate && !currentEstimate.available ? currentEstimate.unavailableReason ?? "This vehicle isn't available for those dates." : null}
                  submitting={submitting}
                  error={submitError}
                  needsLogin={needsLogin}
                  {...stepProps}
                  onNext={submit}
                />
              )}
            </div>
            <OrderSummary car={car} estimate={currentEstimate} estimating={estimating} error={currentEstimateError} hasDates={hasDates} protectionName={data.protectionName} />
          </div>
        )}
      </div>
    </main>
  );
}
