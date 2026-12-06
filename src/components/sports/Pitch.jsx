import { PITCH_LENGTH, PITCH_WIDTH } from '../../utils/heatmap';

/** Saha çizgileri (metre cinsinden, 105 × 68; takım soldan sağa hücum eder) */
export function PitchLines({ stroke, width = 0.35 }) {
  const arcDy = Math.sqrt(9.15 ** 2 - 5.5 ** 2);
  const mid = PITCH_WIDTH / 2;
  return (
    <g fill="none" stroke={stroke} strokeWidth={width} pointerEvents="none">
      <rect x={0} y={0} width={PITCH_LENGTH} height={PITCH_WIDTH} />
      <line x1={PITCH_LENGTH / 2} y1={0} x2={PITCH_LENGTH / 2} y2={PITCH_WIDTH} />
      <circle cx={PITCH_LENGTH / 2} cy={mid} r={9.15} />
      <circle cx={PITCH_LENGTH / 2} cy={mid} r={0.45} fill={stroke} />
      {/* Sol ceza sahası */}
      <rect x={0} y={mid - 20.16} width={16.5} height={40.32} />
      <rect x={0} y={mid - 9.16} width={5.5} height={18.32} />
      <circle cx={11} cy={mid} r={0.45} fill={stroke} />
      <path d={`M16.5 ${mid - arcDy} A9.15 9.15 0 0 1 16.5 ${mid + arcDy}`} />
      <rect x={-1.6} y={mid - 3.66} width={1.6} height={7.32} />
      {/* Sağ ceza sahası */}
      <rect x={PITCH_LENGTH - 16.5} y={mid - 20.16} width={16.5} height={40.32} />
      <rect x={PITCH_LENGTH - 5.5} y={mid - 9.16} width={5.5} height={18.32} />
      <circle cx={PITCH_LENGTH - 11} cy={mid} r={0.45} fill={stroke} />
      <path d={`M${PITCH_LENGTH - 16.5} ${mid - arcDy} A9.15 9.15 0 0 0 ${PITCH_LENGTH - 16.5} ${mid + arcDy}`} />
      <rect x={PITCH_LENGTH} y={mid - 3.66} width={1.6} height={7.32} />
    </g>
  );
}
