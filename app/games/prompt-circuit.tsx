"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bolt,
  Check,
  ChevronDown,
  CircleDot,
  Clipboard,
  Code2,
  Flag,
  LockKeyhole,
  Radio,
  Timer,
  Trophy,
  Users2,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Logo } from "../../components/identity";
import { RequestError, requestWhenReady } from "../../components/types";

type Seat = { code: string; token: string };
type Player = {
  id: string;
  name: string;
  color: string;
  score: number | null;
  passed: number;
  tries: number;
  locked: boolean;
  judging: boolean;
};
type Attempt = {
  id: string;
  score: number;
  quality: number;
  test_points: number;
  passed: number;
  rubric: { label: string; points: number }[];
  message: string;
  code: string;
  prompt?: string;
  tokens: number;
  checks: {
    name: string;
    passed: boolean;
    expected: unknown;
    actual: unknown;
    error: string | null;
  }[];
};
type RaceEvent = {
  id: string;
  type: string;
  name: string | null;
  score: number | null;
};
type RaceRoom = {
  code: string;
  sequence: number;
  state: "lobby" | "countdown" | "racing" | "judging" | "results";
  now: number;
  starts: number | null;
  deadline: number | null;
  duration: number;
  host: string;
  max_players: number;
  has_provider: boolean;
  players: Player[];
  test_total: number;
  events: RaceEvent[];
  brief: {
    title: string;
    description: string;
    examples: {
      id: string;
      name: string;
      args: unknown[];
      expected: unknown;
    }[];
  } | null;
  you: {
    id: string;
    attempts: Attempt[];
    locked: boolean;
    judging: boolean;
    attempt_limit: number;
  };
};
const storageKey = "proofloop-race";
const maxPrompt = 1600;

function useRaceClock(room: RaceRoom, received: number) {
  const [tick, setTick] = useState(0);
  const running = room.state === "countdown" || room.state === "racing";
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setTick(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [running]);
  const now = room.now + Math.max(0, tick - received) / 1000;
  const seconds =
    room.state === "countdown"
      ? Math.max(1, Math.ceil((room.starts ?? 0) - now))
      : running
        ? Math.max(0, Math.ceil((room.deadline ?? 0) - now))
        : 0;
  return { running, seconds };
}

function RaceClock({ room, received }: { room: RaceRoom; received: number }) {
  const { running, seconds } = useRaceClock(room, received);
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div
      className={`circuit-clock ${running && seconds <= 20 ? "circuit-clock-urgent" : ""}`}
    >
      <span>
        <Timer size={14} />{" "}
        {room.state === "countdown"
          ? "Starts in"
          : room.state === "results"
            ? "Race ended"
            : "Race clock"}
      </span>
      <strong aria-label={`${seconds} seconds remaining`}>{clock}</strong>
      <progress
        max={room.state === "countdown" ? 3 : room.duration}
        value={seconds}
        aria-label="Time remaining"
      />
    </div>
  );
}

function StartingLights({
  room,
  received,
}: {
  room: RaceRoom;
  received: number;
}) {
  const { seconds } = useRaceClock(room, received);
  return (
    <div className="circuit-starting" role="status">
      <div className="circuit-start-lights" aria-hidden="true">
        {[3, 2, 1].map((light) => (
          <i className={seconds <= light ? "lit" : ""} key={light} />
        ))}
      </div>
      <strong>{seconds}</strong>
      <p>The brief opens when the race starts.</p>
    </div>
  );
}

function LiveTrack({ room }: { room: RaceRoom }) {
  const latest = room.events.at(-1);
  const activity =
    latest?.type === "scored"
      ? `${latest.name} scored ${latest.score} points`
      : latest?.type === "launched"
        ? `${latest.name} launched a prompt`
        : latest?.type === "locked"
          ? `${latest.name} locked in`
          : "";
  return (
    <section className="circuit-track" aria-labelledby="track-title">
      <div className="circuit-section-head">
        <h2 id="track-title">
          <Radio size={17} />{" "}
          {room.state === "results" ? "Final standings" : "Live standings"}
        </h2>
        <span>{room.players.length} racers</span>
      </div>
      <div className="circuit-track-body">
        <div className="circuit-track-scale" aria-hidden="true">
          <span>0</span>
          <span>25</span>
          <span>50</span>
          <span>75</span>
          <Flag size={12} />
        </div>
        {room.players.map((player, index) => (
          <div
            className={`circuit-lane circuit-${player.color}`}
            key={player.id}
          >
            <span className="circuit-rank">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="circuit-lane-name" title={player.name}>
              {player.name}
              {player.id === room.you.id && <small> You</small>}
            </span>
            <div
              className="circuit-rail"
              style={
                {
                  "--position": `${player.score ?? 0}%`,
                  "--travel": (player.score ?? 0) / 100,
                } as CSSProperties
              }
              aria-hidden="true"
            >
              <span className="circuit-trail" />
              <span className="circuit-runner">
                <i
                  className={
                    player.judging ? "circuit-car is-judging" : "circuit-car"
                  }
                />
              </span>
            </div>
            <span
              className="circuit-lane-score"
              aria-label={
                player.score === null ? "No score" : `${player.score} points`
              }
            >
              {player.locked && <LockKeyhole size={11} aria-label="Locked" />}
              {player.score ?? "–"}
            </span>
          </div>
        ))}
      </div>
      <div className="circuit-track-footer">
        <span>
          Best score leads. Ties go to the racer who submitted that score first.
        </span>
        {activity && room.state !== "results" && (
          <span role="status">{activity}</span>
        )}
      </div>
    </section>
  );
}

function AttemptReport({
  attempt,
  index,
  testTotal,
  newest,
}: {
  attempt: Attempt;
  index: number;
  testTotal: number;
  newest: boolean;
}) {
  return (
    <details className="circuit-report" open={newest}>
      <summary>
        <span>
          Attempt {index + 1}{" "}
          <small>
            {attempt.passed}/{testTotal} checkpoints
          </small>
        </span>
        <strong>
          {attempt.score}
          <small>/100</small>
          <ChevronDown size={16} />
        </strong>
      </summary>
      <div className="circuit-report-body">
        <div className="circuit-report-totals">
          <span>
            Prompt quality <b>{attempt.quality}/60</b>
          </span>
          <span>
            Tests <b>{attempt.test_points}/40</b>
          </span>
          <span>
            Tokens <b>{attempt.tokens.toLocaleString()}</b>
          </span>
        </div>
        <ul className="circuit-rubric">
          {attempt.rubric.map((item) => (
            <li key={item.label}>
              {item.points ? <Check size={14} /> : <CircleDot size={13} />}{" "}
              {item.label}
              <span>+{item.points}</span>
            </li>
          ))}
        </ul>
        {attempt.checks.length > 0 && (
          <ul className="circuit-checks">
            {attempt.checks.map((row) => (
              <li key={row.name}>
                <strong>{row.name}</strong>
                <span>
                  {row.passed
                    ? "Passed"
                    : row.error ||
                      `Expected ${JSON.stringify(row.expected)}, got ${JSON.stringify(row.actual)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
        {attempt.message && <p>{attempt.message}</p>}
        {attempt.prompt && (
          <details className="circuit-code">
            <summary>Submitted prompt</summary>
            <p>{attempt.prompt}</p>
          </details>
        )}
        {attempt.code && (
          <details className="circuit-code">
            <summary>
              <Code2 size={15} /> Generated code
            </summary>
            <pre>
              <code>{attempt.code}</code>
            </pre>
          </details>
        )}
      </div>
    </details>
  );
}

export function PromptCircuit() {
  const [mode, setMode] = useState<"host" | "join">("host");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [seat, setSeat] = useState<Seat>();
  const [snapshot, setSnapshot] = useState<{
    room: RaceRoom;
    received: number;
  }>();
  const [draft, setDraft] = useState("");
  const [action, setAction] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [connected, setConnected] = useState(false);
  const inviteInput = useRef<HTMLInputElement>(null);
  const newest = useRef<{ sequence: number; now: number }>(null);
  const room = snapshot?.room;
  const finished = room?.state === "results";

  const receive = useCallback((next: RaceRoom) => {
    const previous = newest.current;
    if (
      previous &&
      (next.sequence < previous.sequence ||
        (next.sequence === previous.sequence && next.now < previous.now))
    )
      return;
    newest.current = next;
    setSnapshot({ room: next, received: Date.now() });
  }, []);

  useEffect(() => {
    const invite = new URLSearchParams(location.search).get("join");
    if (invite) {
      setMode("join");
      setCode(
        invite
          .toUpperCase()
          .replace(/[^0-9A-Z]/g, "")
          .slice(0, 6),
      );
      return;
    }
    try {
      const saved: Seat = JSON.parse(
        sessionStorage.getItem(storageKey) || "null",
      );
      if (saved?.token && /^[A-Z0-9]{6}$/.test(saved.code)) setSeat(saved);
    } catch {
      sessionStorage.removeItem(storageKey);
    }
  }, []);

  useEffect(() => {
    if (!seat || finished) return;
    const controller = new AbortController();
    let timer: number;
    let failures = 0;
    const signal = controller.signal;
    async function connect() {
      if (!seat || signal.aborted) return;
      try {
        const response = await fetch(`/api/v1/races/${seat.code}/events`, {
          headers: { "X-Race-Token": seat.token, Accept: "text/event-stream" },
          cache: "no-store",
          signal,
        });
        if ([401, 403, 404, 410].includes(response.status)) {
          const payload = await response.json();
          if (signal.aborted) return;
          sessionStorage.removeItem(storageKey);
          newest.current = null;
          setSnapshot(undefined);
          setSeat(undefined);
          setError(payload.detail || "This race seat has expired.");
          return;
        }
        if (!response.ok || !response.body)
          throw new Error("Could not connect to the race");
        if (!signal.aborted) setConnected(true);
        const reader = response.body
          .pipeThrough(new TextDecoderStream())
          .getReader();
        let buffer = "";
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            if (frame.startsWith("data: ")) {
              failures = 0;
              receive(JSON.parse(frame.slice(6)) as RaceRoom);
            }
            boundary = buffer.indexOf("\n\n");
          }
        }
      } catch {
        if (signal.aborted) return;
        setConnected(false);
        failures += 1;
        try {
          const fallback = await fetch(`/api/v1/races/${seat.code}`, {
            headers: { "X-Race-Token": seat.token },
            cache: "no-store",
            signal,
          });
          if (fallback.ok) receive((await fallback.json()) as RaceRoom);
        } catch {
          // Reconnect below, including after a device briefly goes offline.
        }
      }
      if (!signal.aborted)
        timer = window.setTimeout(
          () => void connect(),
          failures ? Math.min(8000, 750 * failures) : 250,
        );
    }
    void connect();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [seat, finished, receive]);

  async function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action) return;
    setAction("enter");
    setError("");
    try {
      const path = mode === "host" ? "/races" : `/races/${code}/join`;
      const reply = await requestWhenReady<{ token: string; room: RaceRoom }>(
        path,
        { method: "POST", data: { name } },
      );
      const credentials = { code: reply.room.code, token: reply.token };
      sessionStorage.setItem(storageKey, JSON.stringify(credentials));
      window.history.replaceState(null, "", "/games");
      setSeat(credentials);
      receive(reply.room);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setAction("");
    }
  }

  async function command(item: "start" | "prompts" | "lock") {
    if (action || !seat) return;
    setAction(item);
    setError("");
    try {
      const data =
        item === "prompts"
          ? { prompt: draft, request_id: crypto.randomUUID() }
          : undefined;
      const response = await requestWhenReady<RaceRoom>(
        `/races/${seat.code}/${item}`,
        { method: "POST", race: seat.token, data },
      );
      receive(response);
      if (item === "prompts") setDraft("");
    } catch (failure) {
      const delay =
        failure instanceof RequestError &&
        failure.retryAfter > 0 &&
        failure.status === 429
          ? ` Retry in ${failure.retryAfter}s.`
          : "";
      setError((failure as Error).message + delay);
    } finally {
      setAction("");
    }
  }

  async function share() {
    const input = inviteInput.current;
    if (!input) return;
    try {
      await navigator.clipboard.writeText(input.value);
      setCopied(true);
    } catch {
      input.select();
    }
  }

  function leave() {
    sessionStorage.removeItem(storageKey);
    newest.current = null;
    setSeat(undefined);
    setSnapshot(undefined);
    setDraft("");
    setError("");
    setCopied(false);
    setConnected(false);
    setMode("host");
  }

  const leader = room?.players.find((player) => player.score !== null);
  const readyToPrompt =
    room?.state === "racing" &&
    !room.you.locked &&
    !room.you.judging &&
    !action &&
    draft.trim().length >= 8;
  const errorNotice = error && (
    <p className="circuit-error" role="alert">
      {error}
    </p>
  );

  return (
    <div className="circuit-page">
      <header className="circuit-nav circuit-width">
        <Logo />
        <span className="circuit-nav-segment">Game modes</span>
        <Link href="/assessments">
          Assessment library <ArrowUpRight size={15} />
        </Link>
      </header>
      <main className="circuit-width">
        {!seat ? (
          <>
            <section className="circuit-cover" aria-labelledby="circuit-title">
              <Image
                src="/game/prompt-circuit.webp"
                alt=""
                fill
                sizes="(max-width: 700px) 100vw, 1150px"
                priority
                unoptimized
              />
              <div className="circuit-cover-shade" />
              <div className="circuit-cover-copy">
                <h1 id="circuit-title">
                  Prompt
                  <br />
                  <span>Circuit</span>
                </h1>
                <p>
                  Race friends through coding checkpoints with just three
                  prompts.
                </p>
                <a href="#race-entry" className="circuit-primary">
                  Enter the circuit <ArrowRight size={17} />
                </a>
              </div>
              <div className="circuit-cover-caption">
                <Bolt size={15} /> Current track <b>Midnight Relay</b>
              </div>
            </section>
            <div className="circuit-entry" id="race-entry">
              <section className="circuit-format" aria-label="Race format">
                <h2>Hit the track.</h2>
                <p>
                  Keep a battery relay running through a sequence of power draws
                  and recharges. Your AI only sees the instructions you write.
                </p>
                <ul>
                  <li>
                    <Users2 size={18} />
                    <strong>2 to 6</strong> racers
                  </li>
                  <li>
                    <Timer size={18} />
                    <strong>150s</strong> per race
                  </li>
                  <li>
                    <Flag size={18} />
                    <strong>3</strong> attempts
                  </li>
                </ul>
              </section>
              <section
                className="circuit-entry-form"
                aria-label="Host or join a race"
              >
                <div
                  className="circuit-entry-tabs"
                  aria-label="Choose how to enter"
                >
                  <button
                    type="button"
                    aria-pressed={mode === "host"}
                    onClick={() => {
                      setMode("host");
                      setError("");
                    }}
                  >
                    Host a race
                  </button>
                  <button
                    type="button"
                    aria-pressed={mode === "join"}
                    onClick={() => {
                      setMode("join");
                      setError("");
                    }}
                  >
                    Join with a code
                  </button>
                </div>
                <form onSubmit={enter}>
                  <label htmlFor="circuit-name">Callsign</label>
                  <input
                    id="circuit-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="e.g. Nightshift"
                    minLength={2}
                    maxLength={24}
                    required
                  />
                  {mode === "join" && (
                    <>
                      <label htmlFor="circuit-code">Room code</label>
                      <input
                        id="circuit-code"
                        className="circuit-mono"
                        value={code}
                        onChange={(event) =>
                          setCode(
                            event.target.value
                              .toUpperCase()
                              .replace(/[^0-9A-Z]/g, "")
                              .slice(0, 6),
                          )
                        }
                        placeholder="G7R3QL"
                        autoCapitalize="characters"
                        autoComplete="off"
                        minLength={6}
                        required
                      />
                    </>
                  )}
                  {errorNotice}
                  <button
                    className="circuit-primary"
                    disabled={
                      !!action ||
                      name.trim().length < 2 ||
                      (mode === "join" && code.length !== 6)
                    }
                  >
                    {action
                      ? "Connecting…"
                      : mode === "host"
                        ? "Create room"
                        : "Join room"}{" "}
                    <ArrowRight size={17} />
                  </button>
                </form>
              </section>
            </div>
          </>
        ) : !room ? (
          <p className="circuit-reconnecting" role="status">
            Reconnecting to room {seat.code}…{" "}
            <button className="circuit-textbutton" onClick={leave}>
              Back to game modes
            </button>
          </p>
        ) : room.state === "lobby" ? (
          <>
            <div className="circuit-room-heading">
              <div>
                <button className="circuit-textbutton" onClick={leave}>
                  <ArrowLeft size={15} /> Game modes
                </button>
                <h1>Starting grid</h1>
                <p>
                  Midnight Relay <span>·</span> Python
                </p>
              </div>
              <span className="circuit-connection" role="status">
                <Radio size={14} /> {connected ? "Live lobby" : "Connecting"}
              </span>
            </div>
            <div className="circuit-room-grid">
              <section
                className="circuit-grid-board"
                aria-labelledby="circuit-grid-title"
              >
                <div className="circuit-section-head">
                  <h2 id="circuit-grid-title">
                    <Users2 size={17} /> Racer lineup
                  </h2>
                  <span>
                    {room.players.length}/{room.max_players} seats
                  </span>
                </div>
                <div className="circuit-seats">
                  {Array.from({ length: room.max_players }, (_, index) => {
                    const player = room.players[index];
                    return (
                      <div
                        key={index}
                        className={
                          player
                            ? `circuit-seat occupied circuit-${player.color}`
                            : "circuit-seat"
                        }
                      >
                        <small>Lane {String(index + 1).padStart(2, "0")}</small>
                        <i aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </i>
                        <strong>{player ? player.name : "Open seat"}</strong>
                        <span>
                          {player?.id === room.host
                            ? "Host"
                            : player?.id === room.you.id
                              ? "You"
                              : player
                                ? "Ready"
                                : "–"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
              <section
                className="circuit-invite"
                aria-labelledby="circuit-invite-title"
              >
                <h2 id="circuit-invite-title">Room code</h2>
                <strong>{room.code}</strong>
                <p>
                  Share the code or invite link. Start when at least two racers
                  are on the grid.
                </p>
                <div className="circuit-copy">
                  <input
                    ref={inviteInput}
                    aria-label="Race invite link"
                    value={`${location.origin}/games?join=${room.code}#race-entry`}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button
                    className="circuit-copy-button"
                    type="button"
                    onClick={() => void share()}
                  >
                    <Clipboard size={14} /> {copied ? "Copied" : "Copy link"}
                  </button>
                </div>
                {errorNotice}
                {room.host === room.you.id ? (
                  <>
                    <button
                      className="circuit-primary"
                      type="button"
                      disabled={
                        room.players.length < 2 ||
                        !!action ||
                        !room.has_provider
                      }
                      onClick={() => void command("start")}
                    >
                      <Flag size={17} />{" "}
                      {action === "start" ? "Starting…" : "Start race"}
                    </button>
                    {!room.has_provider && (
                      <small>
                        The server’s live AI provider is unavailable.
                      </small>
                    )}
                  </>
                ) : (
                  <span className="circuit-waiting">
                    <Radio size={15} /> Waiting for the host to start
                  </span>
                )}
              </section>
            </div>
          </>
        ) : (
          <>
            <div className="circuit-room-heading circuit-arena-heading">
              <div>
                <h1>{room.brief?.title || "Midnight Relay"}</h1>
                <p>Room {room.code}</p>
              </div>
              <RaceClock room={room} received={snapshot.received} />
            </div>
            <LiveTrack room={room} />
            {room.state === "countdown" ? (
              <StartingLights room={room} received={snapshot.received} />
            ) : room.state === "results" ? (
              <section
                className="circuit-results"
                aria-labelledby="results-title"
              >
                <div>
                  <Trophy size={30} />
                  <p>Race complete</p>
                  <h2 id="results-title">
                    {leader ? `${leader.name} wins` : "No score recorded"}
                  </h2>
                  {leader && (
                    <span>
                      <strong>{leader.score}</strong>/100 points,{" "}
                      {leader.passed}/{room.test_total} checkpoints
                    </span>
                  )}
                </div>
                <button
                  className="circuit-primary"
                  type="button"
                  onClick={leave}
                >
                  Back to game modes <ArrowRight size={16} />
                </button>
              </section>
            ) : (
              <div className="circuit-arena-grid">
                <section
                  className="circuit-brief"
                  aria-labelledby="circuit-brief-title"
                >
                  <div className="circuit-section-head">
                    <h2 id="circuit-brief-title">
                      <Bolt size={17} /> Track brief
                    </h2>
                    <span>Python</span>
                  </div>
                  <div>
                    <h3>Keep the relay alive.</h3>
                    <p>{room.brief?.description}</p>
                    <details className="circuit-examples">
                      <summary>
                        Public checkpoints <ChevronDown size={15} />
                      </summary>
                      <dl>
                        {room.brief?.examples.map((item) => (
                          <div key={item.id}>
                            <dt>{item.name}</dt>
                            <dd>
                              <code>
                                solve(
                                {item.args
                                  .map((arg) => JSON.stringify(arg))
                                  .join(", ")}
                                ) → {JSON.stringify(item.expected)}
                              </code>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                    <div className="circuit-scoring">
                      <span>
                        <b>60</b> Prompt quality
                      </span>
                      <span>
                        <b>40</b> Checkpoints
                      </span>
                    </div>
                  </div>
                </section>
                <section
                  className="circuit-terminal"
                  aria-labelledby="circuit-terminal-title"
                >
                  <div className="circuit-section-head">
                    <h2 id="circuit-terminal-title">
                      <Code2 size={17} /> Prompt terminal
                    </h2>
                    <span>
                      {room.you.attempts.length}/{room.you.attempt_limit}{" "}
                      attempts used
                    </span>
                  </div>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (readyToPrompt) void command("prompts");
                    }}
                  >
                    <label className="circuit-sr" htmlFor="circuit-prompt">
                      Race prompt
                    </label>
                    <textarea
                      id="circuit-prompt"
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      maxLength={maxPrompt}
                      spellCheck={false}
                      placeholder="Tell your AI what to implement, how to handle edge cases, and exactly what to return…"
                      disabled={
                        room.you.locked ||
                        room.state === "judging" ||
                        room.you.judging ||
                        action === "prompts"
                      }
                      onKeyDown={(event) => {
                        if (
                          (event.ctrlKey || event.metaKey) &&
                          event.key === "Enter" &&
                          readyToPrompt
                        ) {
                          event.preventDefault();
                          void command("prompts");
                        }
                      }}
                    />
                    <div className="circuit-terminal-meta">
                      <span>
                        {draft.length}/{maxPrompt}
                      </span>
                      <span>Ctrl / ⌘ + Enter</span>
                    </div>
                    {errorNotice}
                    {(room.you.judging ||
                      action === "prompts" ||
                      room.state === "judging") && (
                      <p className="circuit-judging" role="status">
                        <Radio size={14} />{" "}
                        {room.state === "judging"
                          ? "Finishing prompts that were in flight…"
                          : "AI is generating and the runner is checking your code…"}
                      </p>
                    )}
                    <div className="circuit-terminal-buttons">
                      {room.you.locked ? (
                        <span className="circuit-waiting">
                          <BadgeCheck size={17} /> Score locked
                        </span>
                      ) : (
                        <>
                          <button
                            className="circuit-primary"
                            disabled={!readyToPrompt}
                            type="submit"
                          >
                            <Bolt size={16} /> Launch prompt
                          </button>
                          <button
                            className="circuit-copy-button"
                            disabled={
                              room.state !== "racing" ||
                              room.you.judging ||
                              !room.you.attempts.length ||
                              !!action
                            }
                            type="button"
                            onClick={() => void command("lock")}
                          >
                            <LockKeyhole size={14} /> Lock best score
                          </button>
                        </>
                      )}
                    </div>
                  </form>
                </section>
              </div>
            )}
            {room.you.attempts.length > 0 && (
              <section
                className="circuit-reports"
                aria-label="Your attempt reports"
              >
                <h2>Your attempt reports</h2>
                {room.you.attempts
                  .map((attempt, index) => (
                    <AttemptReport
                      key={attempt.id}
                      attempt={attempt}
                      index={index}
                      testTotal={room.test_total}
                      newest={index === room.you.attempts.length - 1}
                    />
                  ))
                  .reverse()}
              </section>
            )}
          </>
        )}
      </main>
      <footer className="circuit-width circuit-footer">
        <span>
          <Flag size={15} /> Prompt Circuit
        </span>
        <Link href="/">
          ProofLoop home <ArrowUpRight size={14} />
        </Link>
      </footer>
    </div>
  );
}
