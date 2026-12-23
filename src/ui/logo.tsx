import Svg, { Path } from 'react-native-svg';

export const LOGO_ORANGE = '#FF6B2C';

/** The X of the logo as a fixed shape, 1000 units to the em with the baseline at 0, so a new typeface never changes it. */
export const LOGO_X = 'M129 9Q94 9 71 -10Q48 -29 44.5 -58Q41 -87 64 -117L276 -397L276 -314L70 -587Q47 -618 50.5 -647Q54 -676 77 -695Q100 -714 135 -714Q164 -714 186 -700Q208 -686 230 -655L379 -448L319 -448L469 -655Q491 -687 513 -700.5Q535 -714 564 -714Q600 -714 623 -695.5Q646 -677 649.5 -648Q653 -619 629 -587L422 -314L422 -397L634 -117Q658 -87 654.5 -58Q651 -29 628 -10Q605 9 569 9Q541 9 519 -4.5Q497 -18 474 -50L320 -263L378 -263L225 -50Q202 -18 180 -4.5Q158 9 129 9Z';

export function LogoX({ size, color = '#fff' }: { size: number; color?: string }) {
  const unit = 1000 / size;
  const width = Math.ceil(size * 0.698);
  const up = Math.round(size * 1.011);
  const height = up + Math.round(size * 0.353);
  return (
    <Svg width={width} height={height} viewBox={`0 ${-up * unit} ${width * unit} ${height * unit}`} aria-label="RunnX">
      <Path d={LOGO_X} fill={color} />
    </Svg>
  );
}
