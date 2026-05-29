import * as THREE from "three";
import "./styles.css";

const canvas = document.querySelector("#game");
const scoreEl = document.querySelector("#score");
const distanceEl = document.querySelector("#distance");
const healthyEl = document.querySelector("#healthy");
const focusBarEl = document.querySelector("#focusBar");
const startScreen = document.querySelector("#startScreen");
const gameOverScreen = document.querySelector("#gameOverScreen");
const gameOverPhraseEl = document.querySelector("#gameOverPhrase");
const finalScoreEl = document.querySelector("#finalScore");
const finalDistanceEl = document.querySelector("#finalDistance");
const finalHealthyEl = document.querySelector("#finalHealthy");
const toastEl = document.querySelector("#toast");
const startButton = document.querySelector("#startButton");
const restartButton = document.querySelector("#restartButton");

const LANE_X = [-2.55, 0, 2.55];
const PLAYER_Z = 8;
const SEGMENT_LENGTH = 12;
const SEGMENT_COUNT = 14;
const TRACK_TOTAL = SEGMENT_LENGTH * SEGMENT_COUNT;
const OBSTACLE_Z = -92;

const obstacleTypes = [
  "cigarette",
  "beerCan",
  "drink",
  "smoker",
  "puddle",
  "speaker",
  "mototaxi",
  "hole",
  "barFight",
  "coneTable",
  "oneMore",
];

const collectibleTypes = ["water", "coconut", "tapioca", "cane", "energy", "shield", "shoes"];

const gameOverPhrases = [
  "A noite venceu dessa vez.",
  "Tu quase chegava em casa, visse?",
  "Só mais uma nunca é só mais uma.",
  "Foco, meu patrão. Bora de novo.",
];

const palette = {
  night: 0x060817,
  road: 0x1f2030,
  roadWet: 0x2f3f58,
  sidewalk: 0x485364,
  cobble: 0x657078,
  yellowLamp: 0xffc75a,
  warmText: 0xfff1b8,
  water: 0x3ed4ff,
  coconut: 0x79c26d,
  tapioca: 0xfff3cc,
  cane: 0xa7ef5d,
  focus: 0x27e1a5,
  warning: 0xff6b48,
  RecifeBlue: 0x1e9bd7,
  OlindaPink: 0xe85aa7,
};

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(palette.night);
scene.fog = new THREE.FogExp2(0x070b1e, 0.018);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 180);
camera.position.set(0, 6.5, 16);
camera.lookAt(0, 1.25, -12);

const clock = new THREE.Clock();
const obstacles = [];
const collectibles = [];
const trackSegments = [];
const floatingBits = [];

const mats = {
  road: mat(0x202333, 0.75, 0.12),
  roadWet: mat(0x334a68, 0.35, 0.2, 0x16263d, 0.2),
  sidewalk: mat(palette.sidewalk, 0.85, 0.02),
  lane: mat(0xffe188, 0.45, 0.05, 0xffc75a, 0.35),
  cobble: mat(palette.cobble, 0.8, 0.01),
  skin: mat(0xc78557, 0.7, 0),
  shirt: mat(0x20b9aa, 0.62, 0.02),
  pants: mat(0x263e8a, 0.74, 0.03),
  shoe: mat(0xf8d64e, 0.5, 0.06),
  hair: mat(0x241815, 0.7, 0),
  black: mat(0x111018, 0.72, 0.02),
  white: mat(0xf5f1e7, 0.5, 0.02),
  red: mat(0xf24d3d, 0.62, 0.03),
  orange: mat(0xff8a30, 0.58, 0.02, 0xff6b00, 0.15),
  green: mat(0x31c47e, 0.54, 0.03, 0x1aaa69, 0.16),
  blue: mat(0x2cc5ff, 0.42, 0.12, 0x1594ff, 0.2),
  purple: mat(0xb653ff, 0.45, 0.08, 0x7c35ff, 0.2),
  yellow: mat(0xffd15e, 0.48, 0.05, 0xffbd3f, 0.28),
  shadow: new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  }),
  glass: new THREE.MeshStandardMaterial({
    color: 0x89eaff,
    roughness: 0.12,
    metalness: 0.02,
    transparent: true,
    opacity: 0.58,
  }),
};

const state = {
  mode: "ready",
  lane: 1,
  targetLane: 1,
  elapsed: 0,
  score: 0,
  distance: 0,
  healthy: 0,
  focus: 100,
  baseSpeed: 10,
  speed: 10,
  spawnTimer: 1.1,
  jumpY: 0,
  jumpVelocity: 0,
  slideTimer: 0,
  shieldTimer: 0,
  shoeTimer: 0,
  toastTimer: 0,
  lastCameraShake: 0,
};

const player = createPlayer();
scene.add(player.group);
player.group.position.set(LANE_X[state.lane], 0, PLAYER_Z);

setupLights();
setupTrack();
setupBackdrop();
resize();
window.addEventListener("resize", resize);

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", startGame);
window.addEventListener("keydown", handleKeyDown);
canvas.addEventListener("pointerdown", handlePointerDown);
canvas.addEventListener("pointerup", handlePointerUp);

requestAnimationFrame(tick);

function mat(color, roughness = 0.7, metalness = 0.04, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
  });
}

function setupLights() {
  const hemisphere = new THREE.HemisphereLight(0x4e72c7, 0x231a12, 2.8);
  scene.add(hemisphere);

  const moon = new THREE.DirectionalLight(0xd9e7ff, 2.1);
  moon.position.set(-8, 15, 8);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 2;
  moon.shadow.camera.far = 42;
  moon.shadow.camera.left = -18;
  moon.shadow.camera.right = 18;
  moon.shadow.camera.top = 18;
  moon.shadow.camera.bottom = -18;
  scene.add(moon);

  const warmFront = new THREE.PointLight(palette.yellowLamp, 18, 32, 1.8);
  warmFront.position.set(0, 5.2, 8);
  scene.add(warmFront);
}

function setupTrack() {
  for (let i = 0; i < SEGMENT_COUNT; i += 1) {
    const segment = createRoadSegment(i, -i * SEGMENT_LENGTH + 18);
    trackSegments.push(segment);
    scene.add(segment);
  }
}

function setupBackdrop() {
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(36, 170), mat(0x0f5b7a, 0.58, 0.08, 0x094a72, 0.15));
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.set(16.5, -0.05, -42);
  ocean.receiveShadow = true;
  scene.add(ocean);

  for (let z = -100; z < 30; z += 10) {
    const wave = box(8, 0.035, 0.16, 0x7be4ff, 0.52, 0.03, 0x40d9ff, 0.28);
    wave.position.set(12 + Math.sin(z) * 1.2, 0.04, z);
    scene.add(wave);
    floatingBits.push({ mesh: wave, drift: Math.random() * Math.PI * 2, kind: "wave" });
  }

  const moon = new THREE.Mesh(new THREE.SphereGeometry(3.3, 36, 36), new THREE.MeshBasicMaterial({ color: 0xffefba }));
  moon.position.set(-20, 20, -80);
  scene.add(moon);

  const hill = new THREE.Mesh(new THREE.ConeGeometry(12, 9, 5), mat(0x142a23, 0.95, 0.01));
  hill.position.set(-17, 3.2, -72);
  hill.rotation.y = 0.7;
  scene.add(hill);

  const church = new THREE.Group();
  church.position.set(-17, 8.1, -70);
  church.add(box(3.1, 3.3, 1.1, 0xfff1d6));
  const towerA = box(0.82, 4.3, 0.9, 0xfff1d6);
  towerA.position.set(-1.25, 0.5, 0);
  church.add(towerA);
  const towerB = towerA.clone();
  towerB.position.x = 1.25;
  church.add(towerB);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.15, 1.4, 4), mat(0xc64d3f, 0.65, 0.02));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 2.35;
  church.add(roof);
  scene.add(church);

  const recifeSign = createBillboard("RECIFE", "#134e82", "#ffdc6b", 1.7);
  recifeSign.position.set(9.8, 5.8, -56);
  scene.add(recifeSign);

  const olindaSign = createBillboard("OLINDA", "#782a7f", "#f8e8a5", 1.5);
  olindaSign.position.set(-9.8, 6.5, -44);
  scene.add(olindaSign);
}

function createRoadSegment(index, z) {
  const group = new THREE.Group();
  group.position.z = z;

  const road = box(8.2, 0.08, SEGMENT_LENGTH + 0.1, palette.road, 0.72, 0.14);
  road.position.y = -0.03;
  road.receiveShadow = true;
  group.add(road);

  const shine = box(6.2, 0.015, SEGMENT_LENGTH * 0.65, palette.roadWet, 0.25, 0.22, 0x213e5d, 0.18);
  shine.position.set(0.9, 0.02, 0.4);
  shine.scale.x = 0.6 + Math.random() * 0.55;
  group.add(shine);

  [-5.25, 5.25].forEach((x) => {
    const sidewalk = box(2.05, 0.24, SEGMENT_LENGTH + 0.2, palette.sidewalk);
    sidewalk.position.set(x, 0.08, 0);
    sidewalk.receiveShadow = true;
    group.add(sidewalk);

    for (let k = -4; k <= 4; k += 2) {
      const cobble = box(0.22 + Math.random() * 0.18, 0.03, 0.22, palette.cobble);
      cobble.position.set(x + (Math.random() - 0.5) * 1.4, 0.23, k + (Math.random() - 0.5) * 0.5);
      group.add(cobble);
    }
  });

  [-1.27, 1.27].forEach((x) => {
    for (let k = -4; k <= 4; k += 4) {
      const dash = box(0.08, 0.035, 1.95, 0xffe188, 0.42, 0.03, 0xffc75a, 0.25);
      dash.position.set(x, 0.04, k);
      group.add(dash);
    }
  });

  if (index % 2 === 0) {
    addLamp(group, -4.2, -3.4);
  } else {
    addLamp(group, 4.2, 3.4);
  }

  addFacade(group, index, -7.25, -1);
  addFacade(group, index + 7, 7.25, 1);

  if (index % 4 === 1) {
    addFlagLine(group, 0.4);
  }

  if (index % 7 === 3) {
    addBridgeRails(group);
  }

  return group;
}

function addLamp(group, x, z) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 4.2, 10), mat(0x383943, 0.55, 0.18));
  pole.position.set(x, 2.15, z);
  group.add(pole);

  const arm = box(0.95, 0.08, 0.08, 0x383943, 0.55, 0.18);
  arm.position.set(x * 0.98, 4.05, z);
  arm.rotation.z = x < 0 ? -0.2 : 0.2;
  group.add(arm);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 14),
    mat(palette.yellowLamp, 0.28, 0, palette.yellowLamp, 1.45),
  );
  bulb.position.set(x < 0 ? x + 0.42 : x - 0.42, 3.95, z);
  group.add(bulb);

  if (Math.abs(z) < 4) {
    const light = new THREE.PointLight(palette.yellowLamp, 7, 13, 2.1);
    light.position.copy(bulb.position);
    group.add(light);
  }
}

function addFacade(group, index, x, side) {
  const colors = [0xe85aa7, 0x00a6a6, 0xffc857, 0xee6c4d, 0x7fca5d, 0x79a7d3];
  const width = 2.2 + (index % 3) * 0.45;
  const height = 2.8 + (index % 4) * 0.55;
  const depth = 1.3 + (index % 2) * 0.45;
  const z = ((index * 3.13) % 8) - 4;
  const building = box(width, height, depth, colors[index % colors.length], 0.82, 0.02);
  building.position.set(x, height / 2 + 0.2, z);
  group.add(building);

  const roof = box(width + 0.25, 0.25, depth + 0.18, 0x3a2335);
  roof.position.set(x, height + 0.35, z);
  group.add(roof);

  for (let row = 0; row < 2; row += 1) {
    for (let col = -1; col <= 1; col += 2) {
      const window = box(0.34, 0.44, 0.035, 0xffd56b, 0.3, 0.03, 0xffbf4e, 0.55);
      window.position.set(x - side * (width / 2 + 0.02), 1.08 + row * 0.78, z + col * depth * 0.22);
      window.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      group.add(window);
    }
  }

  if (index % 3 === 0) {
    const graffiti = box(0.05, 0.54, 1.15, index % 2 ? 0xfff1b8 : 0x33dbb2, 0.5, 0.02, index % 2 ? 0xffd25e : 0x00a6a6, 0.28);
    graffiti.position.set(x - side * (width / 2 + 0.04), 0.82, z);
    graffiti.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(graffiti);
  }

  if (index % 5 === 1) {
    const names = ["BAR DO FREVO", "TAPIOCA", "COCO GELADO", "MARACATU"];
    const sign = createBillboard(names[index % names.length], index % 2 ? "#132d4c" : "#5b173e", "#ffd86a", 0.72);
    sign.position.set(x - side * 0.9, 2.7, z - 0.25);
    sign.rotation.y = side > 0 ? -0.12 : 0.12;
    group.add(sign);
  }
}

function addFlagLine(group, z) {
  const cord = box(8.1, 0.035, 0.035, 0x1b1b24);
  cord.position.set(0, 4.2, z);
  group.add(cord);

  const colors = [0xf35045, 0xf8d64e, 0x22b8b0, 0x75b6ff, 0xe85aa7];
  for (let i = -4; i <= 4; i += 1) {
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 3), mat(colors[(i + 8) % colors.length], 0.6, 0.02));
    flag.position.set(i * 0.86, 3.9, z);
    flag.rotation.z = Math.PI;
    flag.rotation.y = Math.PI / 6;
    group.add(flag);
  }
}

function addBridgeRails(group) {
  [-4.1, 4.1].forEach((x) => {
    const rail = box(0.16, 0.52, SEGMENT_LENGTH + 0.15, 0x31546a, 0.58, 0.05, 0x0e7ba4, 0.16);
    rail.position.set(x, 0.52, 0);
    group.add(rail);
    for (let i = -4; i <= 4; i += 2) {
      const post = box(0.24, 0.92, 0.22, 0x466b7b, 0.58, 0.06);
      post.position.set(x, 0.74, i);
      group.add(post);
    }
  });
}

function createPlayer() {
  const group = new THREE.Group();
  const body = new THREE.Group();

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.8, 24), mats.shadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.03, 0.1);
  group.add(shadow);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.8, 6, 14), mats.shirt);
  torso.position.y = 1.45;
  torso.castShadow = true;
  body.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 20), mats.skin);
  head.position.y = 2.28;
  head.castShadow = true;
  body.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.35, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.48), mats.hair);
  hair.position.y = 2.39;
  hair.rotation.x = -0.18;
  body.add(hair);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.16, 18), mats.yellow);
  cap.position.y = 2.55;
  cap.rotation.x = -0.16;
  body.add(cap);

  const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.34, 4, 12), mats.pants);
  waist.position.y = 0.92;
  waist.castShadow = true;
  body.add(waist);

  const leftArm = createLimb(0.72, 0.08, mats.skin, mats.shirt);
  leftArm.pivot.position.set(-0.46, 1.78, 0);
  body.add(leftArm.pivot);

  const rightArm = createLimb(0.72, 0.08, mats.skin, mats.shirt);
  rightArm.pivot.position.set(0.46, 1.78, 0);
  body.add(rightArm.pivot);

  const leftLeg = createLimb(0.85, 0.1, mats.pants, mats.shoe, true);
  leftLeg.pivot.position.set(-0.21, 0.86, 0);
  body.add(leftLeg.pivot);

  const rightLeg = createLimb(0.85, 0.1, mats.pants, mats.shoe, true);
  rightLeg.pivot.position.set(0.21, 0.86, 0);
  body.add(rightLeg.pivot);

  const shield = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.04, 12, 48),
    mat(0x27e1a5, 0.25, 0.04, 0x27e1a5, 1.4),
  );
  shield.position.y = 1.55;
  shield.rotation.x = Math.PI / 2;
  shield.visible = false;
  body.add(shield);

  group.add(body);
  return {
    group,
    body,
    shadow,
    shield,
    leftArm: leftArm.pivot,
    rightArm: rightArm.pivot,
    leftLeg: leftLeg.pivot,
    rightLeg: rightLeg.pivot,
  };
}

function createLimb(length, radius, mainMaterial, endMaterial, hasShoe = false) {
  const pivot = new THREE.Group();
  const limb = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), mainMaterial);
  limb.position.y = -length / 2;
  limb.castShadow = true;
  pivot.add(limb);

  const end = hasShoe
    ? box(0.22, 0.12, 0.42, endMaterial.color.getHex(), 0.42, 0.06, 0xffd15e, 0.1)
    : new THREE.Mesh(new THREE.SphereGeometry(radius * 1.15, 10, 10), endMaterial);
  end.position.set(0, -length - 0.07, hasShoe ? 0.1 : 0);
  end.castShadow = true;
  pivot.add(end);
  return { pivot };
}

function box(width, height, depth, color, roughness = 0.7, metalness = 0.04, emissive = 0x000000, emissiveIntensity = 0) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    mat(color, roughness, metalness, emissive, emissiveIntensity),
  );
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

function createBillboard(text, bg, fg, scale = 1) {
  const canvasTexture = document.createElement("canvas");
  canvasTexture.width = 512;
  canvasTexture.height = 192;
  const ctx = canvasTexture.getContext("2d");
  ctx.fillStyle = bg;
  roundRect(ctx, 18, 18, 476, 156, 26);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.52)";
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.font = "900 58px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 98, 456);
  const texture = new THREE.CanvasTexture(canvasTexture);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.8 * scale, 1.05 * scale, 1);
  return sprite;
}

function createTextBubble(text, tint = "#fff1b8") {
  const canvasTexture = document.createElement("canvas");
  canvasTexture.width = 512;
  canvasTexture.height = 256;
  const ctx = canvasTexture.getContext("2d");
  ctx.fillStyle = "rgba(8,10,28,0.78)";
  roundRect(ctx, 22, 28, 468, 152, 30);
  ctx.fill();
  ctx.fillStyle = tint;
  ctx.font = "900 46px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  wrapText(ctx, text, 256, 104, 410, 48);
  const texture = new THREE.CanvasTexture(canvasTexture);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(2.8, 1.4, 1);
  return sprite;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  const lines = [];
  let current = "";
  words.forEach((word) => {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  });
  lines.push(current);
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, index) => ctx.fillText(line, x, startY + index * lineHeight));
}

function startGame() {
  state.mode = "running";
  state.lane = 1;
  state.targetLane = 1;
  state.elapsed = 0;
  state.score = 0;
  state.distance = 0;
  state.healthy = 0;
  state.focus = 100;
  state.baseSpeed = 10;
  state.speed = 10;
  state.spawnTimer = 0.8;
  state.jumpY = 0;
  state.jumpVelocity = 0;
  state.slideTimer = 0;
  state.shieldTimer = 0;
  state.shoeTimer = 0;
  state.toastTimer = 0;
  state.lastCameraShake = 0;

  player.group.position.set(LANE_X[1], 0, PLAYER_Z);
  player.group.rotation.set(0, 0, 0);
  player.body.scale.set(1, 1, 1);
  player.shield.visible = false;

  clearObjects(obstacles);
  clearObjects(collectibles);
  trackSegments.forEach((segment, index) => {
    segment.position.z = -index * SEGMENT_LENGTH + 18;
  });
  startScreen.classList.remove("screen-active");
  gameOverScreen.classList.remove("screen-active");
  updateHud();
  showToast("Bora simbora: foco no caminho!");
}

function clearObjects(list) {
  while (list.length) {
    const object = list.pop();
    scene.remove(object);
  }
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.034);
  if (state.mode === "running") {
    updateGame(dt);
  } else {
    idleAnimation(dt);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

function updateGame(dt) {
  state.elapsed += dt;
  const ramp = Math.min(14, state.elapsed * 0.13);
  state.baseSpeed = 10 + ramp;
  state.speed = state.baseSpeed + (state.shoeTimer > 0 ? 5.3 : 0);
  state.distance += state.speed * dt;
  state.focus = Math.max(0, state.focus - dt * (0.72 + state.speed * 0.025));

  if (state.shieldTimer > 0) state.shieldTimer = Math.max(0, state.shieldTimer - dt);
  if (state.shoeTimer > 0) state.shoeTimer = Math.max(0, state.shoeTimer - dt);
  if (state.slideTimer > 0) state.slideTimer = Math.max(0, state.slideTimer - dt);
  if (state.toastTimer > 0) {
    state.toastTimer -= dt;
    if (state.toastTimer <= 0) toastEl.classList.remove("show");
  }

  updatePlayer(dt);
  updateTrack(dt);
  updateObjects(obstacles, dt, true);
  updateObjects(collectibles, dt, false);
  updateFloatingBits(dt);
  updateSpawning(dt);
  updateCollisions();

  state.score = Math.floor(state.distance * 11 + state.healthy * 125 + state.elapsed * 4);
  if (state.focus <= 0) endGame("O foco foi embora na ladeira.");
  updateHud();
}

function idleAnimation(dt) {
  updateFloatingBits(dt);
  player.body.rotation.y = Math.sin(performance.now() * 0.001) * 0.08;
  player.leftArm.rotation.x = Math.sin(performance.now() * 0.004) * 0.25;
  player.rightArm.rotation.x = -player.leftArm.rotation.x;
}

function updatePlayer(dt) {
  state.lane = state.targetLane;
  const targetX = LANE_X[state.targetLane];
  player.group.position.x = THREE.MathUtils.lerp(player.group.position.x, targetX, 1 - Math.pow(0.001, dt));

  if (state.jumpY > 0 || state.jumpVelocity > 0) {
    state.jumpVelocity -= 30 * dt;
    state.jumpY += state.jumpVelocity * dt;
    if (state.jumpY <= 0) {
      state.jumpY = 0;
      state.jumpVelocity = 0;
    }
  }

  const isSliding = state.slideTimer > 0;
  player.group.position.y = state.jumpY;
  player.body.scale.x = THREE.MathUtils.lerp(player.body.scale.x, 1, 1 - Math.pow(0.0002, dt));
  player.body.scale.y = THREE.MathUtils.lerp(player.body.scale.y, isSliding ? 0.56 : 1, 1 - Math.pow(0.0002, dt));
  player.body.scale.z = THREE.MathUtils.lerp(player.body.scale.z, 1, 1 - Math.pow(0.0002, dt));
  player.body.position.y = THREE.MathUtils.lerp(player.body.position.y, isSliding ? -0.32 : 0, 1 - Math.pow(0.0002, dt));
  player.body.rotation.z = THREE.MathUtils.lerp(player.body.rotation.z, (player.group.position.x - targetX) * -0.16, 0.12);

  const stride = Math.sin(state.elapsed * (state.speed * 1.15));
  const stride2 = Math.cos(state.elapsed * (state.speed * 1.15));
  player.leftArm.rotation.x = stride * 0.82;
  player.rightArm.rotation.x = -stride * 0.82;
  player.leftLeg.rotation.x = -stride2 * 0.72;
  player.rightLeg.rotation.x = stride2 * 0.72;
  player.shadow.scale.setScalar(1 - Math.min(0.45, state.jumpY * 0.15));
  player.shield.visible = state.shieldTimer > 0;
  player.shield.rotation.z += dt * 2.8;
  player.shield.scale.setScalar(1 + Math.sin(state.elapsed * 9) * 0.035);

  if (state.shoeTimer > 0) {
    player.leftLeg.scale.setScalar(1 + Math.sin(state.elapsed * 18) * 0.06);
    player.rightLeg.scale.setScalar(1 + Math.cos(state.elapsed * 18) * 0.06);
  } else {
    player.leftLeg.scale.setScalar(1);
    player.rightLeg.scale.setScalar(1);
  }
}

function updateTrack(dt) {
  const movement = state.speed * dt;
  trackSegments.forEach((segment) => {
    segment.position.z += movement;
    if (segment.position.z > 26) {
      segment.position.z -= TRACK_TOTAL;
    }
  });

  const shake = Math.max(0, state.lastCameraShake - state.elapsed);
  const shakeX = shake > 0 ? Math.sin(state.elapsed * 85) * 0.08 * shake : 0;
  camera.position.x = shakeX;
  camera.position.y = 6.5 + Math.sin(state.elapsed * 1.5) * 0.06;
  camera.lookAt(player.group.position.x * 0.2, 1.35, -12);
}

function updateObjects(list, dt, isObstacle) {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const object = list[i];
    object.position.z += (state.speed + (object.userData.extraSpeed || 0)) * dt;
    object.rotation.y += (object.userData.spinY || 0) * dt;
    object.rotation.x += (object.userData.spinX || 0) * dt;
    object.userData.age += dt;

    if (object.userData.bob) {
      object.position.y = object.userData.baseY + Math.sin(state.elapsed * 5 + object.userData.bobPhase) * 0.12;
    }

    if (object.position.z > PLAYER_Z + 12) {
      scene.remove(object);
      list.splice(i, 1);
      if (isObstacle && !object.userData.passed) {
        object.userData.passed = true;
      }
    }
  }
}

function updateFloatingBits(dt) {
  floatingBits.forEach((item) => {
    item.drift += dt;
    if (item.kind === "wave") {
      item.mesh.position.x += Math.sin(item.drift) * dt * 0.15;
      item.mesh.material.emissiveIntensity = 0.18 + Math.sin(item.drift * 2) * 0.08;
    }
  });
}

function updateSpawning(dt) {
  state.spawnTimer -= dt;
  if (state.spawnTimer > 0) return;

  spawnWave();
  const minDelay = Math.max(0.48, 1.05 - state.elapsed * 0.006);
  const maxDelay = Math.max(0.68, 1.55 - state.elapsed * 0.008);
  state.spawnTimer = THREE.MathUtils.randFloat(minDelay, maxDelay);
}

function spawnWave() {
  const lanes = [0, 1, 2];
  const obstacleLane = randomItem(lanes);
  spawnObstacle(randomItem(obstacleTypes), obstacleLane, OBSTACLE_Z);

  if (state.elapsed > 18 && Math.random() < 0.34) {
    const remaining = lanes.filter((lane) => lane !== obstacleLane);
    spawnObstacle(randomItem(obstacleTypes), randomItem(remaining), OBSTACLE_Z - THREE.MathUtils.randFloat(1, 3));
  }

  if (Math.random() < 0.76) {
    const safeLane = randomItem(lanes.filter((lane) => lane !== obstacleLane));
    const collectibleZ = OBSTACLE_Z - THREE.MathUtils.randFloat(9, 17);
    spawnCollectible(randomItem(collectibleTypes), safeLane, collectibleZ);
  }
}

function spawnObstacle(type, lane, z) {
  const group = new THREE.Group();
  group.position.set(LANE_X[lane], 0, z);
  group.userData = {
    type: "obstacle",
    lane,
    obstacleType: type,
    depth: 1.15,
    age: 0,
    avoid: "dodge",
    extraSpeed: 0,
    spinY: 0,
    spinX: 0,
  };

  if (type === "cigarette") {
    const cigarette = box(1.2, 0.12, 0.16, 0xf5f1e7);
    cigarette.position.y = 0.16;
    cigarette.rotation.y = 0.24;
    group.add(cigarette);
    const ember = box(0.18, 0.13, 0.18, 0xff5f32, 0.32, 0, 0xff3c18, 0.9);
    ember.position.set(0.68, 0.17, 0.02);
    group.add(ember);
    const label = createTextBubble("ofereceram cigarro", "#ffcf89");
    label.position.set(0, 1.55, 0);
    group.add(label);
    group.userData.avoid = "jump";
    group.userData.spinY = 0.4;
  }

  if (type === "beerCan") {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.78, 18), mat(0xcfd6df, 0.33, 0.28));
    can.rotation.z = Math.PI / 2;
    can.position.y = 0.28;
    can.castShadow = true;
    group.add(can);
    const stripe = box(0.82, 0.08, 0.2, 0xffb82e, 0.35, 0.02, 0xffa219, 0.25);
    stripe.position.y = 0.28;
    stripe.rotation.y = Math.PI / 2;
    group.add(stripe);
    group.userData.avoid = "jump";
    group.userData.spinX = 7.5;
  }

  if (type === "drink") {
    const glass = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 18), mats.glass);
    glass.position.y = 0.45;
    glass.castShadow = true;
    group.add(glass);
    const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.24, 18), mat(0xff4ecb, 0.34, 0.02, 0xff27aa, 0.55));
    drink.position.y = 0.45;
    group.add(drink);
    const straw = box(0.04, 0.72, 0.04, 0xfff6d6);
    straw.position.set(0.16, 0.95, 0);
    straw.rotation.z = -0.26;
    group.add(straw);
    group.userData.avoid = "jump";
    group.userData.spinY = 1.2;
  }

  if (type === "smoker") {
    group.add(createPerson(0x8a5cff, 0x243650));
    const label = createTextBubble("tem cigarro aí?", "#fff1b8");
    label.position.set(0, 2.55, 0);
    group.add(label);
    group.userData.depth = 1.4;
  }

  if (type === "puddle") {
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.78, 28),
      new THREE.MeshStandardMaterial({
        color: 0x8c4cff,
        roughness: 0.18,
        metalness: 0.04,
        emissive: 0x5c2be0,
        emissiveIntensity: 0.22,
        transparent: true,
        opacity: 0.72,
      }),
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.y = 0.075;
    group.add(puddle);
    group.userData.avoid = "jump";
    group.userData.depth = 1.25;
    group.userData.spinY = 0.4;
  }

  if (type === "speaker") {
    const speaker = box(1.02, 1.18, 0.78, 0x15151d, 0.52, 0.08, 0x4b1b80, 0.22);
    speaker.position.y = 0.62;
    speaker.castShadow = true;
    group.add(speaker);
    for (let i = 0; i < 2; i += 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.05, 0.03, 10, 24), mat(0x6ef2ff, 0.35, 0.03, 0x35c9ff, 0.55));
      ring.rotation.y = Math.PI / 2;
      ring.position.set(0, 0.42 + i * 0.42, 0.41);
      group.add(ring);
    }
    const waves = createTextBubble("tum tum tum", "#7be4ff");
    waves.position.set(0, 2.08, 0);
    group.add(waves);
    group.userData.depth = 1.35;
  }

  if (type === "mototaxi") {
    const bike = new THREE.Group();
    const body = box(1.35, 0.32, 0.38, 0xf8d64e, 0.38, 0.1, 0xffbc36, 0.25);
    body.position.y = 0.58;
    bike.add(body);
    [-0.55, 0.55].forEach((x) => {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.055, 10, 20), mats.black);
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(x, 0.32, 0);
      bike.add(wheel);
    });
    const rider = createPerson(0xffd15e, 0x1b263b, 0.62);
    rider.position.set(0.1, 0.45, 0);
    bike.add(rider);
    bike.rotation.y = 0.1;
    group.add(bike);
    const label = createTextBubble("mototáxi!", "#ffd86a");
    label.position.set(0, 2.45, 0);
    group.add(label);
    group.userData.extraSpeed = 5;
    group.userData.depth = 1.55;
  }

  if (type === "hole") {
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.68, 30), new THREE.MeshBasicMaterial({ color: 0x05050a }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.y = 0.082;
    group.add(hole);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.045, 8, 28), mat(0x2d3340, 0.8, 0.03));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.1;
    group.add(rim);
    group.userData.avoid = "jump";
    group.userData.depth = 1.25;
  }

  if (type === "barFight") {
    const left = createPerson(0xff5f6d, 0x1b263b, 0.86);
    left.position.x = -0.32;
    left.rotation.z = 0.12;
    group.add(left);
    const right = createPerson(0x31c47e, 0x3e2865, 0.86);
    right.position.x = 0.32;
    right.rotation.z = -0.12;
    group.add(right);
    const label = createTextBubble("saída do bar", "#ffcf89");
    label.position.set(0, 2.6, 0);
    group.add(label);
    group.userData.depth = 1.45;
  }

  if (type === "coneTable") {
    const table = box(1.05, 0.16, 0.9, 0x6d3d24, 0.62, 0.03);
    table.position.y = 0.72;
    group.add(table);
    [-0.38, 0.38].forEach((x) => {
      [-0.28, 0.28].forEach((zPos) => {
        const leg = box(0.08, 0.68, 0.08, 0x422515, 0.68, 0.02);
        leg.position.set(x, 0.36, zPos);
        group.add(leg);
      });
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 4), mats.orange);
    cone.position.set(0.5, 0.42, 0.52);
    cone.rotation.y = Math.PI / 4;
    group.add(cone);
    group.userData.depth = 1.25;
  }

  if (type === "oneMore") {
    const signPost = box(0.12, 1.35, 0.12, 0x513525, 0.7, 0.02);
    signPost.position.y = 0.75;
    group.add(signPost);
    const sign = createBillboard("só mais uma", "#79245c", "#ffde75", 0.92);
    sign.position.set(0, 1.62, 0);
    group.add(sign);
    const caller = createPerson(0x19b4a7, 0x39215d, 0.75);
    caller.position.set(-0.54, 0, 0.15);
    caller.rotation.z = -0.12;
    group.add(caller);
    group.userData.depth = 1.35;
  }

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  obstacles.push(group);
  scene.add(group);
}

function createPerson(shirtColor, pantsColor, scale = 1) {
  const person = new THREE.Group();
  const legs = box(0.36, 0.72, 0.28, pantsColor);
  legs.position.y = 0.45 * scale;
  person.add(legs);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.62, 5, 12), mat(shirtColor, 0.62, 0.02));
  torso.position.y = 1.08 * scale;
  person.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), mats.skin);
  head.position.y = 1.72 * scale;
  person.add(head);
  const arm = box(0.12, 0.7, 0.12, 0xc78557);
  arm.position.set(0.34 * scale, 1.14 * scale, 0);
  arm.rotation.z = -0.45;
  person.add(arm);
  person.scale.setScalar(scale);
  return person;
}

function spawnCollectible(type, lane, z) {
  const group = new THREE.Group();
  group.position.set(LANE_X[lane], 0, z);
  group.userData = {
    type: "collectible",
    collectibleType: type,
    lane,
    depth: 1.1,
    age: 0,
    baseY: 0.9,
    bob: true,
    bobPhase: Math.random() * Math.PI * 2,
    spinY: 2.4,
  };

  if (type === "water") {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.78, 16), mats.glass);
    bottle.position.y = 0.65;
    group.add(bottle);
    const cap = box(0.23, 0.12, 0.23, 0x38a3ff, 0.36, 0.03, 0x2089ff, 0.45);
    cap.position.y = 1.1;
    group.add(cap);
  }

  if (type === "coconut") {
    const coconut = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 18), mat(0x7bc96f, 0.82, 0.01));
    coconut.scale.set(1, 0.88, 1);
    coconut.position.y = 0.76;
    group.add(coconut);
    const straw = box(0.04, 0.6, 0.04, 0xfff6d6);
    straw.position.set(0.16, 1.2, 0);
    straw.rotation.z = -0.3;
    group.add(straw);
  }

  if (type === "tapioca") {
    const tapioca = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 28), mat(palette.tapioca, 0.74, 0.01));
    tapioca.rotation.x = Math.PI / 2;
    tapioca.position.y = 0.78;
    group.add(tapioca);
    const filling = box(0.58, 0.06, 0.12, 0xffd57e, 0.62, 0.02);
    filling.position.y = 0.8;
    group.add(filling);
  }

  if (type === "cane") {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.58, 16), mats.glass);
    cup.position.y = 0.72;
    group.add(cup);
    const juice = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.42, 16), mat(palette.cane, 0.34, 0.02, palette.cane, 0.38));
    juice.position.y = 0.7;
    group.add(juice);
  }

  if (type === "energy") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.08, 14, 32), mat(0x27e1a5, 0.22, 0.03, 0x27e1a5, 1.2));
    ring.position.y = 0.82;
    group.add(ring);
    const bolt = box(0.18, 0.66, 0.12, 0xf8d64e, 0.42, 0.02, 0xffd15e, 0.8);
    bolt.position.y = 0.86;
    bolt.rotation.z = -0.35;
    group.add(bolt);
  }

  if (type === "shield") {
    const shield = new THREE.Mesh(new THREE.OctahedronGeometry(0.46), mat(0x27e1a5, 0.2, 0.06, 0x27e1a5, 1.15));
    shield.position.y = 0.86;
    group.add(shield);
    const label = createTextBubble("FOCO", "#baffdf");
    label.position.set(0, 1.58, 0);
    label.scale.set(1.9, 0.95, 1);
    group.add(label);
  }

  if (type === "shoes") {
    const left = box(0.42, 0.18, 0.72, 0xffd15e, 0.36, 0.04, 0xffbd3f, 0.55);
    left.position.set(-0.18, 0.75, 0);
    left.rotation.z = 0.12;
    group.add(left);
    const right = left.clone();
    right.position.x = 0.18;
    right.rotation.z = -0.12;
    group.add(right);
    const label = createTextBubble("tênis turbo", "#ffd86a");
    label.position.set(0, 1.52, 0);
    group.add(label);
  }

  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  collectibles.push(group);
  scene.add(group);
}

function updateCollisions() {
  for (let i = collectibles.length - 1; i >= 0; i -= 1) {
    const item = collectibles[i];
    if (!isInCollisionWindow(item)) continue;
    collectItem(item);
    collectibles.splice(i, 1);
    scene.remove(item);
  }

  for (let i = obstacles.length - 1; i >= 0; i -= 1) {
    const object = obstacles[i];
    if (!isInCollisionWindow(object)) continue;
    if (canAvoid(object)) continue;
    hitObstacle(object);
    obstacles.splice(i, 1);
    scene.remove(object);
    break;
  }
}

function isInCollisionWindow(object) {
  const dz = Math.abs(object.position.z - PLAYER_Z);
  const dx = Math.abs(object.position.x - player.group.position.x);
  return dz < object.userData.depth && dx < 0.95;
}

function canAvoid(object) {
  if (object.userData.avoid === "jump" && state.jumpY > 0.85) return true;
  if (object.userData.avoid === "slide" && state.slideTimer > 0) return true;
  return false;
}

function collectItem(item) {
  const type = item.userData.collectibleType;
  state.healthy += 1;
  state.focus = Math.min(100, state.focus + 10);

  const messages = {
    water: "+ água: foco hidratado",
    coconut: "+ coco gelado: energia tropical",
    tapioca: "+ tapioca: sustância boa",
    cane: "+ caldo de cana: gás renovado",
    energy: "+ energia saudável",
    shield: "escudo de foco ativado",
    shoes: "tênis turbo por alguns segundos",
  };

  if (type === "shield") {
    state.shieldTimer = 8;
    state.focus = Math.min(100, state.focus + 18);
  }

  if (type === "shoes") {
    state.shoeTimer = 5;
  }

  state.score += type === "shield" || type === "shoes" ? 280 : 145;
  player.body.scale.set(1.04, 1.04, 1.04);
  showToast(messages[type]);
}

function hitObstacle(object) {
  state.lastCameraShake = state.elapsed + 0.18;
  if (state.shieldTimer > 0) {
    state.shieldTimer = 0;
    state.focus = Math.max(18, state.focus - 14);
    showToast("O escudo segurou a onda.");
    return;
  }

  const phraseByType = {
    cigarette: "Tu desviou da ladeira, mas não do cigarro.",
    beerCan: "Essa latinha rolou mais rápido que tu.",
    drink: "O drink brilhou e o foco apagou.",
    smoker: "Responderam por tu: hoje não.",
    puddle: "Poça de bebida, escorregão de respeito.",
    speaker: "A caixa de som venceu no grave.",
    mototaxi: "Mototáxi passou voado, visse?",
    hole: "Buraco na calçada: clássico da volta pra casa.",
    barFight: "Confusão na saída do bar travou a corrida.",
    coneTable: "Mesa, cone e zero espaço.",
    oneMore: "Só mais uma nunca é só mais uma.",
  };
  endGame(phraseByType[object.userData.obstacleType]);
}

function endGame(customPhrase) {
  if (state.mode !== "running") return;
  state.mode = "over";
  player.group.rotation.z = -0.34;
  player.body.rotation.x = 0.22;
  gameOverPhraseEl.textContent = customPhrase || randomItem(gameOverPhrases);
  finalScoreEl.textContent = String(Math.floor(state.score));
  finalDistanceEl.textContent = String(Math.floor(state.distance));
  finalHealthyEl.textContent = String(state.healthy);
  gameOverScreen.classList.add("screen-active");
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  state.toastTimer = 1.7;
}

function updateHud() {
  scoreEl.textContent = String(Math.floor(state.score));
  distanceEl.textContent = String(Math.floor(state.distance));
  healthyEl.textContent = String(state.healthy);
  focusBarEl.style.transform = `scaleX(${Math.max(0, state.focus) / 100})`;
}

function handleKeyDown(event) {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "a", "d", "w", "s", "A", "D", "W", "S"].includes(event.key)) {
    event.preventDefault();
  }
  if (state.mode !== "running") {
    if (event.key === "Enter" || event.key === " ") startGame();
    return;
  }
  if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") moveLane(-1);
  if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") moveLane(1);
  if (event.key === "ArrowUp" || event.key === "w" || event.key === "W" || event.key === " ") jump();
  if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") slide();
}

function moveLane(direction) {
  state.targetLane = THREE.MathUtils.clamp(state.targetLane + direction, 0, 2);
}

function jump() {
  if (state.jumpY > 0.03 || state.slideTimer > 0) return;
  state.jumpVelocity = 12.5;
}

function slide() {
  if (state.jumpY > 0.2) return;
  state.slideTimer = 0.72;
}

let touchStart = null;
function handlePointerDown(event) {
  touchStart = { x: event.clientX, y: event.clientY };
}

function handlePointerUp(event) {
  if (!touchStart) return;
  const dx = event.clientX - touchStart.x;
  const dy = event.clientY - touchStart.y;
  touchStart = null;

  if (state.mode !== "running") {
    startGame();
    return;
  }

  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) {
    moveLane(dx > 0 ? 1 : -1);
  } else if (dy < -28) {
    jump();
  } else if (dy > 28) {
    slide();
  }
}

function randomItem(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.position.set(0, width < 700 ? 7.6 : 6.5, width < 700 ? 18 : 16);
  camera.updateProjectionMatrix();
}
