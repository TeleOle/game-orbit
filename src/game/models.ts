import * as THREE from 'three';
import { PLANET_COLORS, type PlanetKind, type ShipId } from './types';
import type { TextureLibrary } from './textures';

export interface SpacecraftAssembly {
  root: THREE.Group;
  body: THREE.Group;
  thrusterGlow: THREE.Mesh;
  thrusterLight: THREE.PointLight;
  beaconMat: THREE.MeshStandardMaterial;
  setBoostReady: (ready: boolean) => void;
  dispose: () => void;
}

export interface PlanetAssembly {
  root: THREE.Group;
  coreGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  moonPivot: THREE.Group | null;
  specialRing: THREE.Mesh | null;
  catchRing: THREE.LineLoop;
  catchRingMat: THREE.LineDashedMaterial;
  innerGlowRing: THREE.Mesh;
  innerGlowMat: THREE.MeshBasicMaterial;
  fuseMesh: THREE.Mesh;
  fuseMat: THREE.MeshBasicMaterial;
  setFuseArc: (ratio: number | null) => void;
  setIsNext: (isNext: boolean) => void;
  setIsCurrent: (isCurrent: boolean) => void;
  dispose: () => void;
}

export function createSpacecraftModel(shipId: ShipId, isSoftwareGl: boolean): SpacecraftAssembly {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const disposables: Array<{ dispose: () => void }> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Ship theme palettes with clear roughness/metalness contrast
  const theme = {
    hopper: { hull: 0xf7f5ff, hullMetal: 0.14, hullRough: 0.26, accent: 0xff8a65, trim: 0xb7b8cc, canopy: 0x2de0d2, plume: 0xffe066, beacon: 0x4fd1c5 },
    comet: { hull: 0xfff3d4, hullMetal: 0.42, hullRough: 0.22, accent: 0xf6c453, trim: 0xd99b26, canopy: 0xff8a65, plume: 0xffc145, beacon: 0xffe066 },
    prism: { hull: 0xd8fff9, hullMetal: 0.35, hullRough: 0.18, accent: 0x4fd1c5, trim: 0x8fa8ff, canopy: 0x66e3ff, plume: 0x66ffe8, beacon: 0x9df0e8 },
    apex: { hull: 0x2a2346, hullMetal: 0.72, hullRough: 0.24, accent: 0xf47ca8, trim: 0xe6b89c, canopy: 0xc4a6ff, plume: 0xf47ca8, beacon: 0xffe066 },
  }[shipId];

  const hullMat = track(new THREE.MeshPhysicalMaterial({
    color: theme.hull,
    roughness: theme.hullRough,
    metalness: theme.hullMetal,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
  }));
  const trimMat = track(new THREE.MeshStandardMaterial({
    color: theme.trim,
    roughness: 0.24,
    metalness: 0.9,
  }));
  const accentMat = track(new THREE.MeshStandardMaterial({
    color: theme.accent,
    roughness: 0.52,
    metalness: 0.22,
  }));
  const nozzleMat = track(new THREE.MeshStandardMaterial({
    color: 0x3b4059,
    roughness: 0.38,
    metalness: 0.86,
  }));
  const canopyMat = track(new THREE.MeshPhysicalMaterial({
    color: theme.canopy,
    emissive: theme.canopy,
    emissiveIntensity: 0.35,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
    transparent: true,
    opacity: isSoftwareGl ? 0.88 : 0.92,
  }));
  const thrusterMat = track(new THREE.MeshBasicMaterial({
    color: theme.plume,
  }));
  const beaconMat = track(new THREE.MeshStandardMaterial({
    color: theme.beacon,
    emissive: theme.beacon,
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.2,
  }));

  // 1. Primary fuselage hull silhouette tailored per ship
  const hullPoints =
    shipId === 'comet'
      ? [
          new THREE.Vector2(0.01, -0.56),
          new THREE.Vector2(0.22, -0.44),
          new THREE.Vector2(0.29, -0.14),
          new THREE.Vector2(0.26, 0.22),
          new THREE.Vector2(0.14, 0.58),
          new THREE.Vector2(0.0, 0.78),
        ]
      : shipId === 'prism'
        ? [
            new THREE.Vector2(0.01, -0.48),
            new THREE.Vector2(0.28, -0.35),
            new THREE.Vector2(0.32, 0.0),
            new THREE.Vector2(0.2, 0.38),
            new THREE.Vector2(0.07, 0.66),
            new THREE.Vector2(0.0, 0.72),
          ]
        : shipId === 'apex'
          ? [
              new THREE.Vector2(0.01, -0.6),
              new THREE.Vector2(0.34, -0.45),
              new THREE.Vector2(0.36, -0.1),
              new THREE.Vector2(0.28, 0.3),
              new THREE.Vector2(0.12, 0.64),
              new THREE.Vector2(0.0, 0.75),
            ]
          : [
              new THREE.Vector2(0.01, -0.52),
              new THREE.Vector2(0.24, -0.44),
              new THREE.Vector2(0.32, -0.18),
              new THREE.Vector2(0.31, 0.12),
              new THREE.Vector2(0.22, 0.42),
              new THREE.Vector2(0.09, 0.62),
              new THREE.Vector2(0.0, 0.67),
            ];

  const radialSegs = shipId === 'prism' ? 6 : 20;
  const hullGeo = track(new THREE.LatheGeometry(hullPoints, radialSegs));
  hullGeo.rotateZ(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = !isSoftwareGl;
  hull.receiveShadow = true;
  body.add(hull);

  // 2. Equatorial brushed-metal collar ring
  const collarGeo = track(new THREE.TorusGeometry(shipId === 'apex' ? 0.37 : 0.325, 0.04, 12, 24));
  collarGeo.rotateY(Math.PI / 2);
  const collar = new THREE.Mesh(collarGeo, trimMat);
  collar.position.set(-0.08, 0, 0);
  body.add(collar);

  // 3. Optical glass canopy dome
  const canopyGeo = track(new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56));
  canopyGeo.scale(shipId === 'comet' ? 1.5 : 1.35, 0.84, 0.86);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0.16, 0.19, 0);
  body.add(canopy);

  // 4. Swept dorsal & ventral stabilizer fins (beveled ExtrudeGeometry)
  const finShape = new THREE.Shape();
  if (shipId === 'comet') {
    finShape.moveTo(0.16, 0.08);
    finShape.lineTo(-0.56, 0.72);
    finShape.lineTo(-0.62, 0.56);
    finShape.lineTo(-0.28, 0.08);
  } else if (shipId === 'prism') {
    finShape.moveTo(0.18, 0.1);
    finShape.lineTo(-0.18, 0.58);
    finShape.lineTo(-0.48, 0.52);
    finShape.lineTo(-0.32, 0.08);
  } else if (shipId === 'apex') {
    finShape.moveTo(0.08, 0.12);
    finShape.lineTo(-0.52, 0.74);
    finShape.lineTo(-0.68, 0.5);
    finShape.lineTo(-0.38, 0.08);
  } else {
    finShape.moveTo(0.02, 0.08);
    finShape.lineTo(-0.46, 0.56);
    finShape.lineTo(-0.56, 0.48);
    finShape.lineTo(-0.34, 0.06);
  }
  finShape.closePath();

  const finGeo = track(new THREE.ExtrudeGeometry(finShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  }));
  finGeo.translate(0, 0, -0.0275);

  const finTop = new THREE.Mesh(finGeo, accentMat);
  finTop.position.set(-0.02, 0.12, 0);
  body.add(finTop);

  const finBottom = new THREE.Mesh(finGeo, accentMat);
  finBottom.rotation.x = Math.PI;
  finBottom.position.set(-0.02, -0.12, 0);
  body.add(finBottom);

  // 5. Lateral delta winglets or twin nacelles
  if (shipId === 'comet' || shipId === 'apex') {
    const podHullGeo = track(new THREE.CylinderGeometry(0.08, 0.11, 0.56, 12));
    podHullGeo.rotateZ(-Math.PI / 2);
    const podTop = new THREE.Mesh(podHullGeo, trimMat);
    podTop.position.set(-0.32, shipId === 'apex' ? 0.56 : 0.48, 0);
    body.add(podTop);
    const podBot = new THREE.Mesh(podHullGeo, trimMat);
    podBot.position.set(-0.32, shipId === 'apex' ? -0.56 : -0.48, 0);
    body.add(podBot);
  } else {
    const wingLeft = new THREE.Mesh(finGeo, hullMat);
    wingLeft.scale.set(0.88, 0.82, 1.0);
    wingLeft.rotation.x = Math.PI / 2;
    wingLeft.position.set(-0.02, 0, 0.12);
    body.add(wingLeft);

    const wingRight = new THREE.Mesh(finGeo, hullMat);
    wingRight.scale.set(0.88, 0.82, 1.0);
    wingRight.rotation.x = -Math.PI / 2;
    wingRight.position.set(-0.02, 0, -0.12);
    body.add(wingRight);
  }

  // Optional prism orbital ring accent
  if (shipId === 'prism') {
    const auraRingGeo = track(new THREE.TorusGeometry(0.56, 0.025, 8, 36));
    auraRingGeo.rotateY(Math.PI / 2);
    const auraRing = new THREE.Mesh(auraRingGeo, beaconMat);
    auraRing.position.set(-0.18, 0, 0);
    body.add(auraRing);
  }

  // 6. Dual wingtip navigation pods (boost-charge beacons!)
  const podGeo = track(new THREE.SphereGeometry(0.068, 10, 8));
  const navY = shipId === 'comet' || shipId === 'apex' ? 0.7 : 0.61;
  const navX = shipId === 'prism' ? -0.35 : -0.5;
  const navTop = new THREE.Mesh(podGeo, beaconMat);
  navTop.position.set(navX, navY, 0);
  body.add(navTop);
  const navBottom = new THREE.Mesh(podGeo, beaconMat);
  navBottom.position.set(navX, -navY, 0);
  body.add(navBottom);

  // 7. Rear thruster bell nozzle
  const nozPoints = [
    new THREE.Vector2(0.14, 0),
    new THREE.Vector2(0.19, -0.06),
    new THREE.Vector2(0.25, -0.24),
    new THREE.Vector2(0.2, -0.25),
  ];
  const nozGeo = track(new THREE.LatheGeometry(nozPoints, 16));
  nozGeo.rotateZ(-Math.PI / 2);
  const nozzle = new THREE.Mesh(nozGeo, nozzleMat);
  nozzle.position.set(shipId === 'apex' ? -0.54 : -0.46, 0, 0);
  body.add(nozzle);

  // 8. Inner emissive plasma thruster plume
  const glowGeo = track(new THREE.ConeGeometry(0.18, 0.68, 12));
  glowGeo.rotateZ(Math.PI / 2);
  glowGeo.translate(-0.28, 0, 0);
  const thrusterGlow = new THREE.Mesh(glowGeo, thrusterMat);
  thrusterGlow.position.set(shipId === 'apex' ? -0.62 : -0.54, 0, 0);
  body.add(thrusterGlow);

  // 9. Forward sensor mast (glows brightly while boost charge is ready)
  const mastGeo = track(new THREE.CylinderGeometry(0.02, 0.04, 0.25, 10));
  mastGeo.rotateZ(-Math.PI / 2);
  const mast = new THREE.Mesh(mastGeo, trimMat);
  mast.position.set(shipId === 'comet' ? 0.84 : 0.76, 0, 0);
  body.add(mast);

  const tipGeo = track(new THREE.SphereGeometry(0.055, 10, 8));
  const tip = new THREE.Mesh(tipGeo, beaconMat);
  tip.position.set(shipId === 'comet' ? 0.98 : 0.9, 0, 0);
  body.add(tip);

  const thrusterLight = new THREE.PointLight(theme.plume, 2.5, 9, 2);
  thrusterLight.position.set(-0.68, 0, 0);
  body.add(thrusterLight);

  root.scale.setScalar(1.06);

  return {
    root,
    body,
    thrusterGlow,
    thrusterLight,
    beaconMat,
    setBoostReady(ready: boolean) {
      beaconMat.emissiveIntensity = ready ? 1.8 : 0.2;
      beaconMat.color.setHex(ready ? theme.beacon : 0x524c75);
      beaconMat.emissive.setHex(ready ? theme.beacon : 0x262140);
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createPlanetAssembly(
  radiusWorld: number,
  colorIndex: number,
  planetIndex: number,
  kind: PlanetKind,
  textures: TextureLibrary,
  isSoftwareGl: boolean
): PlanetAssembly {
  const root = new THREE.Group();
  const coreGroup = new THREE.Group();
  root.add(coreGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const bodyRadius = radiusWorld * 0.44;
  const texSet = textures.planets[colorIndex % textures.planets.length];
  const colorHex =
    kind === 'turbo'
      ? '#4fd1c5'
      : kind === 'bonus'
        ? '#ffe066'
        : kind === 'phase'
          ? '#f47ca8'
          : PLANET_COLORS[colorIndex % PLANET_COLORS.length];

  // 1. Main planetary body
  const sphereGeo = track(new THREE.SphereGeometry(bodyRadius, 36, 28));
  const sphereMat = track(new THREE.MeshStandardMaterial({
    map: texSet.map,
    bumpMap: texSet.bumpMap,
    bumpScale: 0.055,
    roughnessMap: texSet.roughnessMap,
    roughness: kind === 'bonus' ? 0.48 : 0.82,
    metalness: kind === 'bonus' ? 0.45 : kind === 'turbo' ? 0.24 : 0.06,
    emissive: kind === 'bonus' ? 0x3b2c06 : kind === 'turbo' ? 0x06383b : kind === 'phase' ? 0x3b0f26 : 0x000000,
    emissiveIntensity: kind === 'standard' ? 0 : 0.55,
  }));
  const bodyMesh = new THREE.Mesh(sphereGeo, sphereMat);
  bodyMesh.castShadow = !isSoftwareGl;
  bodyMesh.receiveShadow = true;
  coreGroup.add(bodyMesh);

  // 2. Atmospheric Fresnel rim halo
  const atmoGeo = track(new THREE.SphereGeometry(bodyRadius * 1.14, 28, 22));
  const atmoMat = track(new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(colorHex) } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying vec3 vNormal;
      varying vec3 vViewPos;
      void main() {
        float rim = 1.0 - max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
        float intensity = pow(rim, 2.5) * 0.82;
        gl_FragColor = vec4(uColor, intensity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.FrontSide,
  }));
  coreGroup.add(new THREE.Mesh(atmoGeo, atmoMat));

  // 3. Equatorial metallic survey band
  const eqRingGeo = track(new THREE.TorusGeometry(bodyRadius * 1.028, bodyRadius * 0.02, 8, 48));
  const eqRingMat = track(new THREE.MeshStandardMaterial({
    color: kind === 'bonus' ? 0xffe066 : kind === 'turbo' ? 0x7ef7ec : 0xe6e2ff,
    roughness: 0.22,
    metalness: 0.9,
  }));
  const eqRing = new THREE.Mesh(eqRingGeo, eqRingMat);
  eqRing.rotation.x = Math.PI * 0.42;
  eqRing.rotation.y = (planetIndex % 3 - 1) * 0.25;
  coreGroup.add(eqRing);

  // 4. Special planet indicator halo/beacon ring
  let specialRing: THREE.Mesh | null = null;
  if (kind !== 'standard') {
    const spGeo = track(new THREE.TorusGeometry(bodyRadius * 1.36, bodyRadius * 0.032, 8, kind === 'turbo' ? 6 : 42));
    const spMat = track(new THREE.MeshBasicMaterial({
      color: kind === 'turbo' ? 0x4fd1c5 : kind === 'bonus' ? 0xffe066 : 0xff6fa5,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }));
    specialRing = new THREE.Mesh(spGeo, spMat);
    specialRing.position.z = 0.02;
    root.add(specialRing);
  }

  // 5. Tilted wide planetary ring system on select planets
  if (planetIndex % 2 === 1 || planetIndex === 0 || kind === 'bonus') {
    const innerR = bodyRadius * 1.32;
    const outerR = bodyRadius * 1.94;
    const ringGeo = track(new THREE.RingGeometry(innerR, outerR, 48, 1));
    const pos = ringGeo.attributes.position;
    const uv = ringGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const dist = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, (dist - innerR) / (outerR - innerR), 0.5);
    }
    const ringMat = track(new THREE.MeshStandardMaterial({
      map: textures.ringMaps[(kind === 'bonus' ? 3 : colorIndex) % textures.ringMaps.length],
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      roughness: 0.55,
      metalness: 0.2,
      depthWrite: false,
    }));
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI * 0.38;
    ringMesh.rotation.y = planetIndex % 2 === 0 ? 0.32 : -0.34;
    coreGroup.add(ringMesh);
  }

  // 6. Orbiting moonlet / bonus crystal satellites
  let moonPivot: THREE.Group | null = null;
  if (planetIndex % 3 !== 2 || kind === 'bonus') {
    moonPivot = new THREE.Group();
    moonPivot.rotation.x = 0.45 + (planetIndex % 2) * 0.3;
    moonPivot.rotation.z = (planetIndex % 3) * 0.36;
    const count = kind === 'bonus' ? 2 : 1;
    const moonGeo = track(new THREE.OctahedronGeometry(Math.max(0.14, bodyRadius * 0.16), kind === 'bonus' ? 0 : 1));
    const moonMat = track(new THREE.MeshStandardMaterial({
      color: kind === 'bonus' ? 0xffe066 : 0xe9e4ff,
      emissive: kind === 'bonus' ? 0x9e7010 : 0x000000,
      emissiveIntensity: kind === 'bonus' ? 0.6 : 0,
      roughness: kind === 'bonus' ? 0.22 : 0.65,
      metalness: kind === 'bonus' ? 0.85 : 0.25,
    }));
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(moonGeo, moonMat);
      const ang = (i / count) * Math.PI * 2;
      m.position.set(Math.cos(ang) * bodyRadius * 1.56, 0, Math.sin(ang) * bodyRadius * 1.56);
      moonPivot.add(m);
    }
    coreGroup.add(moonPivot);
  }

  // 7. XY dashed orbital catch-radius ring
  const segments = 64;
  const ringPts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    ringPts.push(new THREE.Vector3(Math.cos(a) * radiusWorld, Math.sin(a) * radiusWorld, 0));
  }
  const catchGeo = track(new THREE.BufferGeometry().setFromPoints(ringPts));
  const catchRingMat = track(new THREE.LineDashedMaterial({
    color: 0x766bb8,
    dashSize: 0.2,
    gapSize: 0.26,
    transparent: true,
    opacity: 0.62,
  }));
  const catchRing = new THREE.LineLoop(catchGeo, catchRingMat);
  catchRing.computeLineDistances();
  root.add(catchRing);

  const innerGlowGeo = track(new THREE.RingGeometry(radiusWorld * 0.94, radiusWorld * 1.03, 64));
  const innerGlowMat = track(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  const innerGlowRing = new THREE.Mesh(innerGlowGeo, innerGlowMat);
  innerGlowRing.position.z = -0.02;
  root.add(innerGlowRing);

  // 8. Dynamic collapse fuse arc
  const fuseRadius = bodyRadius * 1.46;
  const fuseThickness = Math.max(0.088, radiusWorld * 0.036);
  let lastFuseSteps = -1;
  const fuseMat = track(new THREE.MeshBasicMaterial({
    color: 0xffe066,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  }));
  const fuseMesh = new THREE.Mesh(
    new THREE.RingGeometry(fuseRadius - fuseThickness, fuseRadius + fuseThickness, 64),
    fuseMat
  );
  fuseMesh.rotation.z = Math.PI / 2;
  fuseMesh.position.z = 0.04;
  fuseMesh.visible = false;
  root.add(fuseMesh);

  const setFuseArc = (ratio: number | null) => {
    if (ratio === null || ratio <= 0) {
      fuseMesh.visible = false;
      return;
    }
    fuseMesh.visible = true;
    const clamped = Math.max(0.01, Math.min(1, ratio));
    const steps = Math.max(2, Math.round(clamped * 64));
    if (steps !== lastFuseSteps) {
      lastFuseSteps = steps;
      fuseMesh.geometry.dispose();
      fuseMesh.geometry = new THREE.RingGeometry(
        fuseRadius - fuseThickness,
        fuseRadius + fuseThickness,
        steps,
        1,
        0,
        clamped * Math.PI * 2
      );
    }
    if (clamped < 0.35) fuseMat.color.setHex(0xff6b6b);
    else if (clamped < 0.6) fuseMat.color.setHex(0xffa94d);
    else fuseMat.color.setHex(kind === 'phase' ? 0xf47ca8 : 0xffe066);
  };

  const nextTint =
    kind === 'turbo' ? 0x4fd1c5 : kind === 'bonus' ? 0xffe066 : kind === 'phase' ? 0xf47ca8 : 0xffffff;

  const setIsNext = (isNext: boolean) => {
    if (isNext) {
      catchRingMat.color.setHex(nextTint);
      catchRingMat.dashSize = 0.38;
      catchRingMat.gapSize = 0.26;
      catchRingMat.opacity = 0.96;
      innerGlowMat.opacity = 0.16;
      innerGlowMat.color.setHex(nextTint === 0xffffff ? 0xffe066 : nextTint);
    } else {
      catchRingMat.color.setHex(0x766bb8);
      catchRingMat.dashSize = 0.16;
      catchRingMat.gapSize = 0.3;
      catchRingMat.opacity = 0.48;
      innerGlowMat.opacity = 0.0;
    }
    catchRing.computeLineDistances();
  };

  const setIsCurrent = (isCurrent: boolean) => {
    if (isCurrent) {
      catchRingMat.color.setHex(0x9a8fe0);
      catchRingMat.dashSize = 0.18;
      catchRingMat.gapSize = 0.26;
      catchRingMat.opacity = 0.65;
      innerGlowMat.opacity = 0.06;
      innerGlowMat.color.setHex(0xb794f6);
      catchRing.computeLineDistances();
    }
  };

  return {
    root,
    coreGroup,
    bodyMesh,
    moonPivot,
    specialRing,
    catchRing,
    catchRingMat,
    innerGlowRing,
    innerGlowMat,
    fuseMesh,
    fuseMat,
    setFuseArc,
    setIsNext,
    setIsCurrent,
    dispose() {
      fuseMesh.geometry.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}

export function createStarShardMesh(): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const coreGeo = new THREE.OctahedronGeometry(0.42, 0);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe066,
    emissive: 0xd99b26,
    emissiveIntensity: 0.72,
    roughness: 0.12,
    metalness: 0.85,
    clearcoat: 1.0,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.scale.set(0.85, 1.25, 0.85);
  group.add(core);

  const ringGeo = new THREE.TorusGeometry(0.62, 0.035, 8, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfff3b0,
    transparent: true,
    opacity: 0.8,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI * 0.35;
  group.add(ring);

  return {
    group,
    dispose() {
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
    },
  };
}

export function createHazardAsteroidMesh(radiusWorld: number): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const rockGeo = new THREE.DodecahedronGeometry(radiusWorld, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x5c2f44,
    emissive: 0x8a2434,
    emissiveIntensity: 0.38,
    roughness: 0.72,
    metalness: 0.36,
    flatShading: true,
  });
  const rock = new THREE.Mesh(rockGeo, rockMat);
  group.add(rock);

  // Bright amber-coral warning outline ring so gameplay hazards pop unmistakably from background
  const warnGeo = new THREE.TorusGeometry(radiusWorld * 1.38, 0.045, 8, 28);
  const warnMat = new THREE.MeshBasicMaterial({
    color: 0xff6b6b,
    transparent: true,
    opacity: 0.82,
  });
  const warnRing = new THREE.Mesh(warnGeo, warnMat);
  group.add(warnRing);

  return {
    group,
    dispose() {
      rockGeo.dispose();
      rockMat.dispose();
      warnGeo.dispose();
      warnMat.dispose();
    },
  };
}
