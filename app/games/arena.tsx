"use client";

import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  Flag,
  Keyboard,
  Radio,
  Trophy,
  Zap,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { requestWhenReady } from "../../components/types";
import {
  assetRoot,
  carInfo,
  difficulties,
  duelLaps,
  progressFor,
  type CameraView,
  type CarId,
  type Driver,
  type FrameSource,
  type PracticeFocus,
  type PromptGate,
  type RaceRoom,
  type Receipt,
  type Seat,
  type TutorialQuestion,
} from "./race-model";

export const CourseScene = dynamic(() => import("./track-scene"), {
  ssr: false,
  loading: () => (
    <div className="pc-track">
      <div className="pc-course-poster" />
    </div>
  ),
});

type OptionsProps = {
  task: string;
  brief?: string;
  choices: string[];
  choice: number | null;
  disabled?: boolean;
  onChoose: (index: number) => void;
};

function PromptOptions({
  task,
  brief,
  choices,
  choice,
  disabled,
  onChoose,
}: OptionsProps) {
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat)
        return;
      if (
        event.target instanceof HTMLElement &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)
      )
        return;
      if (choice === null && !disabled && ["1", "2", "3"].includes(event.key)) {
        onChoose(Number(event.key) - 1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [choice, disabled, onChoose]);

  return (
    <>
      <p className="pc-task">{task}</p>
      {brief && <p className="pc-brief">{brief}</p>}
      <ol className="pc-options" aria-label="Prompt options">
        {choices.map((option, index) => (
          <li key={option}>
            <button
              type="button"
              className={choice === index ? "is-chosen" : undefined}
              disabled={disabled || choice !== null}
              onClick={() => onChoose(index)}
            >
              <kbd>{index + 1}</kbd>
              <span>{option}</span>
              {choice === index && <Check size={16} aria-label="Selected" />}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function CameraSwitch({
  camera,
  change,
}: {
  camera: CameraView;
  change: (view: CameraView) => void;
}) {
  return (
    <div className="pc-camera">
      <Camera size={16} aria-hidden="true" />
      <button
        type="button"
        aria-pressed={camera === "chase"}
        onClick={() => change("chase")}
      >
        Chase
      </button>
      <button
        type="button"
        aria-pressed={camera === "track"}
        onClick={() => change("track")}
      >
        Track
      </button>
    </div>
  );
}

function CourseDisplay({
  frame,
  camera,
  change,
  status,
  children,
}: {
  frame: FrameSource;
  camera: CameraView;
  change: (view: CameraView) => void;
  status: string;
  children?: ReactNode;
}) {
  return (
    <div className="pc-playfield">
      <div className="pc-field-top">
        <span>
          <Flag size={15} aria-hidden="true" /> Solstice Circuit
        </span>
        <span>{status}</span>
      </div>
      <div className="pc-stage">
        <CourseScene frame={frame} />
        {children}
      </div>
      <div className="pc-field-bottom">
        <span>Camera view</span>
        <CameraSwitch camera={camera} change={change} />
      </div>
    </div>
  );
}

function DriverStrip({
  residents,
  own,
  room,
  elapsed,
}: {
  residents: Driver[];
  own: string;
  room: RaceRoom;
  elapsed: number;
}) {
  return (
    <ol className="pc-drivers" aria-label="Live drivers">
      {residents.map((driver) => {
        const percent = Math.floor(progressFor(room, driver, elapsed) * 100);
        return (
          <li
            key={driver.id}
            className={driver.lane === 0 ? "pc-lane-a" : "pc-lane-b"}
          >
            <img
              src={assetRoot + driver.car + ".webp"}
              alt=""
              width={103}
              height={60}
            />
            <div>
              <p>
                <strong>{driver.name}</strong>
                {driver.id === own && <small> You</small>}
              </p>
              <span>
                {driver.answered ? "Prompt locked" : carInfo(driver.car).name}
              </span>
            </div>
            <strong className="pc-points">
              {driver.score}
              <small> pts</small>
            </strong>
            <progress
              aria-label={driver.name + " race progress"}
              max={100}
              value={percent}
            />
          </li>
        );
      })}
    </ol>
  );
}

function CoachNote({ receipt }: { receipt: Receipt }) {
  return (
    <div className="pc-coach">
      <span className="pc-boost">
        <Zap size={16} />{" "}
        {receipt.points ? "+" + receipt.points + " points" : "0 points"}
      </span>
      <h3>{receipt.skill}</h3>
      <p>{receipt.feedback}</p>
      {receipt.points < 20 && (
        <p className="pc-best">
          <strong>A stronger prompt</strong>
          {receipt.best}
        </p>
      )}
    </div>
  );
}

function LiveGate({
  gate,
  choice,
  pending,
  seconds,
  room,
  onChoose,
}: {
  gate: PromptGate;
  choice: number | null;
  pending: number | null;
  seconds: number;
  room: RaceRoom;
  onChoose: (index: number) => void;
}) {
  const left = Math.max(0, Math.ceil(seconds));
  const window = gate.closes - (gate.opens ?? gate.closes - room.timing.window);
  const bothLocked = room.players.every((driver) => driver.answered);
  const opponentLocked = room.players.some(
    (driver) => driver.id !== room.you.id && driver.answered,
  );
  return (
    <>
      <div className="pc-panel-bar">
        <span>
          Gate {gate.index + 1} of {room.gate_count}
        </span>
        <span
          className={left <= 4 && choice === null ? "pc-time-low" : undefined}
        >
          {bothLocked ? "Both locked" : left + "s"}
        </span>
      </div>
      <progress
        className={
          left <= 4 && choice === null
            ? "pc-gate-timer pc-time-low"
            : "pc-gate-timer"
        }
        aria-label="Time remaining to choose"
        max={window}
        value={Math.min(window, Math.max(0, seconds))}
      />
      <div className="pc-panel-content">
        <h2>{gate.skill}</h2>
        <PromptOptions
          task={gate.task}
          brief={gate.brief}
          choices={gate.choices}
          choice={choice ?? pending}
          disabled={pending !== null || left === 0}
          onChoose={onChoose}
        />
        <p className="pc-panel-hint" role="status">
          {choice !== null ? (
            <>
              <Check size={14} />{" "}
              {bothLocked
                ? "Boosts incoming"
                : "Locked in. Waiting for your rival."}
            </>
          ) : pending !== null ? (
            <>Locking your choice…</>
          ) : left === 0 ? (
            <>Gate closed. Checking both choices…</>
          ) : opponentLocked ? (
            <>Your rival has locked in. You still have time to choose.</>
          ) : (
            <>
              <Keyboard size={15} /> Choose a prompt or press 1, 2, or 3.
            </>
          )}
        </p>
      </div>
    </>
  );
}

function RaceResult({
  room,
  toGarage,
}: {
  room: RaceRoom;
  toGarage: () => void;
}) {
  const winner = room.players.find((driver) => driver.id === room.winners[0]);
  const tied = room.winners.length > 1;
  return (
    <section className="pc-finish" aria-labelledby="pc-result">
      <div>
        <Trophy size={25} aria-hidden="true" />
        <h2 id="pc-result">
          {tied ? "Photo finish. It’s a tie." : winner?.name + " wins"}
        </h2>
        <p>
          {tied
            ? "Both drivers earned " + winner?.score + " points."
            : winner?.score + " of 100 prompt points"}
        </p>
      </div>
      <button className="pc-secondary" type="button" onClick={toGarage}>
        Back to garage <ArrowRight size={16} />
      </button>
    </section>
  );
}

export function ReviewChoices({
  receipts,
  openFirst = false,
}: {
  receipts: Receipt[];
  openFirst?: boolean;
}) {
  return receipts.map((receipt) => (
    <details key={receipt.index} open={openFirst && receipt.index === 0}>
      <summary>
        <span>
          {receipt.index + 1}. {receipt.skill}
        </span>
        <span>
          {receipt.selected === null ? "Missed · " : ""}
          {receipt.points}/20 <ChevronDown size={16} aria-hidden="true" />
        </span>
      </summary>
      <div className="pc-review-body">
        <p>{receipt.task}</p>
        {receipt.options ? (
          <ol className="pc-review-options" aria-label="Prompt options and feedback">
            {receipt.options.map((option, index) => (
              <li key={index} data-chosen={receipt.selected_index === index ? "" : undefined}>
                <div className="pc-review-option-meta">
                  <strong>Option {index + 1}</strong>
                  {receipt.selected_index === index && <span>Your choice</span>}
                  {option.points === 20 && <span>Best prompt</span>}
                  <span className="pc-review-option-points">{option.points}/20</span>
                </div>
                <p className="pc-review-prompt">{option.text}</p>
                <p>{option.feedback}</p>
              </li>
            ))}
          </ol>
        ) : (
          <>
            <p><strong>Your prompt</strong> {receipt.selected ?? "Gate missed"}</p>
            <p>{receipt.feedback}</p>
            {receipt.points < 20 && (
              <p><strong>Best prompt</strong> {receipt.best} {receipt.best_feedback}</p>
            )}
          </>
        )}
      </div>
    </details>
  ));
}

function RaceCoaching({ seat }: { seat: Seat }) {
  const [tip, setTip] = useState<PracticeFocus>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function getTip() {
    setPending(true);
    setError("");
    try {
      setTip(await requestWhenReady<PracticeFocus>("/circuit-coach", {
        method: "POST",
        data: seat,
        signal: AbortSignal.timeout(32_000),
      }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Couldn't load your practice tip.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="pc-race-coaching">
      {tip ? (
        <div role="status">
          <strong>Practice next · Gate {tip.gate + 1}, {tip.skill}</strong>
          <p>{tip.tip}</p>
          {tip.source === "laya" && <small>Selected with Laya</small>}
        </div>
      ) : (
        <button className="pc-secondary" type="button" disabled={pending} onClick={getTip}>
          {pending ? "Finding a practice tip…" : "Get a practice tip"}
        </button>
      )}
      {error && <p className="pc-error" role="alert">{error}</p>}
    </div>
  );
}

export function RaceArena({
  room,
  seat,
  serverTime,
  connected,
  busy,
  error,
  onChoose,
  toGarage,
}: {
  room: RaceRoom;
  seat?: Seat;
  serverTime: (now?: number) => number;
  connected: boolean;
  busy: string;
  error: string;
  onChoose: (gate: number, choice: number) => void;
  toGarage: () => void;
}) {
  const [camera, setCamera] = useState<CameraView>("chase");
  const [clock, setClock] = useState(serverTime);
  const [pendingAnswer, setPendingAnswer] = useState<{
    gate: number;
    choice: number;
  }>();
  const starts = room.starts ?? 0;
  const state = room.state;
  const elapsed = Math.max(0, clock - starts);
  const latest = room.you.receipts.at(-1);
  const activeGate = room.gate;
  const targetGate =
    room.schedule?.[room.you.receipts.length]?.[0] ??
    room.timing.first + room.you.receipts.length * room.timing.interval;
  const inGrid = clock < starts;
  const finished = state === "results";
  const raceView = inGrid || finished ? "track" : camera;
  const own = room.players.find((driver) => driver.id === room.you.id);
  const lap = own
    ? Math.min(
        duelLaps,
        Math.floor(progressFor(room, own, elapsed) * duelLaps) + 1,
      )
    : 1;

  useEffect(() => {
    const update = () => setClock(serverTime());
    update();
    if (finished) return;
    const timer = window.setInterval(update, 100);
    return () => window.clearInterval(timer);
  }, [serverTime, finished]);

  const frame: FrameSource = useRef(() => ({
    cars: [],
    focus: "",
    view: "track",
  }));
  frame.current = (now) => {
    const sinceStart = serverTime(now) - starts;
    return {
      focus: room.you.id,
      view: raceView,
      cars: room.players.map((driver) => {
        const last = driver.boosts.length - 1;
        const triggered =
          room.schedule?.[last]?.[1] ??
          room.timing.first + last * room.timing.interval + room.timing.window;
        return {
          id: driver.id,
          lane: driver.lane,
          car: driver.car,
          progress: finished
            ? duelLaps + 0.018
            : progressFor(room, driver, sinceStart) * (duelLaps + 0.018),
          boosting:
            !finished &&
            driver.boosts[last] > 0 &&
            sinceStart >= triggered &&
            sinceStart - triggered < 4,
        };
      }),
    };
  };

  return (
    <>
      <header className="pc-arena-head">
        <div>
          <button className="pc-text-button" type="button" onClick={toGarage}>
            <ArrowLeft size={15} /> Garage
          </button>
          <h1>Solstice Circuit</h1>
        </div>
        <div className="pc-race-status">
          <span className="pc-level-tag">
            {difficulties[room.difficulty ?? "easy"].label}
          </span>
          <span className="pc-live">
            <Radio size={16} />{" "}
            {finished ? "Race complete" : connected ? "Live" : "Reconnecting…"}
          </span>
        </div>
      </header>
      <DriverStrip
        residents={room.players}
        own={room.you.id}
        room={room}
        elapsed={elapsed}
      />
      <div className="pc-arena-layout" data-duel="">
        <CourseDisplay
          frame={frame}
          camera={camera}
          change={setCamera}
          status={
            inGrid
              ? "Starting grid"
              : finished
                ? "Finish line"
                : "Lap " + lap + " of " + duelLaps
          }
        >
          {inGrid && (
            <div className="pc-countdown" role="status">
              <span>Get ready</span>
              <strong>{Math.max(1, Math.ceil(starts - clock))}</strong>
            </div>
          )}
        </CourseDisplay>
        <section className="pc-prompt-panel" aria-label="Prompt gate">
          {activeGate && !finished ? (
            <LiveGate
              gate={activeGate}
              choice={room.you.locked_choice}
              pending={
                busy === "answer" && pendingAnswer?.gate === activeGate.index
                  ? pendingAnswer.choice
                  : null
              }
              seconds={activeGate.closes - clock}
              room={room}
              onChoose={(choice) => {
                setPendingAnswer({ gate: activeGate.index, choice });
                onChoose(activeGate.index, choice);
              }}
            />
          ) : (
            <>
              <div className="pc-panel-bar">
                <span>
                  {finished
                    ? "Debrief"
                    : inGrid
                      ? "On the grid"
                      : "Between gates"}
                </span>
                <span>
                  {Math.min(room.you.receipts.length, room.gate_count)} /{" "}
                  {room.gate_count}
                </span>
              </div>
              <div className="pc-panel-content">
                {finished ? (
                  <>
                    <h2>You scored {own?.score ?? 0} / {room.gate_count * 20}</h2>
                    <p>See what each prompt did well and which details were missing.</p>
                    <a href="#pc-debrief" className="pc-primary">
                      Review {room.gate_count} gates <ChevronDown size={16} aria-hidden="true" />
                    </a>
                  </>
                ) : latest ? (
                  <CoachNote receipt={latest} />
                ) : (
                  <>
                    <h2>Get ready to choose.</h2>
                    <p>
                      Your car drives itself. Pick the strongest prompt at each
                      gate to give it a boost.
                    </p>
                  </>
                )}
                {!finished && (
                  <p className="pc-next-gate">
                    {room.you.receipts.length >= room.gate_count
                      ? "Final stretch"
                      : "Next prompt in " +
                        Math.max(0, Math.ceil(targetGate - elapsed)) +
                        "s"}
                  </p>
                )}
              </div>
            </>
          )}
          {error && (
            <p className="pc-error" role="alert">
              {error}
            </p>
          )}
        </section>
      </div>
      {finished && (
        <>
          <RaceResult room={room} toGarage={toGarage} />
          <section className="pc-review" aria-labelledby="pc-debrief">
            <h2 id="pc-debrief">Race debrief</h2>
            {seat && <RaceCoaching seat={seat} />}
            <ReviewChoices receipts={room.you.receipts} openFirst />
          </section>
        </>
      )}
    </>
  );
}

export function TutorialArena({
  questions,
  car,
  toGarage,
}: {
  questions: TutorialQuestion[];
  car: CarId;
  toGarage: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [selections, setSelections] = useState<number[]>([]);
  const [camera, setCamera] = useState<CameraView>("chase");
  const [done, setDone] = useState(false);
  const motion = useRef({
    progress: 0,
    anchor: 0,
    from: 0,
    to: 0.23,
    duration: 12500,
    boost: false,
  });
  const question = questions[index];
  const chosen = selections[index] ?? null;
  const points = selections.reduce(
    (total, choice, gate) => total + questions[gate].choices[choice].points,
    0,
  );
  const answer = chosen === null ? undefined : question.choices[chosen];
  const best = question.choices.reduce((a, b) => (a.points > b.points ? a : b));
  const frame: FrameSource = useRef(() => ({
    cars: [],
    focus: "",
    view: "track",
  }));
  frame.current = (now) => {
    const movement = motion.current;
    if (!movement.anchor) movement.anchor = now;
    const t = Math.max(0, (now - movement.anchor) / movement.duration);
    const next = movement.boost ? Math.min(1, t) : 1 - Math.exp(-t);
    movement.progress = movement.from + next * (movement.to - movement.from);
    return {
      focus: "tutorial",
      view: done ? "track" : camera,
      cars: [
        {
          id: "tutorial",
          car,
          lane: 0,
          progress: movement.progress,
          boosting: movement.boost && t < 1,
        },
      ],
    };
  };

  function choose(choice: number) {
    if (chosen !== null) return;
    const award = question.choices[choice].points;
    setSelections((previous) =>
      previous.length === index ? [...previous, choice] : previous,
    );
    motion.current = {
      ...motion.current,
      anchor: 0,
      from: motion.current.progress,
      to: (index + 1) * 0.3,
      duration: award ? 1900 : 3200,
      boost: award > 0,
    };
  }

  function next() {
    if (index === questions.length - 1) {
      setDone(true);
      motion.current = {
        ...motion.current,
        anchor: 0,
        from: motion.current.progress,
        to: 1.018,
        duration: 2800,
        boost: true,
      };
      return;
    }
    motion.current = {
      ...motion.current,
      anchor: 0,
      from: motion.current.progress,
      to: (index + 1) * 0.3 + 0.23,
      duration: 12500,
      boost: false,
    };
    setIndex((previous) => previous + 1);
  }

  return (
    <>
      <header className="pc-arena-head">
        <div>
          <button className="pc-text-button" type="button" onClick={toGarage}>
            <ArrowLeft size={15} /> Garage
          </button>
          <h1>Practice lap</h1>
        </div>
        <span className="pc-live">
          {points} / {questions.length * 20} points
        </span>
      </header>
      <div className="pc-arena-layout">
        <CourseDisplay
          frame={frame}
          camera={camera}
          change={setCamera}
          status="Solo tutorial"
        />
        <section className="pc-prompt-panel" aria-label="Tutorial prompt">
          <div className="pc-panel-bar">
            <span>
              {done
                ? "Lap complete"
                : "Prompt " + (index + 1) + " of " + questions.length}
            </span>
            <span>At your pace</span>
          </div>
          <div className="pc-panel-content">
            {done ? (
              <>
                <Trophy size={25} />
                <h2>You finished the practice lap.</h2>
                <p>
                  Review the options to see what made each prompt stronger or weaker.
                </p>
                <a href="#pc-practice-debrief" className="pc-primary">
                  Review your choices <ChevronDown size={16} aria-hidden="true" />
                </a>
                <button className="pc-primary" type="button" onClick={toGarage}>
                  Back to garage <ArrowRight size={16} />
                </button>
              </>
            ) : (
              <>
                <h2>{question.skill}</h2>
                {!answer ? (
                  <>
                    <PromptOptions
                      task={question.task}
                      choices={question.choices.map((item) => item.text)}
                      choice={chosen}
                      onChoose={choose}
                    />
                    <p className="pc-panel-hint">
                      <Keyboard size={15} /> Choose a prompt or press 1, 2, or
                      3.
                    </p>
                  </>
                ) : (
                  <>
                    <span className="pc-boost">
                      <Zap size={16} /> {answer.points ? "+" : ""}
                      {answer.points} points
                    </span>
                    <p>{answer.feedback}</p>
                    {answer.points < 20 && (
                      <p className="pc-best">
                        <strong>A stronger prompt</strong>
                        {best.text}
                      </p>
                    )}
                    <button className="pc-primary" type="button" onClick={next}>
                      {index === questions.length - 1
                        ? "Finish practice lap"
                        : "Next prompt"}{" "}
                      <ArrowRight size={16} />
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </section>
      </div>
      {done && (
        <section className="pc-review" aria-labelledby="pc-practice-debrief">
          <h2 id="pc-practice-debrief">Practice lap debrief</h2>
          <ReviewChoices
            openFirst
            receipts={selections.map((selectedIndex, gate) => {
              const { skill, task, choices } = questions[gate];
              const selected = choices[selectedIndex];
              const best = choices.reduce((a, b) => (a.points > b.points ? a : b));
              return {
                index: gate,
                skill,
                task,
                points: selected.points,
                selected: selected.text,
                feedback: selected.feedback,
                best: best.text,
                best_feedback: best.feedback,
                options: choices,
                selected_index: selectedIndex,
              };
            })}
          />
        </section>
      )}
    </>
  );
}
