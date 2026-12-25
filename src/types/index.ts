export type SceneId = 'factory' | 'school';
export type ScopeType = 'Scope 1' | 'Scope 2' | 'Scope 3';
/** ISO 14064-1 台灣類別 1–6（與 GHG Protocol Scope 並行判斷） */
export type TaiwanCategory = 1 | 2 | 3 | 4 | 5 | 6;
export type VerificationStatus = '已核實' | '待核實' | '待更新' | '不適用' | '教學示例';
export type CalculationMethod = '排放係數法' | '質量平衡法' | '直接監測法' | '其他經認可方法';

export type PageRoute =
  | { page: 'home' }
  | { page: 'theory'; chapter: 1 | 2 | 3 }
  | { page: 'scene'; scene: SceneId; tab?: 'area' | 'scope3' | 'commute' | 'inventory' | 'results'; zoneId?: string }
  | { page: 'settings'; scene?: SceneId };

export type GHGGasCode = 'CO2' | 'CH4' | 'CH4_fossil' | 'N2O' | 'HFCs' | 'PFCs' | 'SF6' | 'NF3';

export interface SourceRegistryEntry {
  id: string;
  name: string;
  type: '法規' | '國際標準' | '排放係數' | '官方問答' | '盤查指引' | '教學模擬';
  issuer: string;
  announcementDate: string;
  effectiveDate: string;
  applicableYear: string;
  version: string;
  url: string;
  lastChecked: string;
  status: VerificationStatus;
  notes: string;
}

export interface GwpEntry {
  id: string;
  code: string;
  nameZh: string;
  formula: string;
  gwpAR5: number;
  version: 'IPCC AR5';
  timeHorizon: '100年';
  methaneType?: '燃燒甲烷' | '石化甲烷' | '非石化甲烷';
  sourceId: string;
  status: VerificationStatus;
  notes?: string;
}

export interface EmissionFactorRecord {
  id: string;
  name: string;
  activityType: string;
  fuelOrSubstance: string;
  value: number;
  unit: string; // e.g., 'kgCO2e/kWh', 'kgCO2e/kg', 'kgCO2e/L', 'kgCO2e/t'
  applicableYear: string;
  announcementDate: string;
  effectiveDate: string;
  version: string;
  gasType: string; // e.g., 'CO2e', 'CO2/CH4/N2O', 'R-410A'
  gwpVersion?: 'IPCC AR5' | '已內含CO2e(不重複乘GWP)';
  ncv?: number; // 低位熱值 (kcal/L 或 kcal/m3)
  ncvUnit?: string;
  co2FactorKgTJ?: number;
  ch4FactorKgTJ?: number;
  n2oFactorKgTJ?: number;
  tariffCondition?: string;
  calculationMethod: CalculationMethod;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  lastChecked: string;
  status: VerificationStatus;
  applicableScopes: ScopeType[];
  note: string;
}

export interface UnitConversionSpec {
  rawValue: number;
  rawUnit: string;
  calcUnit: string;
  factor: number; // converted = rawValue * factor
  convertedValue: number;
  needsConversion: boolean;
  supported: boolean;
  explanation: string;
}

export interface FuelCalcBreakdown {
  fuelAmount: number;
  fuelUnit: string;
  ncv: number;
  ncvUnit: string;
  energyTJ: number;
  co2Kg: number;
  ch4Kg: number;
  n2oKg: number;
  ch4Gwp: number;
  n2oGwp: number;
  totalKgCO2e: number;
  totalTCO2e: number;
  formulaSteps: string[];
}

export interface EmissionSourceDefinition {
  id: string;
  code: string;
  scene: SceneId;
  zoneId: string;
  name: string;
  equipmentName: string;
  purpose: string;
  sourceCategory:
    | '固定燃燒'
    | '移動燃燒'
    | '製程排放'
    | '逸散排放'
    | '外購電力'
    | '外購蒸汽'
    | '價值鏈排放';
  energyOrFuelType: string;
  quantity: number;
  quantityUnit: string;
  expectedScope: ScopeType;
  expectedTaiwanCategory: TaiwanCategory;
  expectedScope3Category?: number;
  isApplicable: boolean;
  notApplicableReason?: string;
  rawActivityValue: number;
  rawActivityUnit: string;
  calcActivityUnit: string;
  gasType: string;
  expectedFactorId: string;
  allowedFactorIds: string[]; // Options presented in survey dropdown
  calculationType: 'direct_ef' | 'fuel_ncv' | 'refrigerant_gwp' | 'commute_distance' | 'non_emitting';
  gwpId?: string;
  expectedAnswerTCO2e: number;
  tolerance: number; // Independent tolerance for learning exercise
  precisionDigits: number;
  knownDataSummary: string;
  dataSourceNote: string;
  teachingObservation: string;
  hintLevel1: string;
  hintLevel2: string;
  solutionSteps: string[];
  commonMistakes: {
    wrongScope?: string;
    wrongFactor?: string;
    wrongUnit?: string;
  };
  // Optional 3D positioning metadata (relative to zone)
  modelType?: 'building' | 'boiler' | 'chiller' | 'forklift' | 'vehicle' | 'generator' | 'waste' | 'solar' | 'server' | 'kitchen';
  pos?: [number, number, number];
  size?: [number, number, number];
  color?: string;
  // Optional commute metadata
  commuteGroup?: 'employee' | 'student';
  commuteMode?: 'walk' | 'bike' | 'motorcycle' | 'car' | 'bus' | 'mrt';
  commuteMeta?: {
    headcount: number;
    oneWayKm: number;
    daysPerYear: number;
    fuelType: string;
    vehicleCount?: number;
  };
  // Optional Scope 3 document reference
  documentRef?: {
    docNo: string;
    docTitle: string;
    docType: '採購單' | '原材料採購紀錄' | '設備購置紀錄' | '運輸資料' | '出差紀錄' | '廢棄物清運資料' | '員工通勤統計' | '餐飲採購紀錄';
    date: string;
    vendorOrUnit: string;
    summary: string;
    details: { label: string; value: string }[];
  };
}

export interface ZoneDefinition {
  id: string;
  scene: SceneId;
  name: string;
  shortName: string;
  description: string;
  color: string;
  position: [number, number]; // [x, z] center on 3D map
  size: [number, number]; // [width, depth] on 3D map
  teachingTip: string;
  isCommuteZone?: boolean;
  isScope3Zone?: boolean;
}

export interface Scope3CategoryInfo {
  number: number;
  nameEn: string;
  nameZh: string;
  direction: '上游 (Upstream)' | '下游 (Downstream)';
  shortDesc: string;
  example: string;
  factoryStatus: '適用' | '不適用' | '尚待判斷';
  factoryReason: string;
  schoolStatus: '適用' | '不適用' | '尚待判斷';
  schoolReason: string;
}

export interface SurveyEntryState {
  sourceId: string;
  selectedSourceCategory: EmissionSourceDefinition['sourceCategory'] | '';
  selectedScope: ScopeType | '';
  selectedTaiwanCategory: TaiwanCategory | '';
  selectedScope3Category: number | '';
  activityInput: string;
  activityUnitInput: string;
  commuteHeadcountInput: string;
  commuteOneWayKmInput: string;
  commuteDaysPerYearInput: string;
  commuteVehicleCountInput: string;
  selectedFactorId: string;
  answerInput: string;
  gasTypeInput: string;
  isIncluded: boolean;
  attempts: number;
  lastCheckedAt?: string;
  status: 'pending' | 'draft' | 'passed' | 'error';
  feedback?: FeedbackResult;
  /** 上次提交答案的純答案指紋：同答案重送不累計 attempts、不推進提示層級，
   * 改了答案才推進（防同答案連送刷出解題步驟）。 */
  lastSubmittedFingerprint?: string;
  /** 最近一次通過答案的指紋：已通過誤觸欄位後改回原答案，自動恢復 passed
   * 不累計 attempts（恢復前仍以判分重驗，竄改指紋不能假通過）。 */
  passedFingerprint?: string;
}

export interface FeedbackResult {
  passed: boolean;
  issues: AuditIssue[];
  message: string;
  hint?: string;
  solutionSteps?: string[];
  attemptLevel: number;
}

export interface AuditIssue {
  dimension:
    | '排放源辨識'
    | 'Scope 分類'
    | 'ISO 類別分類'
    | '活動數據完整性'
    | '單位一致性'
    | '排放係數適用性'
    | '計算結果正確性';
  severity: 'error' | 'warning' | 'info';
  sourceId?: string;
  sourceName?: string;
  field?: string;
  message: string;
  reason: string;
  suggestion: string;
}

export type SourceAuditStatus =
  | '尚未調查'
  | '調查中，尚未通過檢查'
  | '已完成且檢查通過'
  | '不適用且有合理說明';

export interface ZoneAuditResult {
  zoneId: string;
  zoneName: string;
  passed: boolean;
  totalExpected: number;
  completedCount: number;
  missingSources: EmissionSourceDefinition[];
  issues: AuditIssue[];
  sourceStatuses: { source: EmissionSourceDefinition; status: SourceAuditStatus }[];
}

export interface InventoryAuditResult {
  passed: boolean;
  checkedAt: string;
  totalExpectedApplicable: number;
  completedCount: number;
  scope1TCO2e: number;
  scope2TCO2e: number;
  scope3TCO2e: number;
  totalTCO2e: number;
  zoneResults: ZoneAuditResult[];
  issues: AuditIssue[];
  sourceStatuses: { source: EmissionSourceDefinition; status: SourceAuditStatus }[];
}

export interface SceneState {
  entries: Record<string, SurveyEntryState>;
  submittedZones: Record<string, boolean>;
  zoneAudits: Record<string, ZoneAuditResult>;
  inventoryAudit: InventoryAuditResult | null;
  selectedScope3Assessments: Record<number, '適用' | '不適用' | '尚待判斷' | ''>;
  /** 整本稽核當下的作答指紋快照：已通過項目誤觸改掉又改回原答案、
   * 且全部指紋與稽核當下相同時，整本稽核結果一併恢復（重算驗證，
   * 不信任存檔的稽核結論本身）。 */
  inventoryAuditSnapshot?: {
    fingerprints: Record<string, string>;
    scope3Assessments: Record<number, '適用' | '不適用' | '尚待判斷' | ''>;
    checkedAt: string;
  } | null;
}
