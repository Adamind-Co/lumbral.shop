"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

export type ShoeVariant = "arena" | "bosque" | "grafito";

export interface ShoeShowcase3DProps {
  /** 0 = Subir producto, 1 = Variantes y tallas, 2 = Precio y stock, 3 = Listo para WhatsApp */
  activeStep: number;
  variant?: ShoeVariant;
  inStock?: boolean;
  className?: string;
}

const VARIANT_COLORS: Record<
  ShoeVariant,
  { mesh: number; suede: number; accent: number; sole: number }
> = {
  arena: {
    mesh: 0xeae4d8,
    suede: 0xcab69b,
    accent: 0xd94e1f,
    sole: 0xa46834,
  },
  bosque: {
    mesh: 0xedf2ef,
    suede: 0x2d5a47,
    accent: 0x0b3b2e,
    sole: 0x8c6239,
  },
  grafito: {
    mesh: 0xe2e8f0,
    suede: 0x334155,
    accent: 0x0f172a,
    sole: 0x475569,
  },
};

/**
 * Visor 3D interactivo de producto completo integrado en la vista previa del catálogo Luma.
 * Cambia de ángulo, variante de color y estado de disponibilidad en sincronía con los pasos.
 */
export default function ShoeShowcase3D({
  activeStep,
  variant = "arena",
  inStock = true,
  className,
}: ShoeShowcase3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stepRef = useRef(activeStep);
  const variantRef = useRef<ShoeVariant>(variant);
  const inStockRef = useRef(inStock);

  useEffect(() => {
    stepRef.current = activeStep;
  }, [activeStep]);

  useEffect(() => {
    variantRef.current = variant;
  }, [variant]);

  useEffect(() => {
    inStockRef.current = inStock;
  }, [inStock]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 240;

    // Renderer
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);

    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "pan-y";
    container.appendChild(renderer.domElement);

    // Scene & Camera
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 50);
    camera.position.set(2.25, 1.3, 2.75);
    camera.lookAt(0, 0.18, 0);

    // Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xdbe2ea, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffaf3, 2.2);
    keyLight.position.set(3.2, 5.2, 3.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 14;
    keyLight.shadow.camera.left = -2.4;
    keyLight.shadow.camera.right = 2.4;
    keyLight.shadow.camera.top = 2.4;
    keyLight.shadow.camera.bottom = -2.4;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe2e8f0, 1.05);
    rimLight.position.set(-3.5, 2.8, -3.2);
    scene.add(rimLight);

    const warmBounce = new THREE.PointLight(0xd94e1f, 2.0, 7, 2);
    warmBounce.position.set(-1.6, 0.9, 1.8);
    scene.add(warmBounce);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    const initialPalette = VARIANT_COLORS[variantRef.current];

    const matGumSole = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialPalette.sole,
        roughness: 0.84,
        metalness: 0.04,
      })
    );
    const matMidsole = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4f2ed,
        roughness: 0.52,
        metalness: 0.02,
      })
    );
    const matMesh = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialPalette.mesh,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    const matSuede = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialPalette.suede,
        roughness: 0.95,
        metalness: 0.02,
      })
    );
    const matAccent = trackMat(
      new THREE.MeshStandardMaterial({
        color: initialPalette.accent,
        roughness: 0.42,
        metalness: 0.08,
      })
    );
    const matLaces = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfaf8f4,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    const matMetal = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.28,
        metalness: 0.78,
      })
    );
    const matLining = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.75,
        metalness: 0.05,
      })
    );
    const matPlinth = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        roughness: 0.75,
        metalness: 0.05,
      })
    );
    const matPlinthRing = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.4,
        metalness: 0.35,
      })
    );

    // Shadow Floor + Architectural Plinth
    const shadowFloor = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(10, 10)),
      trackMat(new THREE.ShadowMaterial({ opacity: 0.12 }))
    );
    shadowFloor.rotation.x = -Math.PI / 2;
    shadowFloor.position.y = -0.34;
    shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    const plinthGroup = new THREE.Group();
    const plinthDisc = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(1.38, 1.44, 0.12, 48)),
      matPlinth
    );
    plinthDisc.position.y = -0.28;
    plinthDisc.receiveShadow = true;
    plinthGroup.add(plinthDisc);

    const plinthRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(1.39, 0.012, 12, 64)),
      matPlinthRing
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = -0.22;
    plinthGroup.add(plinthRing);
    scene.add(plinthGroup);

    // Complete Sneaker Rig (always whole & recognizable)
    const sneakerRig = new THREE.Group();
    sneakerRig.position.y = -0.02;
    scene.add(sneakerRig);

    const createFootprintShape = (lengthScale = 1, widthScale = 1) => {
      const s = new THREE.Shape();
      s.moveTo(-0.86 * lengthScale, -0.28 * widthScale);
      s.bezierCurveTo(
        -0.96 * lengthScale,
        -0.08 * widthScale,
        -0.96 * lengthScale,
        0.08 * widthScale,
        -0.86 * lengthScale,
        0.28 * widthScale
      );
      s.bezierCurveTo(
        -0.42 * lengthScale,
        0.36 * widthScale,
        0.18 * lengthScale,
        0.39 * widthScale,
        0.74 * lengthScale,
        0.31 * widthScale
      );
      s.bezierCurveTo(
        1.04 * lengthScale,
        0.24 * widthScale,
        1.08 * lengthScale,
        -0.22 * widthScale,
        0.74 * lengthScale,
        -0.31 * widthScale
      );
      s.bezierCurveTo(
        0.18 * lengthScale,
        -0.38 * widthScale,
        -0.42 * lengthScale,
        -0.34 * widthScale,
        -0.86 * lengthScale,
        -0.28 * widthScale
      );
      return s;
    };

    // Outsole + Lugs
    const outsoleGeo = trackGeo(
      new THREE.ExtrudeGeometry(createFootprintShape(1.01, 1.02), {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 3,
      })
    );
    outsoleGeo.rotateX(-Math.PI / 2);
    const outsole = new THREE.Mesh(outsoleGeo, matGumSole);
    outsole.position.y = -0.18;
    sneakerRig.add(outsole);

    const lugGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.035, 0.56));
    for (let i = 0; i < 8; i++) {
      const lug = new THREE.Mesh(lugGeo, matGumSole);
      lug.position.set(-0.68 + i * 0.2, -0.195, 0);
      sneakerRig.add(lug);
    }

    // Midsole EVA
    const midsoleGeo = trackGeo(
      new THREE.ExtrudeGeometry(createFootprintShape(0.99, 0.99), {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.02,
        bevelSegments: 4,
      })
    );
    midsoleGeo.rotateX(-Math.PI / 2);
    const midsole = new THREE.Mesh(midsoleGeo, matMidsole);
    midsole.position.y = -0.08;
    sneakerRig.add(midsole);

    // Breathable Mesh Upper
    const upperBodyGeo = trackGeo(
      new THREE.ExtrudeGeometry(createFootprintShape(0.94, 0.94), {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.05,
        bevelSegments: 6,
      })
    );
    upperBodyGeo.rotateX(-Math.PI / 2);
    const upperBody = new THREE.Mesh(upperBodyGeo, matMesh);
    upperBody.position.y = 0.06;
    sneakerRig.add(upperBody);

    // Suede Toe Cap
    const toeCap = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.35, 28, 20)),
      matSuede
    );
    toeCap.scale.set(1.38, 0.56, 0.94);
    toeCap.position.set(0.58, 0.19, 0);
    sneakerRig.add(toeCap);

    // Side Suede Quarters & Accent Stitch
    const quarterGeo = trackGeo(new THREE.BoxGeometry(0.95, 0.24, 0.06));
    [-0.33, 0.33].forEach((zPos) => {
      const quarter = new THREE.Mesh(quarterGeo, matSuede);
      quarter.position.set(-0.12, 0.21, zPos);
      quarter.rotation.y = zPos > 0 ? -0.05 : 0.05;
      sneakerRig.add(quarter);

      const stitchCurve = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.24, 0.016, 10, 28, Math.PI * 0.72)),
        matAccent
      );
      stitchCurve.position.set(0.06, 0.14, zPos + (zPos > 0 ? 0.032 : -0.032));
      stitchCurve.rotation.z = 0.35;
      sneakerRig.add(stitchCurve);
    });

    // Heel Counter & Collar
    const heelWrap = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(
          0.34,
          0.36,
          0.42,
          28,
          1,
          false,
          Math.PI * 0.55,
          Math.PI * 0.9
        )
      ),
      matSuede
    );
    heelWrap.rotation.y = -Math.PI / 2;
    heelWrap.position.set(-0.58, 0.29, 0);
    sneakerRig.add(heelWrap);

    const collarRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.28, 0.075, 16, 32)),
      matMidsole
    );
    collarRim.rotation.x = Math.PI / 2;
    collarRim.scale.set(1.22, 0.95, 1);
    collarRim.position.set(-0.52, 0.52, 0);
    sneakerRig.add(collarRim);

    const innerLining = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.24, 0.22, 0.28, 24)),
      matLining
    );
    innerLining.scale.set(1.18, 1, 0.92);
    innerLining.position.set(-0.5, 0.38, 0);
    sneakerRig.add(innerLining);

    const heelTab = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.24, 0.24)),
      matAccent
    );
    heelTab.position.set(-0.84, 0.46, 0);
    heelTab.rotation.z = 0.16;
    sneakerRig.add(heelTab);

    const tongue = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.46, 0.34, 0.34)),
      matMesh
    );
    tongue.position.set(-0.08, 0.49, 0);
    tongue.rotation.z = -0.45;
    sneakerRig.add(tongue);

    const tongueTag = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.09, 0.16)),
      matLining
    );
    tongueTag.position.set(-0.19, 0.64, 0);
    tongueTag.rotation.z = -0.45;
    sneakerRig.add(tongueTag);

    // Laces & Eyelets
    const laceGeo = trackGeo(new THREE.CapsuleGeometry(0.022, 0.34, 6, 12));
    const eyeletGeo = trackGeo(new THREE.TorusGeometry(0.024, 0.007, 8, 16));

    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const xPos = 0.36 - t * 0.44;
      const yPos = 0.36 + t * 0.17;

      const lace = new THREE.Mesh(laceGeo, matLaces);
      lace.rotation.x = Math.PI / 2;
      lace.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.14;
      lace.position.set(xPos, yPos, 0);
      sneakerRig.add(lace);

      [-0.19, 0.19].forEach((zEye) => {
        const eyelet = new THREE.Mesh(eyeletGeo, matMetal);
        eyelet.rotation.x = Math.PI / 2;
        eyelet.position.set(xPos, yPos - 0.015, zEye);
        sneakerRig.add(eyelet);
      });
    }

    sneakerRig.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Interactive Drag-to-Orbit
    let isDragging = false;
    let lastPointerX = 0;
    let userYawOffset = 0;
    let targetYawOffset = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastPointerX = e.clientX;
      renderer.domElement.style.cursor = "grabbing";
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastPointerX;
      lastPointerX = e.clientX;
      targetYawOffset += dx * 0.009;
    };
    const onPointerUp = () => {
      isDragging = false;
      renderer.domElement.style.cursor = "grab";
    };

    renderer.domElement.style.cursor = "grab";
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    // Animation loop using THREE.Timer
    const timer = new THREE.Timer();
    timer.connect(document);

    // Camera/pose angles per catalog step (always showing the complete sneaker)
    const stepPoses = [
      // Step 0: Clean 3/4 upload view
      { rotY: -0.35, tiltZ: 0.02, scale: 1.0 },
      // Step 1: Side profile to inspect color variant & silhouette
      { rotY: 0.08, tiltZ: 0.0, scale: 1.04 },
      // Step 2: Dynamic 3/4 heel/price highlight
      { rotY: 0.55, tiltZ: -0.02, scale: 1.02 },
      // Step 3: Hero storefront angle
      { rotY: -0.18, tiltZ: 0.03, scale: 1.05 },
    ];

    const targetMeshColor = new THREE.Color();
    const targetSuedeColor = new THREE.Color();
    const targetAccentColor = new THREE.Color();
    const targetSoleColor = new THREE.Color();

    let currentRotY = stepPoses[0].rotY;
    let currentTiltZ = stepPoses[0].tiltZ;
    let currentScale = stepPoses[0].scale;
    let idleTime = 0;

    const animate = () => {
      timer.update();
      const delta = Math.min(timer.getDelta(), 0.05);
      const damp = prefersReducedMotion ? 1 : 1 - Math.exp(-7 * delta);

      const pose = stepPoses[Math.min(3, Math.max(0, stepRef.current))];
      const palette = VARIANT_COLORS[variantRef.current];
      const available = inStockRef.current;

      // Smoothly transition colorway when variant changes
      targetMeshColor.setHex(available ? palette.mesh : 0xd1d5db);
      targetSuedeColor.setHex(available ? palette.suede : 0x9ca3af);
      targetAccentColor.setHex(available ? palette.accent : 0x6b7280);
      targetSoleColor.setHex(available ? palette.sole : 0x9ca3af);

      matMesh.color.lerp(targetMeshColor, damp);
      matSuede.color.lerp(targetSuedeColor, damp);
      matAccent.color.lerp(targetAccentColor, damp);
      matGumSole.color.lerp(targetSoleColor, damp);

      const targetKeyIntensity = available ? 2.2 : 1.35;
      keyLight.intensity += (targetKeyIntensity - keyLight.intensity) * damp;

      currentRotY += (pose.rotY - currentRotY) * damp;
      currentTiltZ += (pose.tiltZ - currentTiltZ) * damp;
      currentScale += (pose.scale - currentScale) * damp;
      userYawOffset += (targetYawOffset - userYawOffset) * damp;

      if (!prefersReducedMotion && !isDragging) {
        idleTime += delta;
        sneakerRig.position.y = -0.02 + Math.sin(idleTime * 1.4) * 0.022;
      }

      sneakerRig.scale.setScalar(currentScale);
      sneakerRig.rotation.z = currentTiltZ;
      sneakerRig.rotation.y =
        currentRotY +
        userYawOffset +
        (prefersReducedMotion ? 0 : Math.sin(idleTime * 0.45) * 0.12);

      renderer.render(scene, camera);
    };

    renderer.setAnimationLoop(animate);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      renderer.setAnimationLoop(null);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={className}
      aria-label="Vista 3D interactiva del producto en el catálogo Luma"
    />
  );
}
