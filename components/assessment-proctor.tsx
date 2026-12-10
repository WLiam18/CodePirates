"use client";

import { Camera, Check, CircleAlert, Expand, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { request, RequestError, type ProctorStatus, type Session } from "./types";
import { ErrorBox } from "./ui";
import { isDeveloperToolsShortcut, type SceneSignal } from "../lib/proctor-signals";
import { useProctorVision } from "./assessment-proctor-vision";
import "./assessment-proctor.css";

type Signal = SceneSignal | "tab_hidden" | "window_left" | "camera_lost" | "text_insert" | "clipboard" | "typing_burst" | "lighting" | "background" | "devtools_shortcut";
type Incident = { id: string; kind: Signal; image?: string; characters?: number; milliseconds?: number };
type Pending = { incident: Incident; pass: string };
type Checks = { camera: boolean; bright: boolean; steady: boolean };

const pauseNotices: Partial<Record<Signal, string>> = {
  tab_hidden: "The assessment tab was hidden. Keep it visible and re-enter full screen to continue.",
  window_left: "The assessment window was left. Re-enter full screen to continue.",
  camera_lost: "Your camera video stopped. Reconnect your camera to continue.",
};
const incidentGuidance: Record<string, string> = {
  tab_hidden: "Keep this tab visible until you finish.",
  window_left: "Keep this window focused and in full screen.",
  camera_lost: "Keep your camera connected and turned on.",
  text_insert: "Type your prompt directly in the assessment.",
  clipboard: "Keep assessment content in this window.",
  typing_burst: "Use your keyboard to type prompts directly.",
  lighting: "Face a light and avoid a bright window behind you.",
  background: "Choose a spot with a steady background.",
  devtools_shortcut: "Use the workspace controls during the assessment.",
  face_missing: "Move back into the camera guide.",
  multiple_faces: "Keep one person in the camera frame.",
  head_turned: "Face the assessment screen.",
  phone_visible: "Move your phone out of the camera frame.",
  material_visible: "Clear books and printed materials from the camera frame.",
};
const emptyChecks = { camera: false, bright: false, steady: true };
type BrowserCheck = {
  client: string;
  camera: boolean;
  lighting_ok: boolean;
  fullscreen: boolean;
  visible: boolean;
};

function cameraChecks(video: HTMLVideoElement, canvas: HTMLCanvasElement, previous: number[]) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context || video.readyState < 2) return;
  context.drawImage(video, 0, 0, 32, 24);
  const pixels = context.getImageData(0, 0, 32, 24).data;
  const edges: number[] = [];
  let middle = 0;
  let middleCount = 0;
  let moving = 0;
  for (let y = 0; y < 24; y++) {
    for (let x = 0; x < 32; x++) {
      const offset = (y * 32 + x) * 4;
      const light = 0.2126 * pixels[offset] + 0.7152 * pixels[offset + 1] + 0.0722 * pixels[offset + 2];
      if (x >= 9 && x < 23 && y >= 4 && y < 20) {
        middle += light;
        middleCount++;
      } else {
        if (Math.abs((previous[edges.length] ?? light) - light) > 38) moving++;
        edges.push(light);
      }
    }
  }
  const faceLight = middle / middleCount;
  const backgroundLight = edges.reduce((sum, light) => sum + light, 0) / edges.length;
  return {
    edges,
    bright: faceLight >= 42 && faceLight < 244 && (faceLight >= 80 || backgroundLight - faceLight < 75),
    steady: moving / edges.length < 0.30,
  };
}

function snapshot(video: HTMLVideoElement | null) {
  if (!video || video.readyState < 2 || !video.videoWidth) return;
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(video.videoWidth, 360);
  canvas.height = Math.round(canvas.width * video.videoHeight / video.videoWidth);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  const jpeg = canvas.toDataURL("image/jpeg", 0.63).split(",")[1];
  return jpeg?.length <= 58_000 ? jpeg : undefined;
}

async function enterFullScreen() {
  if (document.fullscreenElement) return;
  let timer: number | undefined;
  try {
    await Promise.race([
      document.documentElement.requestFullscreen(),
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error("Full screen was not available.")), 5000);
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}

export function useAssessmentProctor({
  sid, access, status, monitored, onSession,
}: {
  sid: string;
  access: string;
  status?: ProctorStatus;
  monitored: boolean;
  onSession: (session: Session) => void;
}) {
  const [consent, setConsent] = useState(status?.state !== "setup");
  const [checks, setChecks] = useState<Checks>(emptyChecks);
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [notice, setNotice] = useState("");
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const cachedFrame = useRef<string | undefined>(undefined);
  const client = useRef("");
  const lastPass = useRef("");
  const recheck = useRef(true);
  const mounted = useRef(false);
  const transitioning = useRef(false);
  const inFlight = useRef<Promise<void> | null>(null);
  const pendingImage = useRef<Pending | null>(null);
  const recentSignals = useRef<Partial<Record<Signal, number>>>({});
  const typing = useRef<{ count: number; at: number }[]>([]);
  const receive = useRef(onSession);
  receive.current = onSession;
  const proofKey = "proofloop-proctor-" + sid;
  const monitoredAttempt = Boolean(status && monitored);
  const guarded = monitoredAttempt && (!pass || status?.state !== "active");

  const setVideo = useCallback((element: HTMLVideoElement | null) => {
    video.current = element;
    if (element && stream.current) element.srcObject = stream.current;
  }, []);

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    cachedFrame.current = undefined;
  }, []);

  useEffect(() => {
    mounted.current = monitoredAttempt;
    if (monitoredAttempt) return () => { mounted.current = false; stopCamera(); };
    stopCamera();
    lastPass.current = "";
    pendingImage.current = null;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, [monitoredAttempt, stopCamera]);

  const enableCamera = useCallback(async () => {
    if (transitioning.current) return;
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !document.fullscreenEnabled) {
      setError("Open this assessment in a desktop browser with camera and full-screen support.");
      return;
    }
    transitioning.current = true;
    setPending("Waiting for camera permission…");
    stopCamera();
    setChecks(emptyChecks);
    try {
      const camera = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      });
      if (!mounted.current) {
        camera.getTracks().forEach(track => track.stop());
        return;
      }
      stream.current = camera;
      if (video.current) video.current.srcObject = camera;
    } catch {
      setError("Camera access is unavailable. Check this site's permissions and close other apps using the camera.");
    } finally {
      transitioning.current = false;
      setPending("");
    }
  }, [stopCamera]);

  const browserCheck = useCallback((): BrowserCheck => ({
    client: client.current,
    camera: Boolean(stream.current?.getVideoTracks().some(track => track.readyState === "live" && !track.muted) &&
      video.current && video.current.readyState >= 2 && video.current.videoWidth),
    lighting_ok: true,
    fullscreen: Boolean(document.fullscreenElement),
    visible: !document.hidden && document.hasFocus(),
  }), []);

  const send = useCallback(async (item: Pending, keepalive = false) => {
    const result = await request<{ session: Session }>(sid + "/proctor/incident", {
      method: "POST", access, data: item.incident, proctor: item.pass, keepalive,
      signal: AbortSignal.timeout(12_000),
    });
    receive.current(result.session);
  }, [access, sid]);

  const readPending = useCallback(() => {
    try {
      return JSON.parse(sessionStorage.getItem(proofKey) || "null") as Pending | null;
    } catch {
      return null;
    }
  }, [proofKey]);

  const clearPending = useCallback((id: string) => {
    if (pendingImage.current?.incident.id === id) pendingImage.current = null;
    try {
      if (readPending()?.incident.id === id) sessionStorage.removeItem(proofKey);
    } catch { /* An unavailable browser store must not stop recovery. */ }
  }, [proofKey, readPending]);

  const flag = useCallback((kind: Signal, details?: Pick<Incident, "characters" | "milliseconds" | "image">, keepalive = false) => {
    if (!monitoredAttempt || recheck.current || !lastPass.current) return;
    const now = Date.now();
    const pauseNotice = pauseNotices[kind];
    if (!pauseNotice && now - (recentSignals.current[kind] ?? 0) < (kind === "text_insert" ? 5500 : 95000)) return;
    recentSignals.current[kind] = now;
    const incident: Incident = {
      kind, id: crypto.randomUUID(), ...details,
      image: details?.image || snapshot(video.current) || cachedFrame.current,
    };
    const item = { incident, pass: lastPass.current };
    if (pauseNotice) {
      recheck.current = true;
      pendingImage.current = item;
      setPass("");
      setNotice(pauseNotice);
      try {
        // Keep the event reference for reconnect. Camera data always stays in memory until the upload.
        sessionStorage.setItem(proofKey, JSON.stringify({ ...item, incident: { ...incident, image: undefined } }));
      } catch { /* The server also detects a new window on resume. */ }
    }
    const delivery = send(item, keepalive).then(() => clearPending(incident.id)).catch(() => {
      if (pauseNotice) setNotice("The assessment is paused. Reconnect to save the incident and recheck your camera.");
    });
    if (pauseNotice) inFlight.current = delivery;
  }, [clearPending, monitoredAttempt, proofKey, send]);

  const scene = useProctorVision({
    video,
    running: monitoredAttempt && checks.camera,
    useSignals: !guarded && checks.bright,
    capture: snapshot,
    report: flag,
  });
  const { face } = scene;

  const enter = useCallback(async () => {
    if (transitioning.current || !consent || !checks.camera || !checks.bright || face === "multiple") return;
    transitioning.current = true;
    setError("");
    setPending("Checking your setup…");
    try {
      try {
        await enterFullScreen();
      } catch {
        setError("Your browser couldn’t enter full screen. Check your browser permissions or use an approved desktop browser that supports it.");
        return;
      }
      await inFlight.current;
      const queued = pendingImage.current ?? readPending();
      if (queued) {
        await send(queued);
        clearPending(queued.incident.id);
      }
      client.current ||= crypto.randomUUID();
      const result = await request<{ session: Session; pass?: string }>(sid + "/proctor/ready", {
        method: "POST", access,
        data: { ...browserCheck(), consent, lighting_ok: checks.bright },
        signal: AbortSignal.timeout(15_000),
      });
      lastPass.current = result.pass || "";
      recheck.current = !result.pass;
      setPass(result.pass || "");
      setNotice("");
      receive.current(result.session);
      if (document.hidden) flag("tab_hidden", undefined, true);
    } catch (failure) {
      setError(failure instanceof RequestError ? failure.message : "The server check was interrupted. Try again from this tab.");
    } finally {
      transitioning.current = false;
      setPending("");
    }
  }, [access, browserCheck, checks, clearPending, consent, face, flag, readPending, send, sid]);

  useEffect(() => {
    if (!monitoredAttempt) return;
    let exitTimer: number | undefined;
    function changed() {
      window.clearTimeout(exitTimer);
      if (!document.hasFocus() || !document.fullscreenElement) {
        exitTimer = window.setTimeout(() => {
          if (document.hidden) flag("tab_hidden", undefined, true);
          else if (!document.hasFocus() || !document.fullscreenElement) flag("window_left");
        }, 1200);
      }
    }
    function visibilityChanged() {
      if (document.hidden) {
        window.clearTimeout(exitTimer);
        flag("tab_hidden", undefined, true);
      } else changed();
    }
    function leaving() { flag(document.hidden ? "tab_hidden" : "window_left", undefined, true); }
    function inspectorShortcut(event: KeyboardEvent) {
      if (recheck.current || !lastPass.current || !event.isTrusted || !isDeveloperToolsShortcut(event)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) flag("devtools_shortcut");
    }
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("visibilitychange", visibilityChanged);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("blur", changed);
    window.addEventListener("focus", changed);
    window.addEventListener("keydown", inspectorShortcut, true);
    return () => {
      window.clearTimeout(exitTimer);
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("visibilitychange", visibilityChanged);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("blur", changed);
      window.removeEventListener("focus", changed);
      window.removeEventListener("keydown", inspectorShortcut, true);
    };
  }, [flag, monitoredAttempt]);

  useEffect(() => {
    if (!monitoredAttempt) return;
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    let edges: number[] = [];
    let lost = 0;
    let dark = 0;
    let movement = 0;
    let ticks = 0;
    const check = () => {
      const source = video.current;
      const camera = browserCheck().camera;
      if (!camera || !source) {
        setChecks(emptyChecks);
        if (++lost >= 6) flag("camera_lost");
        return;
      }
      lost = 0;
      const quality = cameraChecks(source, canvas, edges);
      if (!quality) return;
      edges = quality.edges;
      setChecks({ camera, bright: quality.bright, steady: quality.steady });
      dark = quality.bright ? 0 : dark + 1;
      movement = quality.steady ? 0 : movement + 1;
      if (dark >= 6) flag("lighting");
      if (movement >= 5) flag("background");
      if (!recheck.current && ++ticks % 3 === 0) cachedFrame.current = snapshot(source) || cachedFrame.current;
    };
    const timer = window.setInterval(check, 1100);
    return () => window.clearInterval(timer);
  }, [browserCheck, flag, monitoredAttempt]);

  useEffect(() => {
    if (!monitoredAttempt || !pass) return;
    let busy = false;
    let cancelled = false;
    async function heartbeat() {
      if (busy || recheck.current || !navigator.onLine || !lastPass.current) return;
      const checks = browserCheck();
      if (!checks.visible || !checks.fullscreen || !checks.camera) return;
      busy = true;
      try {
        const result = await request<{ pass: string }>(sid + "/proctor/heartbeat", {
          method: "POST", access, data: checks, proctor: lastPass.current,
          signal: AbortSignal.timeout(9000),
        });
        if (!cancelled && !recheck.current) {
          lastPass.current = result.pass;
          setPass(result.pass);
        }
      } catch (failure) {
        if (!cancelled && failure instanceof RequestError && failure.status === 423) {
          recheck.current = true;
          setPass("");
          setNotice("Recheck your setup to continue.");
        }
      } finally {
        busy = false;
      }
    }
    const timer = window.setInterval(heartbeat, 10_000);
    window.addEventListener("online", heartbeat);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener("online", heartbeat); };
  }, [access, browserCheck, monitoredAttempt, pass, sid]);

  const recordTyping = (characters: number) => {
    if (!monitoredAttempt || characters <= 0) return;
    const now = performance.now();
    typing.current = [...typing.current.filter(row => row.at >= now - 2400), { count: characters, at: now }];
    const total = typing.current.reduce((sum, row) => sum + row.count, 0);
    const elapsed = Math.round(now - typing.current[0].at);
    if (total >= 70 && elapsed >= 150) flag("typing_burst", { characters: total, milliseconds: elapsed });
  };

  return { guarded, pass, checks, face, scene, setVideo, enableCamera, consent, setConsent, pending, error, notice, enter, flag, recordTyping };
}

export function AssessmentProctor({
  proctor, status, timedOut, remaining,
}: {
  proctor: ReturnType<typeof useAssessmentProctor>;
  status: ProctorStatus;
  timedOut: boolean;
  remaining: string;
}) {
  const [dismissedIncident, dismissIncident] = useState("");
  const checking = proctor.guarded;
  const returns = Math.max(0, status.return_limit - status.exits);
  const setup = status.state === "setup";
  const incident = status.last_incident;
  const showIncident = incident && incident.id !== dismissedIncident;
  const lastFlag = status.flags === status.flag_limit - 1;
  const faceFeedback = proctor.face === "multiple" ? "Keep one person in view"
    : proctor.face === "adjust" ? "Move closer and center your face"
    : proctor.face === "missing" ? "Face out of frame"
    : proctor.face === "turned" ? "Face the assessment screen"
    : proctor.face === "positioned" ? "Face centered" : "Center your face in the guide";
  return (
    <section className={checking ? "proctor-check" : "proctor-strip"} aria-label="Assessment integrity">
      <div className="proctor-camera">
        <video ref={proctor.setVideo} autoPlay playsInline muted aria-label="Your live camera preview" />
        {proctor.checks.camera ? <span className="proctor-frame" aria-hidden="true" /> : <Camera size={28} aria-hidden="true" />}
      </div>
      <div className="proctor-detail">
        {checking ? (
          <>
            <span className="proctor-eyebrow"><ShieldCheck size={17} /> {setup ? "System check" : "Assessment paused"}</span>
            <h1>{setup ? "Get your setup ready" : "Return to the assessment"}</h1>
            <p>{setup
              ? "Use a desktop browser. Turn on your camera, sit facing a light, and enter full screen. The timer starts after these checks."
              : proctor.notice || status.reason || "The timer continues. Confirm your camera and full-screen setup to resume."}</p>
            {!setup && <p role="timer" aria-label="Time remaining">{remaining} remaining</p>}
          </>
        ) : <strong><ShieldCheck size={16} /> Proctored assessment</strong>}
        <ul className="proctor-checks" aria-label="Live camera checks">
          <li data-ok={proctor.checks.camera}><Camera size={15} /> {proctor.checks.camera ? "Camera live" : "Camera off"}</li>
          {proctor.checks.camera && (
            <>
              <li data-ok={proctor.checks.bright}>{proctor.checks.bright ? "Lighting looks good" : "Face a light and avoid a bright window behind you"}</li>
              <li data-ok={proctor.checks.steady}>{proctor.checks.steady ? "Background stable" : "Movement in background"}</li>
              <li data-ok={proctor.face === "positioned"}>{faceFeedback}</li>
              {proctor.scene.phone && <li>Possible phone in view</li>}
              {proctor.scene.material && <li>Possible reading material in view</li>}
              {proctor.scene.loading && <li>Preparing local camera checks…</li>}
              {proctor.scene.unavailable && <li>Some camera checks unavailable</li>}
            </>
          )}
        </ul>
        <p className="proctor-counts">{returns} {returns === 1 ? "return" : "returns"} left · {status.flags}/{status.flag_limit} counted flags</p>
        {showIncident && (
          <div className="proctor-incident" data-counted={incident.counted}>
            <div className="proctor-incident-message" role="alert">
              <CircleAlert size={17} aria-hidden="true" />
              <div>
                <strong>{incident.counted ? "Integrity flag recorded" : "Logged for evaluator review"}</strong>
                <p>{incident.label}. {incidentGuidance[incident.kind]}</p>
              </div>
            </div>
            <button className="icon-btn" type="button" aria-label="Dismiss integrity notice" onClick={() => dismissIncident(incident.id)}>
              <X size={16} />
            </button>
          </div>
        )}
        {(lastFlag || returns === 0) && (
          <p className="proctor-last-chance" role="alert">
            {lastFlag ? "The next counted flag will end your attempt." : "Another tab switch or window exit will end your attempt."}
          </p>
        )}
        {checking && (
          <>
            {setup && (
              <label className="proctor-consent">
                <input type="checkbox" checked={proctor.consent} onChange={(event) => proctor.setConsent(event.target.checked)} />
                <span>I understand that switching tabs or leaving the assessment pauses my attempt. I can return {status.return_limit} times. Another exit or reaching {status.flag_limit} counted flags ends the attempt. This browser checks camera framing, visible phones, and reading material. ProofLoop may save still images when an incident occurs. Authorized reviewers can see them for {status.retention_days} days.</span>
              </label>
            )}
            <ErrorBox error={proctor.error} />
            <div className="proctor-actions">
              <button className="studio-btn quiet" type="button" disabled={!proctor.consent || !!proctor.pending} onClick={proctor.enableCamera}>
                <Camera size={16} /> {proctor.checks.camera ? "Reconnect camera" : "Enable camera"}
              </button>
              <button className="studio-btn accent" type="button" disabled={!proctor.consent || !proctor.checks.camera || !proctor.checks.bright || proctor.face === "multiple" || timedOut || !!proctor.pending} onClick={proctor.enter}>
                {setup ? <Check size={16} /> : <Expand size={16} />} {setup ? "Enter full screen and start" : "Re-enter full screen"}
              </button>
              {proctor.pending && <small role="status">{proctor.pending}</small>}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
