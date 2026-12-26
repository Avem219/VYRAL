"use client";

import { useState } from "react";
import { Crosshair, ShieldCheck, MapPin, LoaderCircle } from "lucide-react";

type Status =
  | "off"
  | "requesting"
  | "enabled"
  | "unsupported"
  | "denied"
  | "error";

export function UniverseLocationControl() {
  const [status, setStatus] = useState<Status>("off");
  const [busy, setBusy] = useState(false);

  async function savePreference(enabled: boolean) {
    const response = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        proximityDiscoverable: enabled,
      }),
    });

    if (!response.ok) {
      throw new Error("Could not update your discovery preference.");
    }
  }

  function enableLocation() {
    if (!("geolocation" in navigator)) {
      setStatus("unsupported");
      return;
    }

    setBusy(true);
    setStatus("requesting");

    navigator.geolocation.getCurrentPosition(
      async () => {
        try {
          // Coordinates are deliberately not read, transmitted,
          // logged, displayed, or stored by this application.
          await savePreference(true);
          setStatus("enabled");
        } catch {
          setStatus("error");
        } finally {
          setBusy(false);
        }
      },
      (error) => {
        setBusy(false);
        if (error.code === error.PERMISSION_DENIED) {
          setStatus("denied");
        } else {
          setStatus("error");
        }
      },
      {
        enableHighAccuracy: false,
        maximumAge: 300000,
        timeout: 15000,
      }
    );
  }

  async function disableLocation() {
    setBusy(true);
    try {
      await savePreference(false);
      setStatus("off");
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="absolute z-10 right-5 top-20 md:right-7 md:top-24
        w-[min(310px,calc(100vw-40px))]
        vy-panel vy-chamfer p-4"
      aria-label="Location discovery settings"
    >
      <div className="flex items-center gap-2">
        <MapPin size={16} className="text-gold" />
        <h2 className="text-sm font-semibold">
          Nearby discovery
        </h2>
      </div>

      <p className="text-xs text-steel mt-2 leading-relaxed">
        Location access is optional. Your exact coordinates are
        not sent to VYRAL or stored by this control.
      </p>

      <div className="mt-3 flex items-center gap-2">
        {status === "enabled" ? (
          <ShieldCheck size={15} className="text-green-500" />
        ) : (
          <Crosshair size={15} className="text-steel" />
        )}
        <span className="text-xs" aria-live="polite">
          {status === "enabled" && "Location permission granted"}
          {status === "off" && "Location access is off"}
          {status === "requesting" && "Waiting for permission…"}
          {status === "unsupported" && "Location is unavailable"}
          {status === "denied" && "Permission was denied"}
          {status === "error" && "Could not update the setting"}
        </span>
      </div>

      {status === "enabled" ? (
        <button
          type="button"
          disabled={busy}
          onClick={disableLocation}
          className="vy-btn-primary mt-3 w-full"
        >
          Turn off discovery
        </button>
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={enableLocation}
          className="vy-btn-primary mt-3 w-full inline-flex
            justify-center items-center gap-2"
        >
          {busy && <LoaderCircle size={15} className="animate-spin" />}
          {busy ? "Checking…" : "Enable location permission"}
        </button>
      )}

      <p className="text-[10px] text-steel mt-3 leading-relaxed">
        You can also revoke browser location permission in your
        device settings. Turning this setting off does not
        automatically change browser-level permission.
      </p>
    </section>
  );
}
