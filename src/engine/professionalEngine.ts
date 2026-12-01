import type { ToolAction } from '../core/actionLog';
import { analyseSite } from '../modules/analysis';
import { captureScenario, compareScenarios, scenarioComparisonToCsv, MAX_SCENARIOS, type ScenarioSnapshot } from '../modules/scenario';
import { buildModuleReport, type ModuleReport } from '../modules/report';
import type { VoxelSurvey } from '../modules/voxelSurvey';
import type { Meters } from '../domain/units';
import type { ProjectMetadata } from '../domain/projectFormat';
import { VoxelDataStore } from './voxelDataStore';

export interface ProfessionalEngineInput {
  readonly survey: VoxelSurvey;
  readonly actions: readonly ToolAction[];
  readonly designLevelM: Meters;
}

export class ProfessionalEngine {
  readonly dataStore: VoxelDataStore;
  private survey: VoxelSurvey | null = null;
  private actions: readonly ToolAction[] = [];
  private designLevelM: Meters;
  private modulesDirty = true;

  plan: ReturnType<typeof analyseSite>['plan'] | null = null;
  audit: ReturnType<typeof analyseSite>['audit'] | null = null;
  training: ReturnType<typeof analyseSite>['training'] | null = null;
  earthworks: ReturnType<typeof analyseSite>['earthworks'] | null = null;

  scenarios: ScenarioSnapshot[] = [];
  selectedScenarioId: string | null = null;

  constructor(initialDesignLevelM: Meters, dataStore?: VoxelDataStore) {
    this.designLevelM = initialDesignLevelM;
    this.dataStore = dataStore ?? new VoxelDataStore();
  }

  setWorldData(survey: VoxelSurvey | null): void {
    this.survey = survey;
    this.modulesDirty = true;
  }

  setActions(actions: readonly ToolAction[]): void {
    this.actions = actions;
  }

  setDesignLevel(value: Meters): void {
    this.designLevelM = value;
  }

  getDesignLevelM(): Meters {
    return this.designLevelM;
  }

  isDirty(): boolean {
    return this.modulesDirty || this.survey === null || this.plan === null;
  }

  refresh(force: boolean): void {
    if (this.survey === null) {
      this.plan = null;
      this.audit = null;
      this.training = null;
      this.earthworks = null;
      return;
    }
    if (force || this.modulesDirty) {
      const analysis = analyseSite({
        survey: this.survey,
        actions: this.actions,
        designLevelM: this.designLevelM,
      });
      this.plan = analysis.plan;
      this.audit = analysis.audit;
      this.training = analysis.training;
      this.earthworks = analysis.earthworks;
      this.designLevelM = analysis.earthworks.designLevelM;
      this.modulesDirty = false;
    }
  }

  markDirty(): void {
    this.modulesDirty = true;
  }

  saveScenario(label?: string): boolean {
    if (this.plan === null || this.audit === null || this.earthworks === null) return false;
    if (this.scenarios.length >= MAX_SCENARIOS) return false;
    const resolvedLabel = (label ?? '').trim().length > 0 ? (label ?? '').trim() : `Scenario ${this.scenarios.length + 1}`;
    const scenario = captureScenario(resolvedLabel, this.plan, this.audit, this.earthworks);
    this.scenarios = [...this.scenarios, scenario];
    this.selectedScenarioId = scenario.id;
    return true;
  }

  deleteScenario(id: string): void {
    this.scenarios = this.scenarios.filter((s) => s.id !== id);
    if (this.selectedScenarioId === id) this.selectedScenarioId = null;
  }

  selectScenario(id: string | null): void {
    this.selectedScenarioId = id;
  }

  exportScenarioComparison(): string | null {
    const selected = this.scenarios.find((s) => s.id === this.selectedScenarioId) ?? null;
    if (selected === null || this.plan === null || this.audit === null || this.earthworks === null) return null;
    const current = captureScenario('Attuale', this.plan, this.audit, this.earthworks);
    return scenarioComparisonToCsv(compareScenarios(selected, current));
  }

  buildReport(projectName: string, softwareName: string): ModuleReport | null {
    if (this.survey === null || this.plan === null || this.audit === null || this.training === null || this.earthworks === null) return null;
    return buildModuleReport({
      projectName,
      softwareName,
      survey: this.survey,
      plan: this.plan,
      audit: this.audit,
      training: this.training,
      earthworks: this.earthworks,
    });
  }

  getProjectMetadata(projectName: string): ProjectMetadata {
    return { projectName, designLevelM: this.designLevelM };
  }

  applyProjectMetadata(metadata: ProjectMetadata): void {
    this.designLevelM = metadata.designLevelM as Meters;
    this.modulesDirty = true;
  }
}
