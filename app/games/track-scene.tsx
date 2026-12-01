"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { assetRoot, cars, type CarId, type FrameSource } from "./race-model";

type TrackProps = { frame: FrameSource; preview?: boolean };
type Vehicle = {
  group: THREE.Group;
  model: CarId;
  position: number;
  glow: THREE.Mesh;
  tire: THREE.Mesh;
};

function loadLine() {
  return fetch(assetRoot + "line.json").then((response) => {
    if (!response.ok) throw new Error("Course route unavailable");
    return response.json() as Promise<[number, number, number][]>;
  });
}

function pointAt(
  line: THREE.Vector3[],
  progress: number,
  destination: THREE.Vector3,
) {
  const step = (((progress % 1) + 1) % 1) * line.length;
  const index = Math.floor(step) % line.length;
  return destination
    .copy(line[index])
    .lerp(line[(index + 1) % line.length], step % 1);
}

function cleanScene(scene: THREE.Scene) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const meshMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    meshMaterials.forEach((item) => materials.add(item));
  });
  geometries.forEach((item) => item.dispose());
  materials.forEach((item) => item.dispose());
}

function shadowMark() {
  const mark = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({
      color: 0x34455d,
      opacity: 0.24,
      transparent: true,
      depthWrite: false,
    }),
  );
  mark.geometry.rotateX(-Math.PI / 2);
  mark.scale.set(1.12, 1, 1.82);
  mark.position.y = 0.025;
  return mark;
}

function boostMark(color: number) {
  const geometry = new THREE.RingGeometry(0.78, 1.02, 26);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color,
    opacity: 0.3,
    transparent: true,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.position.y = 0.046;
  ring.scale.set(1.12, 1, 1.74);
  ring.visible = false;
  return ring;
}

export default function TrackScene({ frame, preview = false }: TrackProps) {
  const mount = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">(
    "loading",
  );

  useEffect(() => {
    const holder = mount.current;
    if (!holder) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setStatus("fallback");
      return;
    }

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdce5ec);
    scene.fog = new THREE.Fog(0xdce5ec, 90, 236);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    const pixelLimit = matchMedia("(pointer: coarse)").matches ? 1.25 : 1.65;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelLimit));
    renderer.domElement.setAttribute("aria-hidden", "true");
    holder.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(43, 1, 0.12, 430);
    scene.add(new THREE.HemisphereLight(0xf7fbff, 0x8794a6, 2.15));
    const sun = new THREE.DirectionalLight(0xfff4de, 3);
    sun.position.set(-25, 52, 34);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -69;
    sun.shadow.camera.right = sun.shadow.camera.top = 69;
    sun.shadow.camera.far = 165;
    sun.shadow.normalBias = 0.05;
    sun.shadow.bias = -0.00015;
    scene.add(sun);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshLambertMaterial({ color: 0xd5e0e8 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.96;
    ground.receiveShadow = true;
    scene.add(ground);

    function resize() {
      if (!holder) return;
      const width = Math.max(1, holder.clientWidth);
      const height = Math.max(1, holder.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(holder);
    resize();

    const lost = (event: Event) => {
      event.preventDefault();
      setStatus("fallback");
      renderer.setAnimationLoop(null);
    };
    renderer.domElement.addEventListener("webglcontextlost", lost);

    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const modelSources = new Map<CarId, THREE.Group>();
    const vehicles = new Map<string, Vehicle>();
    const targetPosition = new THREE.Vector3();
    const behind = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const cameraPosition = new THREE.Vector3();
    const cameraTarget = new THREE.Vector3();
    const currentTarget = new THREE.Vector3();
    const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let previous = 0;
    let firstFrame = true;
    let disposed = false;

    function spawn(id: string, model: CarId, lane: number, progress: number) {
      const previousCar = vehicles.get(id);
      if (previousCar) {
        scene.remove(previousCar.group);
        for (const item of [previousCar.glow, previousCar.tire]) {
          item.geometry.dispose();
          (item.material as THREE.Material).dispose();
        }
      }
      const modelRoot = modelSources.get(model);
      if (!modelRoot) return;
      const group = clone(modelRoot) as THREE.Group;
      const tire = shadowMark();
      const glow = boostMark(lane === 0 ? 0xff6954 : 0x77a6ff);
      group.add(tire, glow);
      scene.add(group);
      const vehicle = { group, model, position: progress, glow, tire };
      vehicles.set(id, vehicle);
      return vehicle;
    }

    Promise.all([
      loader.loadAsync(assetRoot + "course.glb").then((value) => value.scene),
      loadLine(),
      ...cars.map((car) =>
        loader
          .loadAsync(assetRoot + car.id + ".glb")
          .then((value) => value.scene),
      ),
    ])
      .then(([course, coordinates, ...models]) => {
        scene.add(course);
        for (const [index, source] of models.entries()) {
          modelSources.set(cars[index].id, source);
          if (disposed) scene.add(source);
        }
        if (disposed) {
          cleanScene(scene);
          return;
        }
        course.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.castShadow = true;
            object.receiveShadow = true;
            const materials = Array.isArray(object.material)
              ? object.material
              : [object.material];
            materials.forEach((material: THREE.Material) => {
              material.side = THREE.DoubleSide;
            });
          }
        });
        const line = coordinates.map(
          (coordinates) => new THREE.Vector3(...coordinates),
        );
        renderer.shadowMap.needsUpdate = true;
        renderer.setAnimationLoop((now) => {
          const seconds = previous
            ? Math.min(0.06, (now - previous) / 1000)
            : 0.016;
          previous = now;
          const active = frame.current(now);
          const showTrack = active.view === "track" || reduceMotion;
          const ids = new Set(active.cars.map((driver) => driver.id));
          for (const [id, vehicle] of vehicles) {
            vehicle.group.visible = ids.has(id);
          }

          for (const driver of active.cars) {
            let vehicle = vehicles.get(driver.id);
            if (!vehicle || vehicle.model !== driver.car)
              vehicle = spawn(
                driver.id,
                driver.car,
                driver.lane,
                driver.progress,
              );
            if (!vehicle) continue;
            vehicle.position =
              Math.abs(vehicle.position - driver.progress) > 0.19
                ? driver.progress
                : THREE.MathUtils.lerp(
                    vehicle.position,
                    driver.progress,
                    1 - Math.exp(-seconds * 9),
                  );
            pointAt(line, vehicle.position, targetPosition);
            pointAt(line, vehicle.position + 0.0025, tangent)
              .sub(pointAt(line, vehicle.position - 0.0025, behind))
              .normalize();
            normal.set(tangent.z, 0, -tangent.x).normalize();
            vehicle.group.position
              .copy(targetPosition)
              .addScaledVector(normal, driver.lane === 0 ? -1.43 : 1.43);
            vehicle.group.position.y += 0.025;
            vehicle.group.rotation.y = Math.atan2(tangent.x, tangent.z);
            vehicle.group.rotation.x = -Math.asin(tangent.y);
            vehicle.glow.visible = driver.boosting;
            if (driver.boosting) {
              (vehicle.glow.material as THREE.MeshBasicMaterial).opacity =
                0.29 + 0.11 * Math.sin(now / 135);
            }

            if (driver.id === active.focus && !showTrack) {
              cameraTarget
                .copy(vehicle.group.position)
                .addScaledVector(tangent, 5.0);
              cameraTarget.y += 0.8;
              cameraPosition
                .copy(vehicle.group.position)
                .addScaledVector(tangent, -9.5);
              cameraPosition.y += 5.65;
              cameraPosition.addScaledVector(normal, 1.45);
            }
          }

          if (showTrack) {
            const distance =
              camera.aspect < 1 ? 1.39 : camera.aspect > 1.95 ? 0.94 : 1.08;
            cameraPosition.set(49 * distance, 103 * distance, 62 * distance);
            cameraTarget.set(0, 1.65, 0);
          }
          const interpolation =
            firstFrame || reduceMotion ? 1 : 1 - Math.exp(-seconds * 5.0);
          camera.position.lerp(cameraPosition, interpolation);
          currentTarget.lerp(cameraTarget, interpolation);
          camera.lookAt(currentTarget);
          firstFrame = false;
          renderer.render(scene, camera);
        });
        setStatus("ready");
      })
      .catch(() => {
        if (!disposed) setStatus("fallback");
      });

    return () => {
      disposed = true;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.domElement.remove();
      modelSources.forEach((source) => scene.add(source));
      cleanScene(scene);
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [frame]);

  return (
    <div
      className="pc-track"
      data-render={status}
      data-preview={preview || undefined}
    >
      <div className="pc-course-poster" aria-hidden="true" />
      <div className="pc-canvas" ref={mount} />
      {status === "fallback" && !preview && (
        <span className="pc-render-note">Track map view</span>
      )}
    </div>
  );
}
