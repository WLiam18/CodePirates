"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

type Props = { playing: boolean; onReady: () => void; onFallback: () => void };

export default function ProofBuddyCanvas({
  playing,
  onReady,
  onFallback,
}: Props) {
  const mount = useRef<HTMLDivElement>(null);
  const enabled = useRef(playing);
  const sync = useRef<() => void>(null);

  useEffect(() => {
    enabled.current = playing;
    sync.current?.();
  }, [playing]);

  useEffect(() => {
    const target = mount.current;
    if (!target) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      onFallback();
      return;
    }

    const scene = new THREE.Scene();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.24;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.55));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.setAttribute("aria-hidden", "true");
    target.appendChild(renderer.domElement);

    const camera = new THREE.OrthographicCamera(-3, 3, 2.7, -2.7, 0.1, 40);
    const focus = new THREE.Vector3(0, 1.65, 0.03);
    camera.position.set(6.4, 6.1, 10.8);
    camera.lookAt(focus);
    scene.add(new THREE.HemisphereLight(0xf9f4ff, 0xb3a3c9, 2.25));
    const light = new THREE.DirectionalLight(0xffefd9, 3.05);
    light.position.set(-3, 7, 5);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    light.shadow.camera.left = light.shadow.camera.bottom = -4;
    light.shadow.camera.right = light.shadow.camera.top = 4;
    light.shadow.camera.far = 18;
    light.shadow.bias = -0.0002;
    light.shadow.normalBias = 0.032;
    scene.add(light);
    const rim = new THREE.DirectionalLight(0xe1d4ff, 1.25);
    rim.position.set(4, 4, -3);
    scene.add(rim);

    let asset: THREE.Group | undefined;
    let head: THREE.Object3D | undefined;
    let body: THREE.Object3D | undefined;
    let arms: (THREE.Object3D | undefined)[] = [];
    let eyes: (THREE.Object3D | undefined)[] = [];
    let visible = false;
    let disposed = false;
    let running = false;
    let previous = 0;
    let elapsed = 0;
    let offsetX = 0;
    let offsetY = 0;

    function draw(now: number) {
      const delta = previous ? Math.min(0.05, (now - previous) / 1000) : 0.016;
      previous = now;
      elapsed += delta;
      if (head) {
        head.rotation.y = THREE.MathUtils.lerp(
          head.rotation.y,
          Math.sin(elapsed * 0.83) * 0.14 + offsetX * 0.31,
          1 - Math.exp(-delta * 5),
        );
        head.rotation.z = THREE.MathUtils.lerp(
          head.rotation.z,
          -0.04 + offsetY * 0.1 + Math.sin(elapsed) * 0.033,
          1 - Math.exp(-delta * 4),
        );
      }
      if (body) body.position.y = 1.02 + Math.sin(elapsed * 1.65) * 0.048;
      if (arms[0]) arms[0].rotation.z = -0.07 + Math.sin(elapsed * 1.3) * 0.085;
      if (arms[1]) {
        const lift = Math.pow(Math.max(0, Math.sin(elapsed * 0.86 + 0.6)), 4);
        arms[1].rotation.x = -0.065 - lift * 0.25;
        arms[1].rotation.z = lift * 0.14;
      }
      const blink = Math.max(
        0,
        1 - Math.abs(((elapsed + 0.17) % 4.1) - 0.26) * 12,
      );
      for (const eye of eyes) {
        if (eye) eye.scale.y = 1 - blink * 0.88;
      }
      renderer.render(scene, camera);
    }

    function resize() {
      if (!target) return;
      const width = Math.max(1, target.clientWidth);
      const height = Math.max(1, target.clientHeight);
      const aspect = width / height;
      const vertical = Math.max(5.25, 5.8 / aspect);
      camera.top = vertical / 2;
      camera.bottom = -vertical / 2;
      camera.left = (-vertical * aspect) / 2;
      camera.right = (vertical * aspect) / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      if (asset && !running) renderer.render(scene, camera);
    }

    function syncAnimation() {
      if (disposed || !asset) return;
      const next = visible && enabled.current && !document.hidden;
      if (next === running) return;
      running = next;
      previous = 0;
      renderer.setAnimationLoop(next ? draw : null);
    }

    function pointer(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !target) return;
      const rect = target.getBoundingClientRect();
      offsetX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      offsetY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    }
    function resetPointer() {
      offsetX = offsetY = 0;
    }
    function contextLost(event: Event) {
      event.preventDefault();
      renderer.setAnimationLoop(null);
      onFallback();
    }

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(target);
    resize();
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncAnimation();
    });
    intersection.observe(target);
    sync.current = syncAnimation;
    document.addEventListener("visibilitychange", syncAnimation);
    target.addEventListener("pointermove", pointer);
    target.addEventListener("pointerleave", resetPointer);
    renderer.domElement.addEventListener("webglcontextlost", contextLost);
    new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync("/home/proof-buddy.glb")
      .then(({ scene: model }) => {
        if (disposed) {
          releaseModel(model);
          return;
        }
        model.traverse((part) => {
          if (part instanceof THREE.Mesh) {
            part.castShadow = true;
            part.receiveShadow = true;
          }
        });
        asset = model;
        scene.add(model);
        head = model.getObjectByName("Head");
        body = model.getObjectByName("Buddy");
        arms = ["ArmLeft", "ArmRight"].map((name) =>
          model.getObjectByName(name),
        );
        eyes = ["EyeLeft", "EyeRight"].map((name) =>
          model.getObjectByName(name),
        );
        renderer.render(scene, camera);
        syncAnimation();
        onReady();
      })
      .catch(() => {
        if (!disposed) onFallback();
      });

    return () => {
      disposed = true;
      sync.current = null;
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener("visibilitychange", syncAnimation);
      target.removeEventListener("pointermove", pointer);
      target.removeEventListener("pointerleave", resetPointer);
      renderer.domElement.removeEventListener("webglcontextlost", contextLost);
      if (asset) releaseModel(asset);
      light.shadow.dispose();
      renderer.domElement.remove();
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [onReady, onFallback]);

  return <div ref={mount} className="home-buddy-canvas" aria-hidden="true" />;
}

function releaseModel(model: THREE.Group) {
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  model.traverse((item) => {
    if (!(item instanceof THREE.Mesh)) return;
    geometry.add(item.geometry);
    for (const material of Array.isArray(item.material)
      ? item.material
      : [item.material]) {
      materials.add(material);
    }
  });
  geometry.forEach((item) => item.dispose());
  materials.forEach((item) => item.dispose());
}
