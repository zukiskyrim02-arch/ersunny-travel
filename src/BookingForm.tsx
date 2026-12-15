import { useEffect, useMemo, useState, type FormEvent } from "react";
import { laterDateInput, todayDateInput } from "../shared/datetime";
import { airportLabel, type Zone } from "./data";
import { useAppConfig } from "./store/hooks";
import {
  generateReservationId,
  saveReservation,
  type Reservation,
} from "./reservations";
import { quoteTransfer } from "./transfers";


type Place =
  | { kind: "airport" }
  | { kind: "hotel"; zone: Zone; name: string };

type BookingFormProps = {
  onBooked: (reservation: Reservation) => void;
};

function parsePlace(key: string): Place {
  if (key === "airport") return { kind: "airport" };
  const [, zone, ...rest] = key.split(":");
  return { kind: "hotel", zone: zone as Zone, name: rest.join(":") };
}

function placeLabel(place: Place) {
  return place.kind === "airport" ? airportLabel : place.name;
}

function pricingZone(origin: Place, destination: Place): Zone {
  if (origin.kind === "hotel") return origin.zone;
  if (destination.kind === "hotel") return destination.zone;
  return "Punta Cana";
}

function sortedHotels(list: string[] | undefined) {
  return [...(list ?? [])].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

function PlaceOptions({
  hotelsByZone,
}: {
  hotelsByZone: Record<Zone, string[]>;
}) {
  return (
    <>
      <option value="airport">{airportLabel}</option>
      <optgroup label="Punta Cana">
        {sortedHotels(hotelsByZone["Punta Cana"]).map((h) => (
          <option key={h} value={`hotel:Punta Cana:${h}`}>
            {h}
          </option>
        ))}
      </optgroup>
      <optgroup label="Bávaro">
        {sortedHotels(hotelsByZone.Bávaro).map((h) => (
          <option key={h} value={`hotel:Bávaro:${h}`}>
            {h}
          </option>
        ))}
      </optgroup>
      <optgroup label="Macao">
        {sortedHotels(hotelsByZone.Macao).map((h) => (
          <option key={h} value={`hotel:Macao:${h}`}>
            {h}
          </option>
        ))}
      </optgroup>
    </>
  );
}

export function BookingForm({ onBooked }: BookingFormProps) {
  const config = useAppConfig();
  const vehicles = config.vehicles.filter((v) => v.active !== false);
  const hotelsByZone = config.hotelsByZone;

  const [originKey, setOriginKey] = useState("airport");
  const [destinationKey, setDestinationKey] = useState(
    `hotel:Punta Cana:${hotelsByZone["Punta Cana"][0] ?? "Hotel"}`,
  );
  const [wantReturn, setWantReturn] = useState(false);
  const [passengers, setPassengers] = useState(2);
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? "suv");
  const [date, setDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [flight, setFlight] = useState("");
  const [name, setName] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const minDate = todayDateInput();

  const origin = useMemo(() => parsePlace(originKey), [originKey]);
  const destination = useMemo(() => parsePlace(destinationKey), [destinationKey]);

  const activeVehicle =
    vehicles.find((v) => v.id === vehicleId) ??
    vehicles.find((v) => passengers <= v.maxPassengers) ??
    vehicles[0];

  const recommendedVehicle = useMemo(() => {
    const sorted = [...vehicles].sort((a, b) => a.maxPassengers - b.maxPassengers);
    return sorted.find((v) => passengers <= v.maxPassengers) ?? sorted[sorted.length - 1];
  }, [passengers, vehicles]);

  const price = useMemo(() => {
    if (!activeVehicle) return 0;
    const zone = pricingZone(origin, destination);
    return quoteTransfer(
      config,
      activeVehicle.id,
      zone,
      passengers,
      wantReturn,
    );
  }, [activeVehicle, origin, destination, wantReturn, config, passengers]);

  // Keep selected vehicle valid when catalog changes
  useEffect(() => {
    if (!vehicles.find((v) => v.id === vehicleId) && vehicles[0]) {
      setVehicleId(vehicles[0].id);
    }
  }, [vehicles, vehicleId]);

  function ensureDifferent(nextOrigin: string, nextDestination: string) {
    if (nextOrigin !== nextDestination) {
      setOriginKey(nextOrigin);
      setDestinationKey(nextDestination);
      return;
    }
    const place = parsePlace(nextOrigin);
    if (place.kind === "airport") {
      setOriginKey(nextOrigin);
      setDestinationKey(`hotel:Punta Cana:${hotelsByZone["Punta Cana"][0]}`);
    } else {
      setOriginKey(nextOrigin);
      setDestinationKey("airport");
    }
  }

  function handleOriginChange(key: string) {
    const next = parsePlace(key);
    const dest = parsePlace(destinationKey);
    if (key === destinationKey) {
      ensureDifferent(
        key,
        next.kind === "airport"
          ? `hotel:Punta Cana:${hotelsByZone["Punta Cana"][0]}`
          : "airport",
      );
      return;
    }
    if (next.kind === "hotel" && dest.kind === "hotel") {
      setOriginKey(key);
      setDestinationKey("airport");
      return;
    }
    if (next.kind === "airport" && dest.kind === "airport") {
      setOriginKey(key);
      setDestinationKey(`hotel:Punta Cana:${hotelsByZone["Punta Cana"][0]}`);
      return;
    }
    setOriginKey(key);
  }

  function handleDestinationChange(key: string) {
    if (key === originKey) {
      ensureDifferent(
        parsePlace(key).kind === "airport"
          ? `hotel:Punta Cana:${hotelsByZone["Punta Cana"][0]}`
          : "airport",
        key,
      );
      return;
    }
    const next = parsePlace(key);
    const orig = parsePlace(originKey);
    if (next.kind === "hotel" && orig.kind === "hotel") {
      setOriginKey("airport");
      setDestinationKey(key);
      return;
    }
    setDestinationKey(key);
  }

  function swapPlaces() {
    setOriginKey(destinationKey);
    setDestinationKey(originKey);
  }

  function pickVehicleForPassengers(n: number) {
    const fit = [...vehicles]
      .sort((a, b) => a.maxPassengers - b.maxPassengers)
      .find((v) => n <= v.maxPassengers);
    if (fit) setVehicleId(fit.id);
  }

  function adjustPassengers(delta: number) {
    setPassengers((n) => {
      const next = Math.min(30, Math.max(1, n + delta));
      pickVehicleForPassengers(next);
      return next;
    });
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!date) {
      setError("Select the departure date.");
      return;
    }
    if (wantReturn && !returnDate) {
      setError("Select the return date.");
      return;
    }
    if (!name.trim() || !contactInfo.trim()) {
      setError("Enter your name and WhatsApp number or email.");
      return;
    }
    if (!activeVehicle) {
      setError("No vehicles are configured.");
      return;
    }

    const reservation: Reservation = {
      id: generateReservationId("transfer"),
      kind: "transfer",
      name: name.trim(),
      contactInfo: contactInfo.trim(),
      origin: placeLabel(origin),
      destination: placeLabel(destination),
      date,
      time: "To be confirmed",
      returnDate: wantReturn ? returnDate : undefined,
      returnTime: wantReturn ? "To be confirmed" : undefined,
      passengers,
      vehicle: activeVehicle.name,
      wantReturn,
      price,
      flight: flight || undefined,
      notes: notes || undefined,
      createdAt: new Date().toISOString(),
      status: "pending",
    };

    try {
      saveReservation(reservation);
    } catch {
      /* ignore */
    }
    onBooked(reservation);
  }

  return (
    <form className="booking-form" onSubmit={handleSubmit} noValidate>
      <div className="booking-form__grid">
        <div className="field field--full route-fields">
          <div className="field">
            <label htmlFor="origin">Origin</label>
            <select
              id="origin"
              value={originKey}
              onChange={(e) => handleOriginChange(e.target.value)}
            >
              <PlaceOptions hotelsByZone={hotelsByZone} />
            </select>
          </div>

          <button
            type="button"
            className="route-swap"
            onClick={swapPlaces}
            aria-label="Swap origin and destination"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path
                d="M7 7h11l-2.5-2.5M17 17H6l2.5 2.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>

          <div className="field">
            <label htmlFor="destination">Destination</label>
            <select
              id="destination"
              value={destinationKey}
              onChange={(e) => handleDestinationChange(e.target.value)}
            >
              <PlaceOptions hotelsByZone={hotelsByZone} />
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="passengers">Passengers</label>
          <div className="passenger-stepper">
            <button
              type="button"
              aria-label="Remove passenger"
              onClick={() => adjustPassengers(-1)}
              disabled={passengers <= 1}
            >
              −
            </button>
            <input
              id="passengers"
              type="number"
              min={1}
              max={30}
              value={passengers}
              onChange={(e) => {
                const n = Math.min(30, Math.max(1, Number(e.target.value) || 1));
                setPassengers(n);
                pickVehicleForPassengers(n);
              }}
              required
            />
            <button
              type="button"
              aria-label="Add passenger"
              onClick={() => adjustPassengers(1)}
              disabled={passengers >= 30}
            >
              +
            </button>
          </div>
          <p className="field-hint">
            Suggested: {recommendedVehicle?.name ?? "—"}
          </p>
        </div>

        <div className="field">
          <label htmlFor="return-toggle">Return</label>
          <button
            id="return-toggle"
            type="button"
            role="switch"
            aria-checked={wantReturn}
            className={`return-toggle${wantReturn ? " is-on" : ""}`}
            onClick={() => setWantReturn((v) => !v)}
          >
            <span className="return-toggle__track" aria-hidden>
              <span className="return-toggle__thumb" />
            </span>
            <span className="return-toggle__label">
              {wantReturn ? "Round trip" : "One way"}
            </span>
          </button>
        </div>

        <div className={`field${wantReturn ? "" : " field--full"}`}>
          <label htmlFor="date">Departure date</label>
          <input
            id="date"
            type="date"
            required
            min={minDate}
            value={date}
            onChange={(e) => {
              const next = e.target.value;
              setDate(next);
              if (returnDate && next && returnDate < next) {
                setReturnDate(next);
              }
            }}
          />
          <p className="field-hint">We'll confirm your pickup time.</p>
        </div>

        {wantReturn && (
          <div className="field">
            <label htmlFor="return-date">Return date</label>
            <input
              id="return-date"
              type="date"
              required
              min={laterDateInput(minDate, date) || minDate}
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
            />
          </div>
        )}

        <div className="field field--full">
          <label htmlFor="flight">Flight number</label>
          <input
            id="flight"
            type="text"
            value={flight}
            onChange={(e) => setFlight(e.target.value)}
            placeholder={
              origin.kind === "airport" || destination.kind === "airport"
                ? "AA1234"
                : "Optional"
            }
          />
        </div>

        <div className="field field--full">
          <label>Vehicle</label>
          <div className="vehicle-picker" role="radiogroup" aria-label="Vehicle">
            {vehicles.map((v) => {
              const tooSmall = passengers > v.maxPassengers;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={vehicleId === v.id}
                  disabled={tooSmall}
                  className={`vehicle-option${vehicleId === v.id ? " is-active" : ""}`}
                  onClick={() => setVehicleId(v.id)}
                >
                  <strong>{v.name}</strong>
                  <span>
                    {v.capacity} · ${v.basePrice}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <label htmlFor="name">Name</label>
          <input
            id="name"
            type="text"
            placeholder="Your name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="contact">WhatsApp / Email</label>
          <input
            id="contact"
            type="text"
            placeholder="+1 809… or email"
            required
            value={contactInfo}
            onChange={(e) => setContactInfo(e.target.value)}
          />
        </div>

        <div className="field field--full">
          <label htmlFor="notes">Notes</label>
          <textarea
            id="notes"
            placeholder="Child seats, special luggage…"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="booking-form__footer">
        <div className="price-tag">
          <small>
            Price
            {wantReturn ? " · round trip" : " · one way"}
          </small>
          <strong>US${price}</strong>
        </div>
        <button type="submit" className="btn btn--primary">
          Book and pay
        </button>
      </div>
    </form>
  );
}
