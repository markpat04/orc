import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { AvatarRetargeter } from "./avatar-retarget";
import type { SectionId } from "./score";
import type { StageProps } from "./Stage";
import type { LiveTracking } from "./tracking-alignment";
type SceneState = Pick<
  StageProps,
  | "playing"
  | "beat"
  | "dynamics"
  | "activeSections"
  | "soundingSections"
  | "selectedSection"
  | "fullOrchestra"
  | "layout"
  | "bodyLandmarks"
  | "imageAspectRatio"
> & { tracking?: LiveTracking };
let current: SceneState;
const fail = () => self.postMessage({ type: "error" });
self.onmessage = (event) => {
  if (event.data.type !== "init") return;
  current = event.data.state;
  try {
    initialize(event.data);
  } catch {
    fail();
  }
};
function initialize(message: {
  canvas: OffscreenCanvas;
  width: number;
  height: number;
  pixelRatio: number;
  reducedMotion: boolean;
  base: string;
}) {
  const viewport = {
    width: message.width as number,
    height: message.height as number,
  };
  const stats: Record<string, string> = {};
  const reduced = { matches: !!message.reducedMotion };
  let hidden = false;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: message.canvas as OffscreenCanvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch {
    fail();
    return;
  }
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const graphics = debugInfo
    ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))
    : "";
  const software =
    !debugInfo ||
    /swiftshader|llvmpipe|software|microsoft basic|warp/i.test(graphics);
  renderer.setPixelRatio(
    software ? 0.6 : Math.min(message.pixelRatio || 1, 1.5),
  );
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const contextLost = (event: Event) => {
    event.preventDefault();
    if (!disposed) fail();
  };
  renderer.domElement.addEventListener("webglcontextlost", contextLost);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#bed6dd");
  scene.fog = new THREE.Fog("#bed6dd", 35, 120);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 220);
  camera.position.set(0.8, 7, 16);
  const target = new THREE.Vector3(0, 1.8, -1);
  const offset = camera.position.clone().sub(target);
  const spherical = new THREE.Spherical().setFromVector3(offset);
  let cameraDirty = true;
  const orbitCamera = () => {
    camera.position
      .copy(target)
      .add(new THREE.Vector3().setFromSpherical(spherical));
    camera.lookAt(target);
  };
  orbitCamera();
  scene.add(new THREE.HemisphereLight("#fff7e1", "#788d8b", 2.3));
  const sun = new THREE.DirectionalLight("#ffe3af", 3.1);
  sun.position.set(-8, 18, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -14;
  sun.shadow.camera.right = 14;
  sun.shadow.camera.top = 14;
  sun.shadow.camera.bottom = -14;
  sun.shadow.normalBias = 0.045;
  scene.add(sun);
  const rim = new THREE.DirectionalLight("#e7b0a0", 1.1);
  rim.position.set(8, 8, -13);
  scene.add(rim);
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(145, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader:
        "varying vec3 direction; void main(){direction=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader:
        "varying vec3 direction; void main(){float h=clamp(normalize(direction).y*.9+.3,0.,1.); vec3 c=mix(vec3(.97,.81,.66),vec3(.46,.69,.79),h); gl_FragColor=vec4(c,1.);}",
    }),
  );
  scene.add(sky);
  const hills = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 7),
    new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }),
    16,
  );
  const hillTransform = new THREE.Object3D();
  for (let i = 0; i < 16; i++) {
    hillTransform.position.set((i - 7.5) * 8, -7, -38 - (i % 3) * 9);
    hillTransform.scale.set(9 + (i % 3) * 2, 12 + (i % 4) * 2, 11);
    hillTransform.rotation.y = i * 0.7;
    hillTransform.updateMatrix();
    hills.setMatrixAt(i, hillTransform.matrix);
    hills.setColorAt(i, new THREE.Color(i % 2 ? "#8aabb0" : "#9aafa5"));
  }
  scene.add(hills);
  const startedAt = performance.now();
  let disposed = false,
    model: THREE.Group | undefined,
    conductor: THREE.Object3D | undefined;
  let lastTime = 0,
    frame = 0;
  let fence: WebGLSync | null = null,
    submittedAt = 0,
    renderAfter = 0;
  let dirty = true,
    previousTrackingTime = -1,
    previousFullOrchestra: boolean | undefined,
    poseFadeUntil = 0,
    previouslyTracked = false;
  const players: {
    root: THREE.Object3D;
    action?: THREE.Object3D;
    section: SectionId;
    y: number;
    rotation: THREE.Euler;
    actionRotation?: THREE.Euler;
  }[] = [];
  const limbs = new Map<string, THREE.Object3D>();
  const retargeter = new AvatarRetargeter();
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const batches: {
    mesh: THREE.InstancedMesh;
    bindings: { source: THREE.Mesh; player?: THREE.Object3D }[];
  }[] = [];
  const remember = (root: THREE.Object3D) =>
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material]) {
        materials.add(material);
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
      }
    });
  const release = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };
  remember(sky);
  remember(hills);
  new GLTFLoader().load(
    `${message.base}models/orchestra.glb`,
    (gltf) => {
      remember(gltf.scene);
      if (disposed) {
        release();
        return;
      }
      model = gltf.scene;
      dirty = true;
      scene.add(model);
      model.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
        if (/^Player_\d+$/.test(object.name)) {
          players.push({
            root: object,
            action: model!.getObjectByName(`${object.name}_Action`),
            section: object.userData.section as SectionId,
            y: object.position.y,
            rotation: object.rotation.clone(),
          });
        }
        if (/^Conductor_(UpperArm|Forearm|Hand)_[LR]$/.test(object.name))
          limbs.set(object.name, object);
      });
      // Linked Blender mesh data becomes GPU instances, rather than one draw call per chair/body part.
      model.updateMatrixWorld(true);
      const groups = new Map<
        string,
        { source: THREE.Mesh; player?: THREE.Object3D }[]
      >();
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        let parent: THREE.Object3D | null = object;
        let player: THREE.Object3D | undefined;
        while (parent) {
          if (parent.name === "Conductor") return;
          if (/^Player_\d+$/.test(parent.name)) player = parent;
          parent = parent.parent;
        }
        const materialKey = (
          Array.isArray(object.material) ? object.material : [object.material]
        )
          .map((material) => material.uuid)
          .join(",");
        const key = object.geometry.uuid + materialKey;
        const group = groups.get(key) ?? [];
        group.push({ source: object, player });
        groups.set(key, group);
      });
      for (const bindings of groups.values()) {
        if (bindings.length < 3) continue;
        const original = bindings[0].source;
        const mesh = new THREE.InstancedMesh(
          original.geometry,
          original.material,
          bindings.length,
        );
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        bindings.forEach((binding, index) => {
          mesh.setMatrixAt(index, binding.source.matrixWorld);
          binding.source.visible = false;
        });
        scene.add(mesh);
        batches.push({ mesh, bindings });
      }
      for (const player of players)
        player.actionRotation = player.action?.rotation.clone();
      conductor = model.getObjectByName("Conductor");
      if (conductor) conductor.rotation.y += Math.PI;
      stats.loaded = "true";
      stats.players = String(players.length);
      stats.software = String(software);
      self.postMessage({
        type: "ready",
        stats,
        counts: Object.fromEntries(
          players.map((player) => [
            player.section,
            players.filter((other) => other.section === player.section).length,
          ]),
        ),
      });
    },
    undefined,
    () => {
      if (!disposed) fail();
    },
  );
  const resize = () => {
    dirty = true;
    const width = viewport.width,
      height = viewport.height;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Pull back on portrait screens so the whole ensemble remains visible.
    camera.fov = width < height ? 75 : 40;
    camera.updateProjectionMatrix();
  };
  resize();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  self.onmessage = (event) => {
    const value = event.data;
    if (value.type === "dispose") {
      disposed = true;
      cancelAnimationFrame(frame);
      if (fence) gl.deleteSync(fence);
      release();
      batches.forEach((batch) => batch.mesh.dispose());
      hills.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      self.close();
      return;
    }
    if (value.type === "state") {
      current = value.state;
      dirty = true;
    }
    if (value.type === "resize") {
      viewport.width = value.width;
      viewport.height = value.height;
      resize();
    }
    if (value.type === "hidden") hidden = !!value.hidden;
    if (value.type === "orbit") {
      spherical.theta -= value.dx * 0.006;
      spherical.phi = Math.max(
        0.55,
        Math.min(Math.PI * 0.48, spherical.phi - value.dy * 0.006),
      );
      spherical.radius = Math.max(
        10,
        Math.min(34, spherical.radius * Math.exp((value.zoom ?? 0) * 0.001)),
      );
      cameraDirty = true;
      orbitCamera();
      dirty = true;
    }
    if (value.type === "pick" && model) {
      pointer.set(value.x, value.y);
      raycaster.setFromCamera(pointer, camera);
      for (const hit of raycaster.intersectObject(model, true)) {
        let object: THREE.Object3D | null = hit.object;
        while (object && !object.userData.section) object = object.parent;
        if (object?.userData.section) {
          self.postMessage({
            type: "select",
            section: object.userData.section,
          });
          break;
        }
      }
    }
  };
  const axis = new THREE.Vector3(0, 1, 0);
  const hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    delta = new THREE.Vector3();
  const limb = (
    name: string,
    from: { x: number; y: number; z: number },
    to: { x: number; y: number; z: number },
  ) => {
    const mesh = limbs.get(name);
    if (!mesh) return;
    const start = a.set(from.x, from.y, from.z);
    const end = b.set(to.x, to.y, to.z);
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    delta.copy(end).sub(start);
    const length = delta.length();
    if (length > 0.001) {
      mesh.quaternion.setFromUnitVectors(axis, delta.normalize());
      mesh.scale.set(1, length, 1);
    }
  };
  const animate = () => {
    if (disposed) return;
    frame = requestAnimationFrame(animate);
    const now = performance.now();
    if (fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(fence);
      fence = null;
      // Keep at most one visual GPU frame in flight and leave headroom for vision/audio.
      if (software) renderAfter = now + Math.max(100, now - submittedAt);
    }
    if (now < renderAfter) return;
    if (hidden) {
      lastTime = 0;
      return;
    }
    const elapsed = (performance.now() - startedAt) / 1000;
    if (lastTime && elapsed - lastTime < 1 / (software ? 10 : 30)) return;
    lastTime = elapsed;
    const state = current;
    const tracking = state.tracking;
    const cameraChanged = cameraDirty;
    cameraDirty = false;
    const newObservation = (tracking?.time ?? -1) !== previousTrackingTime;
    previousTrackingTime = tracking?.time ?? -1;
    if (state.fullOrchestra !== previousFullOrchestra) dirty = true;
    previousFullOrchestra = state.fullOrchestra;
    if (
      !dirty &&
      !cameraChanged &&
      !newObservation &&
      !(state.playing && !reduced.matches) &&
      elapsed > poseFadeUntil
    )
      return;
    dirty = false;
    for (const player of players) {
      const hasPart =
        state.fullOrchestra ||
        ["violin", "viola", "cello", "bass", "violin2"].includes(
          player.section,
        );
      player.root.visible = hasPart;
      // Legacy string scores combine the two visual violin groups in one score bus.
      const section =
        !state.fullOrchestra && player.section === "violin2"
          ? "violin"
          : player.section;
      const sounding =
        state.playing &&
        state.activeSections[section] &&
        (state.soundingSections?.[section] ?? true);
      const wave =
        sounding && !reduced.matches
          ? Math.sin(state.beat * Math.PI * 2 + players.indexOf(player) * 0.4)
          : 0;
      player.root.position.y = player.y + Math.abs(wave) * 0.012;
      player.root.rotation.z = player.rotation.z + wave * 0.012;
      if (player.action && player.actionRotation) {
        const size =
          section === "percussion" || section === "timpani"
            ? 0.16
            : section === "harp"
              ? 0.09
              : 0.055;
        player.action.rotation.z = player.actionRotation.z + wave * size;
      }
    }
    const pose = retargeter.update(
      tracking?.bodyLandmarks ?? state.bodyLandmarks,
      elapsed * 1000,
      tracking?.imageAspectRatio ?? state.imageAspectRatio,
    );
    if (previouslyTracked && !pose.tracking) poseFadeUntil = elapsed + 0.15;
    previouslyTracked = pose.tracking;
    for (const [side, suffix] of [
      [pose.left, "L"],
      [pose.right, "R"],
    ] as const) {
      limb(`Conductor_UpperArm_${suffix}`, side.shoulder, side.elbow);
      limb(`Conductor_Forearm_${suffix}`, side.elbow, side.wrist);
      const handTip = {
        x: side.wrist.x + (side.wrist.x - side.elbow.x) * 0.35,
        y: side.wrist.y + (side.wrist.y - side.elbow.y) * 0.35,
        z: side.wrist.z + (side.wrist.z - side.elbow.z) * 0.35,
      };
      limb(`Conductor_Hand_${suffix}`, side.wrist, handTip);
    }
    stats.tracking = String(pose.tracking);
    stats.rightWristY = pose.right.wrist.y.toFixed(3);
    if (model) {
      model.updateMatrixWorld(true);
      for (const batch of batches) {
        batch.bindings.forEach((binding, index) => {
          if (binding.player?.visible === false)
            batch.mesh.setMatrixAt(index, hiddenMatrix);
          else batch.mesh.setMatrixAt(index, binding.source.matrixWorld);
        });
        batch.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    renderer.render(scene, camera);
    submittedAt = performance.now();
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    stats.drawCalls = String(renderer.info.render.calls);
    self.postMessage({ type: "stats", stats });
  };
  animate();
}
