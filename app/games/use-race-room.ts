"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestWhenReady } from "../../components/types";
import type {
  CarId,
  Difficulty,
  RaceHistoryEntry,
  RaceRoom,
  Seat,
} from "./race-model";

const savedRooms = "proofloop-circuit-seats";
const archiveKey = "proofloop-circuit-history";
const maxHistory = 16;
const roomCode = /^[2-9A-HJ-NP-Z]{6}$/;

function readSeats(key: string, persistent = false): Seat[] {
  try {
    const storage = persistent ? localStorage : sessionStorage;
    const items: unknown = JSON.parse(storage.getItem(key) ?? "[]");
    if (!Array.isArray(items)) return [];
    return items.filter(
      (item) =>
        roomCode.test(item?.code) && /^[A-Za-z0-9_-]{43}$/.test(item?.token),
    );
  } catch {
    return [];
  }
}

function savedSeats() {
  return readSeats(savedRooms);
}

function previousSeats(first: Seat[] = []) {
  const combined = [...first, ...savedSeats(), ...readSeats(archiveKey, true)];
  return [
    ...new Map(combined.map((seat) => [seat.token, seat])).values(),
  ].slice(0, maxHistory);
}

export function loadRaceHistory() {
  const previous = previousSeats();
  return previous.length
    ? requestWhenReady<RaceHistoryEntry[]>("/races/history", {
        method: "POST",
        data: { previous },
      })
    : Promise.resolve([]);
}

function storeSeats(seats: Seat[]) {
  sessionStorage.setItem(savedRooms, JSON.stringify(seats.slice(0, 8)));
}

export function useRaceRoom() {
  const [seat, setSeat] = useState<Seat>();
  const [room, setRoom] = useState<RaceRoom>();
  const [resume, setResume] = useState<Seat>();
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [connected, setConnected] = useState(false);
  const current = useRef<RaceRoom>(null);
  const selectedCode = useRef<string | undefined>(undefined);
  const clock = useRef({ server: 0, received: 0 });
  const actionLock = useRef(false);

  const receive = useCallback((next: RaceRoom) => {
    if (selectedCode.current !== next.code) return;
    const previous = current.current;
    if (
      previous?.code === next.code &&
      (next.sequence < previous.sequence || next.now < previous.now)
    )
      return;
    current.current = next;
    clock.current = { server: next.now, received: performance.now() };
    setRoom(next);
  }, []);

  const selectSeat = useCallback((next?: Seat) => {
    selectedCode.current = next?.code;
    current.current = null;
    setRoom(undefined);
    setSeat(next);
    setConnected(false);
    setError("");
  }, []);

  useEffect(() => {
    function readLocation() {
      const query = new URLSearchParams(location.search);
      const code = (query.get("room") || query.get("join") || "").toUpperCase();
      const saved = savedSeats();
      setResume(saved[0]);
      const existing = saved.find((entry) => entry.code === code);
      setInvite(!existing && roomCode.test(code) ? code : "");
      selectSeat(existing);
    }
    readLocation();
    window.addEventListener("popstate", readLocation);
    return () => window.removeEventListener("popstate", readLocation);
  }, [selectSeat]);

  const finished = room?.state === "results";
  useEffect(() => {
    if (!seat || finished) return;
    const controller = new AbortController();
    const { signal } = controller;
    const headers = { "X-Race-Token": seat.token };
    const path = "/api/v1/races/" + seat.code;
    let retry: number;
    let failures = 0;

    async function invalid(response: Response) {
      const payload = await response.json().catch(() => ({}));
      if (signal.aborted) return;
      const updated = savedSeats().filter((entry) => entry.code !== seat?.code);
      storeSeats(updated);
      history.replaceState(null, "", "/games");
      setResume(updated[0]);
      selectSeat();
      setError(payload.detail || "This race seat has expired.");
    }

    async function connect() {
      if (signal.aborted) return;
      try {
        const response = await fetch(path + "/events", {
          headers: { ...headers, Accept: "text/event-stream" },
          cache: "no-store",
          signal,
        });
        if ([401, 403, 404, 410].includes(response.status))
          return await invalid(response);
        if (!response.ok || !response.body)
          throw new Error("Stream unavailable");
        const reader = response.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = "";
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          let boundary = buffer.indexOf("\n\n");
          while (boundary >= 0) {
            const line = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            if (line.startsWith("data: ") && !signal.aborted) {
              receive(JSON.parse(line.slice(6)) as RaceRoom);
              failures = 0;
              setConnected(true);
            }
            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch {
        if (signal.aborted) return;
        failures += 1;
        setConnected(false);
        try {
          const response = await fetch(path, {
            headers,
            cache: "no-store",
            signal,
          });
          if ([401, 403, 404, 410].includes(response.status))
            return await invalid(response);
          if (response.ok && !signal.aborted)
            receive((await response.json()) as RaceRoom);
        } catch {
          // The next connection also tries the snapshot if the stream remains unavailable.
        }
      }
      if (!signal.aborted)
        retry = window.setTimeout(
          connect,
          failures ? Math.min(4500, failures * 650) : 200,
        );
    }
    void connect();
    return () => {
      controller.abort();
      window.clearTimeout(retry);
    };
  }, [seat, finished, receive, selectSeat]);

  function openSeat(credentials: Seat, next?: RaceRoom) {
    const previouslySaved = savedSeats().filter(
      (entry) => entry.code !== credentials.code,
    );
    storeSeats([credentials, ...previouslySaved]);
    try {
      localStorage.setItem(
        archiveKey,
        JSON.stringify(previousSeats([credentials])),
      );
    } catch {
      // Resuming the current room still works with its tab's seat.
    }
    if (new URLSearchParams(location.search).get("room") !== credentials.code) {
      history.pushState(null, "", "/games?room=" + credentials.code);
    }
    setResume(credentials);
    setInvite("");
    selectSeat(credentials);
    if (next) receive(next);
  }

  async function enter(
    name: string,
    car: CarId,
    difficulty: Difficulty,
    joinCode?: string,
  ) {
    if (actionLock.current) return;
    const existing = savedSeats().find((entry) => entry.code === joinCode);
    if (existing) {
      openSeat(existing);
      return;
    }
    actionLock.current = true;
    setBusy("enter");
    setError("");
    try {
      const path = joinCode ? "/races/" + joinCode + "/join" : "/races";
      const reply = await requestWhenReady<{ room: RaceRoom; token: string }>(
        path,
        {
          method: "POST",
          data: {
            name,
            car,
            previous: previousSeats(),
            ...(joinCode ? {} : { difficulty }),
          },
        },
      );
      openSeat({ code: reply.room.code, token: reply.token }, reply.room);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy("");
      actionLock.current = false;
    }
  }

  async function command(action: "car" | "start" | "answer", data?: unknown) {
    if (!seat || actionLock.current) return;
    actionLock.current = true;
    setBusy(action);
    setError("");
    try {
      const next = await requestWhenReady<RaceRoom>(
        "/races/" + seat.code + "/" + action,
        {
          method: "POST",
          race: seat.token,
          data,
        },
      );
      receive(next);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy("");
      actionLock.current = false;
    }
  }

  function toGarage() {
    if (actionLock.current) return;
    history.pushState(null, "", "/games");
    setInvite("");
    selectSeat();
  }

  const serverTime = useCallback(
    (now = performance.now()) =>
      clock.current.server + (now - clock.current.received) / 1000,
    [],
  );

  return {
    seat,
    room,
    resume,
    invite,
    busy,
    error,
    connected,
    enter,
    command,
    serverTime,
    openSeat,
    toGarage,
  };
}
