/**
 * THE THIRD KNOCK · Engineering view data helpers (src/engineering/index.ts).
 * Pure data only — no DOM, no UI, no Three.js runtime imports.
 * Ready for direct consumption by Codex.
 */
export {
  evaluatePrediction,
  type PredictionOutcome,
  type PredictionSummary,
} from './prediction';

export {
  compareRuns,
  type CompareOptions,
  type DivergencePoint,
  type EstimateDelta,
  type MilestoneSummary,
  type RunComparison,
} from './compare';

export {
  sampleTrace,
  traceDiff,
  type NumericTrace,
  type TraceDiffPoint,
  type TraceOptions,
  type TraceSample,
  type ZoneTraceStats,
} from './trace';

export {
  PORTAL_WIDTH_SAMPLES,
  summarizeSensitivity,
  type SensitivitySummary,
  type WidthSensitivityRow,
} from './sensitivity';

export {
  REPRESENTATIVE_SCENARIOS,
  buildRepresentativeFixture,
} from './fixtures';

export {
  SECTION_PALETTE,
  computeSectionLayout,
  drawCopperplateHatch,
  drawSection,
  extractSectionMetrics,
  sectionReadout,
  type SectionLang,
  type SectionLayout,
  type SectionMetrics,
  type SectionMilestone,
} from './section';

export {
  SWEEP_CARES,
  SWEEP_FABRICS,
  SWEEP_FITS,
  SWEEP_SEEDS,
  SWEEP_WORKS,
  runParameterSweep,
  type BoundarySweepRow,
  type DecisionSweepRow,
  type ParameterSweepResult,
  type SeedUncertaintyRow,
} from './sweep';

export {
  instrument,
  type InstrumentSample,
} from './instrument';

export {
  runIntegrityAudit,
  type AuditProposal,
  type CounterexampleRecord,
  type ExtendedHorizonRow,
  type IntegrityAuditResult,
  type SeedSpreadRow,
  type TimeStepRow,
} from './audit';

export {
  computeStripLayout,
  drawStrip,
  stripReadout,
  type StripLayout,
  type StripTrackRect,
} from './strip';

export {
  runIntegrityAuditV2,
  type IntegrityAuditV2Result,
  type SavedCaseResidual,
} from './auditV2';

export {
  explainDecisions,
  robustness,
  robustnessFitSamples,
  type DecisionChange,
  type DecisionKey,
  type LabResult,
  type RobustnessResult,
  type RobustnessRow,
} from './lab';

export {
  computeMatrixLayout,
  drawMatrix,
  matrixReadout,
  type MatrixLayout,
} from './matrix';

export {
  computeGaugeLayout,
  drawGauge,
  gaugeReadout,
  gaugeSample,
  type GaugeBranchSample,
  type GaugeLayout,
  type GaugeRegime,
  type GaugeSample,
} from './gauge';

export {
  RECEIPT_BUDGET_LIMIT,
  RECEIPT_MAX_LEN,
  RECEIPT_VERSION,
  ROOM_VERSION,
  LEGACY_NIGHT_VERSION,
  NIGHT_VERSION,
  decodeReceipt,
  encodeReceipt,
  type Receipt,
  type ReceiptAngle,
  type ReceiptGuess,
} from './receipt';

export {
  PATH_FLOW_SCALE_MAX,
  PATH_MASS_SCALE_MAX,
  computePathLayout,
  drawPath,
  pathReadout,
  pathSample,
  type PathLayout,
  type PathRect,
  type PathSample,
  type PathTransfers,
} from './path';
