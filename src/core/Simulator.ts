import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { VoxelWorld, type DestroyEvent, type CollapseEvent, type RaycastHit } from '../world/VoxelWorld';
import { generateWorld } from '../world/worldgen';
import { Player } from '../player/Player';
// Bulldozer rimosso per richiesta utente
import { ParticleSystem } from '../fx/Particles';
import { DebrisSystem } from '../fx/Debris';
import { AudioEngine } from '../fx/AudioEngine';
import { HUD } from '../ui/HUD';
import { requireElement } from '../ui/requireElement';
import { ensureToolPanelRegistered, type ToolPanel } from '../ui/ToolPanel';
import { ensureModulesPanelRegistered, type ModulesPanel } from '../ui/ModulesPanel';
import { downloadTextFile, downloadBytesFile } from '../ui/download';
import { ProfessionalEngine } from '../engine/professionalEngine';
import { BRAND } from '../app/brand';
import { logger } from './logger';
import { ActionLog, type ActionKind, type ToolAction, type VoxelPosition } from './actionLog';
import { CommandHistory, VoxelEditCommand } from './commands';
import { DEFAULT_TOOL, toolById, type ToolId } from '../domain/tools';
import { materialForVoxel } from '../domain/materialCatalog';
import { meters, voxelVolume, volumeToMass, type Meters } from '../domain/units';
import { parseScenarioExport, scenarioExportToJson, exportScenarios } from '../modules/scenarioExport';
import { MAX_SCENARIOS } from '../modules/scenario';
import {
  collaborationSessionToJson,
  collaboratorFromName,
  createCollaborationSession,
  mergeCollaborationSessions,
  parseCollaborationSession,
  type Collaborator,
} from '../modules/collaboration';
import { scanVoxelSurvey, type VoxelSurvey } from '../modules/voxelSurvey';
import type { EarthworksEstimate } from '../modules/earthworks';
import type { DemolitionPlan } from '../modules/planning';
import type { TrainingProgress } from '../modules/training';
import type { WasteAudit } from '../modules/wasteAudit';
import {
  buildModuleReport,
  reportFileName,
  reportToCsv,
  reportToJson,
  type ReportFormat,
} from '../modules/report';
import { reportToPdf } from '../modules/pdfReport';
import { reportToXlsx } from '../modules/xlsxReport';
import { parseObj, voxeliseMesh } from '../import/objVoxelizer';
import { parseIfcMetadata } from '../import/ifcMetadata';
import { parseIfcGeometry } from '../import/ifcGeometry';
import {
  decodeProject,
  describeDecodeError,
  encodeProject,
  isProjectFile,
} from '../domain/projectFormat';
import { MAT, MAT_PROPS, soundOf, type MaterialSound } from '../world/materials';
import { GRID, GROUND_LEVEL, GY, SPAWN, TARGET, VS, SY } from '../world/constants';

type SimulatorState = 'menu' | 'playing' | 'paused' | 'loading';
type CameraMode = 'first' | 'third' | 'front';

const COLLABORATOR_STORAGE_KEY = 'demoplan.collaborator';

interface SimConfig {
  quality: string;
  gravity: number;
  radius: number;
  collapses: boolean;
  drops: boolean;
}

interface DropEntry {
  mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  shadow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  matId: number;
  bob: number;
  life: number;
  velY: number;
  grounded: boolean;
  restY: number;
}

interface Flash {
  light: THREE.PointLight;
  t: number;
  life: number;
  base: number;
}

interface Shockwave {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  t: number;
  life: number;
  radius: number;
}

interface SceneSetup {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: Sky;
  skyUniforms: THREE.ShaderMaterial['uniforms'];
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  moon: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  sunDir: THREE.Vector3;
}

interface PostSetup {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  smaa: SMAAPass;
}

function setUniform(uniforms: THREE.ShaderMaterial['uniforms'], name: string, value: number): void {
  const uniform = uniforms[name];
  if (uniform !== undefined) uniform.value = value;
}

function copyVectorUniform(
  uniforms: THREE.ShaderMaterial['uniforms'],
  name: string,
  value: THREE.Vector3,
): void {
  const uniform = uniforms[name];
  if (uniform !== undefined && uniform.value instanceof THREE.Vector3) uniform.value.copy(value);
}

function isSaveFile(value: unknown): value is { data: unknown } {
  return typeof value === 'object' && value !== null && 'data' in value;
}

export class Simulator {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  readonly bloom: UnrealBloomPass;
  private readonly smaa: SMAAPass;
  readonly sky: Sky;
  private readonly skyUniforms: THREE.ShaderMaterial['uniforms'];
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly moon: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  readonly sunDir: THREE.Vector3;
  private engine: ProfessionalEngine;
  private collaborator: Collaborator;
  private readonly world: VoxelWorld;
  private readonly hud: HUD;
  private readonly toolPanel: ToolPanel;
  private readonly modulesPanel: ModulesPanel;
  private modulesSurvey: VoxelSurvey | null;
  private modulesPlan: DemolitionPlan | null;
  private modulesAudit: WasteAudit | null;
  private modulesTraining: TrainingProgress | null;
  private modulesEarthworks: EarthworksEstimate | null;
  private modulesDirty: boolean;
  private designLevelM: Meters;
  private modulesVisible: boolean;
  private readonly actionLog: ActionLog;
  private activeTool: ToolId;
  private readonly audio: AudioEngine;
  private readonly fx: ParticleSystem;
  private readonly debris: DebrisSystem;
  private readonly player: Player;
  private readonly hand: THREE.Mesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>;
  private readonly blockHighlight: THREE.LineSegments<THREE.EdgesGeometry, THREE.LineBasicMaterial>;
  private readonly dropGeo: THREE.BoxGeometry;
  private readonly dropShadowGeo: THREE.CircleGeometry;
  private readonly drops: DropEntry[];
  private readonly inventory: Map<number, number>;
  private readonly inventoryItems: readonly number[];
  private selectedSlot: number;
  private readonly commandHistory: CommandHistory;
  private readonly breakProgress: Map<string, number>;
  private lastBreakKey: string | null;
  private handSwing: number;
  private state: SimulatorState;
  private config: SimConfig | null;
  private simName: string;
  private cameraMode: CameraMode;
  private structuralView: boolean;
  private readonly structuralMarkers: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>[];
  private structuralTimer: number;
  private dayTime: number;
  private readonly flashes: Flash[];
  private readonly shockwaves: Shockwave[];
  private readonly milestones: Set<number>;
  private score: number;
  private resetArmed: boolean;
  private resetTimer: number | null;
  private renderRadius: number;
  private fpsTime: number;
  private fpsFrames: number;
  private hudTime: number;
  private promptText: string;
  private readonly clock: THREE.Clock;
  private _lockRetry: number;
  private _lockFailed: boolean;

  constructor() {
    this.canvas = requireElement<HTMLCanvasElement>('scene');
    this.state = 'menu';
    this.clock = new THREE.Clock();
    this.score = 0;
    this.milestones = new Set<number>();
    this.flashes = [];
    this.shockwaves = [];
    this.resetArmed = false;
    this.resetTimer = null;
    this.commandHistory = new CommandHistory();
    this.breakProgress = new Map<string, number>();
    this.lastBreakKey = null;
    this.handSwing = 0;
    this.inventoryItems = [1, 2, 3, 7, 11, 4, 5, 14];
    this.selectedSlot = 0;
    this.activeTool = DEFAULT_TOOL;
    this.actionLog = new ActionLog();
    this.modulesSurvey = null;
    this.modulesPlan = null;
    this.modulesAudit = null;
    this.modulesTraining = null;
    this.modulesEarthworks = null;
    this.modulesDirty = true;
    this.modulesVisible = false;
    this.designLevelM = meters(GROUND_LEVEL * VS);
    this.structuralView = false;
    this.structuralMarkers = [];
    this.structuralTimer = 0;
    this.dayTime = 0.25; // mezzogiorno
    this.drops = [];
    this.dropGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.dropShadowGeo = new THREE.CircleGeometry(0.11, 12);
    this.inventory = new Map<number, number>();
    this.config = null;
    this.simName = 'Simulazione';
    this.fpsTime = 0;
    this.fpsFrames = 0;
    this.hudTime = 0;
    this.promptText = '';
    this._lockRetry = 0;
    this._lockFailed = false;

    this.renderer = this.setupRenderer();
    const sceneParts = this.setupScene();
    this.scene = sceneParts.scene;
    this.camera = sceneParts.camera;
    this.sky = sceneParts.sky;
    this.skyUniforms = sceneParts.skyUniforms;
    this.sunLight = sceneParts.sunLight;
    this.hemiLight = sceneParts.hemiLight;
    this.stars = sceneParts.stars;
    this.moon = sceneParts.moon;
    this.sunDir = sceneParts.sunDir;
    const post = this.setupPost();
    this.composer = post.composer;
    this.bloom = post.bloom;
    this.smaa = post.smaa;

    this.hud = new HUD();
    this.hud.setInventoryCounts(this.inventoryItems, this.inventory);
    this.hud.setSelectedSlot(this.selectedSlot);
    ensureToolPanelRegistered();
    ensureModulesPanelRegistered();
    this.toolPanel = requireElement<ToolPanel>('tool-panel');
    this.modulesPanel = requireElement<ModulesPanel>('modules-panel');
    this.modulesPanel.designStepM = VS;
    this.modulesPanel.onRefresh = () => this.refreshModules(true);
    this.modulesPanel.onDesignLevelChange = (value) => this.setDesignLevel(value);
    this.modulesPanel.onExportCsv = () => this.exportModuleReport('csv');
    this.modulesPanel.onExportJson = () => this.exportModuleReport('json');
    this.modulesPanel.onExportPdf = () => this.exportModuleReport('pdf');
    this.modulesPanel.onExportXlsx = () => this.exportXlsxReport();
    this.modulesPanel.onSaveScenario = () => this.saveScenario();
    this.modulesPanel.onDeleteScenario = (id) => this.deleteScenario(id);
    this.modulesPanel.onSelectScenario = (id) => this.selectScenario(id);
    this.modulesPanel.onExportScenario = () => this.exportScenarioComparison();
    this.modulesPanel.onExportScenarios = () => this.exportScenariosJson();
    this.modulesPanel.onImportScenarios = () => this.importScenariosJson();
    this.modulesPanel.onExportSession = () => this.exportSession();
    this.modulesPanel.onImportSession = () => this.importSession();
    this.modulesPanel.onCollaboratorChange = (name) => this.setCollaboratorName(name);
    this.syncToolPanel();
    this.audio = new AudioEngine();
    this.world = new VoxelWorld(this.scene, this.renderer);
    this.engine = new ProfessionalEngine(meters(GROUND_LEVEL * VS), this.world.dataStore);
    this.collaborator = this.readCollaborator();
    this.modulesPanel.collaboratorName = this.collaborator.name;
    this.syncModulesPanel();
    this.renderRadius = 4;

    // terreno rimosso: solo il mondo voxel resta, sotto è vuoto (scavabile)
    this.fx = new ParticleSystem(this.scene);
    this.fx.setPixelRatio(this.renderer.getPixelRatio());
    this.debris = new DebrisSystem(this.scene, this.world);
    this.player = new Player(this.camera, this.world);
    this.player.onFootstep = (mat) => this.audio.footstep(soundOf(mat));

    this.world.onDestroy = (ev) => this.handleDestroy(ev);
    this.world.onCollapse = (ev) => this.handleCollapse(ev);

    this.setupInput();
    this.generate((Math.random() * 1e9) | 0);
    this.player.updateCamera(0.016, false);
    this.hud.setStats(0, 0, 0);

    // evidenziazione del blocco puntato
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(VS * 1.02, VS * 1.02, VS * 1.02));
    const hlMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
      depthTest: false,
    });
    this.blockHighlight = new THREE.LineSegments(hlGeo, hlMat);
    this.blockHighlight.visible = false;
    this.blockHighlight.renderOrder = 1000;
    this.scene.add(this.blockHighlight);

    // mano in prima persona
    this.cameraMode = 'first';
    const handGeo = new THREE.BoxGeometry(0.12, 0.12, 0.35);
    const handMat = new THREE.MeshBasicMaterial({ color: 0xd9a066 });
    this.hand = new THREE.Mesh(handGeo, handMat);
    this.hand.position.set(0.35, -0.35, -0.6);
    this.camera.add(this.hand);
    this.selectSlot(0);

    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);
  }

  // ------------------------------------------------------------- rendering

  setupRenderer(): THREE.WebGLRenderer {
    const renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    return renderer;
  }

  setupScene(): SceneSetup {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xa9c1d8);
    scene.fog = new THREE.Fog(0xc4d4e2, 42, 120);

    const camera = new THREE.PerspectiveCamera(
      74,
      window.innerWidth / window.innerHeight,
      0.05,
      500,
    );
    scene.add(camera);

    // cielo fisico
    const sky = new Sky();
    sky.scale.setScalar(450);
    const skyUniforms = sky.material.uniforms;
    setUniform(skyUniforms, 'turbidity', 3.6);
    setUniform(skyUniforms, 'rayleigh', 1.15);
    setUniform(skyUniforms, 'mieCoefficient', 0.0025);
    setUniform(skyUniforms, 'mieDirectionalG', 0.78);

    const sun = new THREE.Vector3();
    const phi = THREE.MathUtils.degToRad(90 - 43);
    const theta = THREE.MathUtils.degToRad(38);
    sun.setFromSphericalCoords(1, phi, theta);
    copyVectorUniform(skyUniforms, 'sunPosition', sun);
    const sunDir = sun.clone();
    scene.add(sky);

    // sole
    const dir = new THREE.DirectionalLight(0xfff0da, 2.9);
    dir.position.copy(sun).multiplyScalar(70).add(new THREE.Vector3(16, 0, 16));
    dir.target.position.set(16, 0, 16);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.camera.left = -24;
    dir.shadow.camera.right = 24;
    dir.shadow.camera.top = 24;
    dir.shadow.camera.bottom = -24;
    dir.shadow.camera.near = 1;
    dir.shadow.camera.far = 160;
    dir.shadow.bias = -0.0006;
    dir.shadow.normalBias = 0.035;
    scene.add(dir);
    scene.add(dir.target);

    const hemi = new THREE.HemisphereLight(0xa8c8e8, 0x5b5346, 0.6);
    scene.add(hemi);

    // stelle (visibili di notte)
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const r = 400;
      const starTheta = Math.random() * Math.PI * 2;
      const starPhi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(starPhi) * Math.cos(starTheta);
      starPos[i * 3 + 1] = Math.abs(r * Math.cos(starPhi)); // upper hemisphere
      starPos[i * 3 + 2] = r * Math.sin(starPhi) * Math.sin(starTheta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.6,
      transparent: true,
      opacity: 0,
      sizeAttenuation: false,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // luna
    const moonGeo = new THREE.SphereGeometry(6, 24, 16);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xe8e8d0 });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.visible = false;
    scene.add(moon);

    // luci interne
    const lampPositions: readonly (readonly [number, number, number])[] = [
      [12.6, 5.35, 16.0],
      [19.0, 5.35, 13.6],
      [19.0, 5.35, 18.4],
      [13.2, 8.75, 13.6],
      [17.6, 8.75, 13.6],
      [20.4, 8.75, 13.6],
      [16.0, 8.75, 18.4],
    ];
    for (const [x, y, z] of lampPositions) {
      const lamp = new THREE.PointLight(0xffd9a8, 5.5, 8.5, 2);
      lamp.position.set(x, y, z);
      scene.add(lamp);
    }

    // environment per riflessi PBR
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.32;
    pmrem.dispose();

    return { scene, camera, sky, skyUniforms, sunLight: dir, hemiLight: hemi, stars, moon, sunDir };
  }

  setupPost(): PostSetup {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(w, h);

    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.5, 0.92);
    composer.addPass(bloom);

    composer.addPass(new OutputPass());

    const smaa = new SMAAPass();
    smaa.setSize(w * this.renderer.getPixelRatio(), h * this.renderer.getPixelRatio());
    composer.addPass(smaa);
    return { composer, bloom, smaa };
  }

  onResize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.smaa.setSize(w * ratio, h * ratio);
    this.fx.setPixelRatio(ratio);
  }

  // --------------------------------------------------------------- mondo

  generate(seed: number): void {
    generateWorld(this.world, seed);
    const targetTotal = this.world.countTargets();
    logger.info('mondo generato', {
      seed,
      targetTotal,
      voxelCount: this.world.data.length,
    });
    this.player.teleport(SPAWN.x, SPAWN.y, SPAWN.z, SPAWN.yaw);
    this.player.updateCamera(0.016, false);
    this.score = 0;
    this.designLevelM = meters(GROUND_LEVEL * VS);
    this.player.hp = this.player.maxHp;
    this.milestones.clear();
    this.debris.clear();
    this.fx.clear();
    this.breakProgress.clear();
    this.lastBreakKey = null;
    this.actionLog.clear();
    this.commandHistory.clear();
    this.modulesDirty = true;
    this.toolPanel.inspection = '';
    this.syncToolPanel();
    if (this.modulesVisible) this.refreshModules(true);
    // rimuovi i drop rimasti (geometria condivisa: non dispose)
    for (const d of this.drops) {
      this.scene.remove(d.mesh);
      this.scene.remove(d.shadow);
      d.mesh.material.dispose();
      d.shadow.material.dispose();
    }
    this.drops.length = 0;
    this.inventory.clear();
    this.hud.setInventoryCounts(this.inventoryItems, this.inventory);
    // bulldozer rimosso
    this.clearStructuralMarkers();
    this.clearEffects();
    this.hud.setStats(this.score, this.world.percent, this.world.destroyedCount);
  }

  handleDestroy(ev: DestroyEvent): void {
    if (!ev.count) return;
    this.modulesDirty = true;
    this.score += ev.count * 10;

    const mat = ev.removed[3] ?? MAT.CONCRETE;

    this.debris.spawnVoxels(ev.removed, {
      center: ev.kind === 'explosion' ? ev.center : null,
      kind: ev.kind === 'explosion' ? 'explosion' : 'hit',
      power: ev.kind === 'explosion' ? 1.25 : 0.55,
    });

    // drop materiali (1 su 8 voxel, max 60 in campo)
    if ((!this.config || this.config.drops !== false) && ev.removed.length > 0) {
      const step = Math.max(1, Math.floor(ev.removed.length / 4 / 8));
      for (let k = 0; k < ev.removed.length; k += 4 * step) {
        if (this.drops.length >= 60) break;
        const vx = ev.removed[k] ?? 0;
        const vy = ev.removed[k + 1] ?? 0;
        const vz = ev.removed[k + 2] ?? 0;
        const matId = ev.removed[k + 3] ?? MAT.AIR;
        const p = MAT_PROPS[matId] ?? null;
        const color = p ? p.color : 0xaaaaaa;
        const mesh = new THREE.Mesh(
          this.dropGeo,
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.55,
            metalness: 0.15,
            emissive: color,
            emissiveIntensity: 0.25,
          }),
        );
        mesh.castShadow = true;
        const wx = (vx + 0.5) * VS;
        const wz = (vz + 0.5) * VS;
        // mai sotto la superficie: se il voxel era interrato, il cubetto appare sopra
        const surface = this.world.surfaceTop(wx, wz);
        const wy = Math.max((vy + 0.5) * VS + 0.24, surface + 0.18);
        mesh.position.set(wx, wy, wz);
        mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        const shadow = new THREE.Mesh(
          this.dropShadowGeo,
          new THREE.MeshBasicMaterial({
            color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false,
          }),
        );
        shadow.rotation.x = -Math.PI / 2;
        shadow.position.set(wx, wy - 0.2, wz);
        this.scene.add(mesh);
        this.scene.add(shadow);
        this.drops.push({
          mesh, shadow, matId,
          bob: Math.random() * Math.PI * 2,
          life: 45,
          velY: 1.4,          // piccola spinta iniziale verso l'alto
          grounded: false,
          restY: wy,
        });
      }
    }

    if (ev.kind === 'explosion') {
      this.fx.dust(ev.center, 22, {
        color: 0xc8bca7,
        spread: 1.4,
        speed: 2.4,
        up: 2.2,
        size: 0.55,
        life: 1.5,
        alpha: 0.5,
      });
      this.audio.impact(soundOf(mat), ev.center, 0.8);
    } else if (ev.kind === 'plow') {
      this.fx.dust(ev.center, 3, {
        color: 0xb9ac96,
        spread: 0.8,
        speed: 1.2,
        up: 0.8,
        size: 0.3,
        life: 0.7,
        alpha: 0.3,
      });
    }

    this.checkMilestones();
  }

  handleCollapse(ev: CollapseEvent): void {
    if (!ev.count) return;
    if (this.config && this.config.collapses === false) return;
    this.modulesDirty = true;
    this.score += ev.count * 18;

    const n = ev.count;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let k = 0; k < ev.removed.length; k += 4) {
      sx += ev.removed[k] ?? 0;
      sy += ev.removed[k + 1] ?? 0;
      sz += ev.removed[k + 2] ?? 0;
    }
    const pos = new THREE.Vector3(
      (sx / n + 0.5) * VS,
      (sy / n + 0.5) * VS,
      (sz / n + 0.5) * VS,
    );

    this.debris.spawnVoxels(ev.removed, { kind: 'collapse' });
    this.fx.dust(pos, Math.min(46, 10 + n * 0.06), {
      color: 0xc2b6a1,
      spread: 2.6,
      speed: 2.6,
      up: 1.6,
      size: 0.6,
      life: 1.9,
      alpha: 0.45,
    });
    this.audio.collapse(pos, n);
    this.player.addShake(Math.min(0.65, n / 2200));

    if (n > 500) this.hud.toast('CROLLO STRUTTURALE', 1500);
    this.checkMilestones();
  }

  impact(hit: RaycastHit, strength = 1, kind: 'hammer' | 'laser' = 'hammer', mat?: number): void {
    if (!hit.hit) return;
    const m = mat ?? this.world.get(hit.x, hit.y, hit.z) ?? MAT.CONCRETE;
    const p = new THREE.Vector3(
      hit.point.x + hit.nx * 0.06,
      hit.point.y + hit.ny * 0.06,
      hit.point.z + hit.nz * 0.06,
    );
    const sound: MaterialSound = soundOf(m);
    this.audio.impact(sound, hit.point, strength);
    this.fx.dust(p, kind === 'laser' ? 2 : 4, {
      color: 0xc6b9a4,
      spread: 0.25,
      speed: 0.9,
      up: 0.6,
      size: 0.2,
      life: 0.55,
      alpha: 0.35,
    });
    if (kind === 'hammer') this.fx.sparks(p, 3, 2.2);
    if (kind === 'laser') this.fx.sparks(p, 3, 1.5);
  }

  explode(pos: THREE.Vector3, radius = 2.3): number {
    const count = this.world.destroySphere(pos, radius, { kind: 'explosion' }).count;

    this.fx.explosion(pos, radius);
    this.audio.explosion(pos);

    const dist = this.camera.position.distanceTo(pos);
    this.player.addShake(Math.max(0, 1.25 - dist * 0.09));

    // danno da esplosione (scala con la sovrappressione)
    if (!this.player.inVehicle && dist < radius * 1.6) {
      const op = (radius * radius) / Math.max(0.36, dist * dist);
      const damage = Math.min(80, 12 * op);
      if (damage > 1) {
        const hp = this.player.takeDamage(damage);
        if (hp <= 0) {
          this.player.teleport(SPAWN.x, SPAWN.y, SPAWN.z, SPAWN.yaw);
          this.player.hp = this.player.maxHp;
          this.hud.toast('SEI STATO UCCISO — RINASCI', 2500);
        } else if (damage > 8) {
          this.hud.toast('-' + Math.round(damage) + ' HP', 900);
        }
      }
    }

    const light = new THREE.PointLight(0xffb060, 180, 26, 2);
    light.position.copy(pos);
    this.scene.add(light);
    this.flashes.push({ light, t: 0, life: 0.32, base: 180 });

    const wave = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      new THREE.MeshBasicMaterial({
        color: 0xffb066,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    wave.position.copy(pos);
    wave.scale.setScalar(0.2);
    this.scene.add(wave);
    this.shockwaves.push({ mesh: wave, t: 0, life: 0.5, radius });

    this.checkMilestones();
    return count;
  }

  checkMilestones(): void {
    const p = this.world.percent;
    for (const m of [25, 50, 75, 90, 100]) {
      if (p >= m && !this.milestones.has(m)) {
        this.milestones.add(m);
        if (m === 100) {
          this.hud.toast('DEMOLIZIONE COMPLETA — 100%', 4200);
        } else {
          this.hud.toast(`${m}% DISTRUTTO`, 2200);
        }
        this.audio.ui();
      }
    }
  }

  clearEffects(): void {
    for (const f of this.flashes) this.scene.remove(f.light);
    this.flashes.length = 0;
    for (const s of this.shockwaves) {
      this.scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    this.shockwaves.length = 0;
  }

  updateEffects(dt: number): void {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      if (f === undefined) continue;
      f.t += dt;
      f.light.intensity = f.base * Math.max(0, 1 - f.t / f.life);
      if (f.t >= f.life) {
        this.scene.remove(f.light);
        this.flashes.splice(i, 1);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      if (s === undefined) continue;
      s.t += dt;
      const k = s.t / s.life;
      s.mesh.scale.setScalar(0.2 + k * s.radius * 1.8);
      s.mesh.material.opacity = 0.42 * (1 - k);
      if (s.t >= s.life) {
        this.scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        this.shockwaves.splice(i, 1);
      }
    }
  }

  // ---------------------------------------------------------------- input

  setupInput(): void {
    window.addEventListener('resize', () => this.onResize());

    const gravitySlider = requireElement<HTMLInputElement>('cfg-gravity');
    const gravityVal = requireElement<HTMLElement>('cfg-gravity-val');
    gravitySlider.addEventListener('input', () => { gravityVal.textContent = gravitySlider.value; });

    const radiusSlider = requireElement<HTMLInputElement>('cfg-radius');
    const radiusVal = requireElement<HTMLElement>('cfg-radius-val');
    radiusSlider.addEventListener('input', () => { radiusVal.textContent = radiusSlider.value; });

    const btnCreate = requireElement<HTMLButtonElement>('btn-create');
    const configPanel = requireElement<HTMLElement>('config-panel');
    btnCreate.addEventListener('click', () => {
      configPanel.classList.remove('hidden');
      btnCreate.classList.add('hidden');
    });

    const btnStart = requireElement<HTMLButtonElement>('btn-start');
    btnStart.addEventListener('click', () => {
      // leggi configurazione
      const nameInput = requireElement<HTMLInputElement>('cfg-name');
      const name = nameInput.value.trim() || 'Simulazione';
      const seedInput = requireElement<HTMLInputElement>('cfg-seed').value;
      const seed = seedInput ? (parseInt(seedInput, 10) | 0) : ((Math.random() * 1e9) | 0);
      const quality = requireElement<HTMLSelectElement>('cfg-quality').value || 'med';
      const gravity = parseFloat(requireElement<HTMLInputElement>('cfg-gravity').value || '9.81');
      const radius = parseInt(requireElement<HTMLInputElement>('cfg-radius').value || '4', 10);
      const collapses = requireElement<HTMLInputElement>('cfg-collapses').checked;
      const drops = requireElement<HTMLInputElement>('cfg-drops').checked;

      this.simName = name;
      this.config = { quality, gravity, radius, collapses, drops };
      this.renderRadius = radius;
      // applica la gravità all'utente
      this.player.gravity = gravity;
      document.title = `${this.simName} — ${BRAND.name}`;
      this.start(seed);
    });

    requireElement<HTMLButtonElement>('btn-resume').addEventListener('click', () => this.resume());
    requireElement<HTMLButtonElement>('btn-regen').addEventListener('click', () => this.resetWorld());

    const rdSlider = requireElement<HTMLInputElement>('rd-slider');
    const rdVal = requireElement<HTMLElement>('rd-val');
    rdSlider.addEventListener('input', () => {
      this.renderRadius = Number(rdSlider.value);
      rdVal.textContent = rdSlider.value;
    });

    requireElement<HTMLElement>('overlay-pause').addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button')) return;
      this.resume();
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (locked) {
        if (this.state === 'paused' || this.state === 'menu') {
          this.state = 'playing';
          this.hud.hidePause();
          this.hud.hideStart();
          this.hud.showHUD();
        }
      } else if (this.state === 'playing') {
        this.state = 'paused';
        this.hud.showPause();
        this.player.keys.clear();
        this.audio.stopAll();
      }
    });

    document.addEventListener('pointerlockerror', () => {
      this.onLockFailed();
    });

    document.addEventListener('mousemove', (e) => {
      if (this.state !== 'playing') return;
      const locked = document.pointerLockElement === this.canvas;
      // senza pointer lock: guarda solo quando il cursore è sopra il canvas
      if (!locked && e.target !== this.canvas) return;
      this.player.look(e.movementX || 0, e.movementY || 0);
    });

    document.addEventListener('mousedown', (e) => {
      const locked = document.pointerLockElement === this.canvas;
      if (this.state !== 'playing') return;
      // se il pointer lock non è disponibile, si interagisce cliccando direttamente sul canvas
      if (!locked && e.target !== this.canvas) return;
      if (!locked) {
        const now = performance.now();
        if (this._lockRetry === 0 || now - this._lockRetry > 1500) {
          this._lockRetry = now;
          this.requestLock();
        }
      }
      if (e.button === 0) {
        this.applyTool();
      } else if (e.button === 2) {
        this.placeBlock();
      }
    });

    window.addEventListener('wheel', (e) => {
      if (this.state !== 'playing') return;
      const dir = e.deltaY > 0 ? 1 : -1;
      this.selectSlot(this.selectedSlot + dir);
    }, { passive: true });

    document.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      const target = e.target;
      const editing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;
      if (!editing) {
        this.player.keys.add(e.code);
        if (e.code === 'Space') e.preventDefault();
      }
      if (e.repeat) return;
      if (editing || this.state !== 'playing') return;

      switch (e.code) {
        case 'Digit1':
          this.setActiveTool('inspect');
          break;
        case 'Digit2':
          this.setActiveTool('demolish');
          break;
        case 'Digit3':
          this.setActiveTool('place');
          break;
        case 'KeyE': {
          // apri/chiudi inventario
          const inv = document.getElementById('inventory');
          if (inv) inv.classList.toggle('hidden');
          break;
        }
        case 'KeyP': {
          const modes: readonly CameraMode[] = ['first', 'third', 'front'];
          const next = modes[(modes.indexOf(this.cameraMode) + 1) % modes.length] ?? this.cameraMode;
          this.cameraMode = next;
          this.hud.toast('VISTA: ' + this.cameraMode.toUpperCase(), 1400);
          break;
        }
        case 'KeyV':
          if (!this.player.inVehicle) {
            const fly = this.player.toggleFly();
            this.hud.toast(fly ? 'VOLO LIBERO ATTIVO' : 'VOLO DISATTIVATO', 1400);
          }
          break;
        case 'KeyM': {
          this.audio.setMuted(!this.audio.muted);
          this.hud.toast(this.audio.muted ? 'AUDIO MUTO' : 'AUDIO ATTIVO', 1200);
          break;
        }
        case 'KeyZ': {
          if (e.ctrlKey) {
            e.preventDefault();
            if (e.shiftKey) this.redo();
            else this.undo();
          }
          break;
        }
        case 'KeyY': {
          if (e.ctrlKey) {
            e.preventDefault();
            this.redo();
          }
          break;
        }
        case 'KeyS': {
          if (e.ctrlKey) {
            e.preventDefault();
            this.saveWorld();
          }
          break;
        }
        case 'KeyO': {
          if (e.ctrlKey) {
            e.preventDefault();
            this.loadWorldDialog();
          }
          break;
        }
        case 'KeyK': {
          this.structuralView = !this.structuralView;
          this.hud.toast(
            this.structuralView
              ? 'CONNESSIONE A TERRA ON — NON VERIFICA STRUTTURALE'
              : 'CONNESSIONE A TERRA OFF',
            1800,
          );
          if (!this.structuralView) this.clearStructuralMarkers();
          else this.updateStructuralMarkers();
          break;
        }
        case 'KeyF': this.toggleModules(); break;
        case 'KeyI': this.importObjDialog(); break;
        case 'KeyG': this.importIfcDialog(); break;
        case 'KeyH': this.hud.toggleHelp(); break;
        case 'KeyR': this.armReset(); break;
        default: break;
      }
    });

    window.addEventListener('keyup', (e) => {
      this.player.keys.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.player.keys.clear();
    });
  }

  // bulldozer rimosso

  /** Allinea il pannello Lit allo stato corrente di strumenti, materiale e registro. */
  private syncToolPanel(): void {
    const materialId = this.inventoryItems[this.selectedSlot] ?? MAT.AIR;
    const material = materialForVoxel(materialId);
    this.toolPanel.activeTool = this.activeTool;
    this.toolPanel.materialLabel = material?.name ?? 'Nessun materiale';
    this.toolPanel.materialDetail = material === undefined
      ? ''
      : `${material.densityKgM3} kg/m³ · ${material.source}`;
    this.toolPanel.actions = this.actionLog.latest();
    this.toolPanel.canUndo = this.commandHistory.canUndo;
    this.toolPanel.canRedo = this.commandHistory.canRedo;
  }

  /** Ricalcola i moduli professionali dallo stato corrente del mondo. */
  private refreshModules(force: boolean): void {
    if (force || this.modulesDirty || this.modulesSurvey === null) {
      this.modulesSurvey = scanVoxelSurvey({
        data: this.world.data,
        grid: GRID,
        area: { ...TARGET, y0: GY },
      });
      this.modulesDirty = false;
    }
    this.syncModulesPanel();
  }

  private syncModulesPanel(): void {
    const survey = this.modulesSurvey;
    if (survey === null) {
      this.modulesPlan = null;
      this.modulesAudit = null;
      this.modulesTraining = null;
      this.modulesEarthworks = null;
      this.modulesPanel.plan = null;
      this.modulesPanel.audit = null;
      this.modulesPanel.training = null;
      this.modulesPanel.earthworks = null;
      this.modulesPanel.canExport = false;
      this.modulesPanel.canSaveScenario = false;
      this.modulesPanel.scenarios = this.engine.scenarios;
      this.modulesPanel.selectedScenarioId = this.engine.selectedScenarioId;
      return;
    }
    this.engine.setWorldData(survey);
    this.engine.setActions(this.actionLog.latest());
    this.engine.setDesignLevel(this.designLevelM);
    this.engine.refresh(true);
    this.modulesPlan = this.engine.plan;
    this.modulesAudit = this.engine.audit;
    this.modulesTraining = this.engine.training;
    this.modulesEarthworks = this.engine.earthworks;
    this.modulesPanel.plan = this.engine.plan;
    this.modulesPanel.audit = this.engine.audit;
    this.modulesPanel.training = this.engine.training;
    this.modulesPanel.earthworks = this.engine.earthworks;
    this.modulesPanel.canExport = true;
    this.modulesPanel.canSaveScenario = true;
    this.modulesPanel.scenarios = this.engine.scenarios;
    this.modulesPanel.selectedScenarioId = this.engine.selectedScenarioId;
    this.designLevelM = this.engine.getDesignLevelM();
    this.modulesPanel.designLevelM = this.engine.getDesignLevelM();
  }

  /** Esporta il report del modulo corrente in CSV, JSON o PDF. */
  private exportModuleReport(format: ReportFormat | 'pdf'): void {
    const survey = this.modulesSurvey;
    const plan = this.modulesPlan;
    const audit = this.modulesAudit;
    const training = this.modulesTraining;
    const earthworks = this.modulesEarthworks;
    if (
      survey === null ||
      plan === null ||
      audit === null ||
      training === null ||
      earthworks === null
    ) {
      this.hud.toast('NESSUN DATO DA ESPORTARE', 1500);
      return;
    }
    const module = this.modulesPanel.activeModule === 'scenarios' ? 'planning' : this.modulesPanel.activeModule;
    const report = buildModuleReport({
      projectName: this.simName,
      softwareName: BRAND.name,
      survey,
      plan,
      audit,
      training,
      earthworks,
    });
    const text = format === 'csv' ? reportToCsv(report, module) : reportToJson(report);
    const mime =
      format === 'csv'
        ? 'text/csv;charset=utf-8'
        : 'application/json;charset=utf-8';
    try {
      if (format === 'pdf') {
        const bytes = reportToPdf(report);
        downloadBytesFile(reportFileName(report, module, 'pdf'), bytes, 'application/pdf');
        logger.info('report esportato', { module, format, bytes: bytes.length });
        this.hud.toast('REPORT ESPORTATO', 1200);
        return;
      }
      downloadTextFile(reportFileName(report, module, format), text, mime);
      logger.info('report esportato', {
        module,
        format,
        bytes: text.length,
      });
      this.hud.toast('REPORT ESPORTATO', 1200);
    } catch (error) {
      logger.error('esportazione report fallita', { error });
      this.hud.toast('ESPORTAZIONE FALLITA', 2500);
    }
  }

  private saveScenario(): void {
    const plan = this.modulesPlan;
    const audit = this.modulesAudit;
    const earthworks = this.modulesEarthworks;
    if (plan === null || audit === null || earthworks === null) {
      this.hud.toast('NESSUN DATO DA SALVARE', 1500);
      return;
    }
    if (this.engine.scenarios.length >= 5) {
      this.hud.toast('LIMITE SCENARI RAGGIUNTO', 1500);
      return;
    }
    const saved = this.engine.saveScenario(`Scenario ${this.engine.scenarios.length + 1}`);
    if (!saved) {
      this.hud.toast('LIMITE SCENARI RAGGIUNTO', 1500);
      return;
    }
    this.syncModulesPanel();
    this.hud.toast('SCENARIO SALVATO', 1200);
  }

  private deleteScenario(id: string): void {
    this.engine.deleteScenario(id);
    this.syncModulesPanel();
  }

  private selectScenario(id: string | null): void {
    this.engine.selectScenario(id);
    this.syncModulesPanel();
  }

  private exportScenarioComparison(): void {
    const text = this.engine.exportScenarioComparison();
    if (text === null) {
      this.hud.toast('NESSUN CONFRONTO DISPONIBILE', 1500);
      return;
    }
    try {
      downloadTextFile(`confronto-scenari.csv`, text, 'text/csv;charset=utf-8');
      this.hud.toast('CONFRONTO ESPORTATO', 1200);
    } catch (error) {
      logger.error('esportazione confronto fallita', { error });
      this.hud.toast('ESPORTAZIONE FALLITA', 2500);
    }
  }

  private exportXlsxReport(): void {
    const survey = this.modulesSurvey;
    const plan = this.modulesPlan;
    const audit = this.modulesAudit;
    const training = this.modulesTraining;
    const earthworks = this.modulesEarthworks;
    if (survey === null || plan === null || audit === null || training === null || earthworks === null) {
      this.hud.toast('NESSUN DATO DA ESPORTARE', 1500);
      return;
    }
    const report = buildModuleReport({
      projectName: this.simName,
      softwareName: BRAND.name,
      survey,
      plan,
      audit,
      training,
      earthworks,
    });
    try {
      const bytes = reportToXlsx(report);
      downloadBytesFile('demoplan-report.xlsx', bytes, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      logger.info('report xlsx esportato', { bytes: bytes.length });
      this.hud.toast('REPORT ESPORTATO', 1200);
    } catch (error) {
      logger.error('esportazione xlsx fallita', { error });
      this.hud.toast('ESPORTAZIONE FALLITA', 2500);
    }
  }

  private exportScenariosJson(): void {
    if (this.engine.scenarios.length === 0) {
      this.hud.toast('NESSUNO SCENARIO DA ESPORTARE', 1500);
      return;
    }
    const data = exportScenarios(this.engine.scenarios, this.simName);
    const text = scenarioExportToJson(data);
    try {
      downloadTextFile('demoplan-scenari.json', text, 'application/json;charset=utf-8');
      this.hud.toast('SCENARI ESPORTATI', 1200);
    } catch (error) {
      logger.error('esportazione scenari fallita', { error });
      this.hud.toast('ESPORTAZIONE FALLITA', 2500);
    }
  }

  private importScenariosJson(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLInputElement)) return;
      const file = target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = parseScenarioExport(text);
        if (parsed === null) {
          this.hud.toast('FILE SCENARI NON VALIDO', 2500);
          return;
        }
        this.engine.scenarios = [...this.engine.scenarios, ...parsed.scenarios].slice(0, MAX_SCENARIOS);
        this.syncModulesPanel();
        this.hud.toast('SCENARI IMPORTATI', 1200);
      } catch (error) {
        logger.error('importazione scenari fallita', { error });
        this.hud.toast('IMPORTAZIONE FALLITA', 2500);
      }
    });
    input.click();
  }

  private readCollaborator(): Collaborator {
    try {
      return collaboratorFromName(window.localStorage.getItem(COLLABORATOR_STORAGE_KEY) ?? '');
    } catch {
      return collaboratorFromName('');
    }
  }

  private setCollaboratorName(name: string): void {
    this.collaborator = collaboratorFromName(name);
    try {
      window.localStorage.setItem(COLLABORATOR_STORAGE_KEY, this.collaborator.name);
    } catch {
      // Archiviazione non disponibile: il nome resta valido per la sessione corrente.
    }
    this.modulesPanel.collaboratorName = this.collaborator.name;
    this.hud.toast('COLLABORATORE AGGIORNATO', 1200);
  }

  private exportSession(): void {
    if (this.engine.scenarios.length === 0) {
      this.hud.toast('NESSUNO SCENARIO DA CONDIVIDERE', 1500);
      return;
    }
    const session = createCollaborationSession(this.engine.scenarios, this.collaborator, this.simName);
    try {
      downloadTextFile(
        'demoplan-sessione.json',
        collaborationSessionToJson(session),
        'application/json;charset=utf-8',
      );
      this.hud.toast('SESSIONE ESPORTATA', 1200);
      logger.info('sessione esportata', {
        scenarios: session.scenarios.length,
        collaborator: this.collaborator.id,
      });
    } catch (error) {
      logger.error('esportazione sessione fallita', { error });
      this.hud.toast('ESPORTAZIONE FALLITA', 2500);
    }
  }

  private importSession(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLInputElement)) return;
      const file = target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const incoming = parseCollaborationSession(text);
        if (incoming === null) {
          this.hud.toast('SESSIONE NON VALIDA', 2500);
          return;
        }
        const local = createCollaborationSession(this.engine.scenarios, this.collaborator, this.simName);
        const merge = mergeCollaborationSessions(local, incoming);
        this.engine.scenarios = merge.session.scenarios.map((entry) => entry.scenario);
        this.engine.selectedScenarioId = null;
        this.syncModulesPanel();
        this.hud.toast(`SESSIONE: +${merge.added} ~${merge.updated}`, 2000);
        logger.info('sessione importata', {
          added: merge.added,
          updated: merge.updated,
          ignored: merge.ignored,
          total: this.engine.scenarios.length,
        });
      } catch (error) {
        logger.error('importazione sessione fallita', { error });
        this.hud.toast('IMPORTAZIONE FALLITA', 2500);
      }
    });
    input.click();
  }

  private setDesignLevel(value: number): void {
    if (!Number.isFinite(value)) return;
    this.designLevelM = meters(value);
    this.refreshModules(false);
  }

  private toggleModules(): void {
    this.modulesVisible = !this.modulesVisible;
    this.modulesPanel.classList.toggle('hidden', !this.modulesVisible);
    if (this.modulesVisible) {
      this.hud.setHelpVisible(false);
      this.refreshModules(false);
    }
  }

  private recordAction(tool: ActionKind, materialId: number, voxel: VoxelPosition): ToolAction {
    const action = this.actionLog.record({ tool, materialId, voxel });
    logger.info('operazione strumento', {
      sequence: action.sequence,
      tool,
      materialId,
      voxel: { x: voxel.x, y: voxel.y, z: voxel.z },
    });
    return action;
  }

  setActiveTool(tool: ToolId): void {
    this.activeTool = tool;
    this.breakProgress.clear();
    this.lastBreakKey = null;
    this.hud.toast(`STRUMENTO: ${toolById(tool).id.toUpperCase()}`, 1000);
    this.syncToolPanel();
  }

  /** Applica lo strumento attivo al blocco puntato. */
  applyTool(): void {
    const tool = toolById(this.activeTool);
    const { origin, dir } = this.player.getRay();
    const hit = this.world.raycast(origin, dir, tool.reachM);
    if (!hit.hit) return;
    if (tool.id === 'inspect') {
      this.inspectBlock(hit);
      return;
    }
    if (tool.id === 'place') {
      this.placeBlock(hit);
      return;
    }
    this.breakBlock(hit);
  }

  /** Ispezione non distruttiva: dati grezzi del voxel, senza giudizi strutturali. */
  inspectBlock(hit: RaycastHit): void {
    if (!hit.hit) return;
    const materialId = this.world.get(hit.x, hit.y, hit.z);
    if (materialId === MAT.AIR) {
      this.toolPanel.inspection = '';
      return;
    }
    const material = materialForVoxel(materialId);
    const volume = voxelVolume(VS);
    const mass = material === undefined ? null : volumeToMass(volume, material.densityKgM3);
    const x = ((hit.x + 0.5) * VS).toFixed(2);
    const y = ((hit.y + 0.5) * VS).toFixed(2);
    const z = ((hit.z + 0.5) * VS).toFixed(2);
    this.toolPanel.inspection = [
      material?.name ?? `ID ${materialId}`,
      `x ${x} m · y ${y} m · z ${z} m`,
      `${volume.toFixed(4)} m³${mass === null ? '' : ` · ${mass.toFixed(1)} kg (stima)`}`,
    ].join('\n');
    this.recordAction('inspect', materialId, { x: hit.x, y: hit.y, z: hit.z });
    this.syncToolPanel();
  }

  breakBlock(hit?: RaycastHit): void {
    let target = hit;
    if (target === undefined) {
      const { origin, dir } = this.player.getRay();
      target = this.world.raycast(origin, dir, toolById('demolish').reachM);
    }
    if (!target.hit) return;
    const m = this.world.get(target.x, target.y, target.z);
    const key = `${target.x},${target.y},${target.z}`;
    if (this.lastBreakKey !== key) {
      this.breakProgress.clear();
      this.lastBreakKey = key;
    }
    const hardness = m === 7 || m === 3 || m === 4 || m === 9 ? 6 : m === 11 ? 2 : 4;
    const hits = (this.breakProgress.get(key) ?? 0) + 1;
    this.audio.init();
    this.audio.impact(soundOf(m) || 'grass', new THREE.Vector3((target.x + 0.5), (target.y + 0.5), (target.z + 0.5)), 0.6);
    this.hud.pulseCrosshair();
    if (hits < hardness) {
      this.breakProgress.set(key, hits);
      return;
    }
    this.breakProgress.delete(key);
    this.lastBreakKey = null;
    if (this.world.set(target.x, target.y, target.z, MAT.AIR)) {
      this.score += 1;
      this.inventory.set(m, (this.inventory.get(m) ?? 0) + 1);
      this.hud.setInventoryCounts(this.inventoryItems, this.inventory);
      this.handSwing = 1;
      const action = this.recordAction('demolish', m, { x: target.x, y: target.y, z: target.z });
      this.commandHistory.push(new VoxelEditCommand(action.sequence, 'demolish', [
        { x: target.x, y: target.y, z: target.z, before: m, after: MAT.AIR },
      ]));
      this.modulesDirty = true;
      this.syncToolPanel();
    }
  }

  selectSlot(index: number): void {
    this.selectedSlot = (index + this.inventoryItems.length) % this.inventoryItems.length;
    if (this.hand) {
      const matId = this.inventoryItems[this.selectedSlot] ?? MAT.AIR;
      const p = MAT_PROPS[matId] ?? null;
      this.hand.material.color.setHex(p ? p.color : 0xffffff);
    }
    this.hud.setSelectedSlot(this.selectedSlot);
    this.syncToolPanel();
  }

  placeBlock(hit?: RaycastHit): void {
    let target = hit;
    if (target === undefined) {
      const { origin, dir } = this.player.getRay();
      target = this.world.raycast(origin, dir, toolById('place').reachM);
    }
    if (!target.hit) return;
    const nx = target.nx > 0 ? 1 : target.nx < 0 ? -1 : 0;
    const ny = target.ny > 0 ? 1 : target.ny < 0 ? -1 : 0;
    const nz = target.nz > 0 ? 1 : target.nz < 0 ? -1 : 0;
    const vx = target.x + nx;
    const vy = target.y + ny;
    const vz = target.z + nz;
    if (!this.world.inBounds(vx, vy, vz)) return;
    if (this.world.get(vx, vy, vz) !== 0) return;
    const center = new THREE.Vector3((vx + 0.5) * VS, (vy + 0.5) * VS, (vz + 0.5) * VS);
    if (center.distanceTo(this.player.pos) < 1.2) return;
    const matId = this.inventoryItems[this.selectedSlot] ?? MAT.STONE;
    if (this.world.set(vx, vy, vz, matId)) {
      this.hud.toast('MATERIALE POSIZIONATO', 600);
      this.audio.init();
      this.audio.impact(soundOf(matId) || 'stone', new THREE.Vector3((vx + 0.5), (vy + 0.5), (vz + 0.5)), 1);
      const action = this.recordAction('place', matId, { x: vx, y: vy, z: vz });
      this.commandHistory.push(new VoxelEditCommand(action.sequence, 'place', [
        { x: vx, y: vy, z: vz, before: MAT.AIR, after: matId },
      ]));
      this.modulesDirty = true;
      this.syncToolPanel();
    }
  }

  private logCommandReversal(kind: 'undo' | 'redo', command: VoxelEditCommand): void {
    const change = command.changes[0];
    if (change === undefined) return;
    this.recordAction(kind, kind === 'undo' ? change.before : change.after, {
      x: change.x,
      y: change.y,
      z: change.z,
    });
    this.syncToolPanel();
  }

  undo(): void {
    const command = this.commandHistory.undo(this.world);
    if (command === undefined) {
      this.hud.toast('NESSUN COMANDO DA ANNULLARE', 900);
      return;
    }
    this.logCommandReversal('undo', command);
    this.modulesDirty = true;
    this.hud.toast(`ANNULLATO: ${command.kind.toUpperCase()}`, 900);
  }

  redo(): void {
    const command = this.commandHistory.redo(this.world);
    if (command === undefined) {
      this.hud.toast('NESSUN COMANDO DA RIPETERE', 900);
      return;
    }
    this.logCommandReversal('redo', command);
    this.modulesDirty = true;
    this.hud.toast(`RIPETUTO: ${command.kind.toUpperCase()}`, 900);
  }

  updateStructuralMarkers(): void {
    this.clearStructuralMarkers();
    const floating = this.world.findFloatingVoxels();
    const cap = 300;
    const step = Math.max(1, Math.ceil(floating.length / cap));
    const plane = GRID.sx * GRID.sz;
    for (let i = 0; i < floating.length && this.structuralMarkers.length < cap; i += step) {
      const idx = floating[i];
      if (idx === undefined) break;
      const y = Math.floor(idx / plane);
      const r = idx - y * plane;
      const z = Math.floor(r / GRID.sx);
      const x = r - z * GRID.sx;
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xff3333, transparent: true, opacity: 0.7 }),
      );
      m.position.set((x + 0.5) * VS, (y + 0.5) * VS, (z + 0.5) * VS);
      this.scene.add(m);
      this.structuralMarkers.push(m);
    }
  }

  clearStructuralMarkers(): void {
    for (const m of this.structuralMarkers) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.structuralMarkers.length = 0;
  }

  importObjDialog(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.obj,text/plain,application/octet-stream';
    input.addEventListener('change', async (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLInputElement)) return;
      const file = target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const mesh = parseObj(text);
        if (mesh.triangles.length === 0) {
          this.hud.toast('MODELLO OBJ NON VALIDO', 2500);
          return;
        }
        const material = this.inventoryItems[this.selectedSlot] ?? 4;
        const data = voxeliseMesh(mesh, GRID, material);
        this.applyLoadedVoxels(data, `modello OBJ importato (${mesh.triangles.length} triangoli)`);
        logger.info('modello OBJ importato', {
          triangles: mesh.triangles.length,
          vertices: mesh.vertices.length,
          material,
        });
      } catch (error) {
        logger.error('importazione OBJ fallita', { error });
        this.hud.toast('IMPORTAZIONE OBJ FALLITA', 2500);
      }
    });
    input.click();
  }

  importIfcDialog(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ifc,text/plain,application/octet-stream';
    input.addEventListener('change', async (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLInputElement)) return;
      const file = target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const metadata = parseIfcMetadata(text, file.name);
        const geometry = parseIfcGeometry(text);
        const summary = `IFC: ${metadata.totalEntities} entità, ${metadata.entityCounts.length} tipi`;
        logger.info('metadati IFC estratti', {
          fileName: file.name,
          totalEntities: metadata.totalEntities,
          entityTypes: metadata.entityCounts.length,
          projects: metadata.projectNames,
          buildings: metadata.buildingNames,
        });
        if (geometry.mesh.triangles.length === 0) {
          this.hud.toast(`${summary.toUpperCase()} — GEOMETRIA NON RICONOSCIUTA`, 3000);
          return;
        }
        const material = this.inventoryItems[this.selectedSlot] ?? MAT.CONCRETE;
        const data = voxeliseMesh(geometry.mesh, GRID, material);
        this.applyLoadedVoxels(
          data,
          `modello IFC importato (${geometry.mesh.triangles.length} triangoli)`,
          'MODELLO IFC IMPORTATO',
        );
        logger.info('modello IFC importato', {
          triangles: geometry.mesh.triangles.length,
          vertices: geometry.mesh.vertices.length,
          solids: geometry.solids,
          faces: geometry.faces,
          material,
        });
      } catch (error) {
        logger.error('importazione IFC fallita', { error });
        this.hud.toast('IMPORTAZIONE IFC FALLITA', 2500);
      }
    });
    input.click();
  }

  saveWorld(): void {
    try {
      const bytes = encodeProject(this.world.data, {
        grid: GRID,
        groundLevel: GY,
        target: TARGET,
        metadata: {
          projectName: this.simName,
          designLevelM: this.designLevelM,
        },
      });
      const blob = new Blob([bytes], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'demoplan-progetto.demoplan';
      a.click();
      URL.revokeObjectURL(url);
      logger.info('progetto salvato', {
        bytes: bytes.length,
        voxelCount: this.world.data.length,
        projectName: this.simName,
        designLevelM: this.designLevelM,
      });
      this.hud.toast('PROGETTO SALVATO', 1200);
    } catch (error) {
      logger.error('salvataggio progetto fallito', { error });
      this.hud.toast('SALVATAGGIO FALLITO', 2500);
    }
  }

  loadWorldDialog(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.demoplan,application/octet-stream,application/json';
    input.addEventListener('change', (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLInputElement)) return;
      const file = target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.addEventListener('load', (e) => {
        const result = e.target?.result;
        if (!(result instanceof ArrayBuffer)) {
          this.hud.toast('FILE NON LEGGIBILE', 2000);
          return;
        }
        const bytes = new Uint8Array(result);
        if (isProjectFile(bytes)) {
          this.loadBinaryProject(bytes);
        } else {
          this.loadLegacyJson(bytes);
        }
      });
      reader.readAsArrayBuffer(file);
    });
    input.click();
  }

  private loadBinaryProject(bytes: Uint8Array): void {
    const decoded = decodeProject(bytes);
    if (!decoded.ok) {
      logger.warn('caricamento progetto rifiutato', { error: decoded.error });
      this.hud.toast(describeDecodeError(decoded.error), 2500);
      return;
    }
    const { header, data } = decoded.project;
    if (
      header.grid.sx !== GRID.sx ||
      header.grid.sy !== GRID.sy ||
      header.grid.sz !== GRID.sz ||
      header.grid.voxelSizeM !== GRID.voxelSizeM
    ) {
      logger.warn('griglia del progetto non compatibile', { header: header.grid });
      this.hud.toast('GRIGLIA PROGETTO NON COMPATIBILE', 2500);
      return;
    }
    if (header.metadata !== null) {
      this.simName = header.metadata.projectName;
      this.designLevelM = meters(header.metadata.designLevelM);
      document.title = `${this.simName} — ${BRAND.name}`;
      logger.info('metadati progetto caricati', {
        projectName: header.metadata.projectName,
        designLevelM: header.metadata.designLevelM,
      });
    }
    this.applyLoadedVoxels(data, 'progetto demoplan caricato');
  }

  private loadLegacyJson(bytes: Uint8Array): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      this.hud.toast('JSON NON VALIDO', 2000);
      return;
    }
    if (!isSaveFile(parsed)) {
      this.hud.toast('FORMATO MAPPA NON VALIDO', 2000);
      return;
    }
    const values: unknown = parsed.data;
    if (!Array.isArray(values) || values.length !== this.world.data.length) {
      this.hud.toast('DIMENSIONI MAPPA NON VALIDE', 2000);
      return;
    }
    const arr = new Uint8Array(values.length);
    for (let i = 0; i < values.length; i++) {
      const value = values[i];
      if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 255) {
        this.hud.toast('DATI MAPPA NON VALIDI', 2000);
        return;
      }
      arr[i] = value;
    }
    logger.info('mappa legacy caricata', { voxelCount: arr.length });
    this.applyLoadedVoxels(arr, 'mappa legacy caricata');
  }

  private applyLoadedVoxels(
    data: Uint8Array,
    message: string,
    toast = 'PROGETTO CARICATO',
  ): void {
    this.world.data.set(data);
    const targetTotal = this.world.countTargets();
    this.world.rebuildAll();
    this.score = 0;
    this.commandHistory.clear();
    this.actionLog.clear();
    this.modulesDirty = true;
    this.toolPanel.inspection = '';
    this.syncToolPanel();
    if (this.modulesVisible) this.refreshModules(true);
    this.clearStructuralMarkers();
    this.hud.setStats(this.score, this.world.percent, this.world.destroyedCount);
    logger.info(message, { voxelCount: data.length, targetTotal });
    this.hud.toast(toast, 1500);
  }

  updateDayNight(): void {
    const t = this.dayTime;
    // angolo del sole: 0..2π
    const angle = t * Math.PI * 2 - Math.PI / 2; // 0 = alba (est)
    const sunHeight = Math.sin(angle); // -1..1
    const sunX = Math.cos(angle);

    // posizione sole
    const sunPos = new THREE.Vector3(sunX * 60, sunHeight * 60, 0.4 * 60);
    this.sunLight.position.copy(sunPos).add(new THREE.Vector3(16, 0, 16));
    this.sunLight.target.position.set(16, 0, 16);
    this.sunLight.intensity = Math.max(0.05, sunHeight * 2.9 + 0.3);
    copyVectorUniform(this.skyUniforms, 'sunPosition', sunPos.clone().normalize());

    // stelle: visibili di notte
    const night = Math.max(0, -sunHeight);
    this.stars.material.opacity = night * 0.9;
    this.stars.rotation.y += 0.0001;

    // luna: opposta al sole
    const moonVisible = sunHeight < 0.1;
    this.moon.visible = moonVisible;
    if (moonVisible) {
      this.moon.position.set(-sunX * 50, -sunHeight * 50 + 20, -20);
    }

    // hemi light
    const day = Math.max(0, sunHeight);
    this.hemiLight.intensity = 0.2 + day * 0.5;
    this.hemiLight.color.setHSL(0.6, 0.3, 0.3 + day * 0.4);

    // sfondo/fog
    const nightFactor = Math.max(0, -sunHeight);
    const dayColor = new THREE.Color(0xa9c1d8);
    const nightColor = new THREE.Color(0x0a0e1a);
    this.scene.background = dayColor.clone().lerp(nightColor, nightFactor * 0.85);
    if (this.scene.fog) {
      const fogDay = new THREE.Color(0xc4d4e2);
      const fogNight = new THREE.Color(0x0a0e1a);
      this.scene.fog.color.copy(fogDay).lerp(fogNight, nightFactor * 0.85);
    }
  }

  armReset(): void {
    if (this.resetArmed) {
      this.resetArmed = false;
      if (this.resetTimer !== null) window.clearTimeout(this.resetTimer);
      this.resetWorld();
      return;
    }
    this.resetArmed = true;
    this.hud.toast('Premi R di nuovo per generare una nuova mappa', 2600);
    this.resetTimer = window.setTimeout(() => {
      this.resetArmed = false;
    }, 3200);
  }

  start(seed?: number): void {
    if (seed !== undefined) this.generate(seed);
    this.audio.init();
    this.audio.resume();
    this.hud.hideStart();
    this.hud.showHUD();
    this.state = 'playing';
    this.requestLock();
  }

  resume(): void {
    this.audio.resume();
    this.state = 'playing';
    this.hud.hidePause();
    this.requestLock();
  }

  requestLock(): void {
    try {
      const result: unknown = this.canvas.requestPointerLock();
      if (result instanceof Promise) {
        result.then(() => { this._lockFailed = false; }).catch(() => this.onLockFailed());
      }
    } catch {
      this.onLockFailed();
    }
  }

  onLockFailed(): void {
    if (this._lockFailed) return;
    this._lockFailed = true;
    this.hud.toast('BLOCCO MOUSE NON ATTIVO - CLICCA PER ATTIVARE IL PUNTATORE', 3500);
  }

  resetWorld(): void {
    const wasLocked = document.pointerLockElement === this.canvas;
    this.state = 'loading';
    this.hud.showLoading(true);
    this.hud.hidePause();
    window.setTimeout(() => {
      this.generate((Math.random() * 1e9) | 0);
      this.hud.showLoading(false);
      if (wasLocked) {
        this.state = 'playing';
      } else {
        this.state = 'paused';
        this.hud.showPause();
      }
      this.hud.toast('NUOVO AMBIENTE GENERATO', 1800);
    }, 40);
  }

  // ----------------------------------------------------------------- loop

  update(dt: number): void {
    // ciclo giorno/notte (~5 minuti reali per ciclo)
    this.dayTime = (this.dayTime + dt / 300) % 1;
    this.updateDayNight();

    this.player.update(dt);

    // modalità camera
    if (this.cameraMode !== 'first' && !this.player.inVehicle) {
      const dir = new THREE.Vector3();
      this.camera.getWorldDirection(dir);
      const p = this.player.pos;
      if (this.cameraMode === 'third') {
        this.camera.position.set(p.x - dir.x * 4, p.y + 1.5, p.z - dir.z * 4);
      } else {
        this.camera.position.set(p.x + dir.x * 3, p.y + 1.7, p.z + dir.z * 3);
      }
      this.camera.lookAt(p.x + dir.x * 2, p.y + 1.4, p.z + dir.z * 2);
    }
    this.hand.visible = this.cameraMode === 'first';
    this.handSwing = Math.max(0, this.handSwing - dt * 4);
    const s = this.handSwing;
    this.hand.position.set(0.35 - s * 0.18, -0.35 - s * 0.12, -0.6 + s * 0.18);
    this.hand.rotation.x = s * 0.9;

    // evidenziazione del blocco puntato
    if (!this.player.inVehicle) {
      const { origin, dir } = this.player.getRay();
      const hit = this.world.raycast(origin, dir, 20);
      if (hit.hit) {
        const cx = hit.x + 0.5;
        const cy = hit.y + 0.5;
        const cz = hit.z + 0.5;
        this.blockHighlight.position.set(cx * VS, cy * VS, cz * VS);
        this.blockHighlight.visible = true;
        // colore in base al materiale
        const matId = this.world.get(hit.x, hit.y, hit.z);
        const p = MAT_PROPS[matId] ?? null;
        if (p) this.blockHighlight.material.color.setHex(p.color);
      } else {
        this.blockHighlight.visible = false;
      }
    } else {
      this.blockHighlight.visible = false;
    }

    this.world.update(dt);
    this.world.setRenderRadius(this.player.pos.x, this.player.pos.z, this.renderRadius);
    this.debris.update(dt);
    this.fx.update(dt);
    this.updateEffects(dt);
    this.audio.updateListener(this.camera);

    if (this.structuralView) {
      this.structuralTimer += dt;
      if (this.structuralTimer > 1.0) {
        this.structuralTimer = 0;
        this.updateStructuralMarkers();
      }
    }

    // drop materiali: cadono, rimbalzano sul terreno, fluttuano e si raccolgono per prossimità
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d === undefined) continue;
      d.life -= dt;
      d.bob += dt * 3.0;
      const half = 0.08;

      if (!d.grounded) {
        d.velY = Math.max(d.velY - 18 * dt, -4); // velocità massima per non attraversare i voxel
        let ny = d.mesh.position.y + d.velY * dt;
        const vxw = Math.floor(d.mesh.position.x / VS);
        const vzw = Math.floor(d.mesh.position.z / VS);
        const vyw = Math.floor((ny - half) / VS);
        if (vyw < 0) {
          ny = half; d.grounded = true; d.velY = 0; d.restY = ny;
        } else if (this.world.solid(vxw, vyw, vzw)) {
          ny = (vyw + 1) * VS + half; d.grounded = true; d.velY = 0; d.restY = ny;
        }
        d.mesh.position.y = ny;
        d.mesh.rotation.y += dt * 3.0;
        d.mesh.rotation.x += dt * 1.4;
      } else {
        // galleggia sopra la superficie
        d.mesh.position.y = d.restY + 0.07 + Math.sin(d.bob) * 0.045;
        d.mesh.rotation.y += dt * 1.2;
      }
      d.mesh.scale.setScalar(1 + Math.sin(d.bob * 2) * 0.1);
      d.shadow.position.set(d.mesh.position.x, Math.max(d.restY - 0.2, 0.01), d.mesh.position.z);
      d.shadow.material.opacity = d.grounded ? 0.3 : 0.16;

      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.scene.remove(d.shadow);
        d.mesh.material.dispose();
        d.shadow.material.dispose();
        this.drops.splice(i, 1);
        continue;
      }
      const dist = d.mesh.position.distanceTo(this.player.pos);
      if (dist < 2.0) {
        const cnt = (this.inventory.get(d.matId) ?? 0) + 1;
        this.inventory.set(d.matId, cnt);
        this.scene.remove(d.mesh);
        this.scene.remove(d.shadow);
        d.mesh.material.dispose();
        d.shadow.material.dispose();
        this.drops.splice(i, 1);
        const p = MAT_PROPS[d.matId] ?? null;
        this.hud.toast('RACCOLTO: ' + (p ? p.sound.toUpperCase() : 'MATERIALE') + '  ×' + cnt, 900);
        this.hud.setInventoryCounts(this.inventoryItems, this.inventory);
      }
    }

    this.hudTime += dt;
    if (this.hudTime > 0.18) {
      this.hudTime = 0;
      this.hud.setStats(this.score, this.world.percent, this.world.destroyedCount);
    }

    // bulldozer rimosso: nessun prompt
    if (this.promptText) {
      this.promptText = '';
      this.hud.setPrompt('');
    }
  }

  animate(): void {
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());

    if (this.state === 'menu') {
      // mondo gira in background (coordinate in metri)
      const t = performance.now() * 0.0002;
      const cx = (GRID.sx * VS) / 2;
      const cz = (GRID.sz * VS) / 2;
      const r = Math.max(GRID.sx, GRID.sz) * VS * 0.9;
      this.camera.position.set(cx + Math.cos(t) * r, GROUND_LEVEL * VS + 6, cz + Math.sin(t) * r);
      this.camera.lookAt(cx, GROUND_LEVEL * VS + 1.5, cz);
    }

    if (this.state === 'playing') {
      this.update(dt);
    }

    // minimappa
    const c = this.hud.minimapCanvas;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0b0d10';
      ctx.fillRect(0, 0, c.width, c.height);
      // world bounds (top-down)
      const scale = c.width / GRID.sx;
      // terreno reale (top layer)
      for (let z = 0; z < GRID.sz; z++) {
        for (let x = 0; x < GRID.sx; x++) {
          // trova blocco più alto
          let y = Math.min(SY - 1, 24);
          while (y >= 0 && this.world.get(x, y, z) === 0) y--;
          const m = y >= 0 ? this.world.get(x, y, z) : 0;
          ctx.fillStyle = m === 0 ? '#1a1a2a' : (m === 3 ? '#3a7a3a' : '#6a6a6a');
          ctx.fillRect(x * scale, z * scale, Math.ceil(scale), Math.ceil(scale));
        }
      }
      ctx.strokeStyle = '#3a4a5a';
      ctx.strokeRect(0, 0, c.width, c.height);
      // player
      const px = this.player.pos.x * scale;
      const pz = this.player.pos.z * scale;
      ctx.fillStyle = '#ff6644';
      ctx.beginPath();
      ctx.arc(px, pz, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    this.composer.render();

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.hud.setFps(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
  }
}
